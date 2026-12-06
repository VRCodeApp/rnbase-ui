import argparse
import hashlib
import json
from pathlib import Path
import shutil
import tarfile


NATIVE = Path("node_modules/@rnbase-ui/react/dist/native")
NAVIGATION = NATIVE / "utils/popups/interactions/useListNavigation.native.js"
MENU = NATIVE / "menu/root/MenuRoot.native.js"
CONTROLS = {
    "drop-clear": (
        NAVIGATION,
        "settlePointerLeave(item, event, true);",
        "void item;",
    ),
    "drop-menu-focus": (
        MENU,
        "if (focusedItemRef.current === item) {",
        "if (false && focusedItemRef.current === item) {",
    ),
    "accept-disconnected": (
        NAVIGATION,
        "const related = getNativeFocusTarget(event.relatedTarget ?? native?.relatedTarget);",
        "if ((event.relatedTarget ?? native?.relatedTarget)?.isConnected === false) return;\n"
        "        const related = getNativeFocusTarget(event.relatedTarget ?? native?.relatedTarget);",
    ),
}


def checksum(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def stage(archives, app, control):
    packages = app / "node_modules/@rnbase-ui"
    packages.mkdir(parents=True)
    for name in ("react", "utils"):
        with tarfile.open(archives / f"rnbase-ui-{name}-0.1.0.tgz") as archive:
            archive.extractall(packages, filter="data")
        shutil.move(packages / "package", packages / name)
    if control:
        relative, original, replacement = CONTROLS[control]
        module = app / relative
        source = module.read_text()
        assert source.count(original) == 1, module
        module.write_text(source.replace(original, replacement))


def window_case(trace):
    motions = []
    keys = []
    focus_events = []
    for step in trace:
        reading = step["reading"]
        identities = reading["identities"]
        action = step["action"]["name"]
        focus_events.extend(
            identities[str(event["tag"])]["testID"]
            for event in reading["events"] if event["type"] == "topFocus"
            and str(event["tag"]) in identities
        )
        if action in ("hover", "exit"):
            motions.append({
                "input": reading["input"],
                "hoverIntercept": reading["hoverIntercept"],
                "hit": identities.get(str(reading["hit"]), {}).get("testID"),
                "events": [
                    {
                        "type": event["type"],
                        "host": identities.get(str(event["tag"]), {}).get("testID"),
                        "payload": {
                            field: value for field, value in event["payload"].items()
                            if field in (
                                "target", "pointerId", "pointerType", "button", "buttons",
                                "timestamp", "timeStamp", "clientX", "clientY", "relatedTarget",
                            )
                        },
                        "highlighted": next(
                            delivery["highlighted"] for delivery in step["deliveries"]
                            if delivery["tag"] == event["tag"] and delivery["type"] == event["type"]
                        ),
                        "activeDescendant": next(
                            delivery["activeDescendant"] for delivery in step["deliveries"]
                            if delivery["tag"] == event["tag"] and delivery["type"] == event["type"]
                        ),
                    }
                    for event in reading["events"] if event["type"].startswith("topPointer")
                    and any(
                        delivery["tag"] == event["tag"] and delivery["type"] == event["type"]
                        for delivery in step["deliveries"]
                    )
                ],
            })
        elif action.startswith("enter-"):
            keys.append({
                "action": action,
                "focus": identities[str(reading["keyFocus"])]["testID"],
                "eventTypes": [event["type"] for event in reading["events"]],
            })
    final = trace[-1]
    reading = final["reading"]
    focus = reading["identities"].get(str(reading["focus"]))
    return {
        "motions": motions,
        "keys": keys,
        "focusEvents": focus_events,
        "settled": {
            "highlighted": final["highlighted"],
            "focus": focus,
            "activeDescendant": final["activeDescendant"],
            "activations": final["activations"],
            "selections": final["selections"],
            "open": final["open"],
        },
    }


def receipt(archives, app, exchange):
    jest = json.loads((exchange / "jest.json").read_text())
    resolutions = []
    for line in (exchange / "resolution.jsonl").read_text().splitlines():
        entry = json.loads(line)
        if entry["request"] in {f"@rnbase-ui/react/{name}" for name in ("menu", "select", "combobox", "host")}:
            relative = Path(entry["resolved"]).relative_to(app)
            assert relative.is_relative_to(NATIVE), entry
            item = {"request": entry["request"], "resolved": relative.as_posix()}
            if item not in resolutions:
                resolutions.append(item)
    result = {
        "archives": {
            archive.name: checksum(archive) for archive in sorted(archives.glob("rnbase-ui-*.tgz"))
        },
        "modules": {path.name: checksum(app / path) for path in (NAVIGATION, MENU)},
        "publicExports": resolutions,
        "tests": {},
    }
    for suite in jest["testResults"]:
        for test in suite["assertionResults"]:
            name = test["title"]
            row = {"status": test["status"]}
            if test["failureMessages"]:
                row["failure"] = test["failureMessages"][0].split("\n\n")[0]
            if name.startswith("mounted Android popup mouse: "):
                trace_file = exchange / (name.split(": ")[1] + "-trace.json")
                row.update(window_case(json.loads(trace_file.read_text())))
            else:
                trace = exchange / (name.split(": ")[1] + "-related-target-trace.json")
                if trace.exists():
                    row["destinations"] = json.loads(trace.read_text())
            result["tests"][name] = row
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    helpers = parser.add_subparsers(dest="command", required=True)
    stage_options = helpers.add_parser("stage")
    receipt_options = helpers.add_parser("receipt")
    for options in (stage_options, receipt_options):
        options.add_argument("archives", type=Path)
        options.add_argument("app", type=lambda value: Path(value).resolve())
    stage_options.add_argument("--control", choices=CONTROLS)
    receipt_options.add_argument("exchange", type=Path)
    arguments = parser.parse_args()
    if arguments.command == "stage":
        stage(arguments.archives, arguments.app, arguments.control)
    else:
        receipt(arguments.archives, arguments.app, arguments.exchange)
