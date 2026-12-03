"""Run from the staged React Native app with an isolated Stim Metro already running."""

import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import subprocess
import tarfile
import time


APP = "com.helloworld"
CHROME = "com.android.chrome"
CASES = ("touch", "keyboard", "no-href", "fragment")


def run(*command):
    return subprocess.check_output(command, text=True, timeout=75).strip()


def write(path, data):
    path.write_text(json.dumps(data, indent=2) + "\n")


def ndjson(path):
    if path.exists():
        return [json.loads(line) for line in path.read_text().splitlines()]
    return []


def prove_modules():
    paths = {}
    modules = ndjson(Path("resolution.ndjson"))
    for package in ("react", "utils"):
        archive = Path(f"rnbase-ui-{package}-0.1.0.tgz")
        prefix = f"node_modules/@rnbase-ui/{package}/"
        with tarfile.open(archive) as contents:
            for module in modules:
                path = module["path"]
                if path.startswith(prefix):
                    member = path.removeprefix(prefix)
                    assert sha256(contents.extractfile(f"package/{member}").read()).hexdigest() == module["sha256"], path
                    assert sha256(Path(path).read_bytes()).hexdigest() == module["sha256"], path
                    paths[path] = module["sha256"]
    assert any(path.endswith("combobox/item/ComboboxItem.native.js") for path in paths)
    assert any(path.endswith("rn-host.native.js") for path in paths)
    assert any("@rnbase-ui/utils/" in path for path in paths)
    return paths


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--metro", type=Path, required=True)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--retained-apk", type=Path, required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    args = parser.parse_args()
    if not args.serial.startswith("emulator-"):
        parser.error("Use an exclusive retained Android emulator")
    args.evidence.mkdir()
    metro = json.loads(args.metro.read_text())
    port = str(metro["port"])
    source = Path("source-commit.txt").read_text().strip()
    nonce = f"android-{source[:8]}-{int(time.time())}"
    archives = {
        name: sha256(Path(f"rnbase-ui-{name}-0.1.0.tgz").read_bytes()).hexdigest()
        for name in ("react", "utils")
    }
    origin = f"http://127.0.0.1:{port}/combobox-item-url"
    write(Path("connection.json"), {
        "origin": origin, "run": nonce, "source": source, "reactArchive": archives["react"],
    })
    os.environ["AGENT_DEVICE_STATE_DIR"] = metro["agentDevice"]["stateDir"]
    started = float(run("adb", "-s", args.serial, "shell", "date", "+%s.%N"))

    def adb(*command):
        return run("adb", "-s", args.serial, *command)

    def agent_receipt(*command):
        response = subprocess.run((
            "agent-device", *command, "--platform", "android", "--serial", args.serial,
            "--session", "combobox-item-url", "--json",
        ), capture_output=True, text=True, timeout=75)
        return json.loads(response.stdout)

    def agent(*command):
        receipt = agent_receipt(*command)
        assert receipt["success"], receipt
        return receipt["data"]

    def foreground():
        activity = adb("shell", "dumpsys", "activity", "activities")
        return re.search(r"topResumedActivity=.*? u\d+ ([^ ]+)", activity)[1]

    def snapshot(label):
        data = agent("snapshot", "--force-full", "--timeout", "18000")
        write(args.evidence / f"{label}.json", data)
        return data["nodes"]

    def check_app(label, name, is_open, highlight="none", focused=False):
        expected_state = (
            f"{name} | open | value none | input empty | highlight {highlight}" if is_open
            else f"{name} | closed | value one | input one | highlight none"
        )
        agent("wait", "text", expected_state)
        if is_open:
            agent("wait", "id=option-one")
        nodes = {
            node.get("identifier"): node for node in snapshot(label) if node.get("bundleId") == APP
        }
        expected_input = "" if is_open else "one"
        assert (nodes["editor"].get("value") or "") == expected_input, nodes["editor"]
        assert ("choices" in nodes) == is_open, nodes
        if is_open:
            assert nodes["option-one"].get("selected") is False, nodes["option-one"]
        assert nodes["observed-state"]["label"] == expected_state
        if focused:
            assert nodes["editor"].get("focused") is True, nodes["editor"]
        assert foreground().startswith(APP + "/")

    def destination(name):
        return f"{origin}/{nonce}/{name}?probe=one%2Ftwo&source={name}"

    def check_browser(name):
        title = f"Combobox URL arrived {name} {nonce}"
        for attempt in range(10):
            nodes = snapshot(f"{name}-chrome-{attempt}")
            chrome = {node.get("identifier"): node for node in nodes if node.get("bundleId") == CHROME}
            if any(node.get("label") == title for node in nodes if node.get("bundleId") == CHROME):
                assert chrome[f"{CHROME}:id/url_bar"]["value"] == destination(name).removeprefix("http://")
                assert foreground().startswith(CHROME + "/")
                return
            dismiss = f"{CHROME}:id/signin_fre_dismiss_button"
            decline = f"{CHROME}:id/negative_button"
            if chrome.get(dismiss, {}).get("label") == "Use without an account":
                agent("press", f"id={dismiss}", "--settle")
            elif chrome.get(decline, {}).get("label") == "No thanks":
                agent("press", f"id={decline}", "--settle")
            else:
                time.sleep(1)
        raise AssertionError(f"Android Chrome did not display {destination(name)}")

    def installed_apk():
        path = adb("shell", "pm", "path", APP).removeprefix("package:")
        return adb("shell", "sha256sum", path).split()[0]

    original_reverse = adb("reverse", "--list")
    before = installed_apk()
    retained = sha256(args.retained_apk.read_bytes()).hexdigest()
    assert retained == before, (retained, before)
    uid = re.search(r" uid:(\d+)", adb("shell", "cmd", "package", "list", "packages", "-U", APP))[1]
    actions = {}
    adb("reverse", "--no-rebind", f"tcp:{port}", f"tcp:{port}")
    try:
        agent("open", APP, "--foreground", "--no-test-ime", "--metro-host", "10.0.2.2",
              "--metro-port", port, "--timeout", "60000")
        agent("wait", "id=case-touch", "16000")
        for name in CASES:
            agent("press", f"id=case-{name}", "--settle")
            key_trial = name == "keyboard"
            if key_trial:
                agent("wait", "text", "keyboard | open | value none | input empty | highlight none")
                agent("press", "id=editor", "--settle")
                ime = agent("keyboard", "status")
                assert ime["visible"] and ime["focusedPackage"] == APP, ime
                write(args.evidence / "keyboard-ime.json", ime)
                adb("shell", "input", "keyboard", "keyevent", "KEYCODE_DPAD_DOWN")
            check_app(f"{name}-before", name, True, "one" if key_trial else "none", key_trial)
            actions[name] = float(adb("shell", "date", "+%s.%N"))
            if key_trial:
                adb("shell", "input", "keyboard", "keyevent", "KEYCODE_ENTER")
            else:
                agent("press", "id=option-one")
            if name in ("touch", "keyboard"):
                check_browser(name)
                agent("back", "--settle")
                check_app(f"{name}-after", name, True, "one" if key_trial else "none")
            else:
                agent("wait", "absent", "id=choices")
                check_app(f"{name}-after", name, False)
    finally:
        try:
            close = agent_receipt("close")
            write(args.evidence / "close.json", close)
            if close.get("error", {}).get("details", {}).get("reason") == "android-app-close-timeout":
                assert not foreground().startswith(APP + "/"), close
                write(args.evidence / "close-retry.json", agent("close"))
            else:
                assert close["success"], close
        finally:
            adb("reverse", "--remove", f"tcp:{port}")
    assert adb("reverse", "--list") == original_reverse
    after = installed_apk()
    assert after == before

    logs = adb("logcat", "-d", "-v", "epoch", "ReactNativeJS:I", "ActivityTaskManager:I", "*:S")
    tagged = "COMBOBOX_ITEM_URL "
    callbacks = [
        {"time": float(line.split()[0]), **json.loads(line.split(tagged, 1)[1])}
        for line in logs.splitlines() if tagged in line and nonce in line
    ]
    intents = [
        line.strip() for line in logs.splitlines()
        if "START u0 {act=android.intent.action.VIEW" in line
        and f"from uid {uid} " in line and float(line.split()[0]) >= started
    ]
    requests = [request for request in ndjson(Path("destination.ndjson")) if request["run"] == nonce]
    write(args.evidence / "trace.json", {"actions": actions, "callbacks": callbacks, "intents": intents, "requests": requests})
    assert [request["url"] for request in requests] == [destination(name) for name in CASES[:2]], requests
    for index, name in enumerate(CASES):
        current = [event for event in callbacks if event["name"] == name]
        assert current[0]["event"] == "ready" and current[0]["fabric"], current
        assert current[0]["source"] == source and current[0]["reactArchive"] == archives["react"], current
        events = [event["event"] for event in current]
        clicks = [event for event in current if event["event"] == "item-click"]
        assert len(clicks) == events.count("anchor-press") == 1, current
        click = clicks[0]
        assert click["sameEventAsAnchor"] and click["itemIsCurrentTarget"], click
        next_action = actions[CASES[index + 1]] if index < len(CASES) - 1 else float("inf")
        launches = [line for line in intents if actions[name] <= float(line.split()[0]) < next_action]
        changes = [event for event in current if event["event"] in ("value-change", "input-change", "open-change")]
        if index < 2:
            assert len(launches) == 1 and f"cmp={CHROME}/" in launches[0], launches
            state = [event for event in current if event["event"] == "app-state" and event["time"] >= actions[name]]
            assert [event["appState"] for event in state] == ["background", "active"], state
            assert all(event["open"] and event["value"] is None and event["input"] == "" for event in [click, *state])
            assert click["time"] <= float(launches[0].split()[0]) <= state[0]["time"]
            assert not changes, changes
        else:
            assert not launches, launches
            assert [event["event"] for event in changes] == ["value-change", "input-change", "open-change"], changes
            assert all(event["reason"] == "item-press" for event in changes), changes
        if name == "keyboard":
            assert [event["key"] for event in current if event["event"] == "editor-key"] == ["ArrowDown", "Enter"]
            assert events.count("editor-submit") == 1, current

    write(args.evidence / "identity.json", {
        "source": source, "archives": archives, "metroModules": prove_modules(),
        "retainedAPK": retained, "installedAPKBefore": before, "installedAPKAfter": after,
        "androidFingerprint": adb("shell", "getprop", "ro.build.fingerprint"),
        "avd": adb("emu", "avd", "name").splitlines()[0], "serial": args.serial,
    })
    print(f"Verified {', '.join(CASES)} on {args.serial}")


if __name__ == "__main__":
    main()
