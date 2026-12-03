"""Build and run the packed Avatar through a simulator Fabric XCTest."""

import argparse
from collections import Counter
from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import plistlib
import shutil
import signal
import subprocess
import sys
import tarfile
from threading import Thread
import time

sys.dont_write_bytecode = True
from run import blue_png, fixture

HOST_ID = "com.rnbaseui.avatar-fabric-test-host"
SESSION = "rnbase-avatar-fabric-xctest"

AVATAR_MODULES = (
    "dist/native/@exports/avatar/index.js",
    "dist/native/avatar/index.js",
    "dist/native/avatar/index.parts.js",
    "dist/native/avatar/fallback/AvatarFallback.js",
    "dist/native/avatar/image/AvatarImage.native.js",
    "dist/native/avatar/root/AvatarRoot.native.js",
    "dist/native/avatar/root/AvatarRootContext.native.js",
    "dist/native/rn-host.native.js",
)


def parse_args():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--udid", help="Run on this booted simulator after building")
    parser.add_argument("--run-only", action="store_true", help="Reuse an already-built bundle")
    parser.add_argument("--hosted", action="store_true", help="Use a disposable UIKit XCTest host")
    parser.add_argument("--video", type=Path, help="Save the hosted run's simulator display recording")
    parser.add_argument("--build-dir", type=Path, required=True)
    parser.add_argument("--consumer", type=Path,
                        help="Disposable RN 0.88.1 app with both archives installed")
    parser.add_argument("--react-archive", type=Path)
    parser.add_argument("--utils-archive", type=Path)
    parser.add_argument("--react-headers", type=Path)
    parser.add_argument("--dependencies-headers", type=Path)
    parser.add_argument("--compiler-frameworks", type=Path)
    parser.add_argument("--runtime-frameworks", type=Path)
    args = parser.parse_args()
    if args.run_only and not args.udid:
        parser.error("--run-only requires --udid")
    if args.video and not (args.hosted and args.udid):
        parser.error("--video requires --hosted and --udid")
    if not args.run_only:
        for name in ("consumer", "react_archive", "utils_archive", "react_headers",
                     "dependencies_headers", "compiler_frameworks", "runtime_frameworks"):
            if getattr(args, name) is None:
                parser.error(f"--{name.replace('_', '-')} is required for building")
    return args


def verify_archive(archive, installed):
    with tarfile.open(archive) as package:
        for member in package.getmembers():
            if not member.isfile():
                continue
            relative = Path(member.name).relative_to("package")
            if package.extractfile(member).read() != (installed / relative).read_bytes():
                raise ValueError(f"{installed / relative} differs from {archive}")
    print(f"Archive {archive.name} sha256={sha256(archive.read_bytes()).hexdigest()}", flush=True)


def mapped_sources(source_map):
    if "sections" in source_map:
        for section in source_map["sections"]:
            yield from mapped_sources(section["map"])
    else:
        yield from zip(source_map["sources"], source_map["sourcesContent"], strict=True)


def verify_avatar_sources(source_map, react, output):
    expected = {str(react / module): module for module in AVATAR_MODULES}
    verified = {}
    for source, content in mapped_sources(json.loads(source_map.read_text())):
        if source not in expected:
            continue
        relative = expected[source]
        original = (react / relative).read_bytes()
        if original != content.encode("utf-8"):
            raise ValueError(f"Metro source map bytes differ for {source}")
        verified[relative] = sha256(original).hexdigest()
    if missing := set(AVATAR_MODULES) - verified.keys():
        raise ValueError(f"Metro did not resolve the packed native modules: {sorted(missing)}")
    for relative in ("ios/RnbaseAvatarDecodedImage.mm", "RnbaseAvatarDecodedCache.podspec"):
        verified[relative] = sha256((react / relative).read_bytes()).hexdigest()
    output.write_text(json.dumps(verified, indent=2, sort_keys=True) + "\n")


