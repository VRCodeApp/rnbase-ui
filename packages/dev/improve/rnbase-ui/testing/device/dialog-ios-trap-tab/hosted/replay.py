"""Build a disposable packed Fabric host and drive its XCTest with simulator HID."""

import argparse
import asyncio
from hashlib import sha256
import json
import logging
import os
from pathlib import Path
import plistlib
import shutil
import subprocess
import sys
import time

HERE = Path(__file__).resolve().parent
HOST_ID = "dev.improve.rnbase.dialog-focus-xctest"
SESSION = "rnbase-dialog-focus-xctest"


def output(*command):
    return subprocess.check_output(command, text=True).strip()


def run(*command, **kwargs):
    subprocess.run(command, check=True, **kwargs)


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def build(args):
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(HERE.parents[2] / "native-conformance/ios-avatar-cache"))
    from run_fabric import mapped_sources, verify_archive

    consumer = args.consumer.resolve()
    archives = {name: next(args.archives.glob(f"rnbase-ui-{name}-*.tgz")) for name in ("react", "utils")}
    staged = consumer / "node_modules/@rnbase-ui"
    for name, archive in archives.items():
        verify_archive(archive, staged / name)
    fixture = HERE / "App.jsx.template"
    shutil.copyfile(fixture, consumer / "App.jsx")
    (consumer / "index.js").write_text(
        "import { AppRegistry } from 'react-native';\n"
        "import App from './App';\n"
        "AppRegistry.registerComponent('DialogFocus', () => App);\n"
    )
    app = args.out / "DialogFocusHost.app"
    bundle = app / "PlugIns/DialogFocusTests.xctest"
    bundle.mkdir(parents=True, exist_ok=True)
    javascript = args.out / "main.jsbundle"
    source_map = args.out / "main.jsbundle.map"
    modules = consumer / "node_modules"
    run("node", str(modules / "react-native/cli.js"), "bundle", "--platform", "ios",
        "--entry-file", "index.js", "--dev", "false", "--minify", "false", "--max-workers", "2",
        "--bundle-output", str(javascript), "--sourcemap-output", str(source_map), cwd=consumer)
    mapped = {name: {} for name in archives}
    for source, contents in mapped_sources(json.loads(source_map.read_bytes())):
        for name in archives:
            prefix = f"{staged / name}/"
            if not source.startswith(prefix):
                continue
            relative = source.removeprefix(prefix)
            if not relative.startswith("dist/native/") or contents.encode() != (staged / name / relative).read_bytes():
                raise AssertionError(f"Unexpected source map module: {source}")
            mapped[name][relative] = digest(Path(source))
    required = {f"dist/native/@exports/{part}/index.js" for part in ("dialog", "button", "input", "host")}
    if missing := required - mapped["react"].keys():
        raise AssertionError(f"Missing native public entry points: {sorted(missing)}")
    if not mapped["utils"]:
        raise AssertionError("No archived native utils in the source map")
    hermes = bundle / "main.hbc"
    run(str(modules / "hermes-compiler/hermesc/osx-bin/hermesc"), "-emit-binary", "-out", str(hermes), str(javascript))

    with (bundle / "Info.plist").open("wb") as stream:
        plistlib.dump({"CFBundleExecutable": "DialogFocusTests", "CFBundleIdentifier": HOST_ID + ".tests",
                       "CFBundlePackageType": "BNDL"}, stream)
    with (app / "Info.plist").open("wb") as stream:
        plistlib.dump({"CFBundleExecutable": "DialogFocusHost", "CFBundleIdentifier": HOST_ID,
                       "CFBundleName": "Dialog Focus XCTest", "CFBundlePackageType": "APPL",
                       "CFBundleVersion": "1", "CFBundleShortVersionString": "1.0",
                       "CFBundleSupportedPlatforms": ["iPhoneSimulator"], "MinimumOSVersion": "17.0",
                       "UILaunchScreen": {}, "UIApplicationSceneManifest": {"UISceneConfigurations": {
                           "UIWindowSceneSessionRoleApplication": [{"UISceneConfigurationName": "XCTest",
                               "UISceneDelegateClassName": "DialogFocusSceneDelegate"}],
                       }}}, stream)
    developer = Path(output("xcode-select", "-p")) / "Platforms/iPhoneSimulator.platform/Developer"
    public_frameworks = developer / "Library/Frameworks"
    private_frameworks = developer / "Library/PrivateFrameworks"
    framework_hashes = {}
    for name in ("React", "ReactNativeDependencies", "hermesvm"):
        runtime = args.runtime_frameworks / f"{name}.framework"
        shutil.copytree(runtime, app / "Frameworks" / runtime.name, dirs_exist_ok=True)
        framework_hashes[name] = digest(runtime / name)
    compile_base = ["xcrun", "--sdk", "iphonesimulator"]
    target = ["-arch", "arm64", "-mios-simulator-version-min=17.0", "-fobjc-arc",
              "-F", str(public_frameworks), "-F", str(private_frameworks),
              "-framework", "UIKit", "-framework", "XCTest", "-framework", "CoreGraphics",
              "-rpath", str(public_frameworks), "-rpath", str(private_frameworks)]
    run(*compile_base, "clang++", *target, "-std=c++20", "-fmodules", "-Wno-nullability-completeness", "-bundle",
        "-framework", "React", "-framework", "ReactNativeDependencies", "-framework", "hermesvm",
        "-F", str(args.compiler_frameworks), "-F", str(args.runtime_frameworks),
        "-I", str(args.react_headers), "-I", str(args.dependencies_headers), "-rpath", "@loader_path/../../Frameworks",
        str(HERE / "DialogFocusTests.mm"), "-o", str(bundle / "DialogFocusTests"))
    run(*compile_base, "clang", *target, "-rpath", "@executable_path/Frameworks",
        str(HERE / "DialogFocusHost.m"), "-o", str(app / "DialogFocusHost"))
    run("codesign", "--force", "--deep", "--sign", "-", str(app))
    receipt = {
        "sourceCommit": output("git", "rev-parse", "HEAD"),
        "reactNative": json.loads((modules / "react-native/package.json").read_bytes())["version"],
        "fixtureSha256": digest(fixture), "bundleSha256": digest(javascript),
        "hermesSha256": digest(hermes), "sourceMapSha256": digest(source_map), "runtimeFrameworks": framework_hashes,
        "xctestSha256": digest(bundle / "DialogFocusTests"),
        "packages": {name: {"archiveSha256": digest(archive), "mappedCount": len(mapped[name]),
                           "mappedSha256": sha256(json.dumps(mapped[name], sort_keys=True).encode()).hexdigest()}
                     for name, archive in archives.items()},
    }
    for name in archives:
        (args.out / f"{name}-sources.json").write_text(json.dumps(mapped[name], indent=2, sort_keys=True) + "\n")
    (args.out / "identity.json").write_text(json.dumps(receipt, indent=2, sort_keys=True) + "\n")


