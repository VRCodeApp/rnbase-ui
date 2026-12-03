"""Replay Gboard and Android window layout in a retained Fabric app."""

import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time
from urllib.parse import parse_qs, urlsplit
from urllib.request import urlopen

HERE = Path(__file__).resolve().parent
FIXTURE = HERE / "../../native-conformance/drawer-android-keyboard-fixture.tsx"
sys.path.insert(0, str(HERE.parent / "drawer-android-selection"))
from replay import digest, pack_receipt, read_json, run, stage, write_json
from verify import APK, APP, AVD, DENSITY, SCREEN

IME = "com.google.android.inputmethod.latin/com.android.inputmethod.latin.LatinIME"
PREFIX = "DRAWER_KEYBOARD "
SETTINGS = ("default_input_method", "enabled_input_methods", "enabled_accessibility_services",
            "accessibility_enabled", "show_ime_with_hard_keyboard", "stylus_handwriting_enabled",
            "autofill_service")
PREFS = ("shared_prefs/ReactNativeDevPrefs.xml", f"shared_prefs/{APP}_preferences.xml")


def layout_transition(sample):
    return {"ts": sample["ts"], "reason": sample["reason"], "focus": sample["focus"],
            "windowHeight": sample["window"]["height"], "viewportHeight": sample["viewport"]["height"],
            "keyboard": sample["keyboard"], "contentHeight": sample["contentHeight"],
            "offset": sample["offset"]}


