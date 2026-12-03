"""Build and run the UIKit/RCT logic test on a booted iOS simulator."""

import argparse
from collections import Counter
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import plistlib
import subprocess
import sys
from threading import Thread

fixture = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(fixture.parent.parent / "device" / "avatar-presentation"))
from capture import blue_png


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--udid", required=True)
    parser.add_argument("--build-dir", type=Path, required=True)
    parser.add_argument("--react-headers", type=Path, required=True)
    parser.add_argument("--dependencies-headers", type=Path, required=True)
    parser.add_argument("--compiler-frameworks", type=Path, required=True)
    parser.add_argument("--runtime-frameworks", type=Path, required=True)
    args = parser.parse_args()

    root = fixture
    while not (root / "npm").is_dir():
        root = root.parent
    sources = root / "npm" / "@rnbase-ui" / "react" / "ios"
    developer = Path(subprocess.check_output(["xcode-select", "-p"], text=True).strip())
    platform = developer / "Platforms" / "iPhoneSimulator.platform" / "Developer"
    test_frameworks = platform / "Library" / "Frameworks"
    bundle = args.build_dir.resolve() / "AvatarDecodedCacheTests.xctest"
    bundle.mkdir(parents=True, exist_ok=True)
    with (bundle / "Info.plist").open("wb") as output:
        plistlib.dump({
            "CFBundleExecutable": "AvatarDecodedCacheTests",
            "CFBundleIdentifier": "com.rnbaseui.avatar-framework-tests",
            "CFBundlePackageType": "BNDL",
        }, output)
    subprocess.run([
        "xcrun", "--sdk", "iphonesimulator", "clang++", "-arch", "arm64",
        "-mios-simulator-version-min=17.0", "-std=c++20", "-fobjc-arc",
        "-fmodules", "-Wno-nullability-completeness", "-bundle",
        "-framework", "UIKit", "-framework", "CoreGraphics", "-framework", "QuartzCore",
        "-framework", "XCTest", "-framework", "React", "-framework", "ReactNativeDependencies",
        "-framework", "hermesvm",
        "-F", str(args.compiler_frameworks), "-F", str(args.runtime_frameworks),
        "-F", str(test_frameworks), "-I", str(args.react_headers),
        "-I", str(args.dependencies_headers), "-I", str(sources),
        "-rpath", str(args.runtime_frameworks), "-rpath", str(test_frameworks),
        str(fixture / "AvatarDecodedCacheTests.mm"), "-o", str(bundle / "AvatarDecodedCacheTests"),
    ], check=True)

    requests = Counter()
    png = blue_png(alpha=True)

    class ImageServer(BaseHTTPRequestHandler):
        def do_GET(self):
            requests[self.path] += 1
            if self.path != "/alpha.png":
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
            subprocess.run([
                "xcrun", "simctl", "spawn", args.udid,
                str(platform / "Library" / "Xcode" / "Agents" / "xctest"), str(bundle),
            ], env=env, check=True, timeout=60)
        finally:
            server.shutdown()
            thread.join()
    expected = Counter({"/alpha.png": 1, "/missing.png": 1})
    if requests != expected:
        raise AssertionError(f"Expected one warm-up and one failure request, got {requests}")
    print(f"Stock HTTP requests: {dict(requests)}", flush=True)


if __name__ == "__main__":
    main()