async def drive(args, mode, child_env, log):
    from idb.common.hid import key_press_shifted_to_events
    from idb.common.types import DomainSocketAddress
    from idb.grpc.client import Client

    exchange = args.out / f"{args.label}-{mode}-exchange"
    exchange.mkdir()
    env = {**child_env, "SIMCTL_CHILD_RNBASE_DIALOG_MODE": mode, "SIMCTL_CHILD_RNBASE_DIALOG_EXCHANGE": str(exchange)}
    with log.open("w") as stream:
        process = subprocess.Popen(["xcrun", "simctl", "launch", "--console", "--terminate-running-process",
                                    args.udid, HOST_ID], env=env, stdout=stream, stderr=subprocess.STDOUT)
        try:
            step = 0
            start = time.monotonic()
            async with Client.build(DomainSocketAddress(str(args.socket)), logging.getLogger(__name__)) as client:
                device = await client.describe()
                if device.udid.lower() != args.udid.lower():
                    raise ValueError(f"HID companion is attached to {device.udid}")
                while process.poll() is None:
                    if time.monotonic() - start > 60:
                        raise TimeoutError(f"Hosted XCTest timed out after step {step}")
                    await asyncio.sleep(0.04)
                    key_path = exchange / "key.json"
                    if not key_path.exists():
                        continue
                    key = json.loads(key_path.read_text())
                    if key["step"] == step:
                        continue
                    step += 1
                    if key["step"] != step:
                        raise RuntimeError(f"Expected HID step {step}, got {key}")
                    if key["usage"] == -1:
                        pass  # Let the focus system settle after a native focus request.
                    elif key["usage"] == 0:
                        await client.tap(key["x"], key["y"], duration=0.08)
                    elif key["shift"]:
                        await client.send_events(key_press_shifted_to_events(key["usage"]))
                    else:
                        await client.key(key["usage"])
                    await asyncio.sleep(0.35)
                    (exchange / "ack").write_text(str(step))
        finally:
            if process.poll() is None:
                subprocess.run(["xcrun", "simctl", "terminate", args.udid, HOST_ID], check=False)
                process.wait(timeout=10)
    return process.returncode


def replay(args):
    device = ["agent-device", "--platform", "ios", "--udid", args.udid, "--session", SESSION]
    child_env = {**os.environ, "AGENT_DEVICE_STATE_DIR": str(args.out / "agent-device")}
    run(*device, "install", str(args.out / "DialogFocusHost.app"), env=child_env)
    try:
        for mode in args.modes:
            log = args.out / f"{args.label}-{mode}.log"
            status = asyncio.run(drive(args, mode, child_env, log))
            lines = log.read_text().splitlines()
            samples = [json.loads(line.removeprefix("DIALOG_SAMPLE ")) for line in lines if line.startswith("DIALOG_SAMPLE ")]
            (args.out / f"{args.label}-{mode}.json").write_text(json.dumps(samples, indent=2) + "\n")
            if status or "DIALOG_XCTEST_RESULT PASS" not in lines:
                raise RuntimeError(f"Hosted XCTest did not pass: {log}")
    finally:
        run(*device, "uninstall", HOST_ID, env=child_env)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    actions = parser.add_subparsers(dest="action", required=True)
    compiler = actions.add_parser("build")
    for name in ("out", "consumer", "archives", "react-headers", "dependencies-headers", "compiler-frameworks", "runtime-frameworks"):
        compiler.add_argument(f"--{name}", type=Path, required=True)
    tester = actions.add_parser("run")
    tester.add_argument("--out", type=Path, required=True)
    tester.add_argument("--socket", type=Path, required=True)
    tester.add_argument("--udid", required=True)
    tester.add_argument("--label", required=True)
    tester.add_argument("modes", nargs="+", choices=("baseline", "wrapper", "stock-target"))
    args = parser.parse_args()
    args.out = args.out.resolve()
    if args.action == "build":
        build(args)
    else:
        replay(args)


if __name__ == "__main__":
    main()