def capture(app, metro_path, out, serial, undocked=False):
    metro = read_json(metro_path)
    metro_workspace = parse_qs(urlsplit(metro["links"]["desktop"]).query)["path"][0]
    if Path(metro_workspace).resolve() != app or not re.fullmatch(r"emulator-\d+", serial):
        raise ValueError("Use this workspace's Stim server and the handed-off emulator serial")
    identity = read_json(app / "packed-identity.json")
    if digest(app / "App.tsx") != digest(FIXTURE) or digest(FIXTURE) != identity["fixtureSha256"]:
        raise ValueError("The device fixture differs from the staged fixture")
    for name in ("react", "utils"):
        if pack_receipt(app, name) != identity["packages"][name]:
            raise ValueError(f"Staged {name} differs from its verified archive")
    bundle_url = f"http://127.0.0.1:{int(metro['port'])}/index.bundle?platform=android&dev=true&minify=false"
    out.mkdir()
    with urlopen(bundle_url, timeout=120) as response:
        (out / "android.bundle").write_bytes(response.read())
    log = app / "resolution.ndjson"
    paths = [json.loads(line) for line in log.read_text().splitlines()]
    for entry in paths:
        path = (app / entry["path"]).resolve()
        if not path.is_relative_to(app / "node_modules/@rnbase-ui") or digest(path) != entry["sha256"]:
            raise ValueError(f"Metro resolved bytes outside the verified package: {entry['path']}")
    core = [entry for entry in paths if entry["name"] == "@rnbase-ui/react/drawer" or entry["path"].endswith((
        "/DrawerVirtualKeyboardProvider.native.js",
        "/NativeDrawerKeyboardScrollView.native.js", "/useNativeDrawerKeyboardScroll.native.js",
    ))]
    if len(core) != 4:
        raise ValueError("Metro did not resolve every expected native Drawer keyboard module")

    def adb(*args, input_bytes=None, check=True):
        return run("adb", "-s", serial, *args, timeout=15, input_bytes=input_bytes, check=check)

    def get(*args):
        return adb(*args).decode().strip()

    def setting(key):
        return get("shell", "settings", "get", "secure", key)

    def routes():
        return dict(line.split()[1:] for line in get("reverse", "--list").splitlines())

    def apk_sha():
        paths = get("shell", "pm", "path", APP).splitlines()
        path = next(line.removeprefix("package:") for line in paths if line.endswith("/base.apk"))
        return get("shell", "sha256sum", path).split()[0]

    def pref(path):
        args = ["adb", "-s", serial, "exec-out", "run-as", APP, "cat", path]
        result = subprocess.run(args, capture_output=True, timeout=15)
        if result.returncode == 0:
            return result.stdout
        if b"No such file" not in result.stderr:
            raise RuntimeError(f"Cannot read app preference {path}")
        return None

    original_size = get("shell", "wm", "size")
    size = tuple(map(int, re.findall(r"(\d+)x(\d+)", original_size)[-1]))
    density = int(re.findall(r"density: (\d+)", get("shell", "wm", "density"))[-1])
    avd = get("emu", "avd", "name").splitlines()[0]
    api = int(get("shell", "getprop", "ro.build.version.sdk"))
    original_apk = apk_sha()
    if (avd, api, size, density, original_apk, setting("default_input_method")) != (
        AVD, 36, SCREEN, DENSITY, APK, IME,
    ) or adb("shell", "pidof", APP, check=False).strip():
        raise ValueError("Expected the stopped retained Fabric app, known display and real Gboard")

    original_settings = {key: setting(key) for key in SETTINGS}
    originals = {path: pref(path) for path in PREFS}
    original_routes = routes()
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
    session = f"drawer-keyboard-{os.getpid()}"

    def agent(*args):
        result = run("agent-device", *args, "--serial", serial, "--platform", "android",
                     "--session", session, "--json", env=env, timeout=60, check=False)
        reply = json.loads(result)
        if not reply.get("success"):
            raise RuntimeError(f"{args}: {reply['error']['message']}")
        return reply["data"]

    steps = {}
    cursor = int(time.time() * 1000)

    def timeline():
        raw = run("stim", "logs", "--source", "client", "--grep", PREFIX, "--json", cwd=app)
        lines = [json.loads(line) for line in raw.splitlines()]
        return [dict(json.loads(line["msg"].removeprefix(PREFIX)), ts=line["ts"])
                for line in lines if line["msg"].startswith(PREFIX) and line["ts"] > cursor]

    def press_id(target):
        result = agent("press", f"id={target}", "--settle")
        return {"target": target, "pointPx": [result["x"], result["y"]]}

    def press_key(label):
        nodes = agent("snapshot")["nodes"]
        key = next(node for node in nodes if node.get("bundleId") == IME.split("/")[0]
                   and node.get("label") == label and node.get("hittable"))
        result = agent("press", f"@{key['ref']}", "--settle")
        return {"key": label, "owner": key["bundleId"], "rectPx": key["rect"],
                "pointPx": [result["x"], result["y"]]}

    def ime_frame():
        dump = get("shell", "dumpsys", "window", "displays")
        match = re.search(r"type=ime frame=\[(\d+),(\d+)\]\[(\d+),(\d+)\][^\n]+visible=(true|false)", dump)
        if not match:
            raise ValueError("Android did not report an IME source")
        return {"framePx": list(map(int, match.groups()[:4])), "visible": match[5] == "true"}

    def step(name, mode, focus, visible, action=None, layout=None):
        nonlocal cursor
        dispatched = action() if action else None
        deadline = time.monotonic() + 10
        while time.monotonic() < deadline:
            records = timeline()
            settled = [row for row in records if row["kind"] == "sample" and row["reason"] == "settled"]
            if len(settled) >= 2:
                sample = settled[-1]
                stable = all(sample[key] == settled[-2][key] for key in
                             ("focus", "keyboard", "window", "viewport", "offset", "contentHeight"))
                frame = sample["keyboard"]
                occlusion = frame is not None and frame["height"] > 0
                if (stable and sample["mode"] == mode and sample["focus"] == focus
                    and bool(visible) == occlusion and (layout is None or layout(sample))):
                    native = ime_frame()
                    if visible is None:
                        if native["visible"] and native["framePx"][1] == native["framePx"][3] and frame:
                            break
                    elif (native["visible"] == visible and
                          (not visible or abs(native["framePx"][1] - frame["screenY"] * density / 160) < 2)):
                        break
            time.sleep(0.2)
        else:
            raise RuntimeError(f"No stable native sample for {name}")
        events = [row for row in records if row["kind"] != "sample"]
        transitions = [layout_transition(row) for row in records if row["kind"] == "sample" and row["reason"] in
                       ("viewport-layout", "dimensions", "keyboardDidShow", "content-size")]
        steps[name] = {"action": dispatched, "sample": sample, "ime": native,
                       "events": events, "transitions": transitions}
        cursor = records[-1]["ts"]
        print(name, flush=True)

    def resize(height):
        target = f"1080x{height}" if height else "reset"
        get("shell", "wm", "size", target)
        return {"windowManagerSize": target}

    def height_is(pixels):
        return lambda sample: abs(sample["window"]["height"] * density / 160 - pixels) < 2

    def docked_trials():
        step("direct-start", "direct", None, False)
        step("direct-first", "direct", "first", True, lambda: press_id("first"))
        step("direct-number", "direct", "number", True, lambda: press_key("Next"))
        step("direct-last", "direct", "last", True, lambda: press_key("Next"))
        step("direct-blur", "direct", None, False, lambda: press_key("Done"))
        step("scroll-start", "scroll", None, False, lambda: press_id("show-scroll"))
        step("scroll-first", "scroll", "first", True, lambda: press_id("first"))
        step("scroll-number", "scroll", "number", True, lambda: press_key("Next"))
        step("scroll-last", "scroll", "last", True, lambda: press_key("Next"))
        step("scroll-fit", "scroll", "last", True, lambda: press_id("fit"),
             lambda s: abs(s["viewport"]["height"] - s["keyboard"]["screenY"]) < 1)
        step("scroll-back", "scroll", "last", False, lambda: agent("back"))
        step("small-resize", "scroll", "last", False, lambda: resize(2269), height_is(2269))
        step("large-resize", "scroll", "last", False, lambda: resize(1612), height_is(1612))
        step("restored-size", "scroll", "last", False, lambda: resize(None), height_is(2400))
        step("stock-start", "stock", None, False, lambda: press_id("show-stock"))
        step("stock-first", "stock", "first", True, lambda: press_id("first"))
        step("stock-number", "stock", "number", True, lambda: press_key("Next"))
        step("stock-last", "stock", "last", True, lambda: press_key("Next"))

    try:
        # The retained emulator can offer stylus handwriting with a zero-height IME source.
        # Keep that state for the undocked trial and temporarily switch to the docked layout
        # for the keyboard and resize sequence.
        if not undocked:
            get("shell", "settings", "put", "secure", "stylus_handwriting_enabled", "0")
        agent("open", APP, "--foreground", "--no-test-ime", "--metro-port", str(metro["port"]))
        agent("wait", "id=first", "15000")
        if undocked:
            step("scroll-start", "scroll", None, False, lambda: press_id("show-scroll"))
            step("undocked", "scroll", "first", None, lambda: press_id("first"))
        else:
            docked_trials()
    finally:
        errors = []

        def restore(name, callback):
            try:
                callback()
            except (ValueError, RuntimeError, OSError, subprocess.SubprocessError):
                errors.append(name)

        restore("app", lambda: get("shell", "am", "force-stop", APP))
        restore("claim", lambda: agent("close"))

        def restore_size():
            if original_size != get("shell", "wm", "size"):
                override = re.search(r"Override size: (\d+x\d+)", original_size)
                get("shell", "wm", "size", override[1] if override else "reset")
            if original_size != get("shell", "wm", "size"):
                raise RuntimeError("Display size differs")

        def restore_setting(key, value):
            if setting(key) != value:
                args = ("delete", "secure", key) if value == "null" else ("put", "secure", key, value)
                get("shell", "settings", *args)
            if setting(key) != value:
                raise RuntimeError(f"Setting differs: {key}")

        def restore_pref(path, value):
            if pref(path) != value:
                if value is None:
                    adb("shell", "run-as", APP, "rm", "-f", path)
                else:
                    adb("shell", "-T", f"run-as {APP} sh -c 'cat > {path}'", input_bytes=value)
            if pref(path) != value:
                raise RuntimeError(f"Preference differs: {path}")

        def restore_routes():
            current = routes()
            for port in current.keys() - original_routes.keys():
                get("reverse", "--remove", port)
            for port, target in original_routes.items():
                if current.get(port) != target:
                    get("reverse", port, target)
            if routes() != original_routes:
                raise RuntimeError("Reverse routes differ")

        restore("display size", restore_size)
        for key, value in original_settings.items():
            restore(key, lambda: restore_setting(key, value))
        for path, value in originals.items():
            restore(path, lambda: restore_pref(path, value))
        restore("reverse routes", restore_routes)
        final_apk = apk_sha()
        app_stopped = not adb("shell", "pidof", APP, check=False).strip()
        write_json(out / "steps.json", steps)
        write_json(out / "restoration.json", {"errors": errors, "apkUnchanged": final_apk == original_apk,
                                               "appStopped": app_stopped})
        if errors or final_apk != original_apk or not app_stopped:
            raise RuntimeError(f"Device restoration failed: {errors}")

    launch = run("stim", "logs", "--source", "client", "--grep", 'Running "', "--json", cwd=app)
    messages = [json.loads(line)["msg"] for line in launch.splitlines()]
    fabric = [message for message in messages if '"fabric":true' in message]
    if not fabric:
        raise ValueError("No Fabric launch in Stim")
    identity.update(avd=avd, api=api, serial=serial, density=density, screenPx=size, ime=IME,
                    apkBefore=original_apk, apkAfter=final_apk, fabric=fabric[-1],
                    bundleSha256=digest(out / "android.bundle"), resolvedModules=len(paths),
                    resolutionSha256=digest(log), core=core)
    write_json(out / "identity.json", identity)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    prepare = commands.add_parser("stage")
    for arg in ("seed", "packs", "app"):
        prepare.add_argument(arg, type=Path)
    prepare.add_argument("--source", required=True)
    replay = commands.add_parser("capture")
    for arg in ("app", "metro", "out"):
        replay.add_argument(arg, type=Path)
    replay.add_argument("--serial", required=True)
    replay.add_argument("--undocked", action="store_true")
    args = parser.parse_args()
    if args.command == "stage":
        stage(args.seed, args.packs, args.app, args.source, FIXTURE)
    else:
        capture(args.app.resolve(), args.metro, args.out, args.serial, args.undocked)


if __name__ == "__main__":
    main()
