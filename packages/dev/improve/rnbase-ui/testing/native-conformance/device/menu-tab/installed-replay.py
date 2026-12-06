"""Run the public Menu Tab fixture with an independent Android input-focus observer."""
import argparse
import json
import os
import re
import shutil
import subprocess
import tempfile
import time
from contextlib import contextmanager
from pathlib import Path
from urllib.request import Request, urlopen

CASES = {
    "forward-contained": "Forward",
    "forward-detached": "Forward",
    "reverse-contained": "Reverse",
    "reverse-detached": "Reverse",
    "trigger-modal": "OpenTrigger",
    "trigger-nonmodal": "OpenTrigger",
    "ignored": "Ignored",
    "canceled": "Canceled",
}


def read_events(path, offset):
    if not path.exists():
        return []
    with path.open("rb") as source:
        source.seek(offset)
        return [json.loads(line) for line in source if line.endswith(b"}\n")]


@contextmanager
def observer(serial):
    sdk = Path(os.environ["ANDROID_HOME"])
    platform = sdk / "platforms/android-36"
    classpath = os.pathsep.join(str(platform / member) for member in
                                ("android.jar", "uiautomator.jar", "optional/android.test.base.jar"))
    with tempfile.TemporaryDirectory(prefix="rnbase-menu-tab-") as tmp:
        work = Path(tmp)
        source = work / "InstalledMenuTabTest.java"
        shutil.copyfile(Path(__file__).with_name(source.name + ".txt"), source)
        classes = work / "classes"
        classes.mkdir()
        subprocess.run(["javac", "--release", "8", "-cp", classpath, "-d", classes, source], check=True)
        subprocess.run(["jar", "cf", work / "classes.jar", "-C", classes, "."], check=True)
        subprocess.run([sdk / "build-tools/36.0.0/d8", "--min-api", "31", "--lib",
                        platform / "android.jar", "--output", work / "observer.jar",
                        work / "classes.jar"], check=True)
        remote = f"/data/local/tmp/{work.name}.jar"
        adb = ["adb", "-s", serial]
        subprocess.run([*adb, "push", work / "observer.jar", remote], check=True)
        try:
            yield remote
        finally:
            subprocess.run([*adb, "shell", "rm", "-f", remote], check=True)


def replay(args, scene, name, port, observer_jar):
    events = args.app / "menu-tab.ndjson"
    offset = events.stat().st_size if events.exists() else 0
    sequence = time.time_ns() // 1000
    command = {"action": "case", "value": scene, "sequence": sequence}
    url = f"http://127.0.0.1:{port}/_rnbase/menu-tab/command"
    with urlopen(Request(url, data=json.dumps(command).encode(), method="POST"), timeout=5) as response:
        assert response.status == 204
    deadline = time.monotonic() + 12
    while True:
        ready = next((e for e in read_events(events, offset)
                      if e["event"] == "fixture-ready" and e["detail"] == sequence), None)
        if ready:
            break
        if time.monotonic() > deadline:
            raise AssertionError(f"Fixture did not commit {scene}")
        time.sleep(.1)

    result = subprocess.run([
        "adb", "-s", args.serial, "shell", "uiautomator", "runtest",
        "/system/framework/android.test.runner.jar", "/system/framework/android.test.base.jar",
        observer_jar, "-e", "app", args.bundle_id,
        "-c", "rnbase.audit.InstalledMenuTabTest#test" + CASES[scene],
    ], text=True, capture_output=True, timeout=55)
    (args.evidence / (name + ".txt")).write_text(result.stdout + result.stderr)
    assert "OK (1 test)" in result.stdout and result.returncode == 0, result.stdout[-2400:] + result.stderr
    observed = re.findall(r"^INSTRUMENTATION_STATUS: inputFocus=(.+)$", result.stdout, flags=re.MULTILINE)
    expected = ([] if scene == "canceled" else [(True, "trigger-press", False)])
    expected.append((False, "focus-out", scene == "canceled"))
    if scene == "ignored":
        expected.append((False, "escape-key", False))
    deadline = time.monotonic() + 4
    while True:
        records = sorted((e for e in read_events(events, offset) if e["case"] == scene and e["seq"] > ready["seq"]),
                         key=lambda e: e["seq"])
        changes = [(e["detail"]["open"], e["detail"]["reason"], e["detail"]["canceled"])
                   for e in records if e["event"] == "menu-change"]
        if changes == expected or time.monotonic() > deadline:
            break
        time.sleep(.1)
    assert changes == expected, (scene, changes, expected)
    if scene != "canceled":
        assert any(e["event"] == "native-pointer" and e["detail"] == "mouse" for e in records), records
    return {"focus": observed, "menuChanges": changes,
            "directFocus": [e["detail"] for e in records if e["event"] == "focus"]}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", type=Path, required=True)
    parser.add_argument("--metro", type=Path, required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--bundle-id", default="com.rnbaseui.hoveraudit")
    parser.add_argument("cases", nargs="*")
    args = parser.parse_args()
    if not args.serial.startswith("emulator-") or any(k not in CASES for k in args.cases):
        parser.error("Provide a dedicated emulator and one of the fixture case names")
    args.evidence.mkdir()
    report = {}
    port = json.loads(args.metro.read_text())["port"]
    with observer(args.serial) as observer_jar:
        for index, case in enumerate(args.cases or CASES, start=1):
            name = case if case not in report else f"{case}-{index}"
            report[name] = replay(args, case, name, port, observer_jar)
            (args.evidence / "checks.json").write_text(json.dumps(report, indent=2) + "\n")
            print(name, report[name]["focus"], flush=True)
