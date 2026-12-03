"""Stage packed Drawer packages and capture stock Android Text selection with a retained APK."""

import argparse
from contextlib import contextmanager
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import struct
import subprocess
import sys
import tarfile
import tempfile
import time
from urllib.parse import parse_qs, urlsplit
from urllib.request import urlopen

from PIL import Image

from verify import (
    APK, APP, AVD, CROP, DENSITY, FIXTURE, HANDLE_END, HANDLE_START, HERE, HOLD,
    PAN_END, PAN_START, PIN, RUNTIME, SCREEN, SOURCE, digest, image_measurement,
    is_sha, is_word, ndjson, read_json, right_handle_owned, verify,
)


def run(*argv, cwd=None, env=None, input_bytes=None, timeout=60, check=True):
    return subprocess.run(argv, cwd=cwd, env=env, input=input_bytes, timeout=timeout,
                          capture_output=True, check=check).stdout


def write_json(path, obj):
    path.write_text(json.dumps(obj, indent=2) + "\n")


def pack_receipt(app, name, extract=False):
    archive = app / f"{name}.tgz"
    target = app / "node_modules/@rnbase-ui" / name
    seen = set()
    runtime = {}
    with tarfile.open(archive) as package:
        for entry in package:
            parts = PurePosixPath(entry.name).parts
            if not parts or parts[0] != "package" or ".." in parts:
                raise ValueError(f"Unexpected archive path: {entry.name}")
            if entry.isdir():
                continue
            if not entry.isfile() or len(parts) < 2 or parts in seen:
                raise ValueError(f"Unsupported archive entry: {entry.name}")
            seen.add(parts)
            path = target.joinpath(*parts[1:])
            if not path.resolve().is_relative_to(target.resolve()):
                raise ValueError(f"Staged path escapes package: {entry.name}")
            expected = package.extractfile(entry).read()
            if extract:
                path.parent.mkdir(parents=True, exist_ok=True)
                with path.open("xb") as output:
                    output.write(expected)
            if path.read_bytes() != expected:
                raise ValueError(f"Archive bytes differ: {entry.name}")
            relative = path.relative_to(target).as_posix()
            if relative in RUNTIME:
                runtime[relative] = digest(path)
    if sum(path.is_file() for path in target.rglob("*")) != len(seen):
        raise ValueError(f"Staged file count differs from {archive.name}")
    return {"archive_sha256": digest(archive), "verified_regular_files": len(seen), "runtime": runtime}


def stage(seed, packs, app, source, fixture=FIXTURE):
    if not is_sha(source, 40):
        raise ValueError("--source must be the full commit used to build the two archives")
    if not (seed / "node_modules/react-native/package.json").is_file():
        raise ValueError("The seed needs installed React Native dependencies")
    if read_json(seed / "node_modules/react-native/package.json")["version"] != "0.88.1":
        raise ValueError("The installed APK requires React Native 0.88.1 dependencies")
    app.mkdir()
    for name in ("package.json", "app.json", "index.js", "babel.config.js"):
        shutil.copyfile(seed / name, app / name)
    shutil.copyfile(HERE / "metro.config.cjs.template", app / "metro.config.js")
    shutil.copyfile(fixture, app / "App.tsx")
    copy = "-cR" if sys.platform == "darwin" else "-R"
    run("cp", copy, str(seed / "node_modules"), str(app / "node_modules"), timeout=240)
    packages = {}
    for name in ("react", "utils"):
        target = app / "node_modules/@rnbase-ui" / name
        if target.is_symlink() or target.is_file():
            target.unlink()
        elif target.is_dir():
            shutil.rmtree(target)
        shutil.copyfile(packs / f"{name}.tgz", app / f"{name}.tgz")
        packages[name] = pack_receipt(app, name, extract=True)
    identity = {"sourceCommit": source, "upstreamCommit": PIN, "fixtureSha256": digest(app / "App.tsx"),
                "packages": packages}
    write_json(app / "packed-identity.json", identity)
    print(json.dumps(identity, indent=2))


