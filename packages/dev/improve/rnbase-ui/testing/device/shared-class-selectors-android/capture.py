"""Run the generated class registrations against an installed Android Fabric app."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tarfile
import time
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit
from urllib.request import urlopen

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "upstream-e2e"))
from replay import mapped_sources, require


def sha(data):
    return hashlib.sha256(data).hexdigest()


def identity(app, port, ready):
    url = urlsplit(ready["bundle"])
    query = dict(parse_qsl(url.query))
    require(ready["fabric"] and ready["hermes"] and url.hostname == "10.0.2.2" and url.port == port
            and query.get("platform") == "android", str(ready))
    query["excludeSource"] = "false"
    url = url._replace(netloc=f"127.0.0.1:{port}", path=url.path.removesuffix(".bundle") + ".map",
                       query=urlencode(query))
    with urlopen(url.geturl(), timeout=90) as request:
        sources = {unquote(name): body.encode() for name, body in mapped_sources(json.load(request)) if body is not None}
    resolver = {row["path"]: row["sha256"] for row in
                map(json.loads, (app / "resolution.ndjson").read_text().splitlines()) if row["platform"] == "android"}
    packages = {}
    for pkg in ("react", "utils"):
        prefix = f"node_modules/@rnbase-ui/{pkg}/"
        archive, = app.glob(f"rnbase-ui-{pkg}-*.tgz")
        modules = {}
        with tarfile.open(archive) as files:
            for name, data in sources.items():
                if prefix not in name:
                    continue
                part = name.split(prefix, 1)[1]
                require(part.startswith("dist/native/") and files.extractfile("package/" + part).read() == data,
                        "Packed module differs from Metro: " + part)
                digest = sha(data)
                require(resolver[prefix + part] == digest, "Resolver mismatch: " + part)
                modules[part] = digest
        require(modules, f"No {pkg} modules")
        packages[pkg] = {"archiveSha256": sha(archive.read_bytes()), "modules": len(modules),
                         "moduleMapSha256": sha(json.dumps(sorted(modules.items())).encode())}
    fixtures = {}
    paths = [app / name for name in ("App.jsx", "class-registry.js", "class-fixtures.js")]
    for path in [*paths, *sorted((app / "class-fixtures").glob("*.jsx"))]:
        relative = path.relative_to(app).as_posix()
        candidates = [data for name, data in sources.items() if name.endswith("/" + relative)]
        require(candidates == [path.read_bytes()], f"Metro fixture source mismatch: {relative}")
        fixtures[relative] = sha(candidates[0])
    return {"source": (app / "source-commit.txt").read_text().strip(), "packages": packages,
            "fixtureSources": len(fixtures), "fixtureMapSha256": sha(json.dumps(sorted(fixtures.items())).encode()),
            "appFixtureSha256": fixtures["App.jsx"]}


def capture(args):
    metro = json.loads(args.metro.read_text())
    args.evidence.mkdir()
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
    def agent(*command):
        result = subprocess.run(["agent-device", *command, "--serial", args.serial, "--platform", "android",
                                 "--session", args.session, "--json"], env=env, capture_output=True, text=True,
                                timeout=90)
        require(result.returncode == 0, result.stdout + result.stderr)

    adb = ["adb", "-s", args.serial]
    def shell(*command):
        return subprocess.check_output([*adb, "shell", *command], text=True, timeout=30).strip()

    agent("open", args.app_id, "--relaunch", "--metro-host", "10.0.2.2", "--metro-port", str(metro["port"]))
    try:
        agent("wait", "id=start", "45000")
        pid = shell("pidof", args.app_id)
        apk, = [s.removeprefix("package:") for s in shell("pm", "path", args.app_id).splitlines() if s.endswith("/base.apk")]
        path = args.evidence / "logcat.txt"
        with path.open("w") as writer, path.open() as reader:
            proc = subprocess.Popen([*adb, "logcat", "--pid=" + pid, "-s", "ReactNativeJS:I"], stdout=writer)
            try:
                agent("press", "id=start")
                deadline = time.monotonic() + 60
                rows, presses = [], []
                ready = None
                while time.monotonic() < deadline:
                    line = reader.readline()
                    if not line:
                        require(proc.poll() is None, "Android log stream ended early")
                        time.sleep(.05)
                        continue
                    if "CLASS_CENSUS {" not in line:
                        continue
                    record = json.loads(line.split("CLASS_CENSUS ", 1)[1])
                    data = record["data"]
                    if record["event"] == "ready":
                        ready = data
                    elif record["event"] == "mouse":
                        shell("CLASSPATH=" + args.driver, "app_process", "/data/local/tmp", "MouseInput",
                              "primary", str(data["x"]), str(data["y"]), "650")
                        presses.append(data)
                    elif record["event"] == "row":
                        require(data["index"] == len(rows), f"Unexpected row {data['index']}")
                        rows.append(data)
                        deadline = time.monotonic() + 35
                    elif record["event"] == "done":
                        require(ready and data == ready["count"] == len(rows), "Missing runtime rows")
                        result = {"identity": identity(args.app, metro["port"], ready), "rows": rows,
                                  "mouse": presses, "androidApi": shell("getprop", "ro.build.version.sdk"),
                                  "apkSha256": shell("sha256sum", apk).split()[0]}
                        (args.evidence / "capture.json").write_text(json.dumps(result) + "\n")
                        print(f"Captured {len(rows)} registrations with {len(presses)} mouse holds.")
                        return
                raise RuntimeError(f"No progress after {len(rows)} registrations")
            finally:
                proc.terminate()
                proc.wait(timeout=10)
    finally:
        agent("close")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("app", "metro", "evidence"):
        parser.add_argument("--" + name, type=Path, required=True)
    for name in ("app-id", "session", "serial", "driver"):
        parser.add_argument("--" + name, required=True)
    args = parser.parse_args()
    if not args.serial.startswith("emulator-"):
        parser.error("Choose an Android emulator")
    capture(args)