def build(args, platform, bundle):
    consumer = args.consumer.resolve()
    modules = consumer / "node_modules"
    react = modules / "@rnbase-ui" / "react"
    verify_archive(args.react_archive, react)
    verify_archive(args.utils_archive, modules / "@rnbase-ui" / "utils")
    entry = consumer / "avatar-fabric-cache.fixture.jsx"
    javascript = bundle.parent / "main.jsbundle"
    source_map = bundle.parent / "main.jsbundle.map"
    bundle.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(fixture.parent / entry.name, entry)
    subprocess.run([
        "node", str(modules / "react-native" / "cli.js"), "bundle",
        "--platform", "ios", "--entry-file", entry.name, "--dev", "false",
        "--minify", "false", "--bundle-output", str(javascript),
        "--sourcemap-output", str(source_map), "--max-workers", "2",
    ], cwd=consumer, check=True)
    verify_avatar_sources(source_map, react, bundle.parent / "avatar-source-sha256.json")
    subprocess.run([
        str(modules / "hermes-compiler" / "hermesc" / "osx-bin" / "hermesc"),
        "-emit-binary", "-out", str(bundle / "main.hbc"), str(javascript),
    ], check=True)
    with (bundle / "Info.plist").open("wb") as output:
        plistlib.dump({
            "CFBundleExecutable": "AvatarFabricCacheTests",
            "CFBundleIdentifier": "com.rnbaseui.avatar-fabric-cache-tests",
            "CFBundlePackageType": "BNDL",
        }, output)
    test_frameworks = platform / "Library" / "Frameworks"
    subprocess.run([
        "xcrun", "--sdk", "iphonesimulator", "clang++", "-arch", "arm64",
        "-mios-simulator-version-min=17.0", "-std=c++20", "-fobjc-arc",
        "-fmodules", "-Wno-nullability-completeness", "-bundle",
        "-framework", "UIKit", "-framework", "CoreGraphics", "-framework", "QuartzCore",
        "-framework", "XCTest", "-framework", "React", "-framework", "ReactNativeDependencies",
        "-framework", "hermesvm",
        "-F", str(args.compiler_frameworks.resolve()), "-F", str(args.runtime_frameworks.resolve()),
        "-F", str(test_frameworks), "-I", str(args.react_headers.resolve()),
        "-I", str(args.dependencies_headers.resolve()),
        "-rpath", str(args.runtime_frameworks.resolve()), "-rpath", str(test_frameworks),
        "-rpath", "@loader_path/../../Frameworks",
        str(fixture / "AvatarFabricCacheTests.mm"), str(react / "ios" / "RnbaseAvatarDecodedImage.mm"),
        "-o", str(bundle / "AvatarFabricCacheTests"),
    ], check=True)
    print(f"Hermes bundle sha256={sha256((bundle / 'main.hbc').read_bytes()).hexdigest()}", flush=True)


def build_host(app, platform, bundle, runtime_frameworks):
    app.mkdir(exist_ok=True)
    plugins = app / "PlugIns"
    plugins.mkdir(exist_ok=True)
    shutil.copytree(bundle, plugins / bundle.name, dirs_exist_ok=True)
    for framework in ("React", "ReactNativeDependencies", "hermesvm"):
        name = framework + ".framework"
        shutil.copytree(runtime_frameworks / name, app / "Frameworks" / name, dirs_exist_ok=True)
    with (app / "Info.plist").open("wb") as output:
        plistlib.dump({
            "CFBundleExecutable": "AvatarFabricTestHost",
            "CFBundleIdentifier": HOST_ID,
            "CFBundleName": "Avatar Fabric XCTest",
            "CFBundlePackageType": "APPL",
            "CFBundleVersion": "1",
            "CFBundleShortVersionString": "1.0",
            "CFBundleSupportedPlatforms": ["iPhoneSimulator"],
            "MinimumOSVersion": "17.0",
            "NSAppTransportSecurity": {"NSAllowsLocalNetworking": True},
            "UILaunchScreen": {},
            "UIApplicationSceneManifest": {"UISceneConfigurations": {
                "UIWindowSceneSessionRoleApplication": [{
                    "UISceneConfigurationName": "XCTest",
                    "UISceneDelegateClassName": "AvatarFabricSceneDelegate",
                }],
            }},
        }, output)
    public = platform / "Library" / "Frameworks"
    private = platform / "Library" / "PrivateFrameworks"
    subprocess.run([
        "xcrun", "--sdk", "iphonesimulator", "clang", "-arch", "arm64",
        "-mios-simulator-version-min=17.0", "-fobjc-arc",
        "-F", str(public), "-F", str(private), "-framework", "UIKit", "-framework", "XCTest",
        "-framework", "QuartzCore",
        "-rpath", str(public), "-rpath", str(private), "-rpath", "@executable_path/Frameworks",
        str(fixture / "AvatarFabricTestHost.m"), "-o", str(app / "AvatarFabricTestHost"),
    ], check=True)
    subprocess.run(["codesign", "--force", "--deep", "--sign", "-", str(app)], check=True)