def milliseconds():
    return time.time_ns() / 1_000_000


def varint(value):
    result = bytearray()
    while value >= 128:
        result.append((value & 127) | 128)
        value >>= 7
    return bytes(result) + bytes([value])


def field(number, value):
    return varint(number << 3) + varint(value)


def nested(number, payload):
    return varint((number << 3) | 2) + varint(len(payload)) + payload


def grpc_frame(payload):
    return struct.pack(">BI", 0, len(payload)) + payload


def touch_frame(point, pressure):
    # The Android Emulator protocol maps this TouchEvent to the guest finger.
    sample = field(1, point[0]) + field(2, point[1]) + field(3, 702) + field(4, pressure)
    return grpc_frame(nested(2, nested(1, sample)))


class EmulatorController:
    def __init__(self, serial):
        directory = Path.home() / "Library/Caches/TemporaryItems/avd/running"
        matches = []
        for path in directory.glob("pid_*.ini"):
            values = dict(line.split("=", 1) for line in path.read_text().splitlines() if "=" in line)
            if values.get("avd.name") == AVD and values.get("port.serial") == serial.removeprefix("emulator-"):
                matches.append(values)
        if len(matches) != 1:
            raise ValueError(f"Expected one authenticated emulator descriptor for {serial}")
        self.endpoint = ("http://127.0.0.1:" + str(int(matches[0]["grpc.port"]))
                         + "/android.emulation.control.EmulatorController/")
        self.token = matches[0]["grpc.token"]

    @contextmanager
    def request(self, method):
        # Keep authorization out of process arguments, transcripts and receipts.
        with tempfile.NamedTemporaryFile(mode="w") as config, tempfile.NamedTemporaryFile() as headers:
            config.write("header = " + json.dumps("authorization: Bearer " + self.token) + "\n")
            config.flush()
            command = ["curl", "--silent", "--show-error", "--http2-prior-knowledge", "--max-time", "30",
                       "--config", config.name, "-H", "content-type: application/grpc", "-H", "te: trailers",
                       "-D", headers.name, "-T", "-", "-X", "POST", self.endpoint + method]
            yield command
            if b"grpc-status: 0" not in headers.read().lower():
                raise RuntimeError(f"EmulatorController {method} failed")

    def clipboard(self, payload=None):
        method = "getClipboard" if payload is None else "setClipboard"
        with self.request(method) as command:
            body = run(*command, input_bytes=grpc_frame(payload or b""))
        if len(body) < 5 or body[0] != 0 or int.from_bytes(body[1:5], "big") != len(body) - 5:
            raise ValueError(f"Unexpected {method} gRPC reply")
        return body[5:]

    @contextmanager
    def finger(self, start):
        end = start
        with self.request("streamInputEvent") as command:
            with subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL) as call:
                def move(point):
                    nonlocal end
                    end = point
                    call.stdin.write(touch_frame(point, 350))
                    call.stdin.flush()

                try:
                    move(start)
                    yield move
                finally:
                    try:
                        call.stdin.write(touch_frame(end, 0))
                        call.stdin.close()
                        if call.wait(timeout=12) != 0:
                            raise RuntimeError("EmulatorController input stream did not release cleanly")
                    finally:
                        if call.poll() is None:
                            call.kill()


def dispatch_excerpt(raw):
    _, state = raw.split("TouchStatesByDisplay:", 1)
    state = state.split("CursorStatesByDisplay:", 1)[0]
    owner = re.search(r"name='([^']+)', targetFlags=FOREGROUND[^\n]*Pointer\(id=\d+, FINGER\)", state)
    if not owner:
        raise ValueError("Android input dispatcher did not identify the foreground finger")
    prefix = f"name={owner[1]},"
    window = next((line for line in raw.splitlines() if prefix in line and "touchableRegion=" in line), None)
    if window is None:
        raise ValueError("Android input dispatcher did not list the foreground window's touchable region")
    excerpt = window + "\n  TouchStatesByDisplay:" + state.rstrip() + "\n"
    if not right_handle_owned(excerpt, HANDLE_START):
        raise ValueError("Android selection handle did not own the finger at its measured start")
    return excerpt


