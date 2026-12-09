#!/usr/bin/env python3
"""Read the installed accessibility name of a Tabs.List (TabsList.test.tsx:279).

label.py run OUT.json --serial SERIAL --injector contact.jar --label label.jar
label.py check OUT.json
label.py control SOURCE.tgz TARGET.tgz
label.py receipt SCRATCH FINGERPRINT COMMIT > labelled-by.json

SCRATCH holds tl-main.json, tl-drop-labelledby.json, their modules-*.json and app/App.jsx.
"""

import argparse
import hashlib
import importlib.util
import io
import json
import pathlib
import sys
import tarfile
import time

HERE = pathlib.Path(__file__).parent
SCENE = "labelled-by"
LIST = "package/dist/native/tabs/list/TabsList.native.js"
CONTROL = "drop-labelledby"


def driver():
    path = HERE.parent / "drawer-contacts" / "run.py"
    spec = importlib.util.spec_from_file_location("drawer_run", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    module.PREFIX = "TABS_LABEL "
    return module


def run(output, serial, injector, label):
    module = driver()
    device = module.Android(serial, injector)
    module.run(*device.adb, "push", label, "/data/local/tmp/label.jar")
    device.launch(SCENE)
    module.wait_for(device, lambda e: e["type"] == "ready", "ready")
    time.sleep(1.0)
    seen = module.run(
        *device.adb, "shell", "CLASSPATH=/data/local/tmp/label.jar app_process / Label tablist"
    )
    record = {
        "file": "src/tabs/list/TabsList.test.tsx",
        "line": 279,
        "scene": SCENE,
        "node": dict(line.split("=", 1) for line in seen.splitlines() if "=" in line),
        "events": device.events(),
    }
    pathlib.Path(output).write_text(json.dumps(record, indent=1) + "\n")


def check(record):
    node = record["node"]
    # The list must be the tab list an accessibility service sees, and take the heading's name.
    assert node["roleDescription"] == "Tab List", node
    assert node["labeledBy"] == "complex name", node
    assert node["description"] == "" and node["text"] == "null", node


def outcome(record):
    try:
        check(record)
    except AssertionError as error:
        return {**record, "passed": False, "failure": str(error)[:300]}
    return {**record, "passed": True}


def control(source, target):
    old = "                elementProps,\n            ]"
    new = "                { ...elementProps, 'aria-labelledby': undefined },\n            ]"
    matched = False
    with tarfile.open(source, "r:gz") as src, tarfile.open(target, "w:gz") as dst:
        for member in src.getmembers():
            data = src.extractfile(member).read() if member.isfile() else None
            if member.name == LIST:
                text = data.decode()
                if old not in text:
                    raise SystemExit(f"Missing {old!r}")
                data = text.replace(old, new, 1).encode()
                member.size = len(data)
                matched = True
            dst.addfile(member, io.BytesIO(data) if data is not None else None)
    if not matched:
        raise SystemExit(f"{LIST} not found in {source}")


def receipt(scratch, fingerprint, commit):
    scratch = pathlib.Path(scratch)

    def load(name):
        return json.loads((scratch / name).read_text())

    main = outcome(load("tl-main.json"))
    assert main["passed"], main
    broken = outcome(load(f"tl-{CONTROL}.json"))
    assert not broken["passed"], broken
    json.dump(
        {
            "upstreamCommit": "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601",
            "packageCommit": commit,
            "environment": {
                "device": "Android API 36 emulator",
                "fingerprint": fingerprint,
                "reactNative": "0.88.1",
                "fabric": True,
                "fixtureSha256": hashlib.sha256((scratch / "app/App.jsx").read_bytes()).hexdigest(),
            },
            "android": {
                "tarballs": load("modules-tl-main.json")["tarballs"],
                "cases": {SCENE: main},
            },
            "controls": {
                CONTROL: {
                    "change": "TabsList.native.js drops aria-labelledby from the list's props",
                    "tarballs": load(f"modules-tl-{CONTROL}.json")["tarballs"],
                    "cases": {SCENE: broken},
                }
            },
        },
        sys.stdout,
        indent=1,
    )
    print()


def main():
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="command", required=True)
    replay = commands.add_parser("run")
    replay.add_argument("output")
    for flag in ("--serial", "--injector", "--label"):
        replay.add_argument(flag, required=True)
    commands.add_parser("check").add_argument("output")
    broken = commands.add_parser("control")
    broken.add_argument("source")
    broken.add_argument("target")
    assemble = commands.add_parser("receipt")
    for name in ("scratch", "fingerprint", "commit"):
        assemble.add_argument(name)
    options = parser.parse_args()
    if options.command == "run":
        run(options.output, options.serial, options.injector, options.label)
    elif options.command == "check":
        check(json.loads(pathlib.Path(options.output).read_text()))
        print("pass", SCENE)
    elif options.command == "control":
        control(options.source, options.target)
    else:
        receipt(options.scratch, options.fingerprint, options.commit)


if __name__ == "__main__":
    main()