def run_hosted(udid, app, env, video):
    device = ["agent-device", "--platform", "ios", "--udid", udid, "--session", SESSION]
    env["AGENT_DEVICE_STATE_DIR"] = str(app.parent / "agent-device")
    env["SIMCTL_CHILD_RNBASE_AVATAR_HOSTED"] = "1"
    subprocess.run([*device, "install", str(app)], env=env, check=True)
    recording = None
    try:
        if video:
            recording = subprocess.Popen(["xcrun", "simctl", "io", udid, "recordVideo", "--force", str(video)])
        result = subprocess.run([
            "xcrun", "simctl", "launch", "--console", "--terminate-running-process", udid, HOST_ID,
        ], env=env, timeout=90, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        print(result.stdout, end="", flush=True)
        result.check_returncode()
        if "AVATAR_XCTEST_RESULT PASS" not in result.stdout:
            raise AssertionError("Hosted XCTest did not report a passing result")
    finally:
        try:
            if recording and recording.poll() is None:
                recording.send_signal(signal.SIGINT)
                recording.wait(timeout=15)
        finally:
            subprocess.run([*device, "uninstall", HOST_ID], env=env, check=True)


def run(args, platform, bundle, app):
    requests = Counter()
    png = blue_png(alpha=True)

    class ImageServer(BaseHTTPRequestHandler):
        def do_GET(self):
            requests[self.path] += 1
            if self.path in ("/cold.png", "/changed.png", "/missing.png"):
                time.sleep(0.8)
            if self.path not in ("/alpha.png", "/cold.png", "/changed.png", "/evicted-raw.png"):
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header("Cache-Control", "public, max-age=3600")
            self.send_header("Content-Type", "image/png")
            self.send_header("Content-Length", str(len(png)))
            self.end_headers()
            self.wfile.write(png)

    with ThreadingHTTPServer(("127.0.0.1", 0), ImageServer) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            env = {**os.environ, "SIMCTL_CHILD_RNBASE_AVATAR_CACHE_ORIGIN": f"http://127.0.0.1:{server.server_port}"}
            if args.hosted:
                run_hosted(args.udid, app, env, args.video)
            else:
                result = subprocess.run([
                    "xcrun", "simctl", "spawn", args.udid,
                    str(platform / "Library" / "Xcode" / "Agents" / "xctest"), str(bundle),
                ], env=env, timeout=90)
                result.check_returncode()
        finally:
            server.shutdown()
            thread.join()
            print(f"Stock HTTP requests: {dict(requests)}", flush=True)
    expected = Counter({"/alpha.png": 1, "/cold.png": 1, "/changed.png": 1, "/missing.png": 1, "/evicted-raw.png": 1})
    if requests != expected:
        raise AssertionError(f"Expected only the two seed and three control requests, got {requests}")


def main():
    args = parse_args()
    developer = Path(subprocess.check_output(["xcode-select", "-p"], text=True).strip())
    platform = developer / "Platforms" / "iPhoneSimulator.platform" / "Developer"
    bundle = args.build_dir.resolve() / "AvatarFabricCacheTests.xctest"
    app = bundle.parent / "AvatarFabricTestHost.app"
    if not args.run_only:
        build(args, platform, bundle)
        if args.hosted:
            build_host(app, platform, bundle, args.runtime_frameworks)
    if args.udid:
        run(args, platform, bundle, app)


if __name__ == "__main__":
    main()