def capture(app, metro, out, serial):
    if not re.fullmatch(r"emulator-\d+", serial):
        raise ValueError("Select the handed-off warm Android emulator serial")
    dev = read_json(metro)
    metro_path = parse_qs(urlsplit(dev["links"]["desktop"]).query)["path"][0]
    if Path(metro_path).resolve() != app:
        raise ValueError("Stim Metro belongs to a different workspace")
    identity = read_json(app / "packed-identity.json")
    if digest(app / "App.tsx") != identity["fixtureSha256"] or digest(FIXTURE) != identity["fixtureSha256"]:
        raise ValueError("Staged fixture changed")
    for name in ("react", "utils"):
        if pack_receipt(app, name) != identity["packages"][name]:
            raise ValueError(f"Staged {name} identity changed")

    out.mkdir()
    url = f"http://127.0.0.1:{int(dev['port'])}/index.bundle?platform=android&dev=true&minify=false"
    with urlopen(url, timeout=120) as response:
        (out / "android.bundle").write_bytes(response.read())
    shutil.copyfile(app / "resolution.ndjson", out / "resolution.ndjson")
    for record in ndjson(out / "resolution.ndjson"):
        package_path = (app / record["path"]).resolve()
        if not package_path.is_relative_to(app / "node_modules/@rnbase-ui") or digest(package_path) != record["sha256"]:
            raise ValueError("Metro resolution points outside the verified packed packages")

    def adb(*args, input_bytes=None, check=True):
        return run("adb", "-s", serial, *args, input_bytes=input_bytes, check=check, timeout=15)

    def apk_sha():
        paths = adb("shell", "pm", "path", APP).decode().splitlines()
        path = next(line.removeprefix("package:") for line in paths if line.endswith("/base.apk"))
        return adb("shell", "sha256sum", path).decode().split()[0]

    def setting(key):
        return adb("shell", "settings", "get", "secure", key).decode().strip()

    def routes():
        return {fields[1]: fields[2] for line in adb("reverse", "--list").decode().splitlines()
                if len(fields := line.split()) == 3}

    def read_pref(path):
        result = subprocess.run(["adb", "-s", serial, "exec-out", "run-as", APP, "cat", path],
                                capture_output=True, timeout=12)
        if result.returncode == 0:
            return result.stdout
        if b"No such file" not in result.stderr:
            raise RuntimeError(f"Cannot read fixture preference {path}")
        return None

    avd = adb("emu", "avd", "name").decode().splitlines()[0]
    api = int(adb("shell", "getprop", "ro.build.version.sdk"))
    size = tuple(map(int, re.findall(r"(\d+)x(\d+)", adb("shell", "wm", "size").decode())[-1]))
    density = int(re.findall(r"density: (\d+)", adb("shell", "wm", "density").decode())[-1])
    original_apk = apk_sha()
    if (avd, api, size, density, original_apk) != (AVD, 36, SCREEN, DENSITY, APK):
        raise ValueError("Expected the known retained API 36 Fabric APK, AVD and display")
    if adb("shell", "pidof", APP, check=False).strip():
        raise ValueError("The retained app must be stopped before capturing on the warm emulator")

    settings = {key: setting(key) for key in (
        "default_input_method", "enabled_accessibility_services", "accessibility_enabled",
        "show_ime_with_hard_keyboard", "autofill_service",
    )}
    prefs = {f"shared_prefs/{name}": read_pref(f"shared_prefs/{name}")
             for name in ("ReactNativeDevPrefs.xml", f"{APP}_preferences.xml")}
    reverse = routes()
    grpc = EmulatorController(serial)
    clipboard = grpc.clipboard()
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": dev["agentDevice"]["stateDir"]}
    session = f"drawer-selection-{os.getpid()}"
    actions, copies = {}, {}

    def agent(*args):
        result = run("agent-device", *args, "--serial", serial, "--platform", "android",
                     "--session", session, "--json", env=env, timeout=75)
        payload = json.loads(result)
        if not payload.get("success"):
            raise RuntimeError(f"agent-device {args[0]} failed")
        return payload

    def screenshot(stem):
        path = out / f"{stem}.png"
        agent("screenshot", str(path))
        with Image.open(path) as image:
            if image.size != SCREEN:
                raise ValueError(f"Screenshot dimensions changed: {image.size}")
            crop = image.convert("RGB").crop(CROP)
        crop.save(path)

    def select(stem):
        agent("longpress", "340", "1556", "700")
        for _ in range(8):
            screenshot(stem + "-before")
            measurement = image_measurement(out / f"{stem}-before.png")
            if is_word(measurement) and measurement[3] == (0, 133, 119):
                return
            time.sleep(0.2)
        raise RuntimeError(f"Stock Text word highlight and right handle did not appear: {stem}")

    def copy(stem):
        agent("wait", "label=Copy visible=true hittable=true", "8000")
        toolbar_nodes = [node for node in agent("snapshot")["data"]["nodes"]
                         if node.get("label") == "Copy"]
        button = next((node for node in toolbar_nodes if node.get("hittable") and node.get("visibleToUser")), None)
        if button is None:
            raise RuntimeError(f"Native Copy toolbar disappeared before the tap: {stem}")
        rect = button["rect"]
        # Clear before pressing Copy, so stale fixture clipboard text cannot satisfy the check.
        grpc.clipboard(b"")
        response = agent("press", str(rect["x"] + rect["width"] // 2), str(rect["y"] + rect["height"] // 2))
        for _ in range(10):
            clipdata = grpc.clipboard()
            if clipdata:
                break
            time.sleep(0.1)
        (out / f"{stem}.clipdata").write_bytes(clipdata)
        copies[stem] = {"toolbarNodes": toolbar_nodes, "response": response}

    def attempt(stem, handle):
        select(stem)
        start = HANDLE_START if handle else HOLD
        started = milliseconds()
        with grpc.finger(start) as move:
            time.sleep(0.25)
            if handle:
                raw = adb("shell", "dumpsys", "input").decode()
                (out / f"{stem}-input-dispatch-full.txt").write_text(raw)
                receipt = dispatch_excerpt(raw)
                (out / f"{stem}-input-dispatch.txt").write_text(receipt)
                for index in range(1, 9):
                    move(tuple(round(left + (right - left) * index / 8)
                               for left, right in zip(HANDLE_START, HANDLE_END, strict=True)))
                    time.sleep(0.15)
                time.sleep(0.35)
            screenshot(stem + "-during")
        actions[stem] = {"source": SOURCE, "pressuredAtMs": started, "releasedAtMs": milliseconds()}
        if handle:
            actions[stem].update(startPixels=HANDLE_START, endPixels=HANDLE_END)
        else:
            actions[stem]["coordinates"] = HOLD
        screenshot(stem + "-after")
        copy(stem)

    started = milliseconds()
    try:
        agent("open", APP, "--foreground", "--no-test-ime", "--metro-port", str(dev["port"]))
        agent("wait", "id=paragraph", "15000")
        write_json(out / "drawer-snapshot.json", agent("snapshot"))
        attempt("drawer-hold", handle=False)
        attempt("drawer-handle", handle=True)
        begin = milliseconds()
        delta = [end - start for start, end in zip(PAN_START, PAN_END, strict=True)]
        pan = agent("gesture", "pan", *map(str, (*PAN_START, *delta, 1300)))
        actions["positive-drag"] = {"beginMs": begin, "endMs": milliseconds(), "response": pan}
        write_json(out / "control-snapshot.json", agent("snapshot"))
        agent("press", "id=show-plain", "--settle")
        write_json(out / "plain-snapshot.json", agent("snapshot"))
        attempt("plain-hold", handle=False)
        attempt("plain-handle", handle=True)
        timeline = run("stim", "logs", "--source", "client", "--grep", "DRAWER_TEXT_SELECTION", "--json", cwd=app)
        with (out / "trace.ndjson").open("wb") as trace:
            for line in timeline.splitlines():
                if json.loads(line)["ts"] >= started:
                    trace.write(line + b"\n")
        write_json(out / "actions.json", actions)
        write_json(out / "copy-actions.json", copies)
    finally:
        errors = []

        def restore(name, callback):
            try:
                callback()
            except (ValueError, RuntimeError, OSError, subprocess.SubprocessError) as error:
                errors.append(name)
                print(f"Cleanup failed for {name}: {type(error).__name__}", file=sys.stderr)

        def restore_clipboard():
            grpc.clipboard(clipboard)
            if grpc.clipboard() != clipboard:
                raise RuntimeError("Clipboard differs after restoration")

        restore("retained app", lambda: adb("shell", "am", "force-stop", APP))
        restore("agent-device claim", lambda: agent("close"))
        restore("clipboard", restore_clipboard)

        def restore_setting(key, before):
            if setting(key) != before:
                if before == "null":
                    adb("shell", "settings", "delete", "secure", key)
                else:
                    adb("shell", "settings", "put", "secure", key, before)
            if setting(key) != before:
                raise RuntimeError("Setting differs after restoration")

        for key, before in settings.items():
            restore(key, lambda: restore_setting(key, before))

        def restore_pref(path, before):
            if read_pref(path) != before:
                if before is None:
                    adb("shell", "run-as", APP, "rm", "-f", path)
                else:
                    adb("shell", "-T", f"run-as {APP} sh -c 'cat > {path}'", input_bytes=before)
            if read_pref(path) != before:
                raise RuntimeError("App preference differs after restoration")

        for path, before in prefs.items():
            restore(path, lambda: restore_pref(path, before))

        def restore_reverse():
            current = routes()
            for port in current.keys() - reverse.keys():
                adb("reverse", "--remove", port)
            for port, target in reverse.items():
                if current.get(port) != target:
                    adb("reverse", port, target)
            if routes() != reverse:
                raise RuntimeError("Reverse routes differ after restoration")

        restore("reverse routes", restore_reverse)
        final_apk = apk_sha()
        write_json(out / "restoration.json", {"errors": errors, "apkUnchanged": final_apk == original_apk})
        if errors or final_apk != original_apk:
            raise RuntimeError("The device restoration checks failed")

    identity.update(serial=serial, avd=avd, api=api, displaySize=size, density=density, app=APP,
                    reactNative="0.88.1", renderer="Fabric", crop=CROP, apkBefore=original_apk, apkAfter=final_apk,
                    bundleSha256=digest(out / "android.bundle"))
    write_json(out / "identity.json", identity)
    report = verify(out)
    write_json(out / "verified.json", report)
    print(json.dumps(report, indent=2))
    return int(not all(report["checks"].values()))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    subparsers = parser.add_subparsers(required=True, dest="command")
    prepare = subparsers.add_parser("stage", help="Prepare an isolated consumer and verify pack bytes offline")
    prepare.add_argument("seed", type=Path)
    prepare.add_argument("packs", type=Path)
    prepare.add_argument("app", type=Path)
    prepare.add_argument("--source", required=True)
    record = subparsers.add_parser("capture", help="Capture on the exclusively assigned warm API 36 emulator")
    record.add_argument("app", type=Path)
    record.add_argument("metro", type=Path)
    record.add_argument("receipts", type=Path)
    record.add_argument("--serial", required=True)
    args = parser.parse_args()
    if args.command == "stage":
        stage(args.seed.resolve(), args.packs.resolve(), args.app.resolve(), args.source)
        return 0
    return capture(args.app.resolve(), args.metro.resolve(), args.receipts.resolve(), args.serial)


if __name__ == "__main__":
    sys.exit(main())
