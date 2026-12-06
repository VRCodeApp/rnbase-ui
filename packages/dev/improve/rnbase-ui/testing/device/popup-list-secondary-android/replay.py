"""Verify the installed popup-list secondary-click contract on an Android emulator."""
import argparse
import json
import os
import re
import subprocess
import tempfile
from pathlib import Path

FIXTURE = Path(__file__).resolve().parent
FAMILIES = ("Menu", "Select", "Combobox")


def run(*command):
    return subprocess.check_output(command, text=True, stderr=subprocess.STDOUT, timeout=120)


def build_observer(work):
    sdk = Path(os.environ["ANDROID_HOME"])
    platform = sdk / "platforms/android-36"
    classpath = os.pathsep.join(str(platform / name) for name in
                                ("android.jar", "uiautomator.jar", "optional/android.test.base.jar"))
    classes = work / "classes"
    classes.mkdir()
    run("javac", "--release", "8", "-cp", classpath, "-d", classes,
        FIXTURE / "SecondaryClickTest.java", FIXTURE.parent / "slider-otp/MouseInput.java")
    run("jar", "cf", work / "classes.jar", "-C", classes, ".")
    observer = work / "observer.jar"
    run(sdk / "build-tools/36.0.0/d8", "--min-api", "31", "--lib", platform / "android.jar",
        "--output", observer, work / "classes.jar")
    return observer


def verify_callbacks(family, rows, pointer_events, before_primary_trigger, before_primary_item):
    def values(event):
        return [r["detail"] for r in rows if r["event"] == event]

    callbacks = [r for r in rows if r["event"] in ("open", "activate", "select")]
    assert not any(r["atMs"] < before_primary_trigger for r in callbacks), rows
    assert [r["event"] for r in callbacks if r["atMs"] < before_primary_item] == ["open"], rows
    assert [r["open"] for r in values("open")] == [True, False], rows
    assert values("activate") == ["Item 2"], rows
    assert values("select") == ([] if family == "Menu" else ["Item 2"]), rows
    contacts = [(r["event"], r["detail"]["target"], r["detail"]["button"])
                for r in rows if r["event"] in ("down", "up") and r["detail"]["pointerType"] == "mouse"]
    if pointer_events:
        expected = [(phase, target, button) for target in ("trigger", "Item 2")
                    for button in (2, 0) for phase in ("down", "up")]
        assert contacts == expected, contacts
        primary_item_down = next(i for i, row in enumerate(rows) if row["event"] == "down"
                                 and row["detail"]["target"] == "Item 2" and row["detail"]["button"] == 0)
        assert all(i > primary_item_down for i, row in enumerate(rows)
                   if row["event"] in ("activate", "select")), rows
    else:
        assert not contacts, contacts


def replay(args, family, adb, observer):
    run("agent-device", "open", args.app, "--activity", ".MainActivity", "--relaunch",
        "--platform", "android", "--serial", args.serial, "--session", args.session,
        "--metro-host", "10.0.2.2", "--metro-port", str(args.metro_port),
        "--foreground", "--no-test-ime", "--json")
    # Release agent-device's snapshot instrumentation before opening Android's UI automation service.
    run(*adb, "shell", "am", "force-stop", "com.callstack.agentdevice.snapshothelper")
    result = run(*adb, "shell", "uiautomator", "runtest", "/system/framework/android.test.runner.jar",
                 "/system/framework/android.test.base.jar", observer, "-e", "app", args.app,
                 "-e", "family", family, "-c", "rnbase.audit.SecondaryClickTest#testSecondary")
    (args.evidence / (family + ".txt")).write_text(result)
    pid = run(*adb, "shell", "pidof", args.app).strip()
    log = run(*adb, "logcat", "-d", "-v", "epoch", "--pid=" + pid, "-s", "ReactNativeJS:I")
    rows = []
    for line in log.splitlines():
        if "POPUP_SECONDARY " in line:
            row = json.loads(line.split("POPUP_SECONDARY ", 1)[1])
            seconds, fraction = line.split()[0].split(".")
            row["atMs"] = int(seconds) * 1000 + int(fraction[:3].ljust(3, "0"))
            rows.append(row)
    records = [r for r in rows if r["name"] == family and r["run"] == 1]
    (args.evidence / (family + ".json")).write_text(json.dumps(records, indent=2) + "\n")
    assert "OK (1 test)" in result, result
    def checkpoint(target):
        return int(re.search(r"beforePrimary" + target + r"=(\d+)", result).group(1))

    verify_callbacks(family, records, args.pointer_events, checkpoint("Trigger"), checkpoint("Item"))
    print(family, "passed", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", default="com.rnbaseui.hoveraudit")
    parser.add_argument("--serial", required=True)
    parser.add_argument("--metro-port", type=int, required=True)
    parser.add_argument("--session", default="popup-list-secondary")
    parser.add_argument("--pointer-events", action="store_true")
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--families", nargs="+", choices=FAMILIES, default=FAMILIES)
    args = parser.parse_args()
    if not args.serial.startswith("emulator-"):
        parser.error("Use the emulator reserved for this run.")
    args.evidence.mkdir()
    adb = ["adb", "-s", args.serial]
    with tempfile.TemporaryDirectory(prefix="rnbase-popup-secondary-") as tmp:
        work = Path(tmp)
        observer = "/data/local/tmp/" + work.name + ".jar"
        run(*adb, "push", build_observer(work), observer)
        try:
            for family in args.families:
                replay(args, family, adb, observer)
        finally:
            run(*adb, "shell", "rm", "-f", observer)
