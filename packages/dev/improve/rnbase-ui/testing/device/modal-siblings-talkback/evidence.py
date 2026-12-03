"""Extract the outline, input and app receipts from the retained Android replay."""

import argparse
import hashlib
import json
from pathlib import Path
import re

from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageOps


MARKER = "[modal-siblings] "
FIXTURE = Path(__file__).resolve().parent
BUTTONS = {
    "Background before": 170,
    "Caller child": 290,
    "Background after": 410,
    "Caller toggle": 530,
    "Open nonmodal": 651,
    "Open modal": 774,
    "First choice": 1058,
    "Open nested alert": 1175,
    "Close first": 1300,
    "Second choice": 1558,
    "Release first owner": 1678,
    "Close second": 1799,
}


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def log(path):
    events = []
    for line in path.read_text().splitlines():
        row = json.loads(line)
        if row["msg"].startswith(MARKER):
            events.append({"timeMs": row["ts"], **json.loads(row["msg"][len(MARKER):])})
    return events


def focus(path):
    # The app palette contains no green. Sample interior screen pixels and
    # identify the bright green TalkBack outline, including antialiased edges.
    with Image.open(path) as picture:
        assert picture.size == (1080, 2400)
        left, top = 60, 65
        red, green, blue = picture.convert("RGB").crop((left, top, 1020, 2100)).split()
    green_mask = green.point(lambda channel: 255 if channel > 145 else 0)
    red_difference = ImageChops.subtract(green, red).point(lambda v: 255 if v > 70 else 0)
    blue_difference = ImageChops.subtract(green, blue).point(lambda v: 255 if v > 35 else 0)
    mask = ImageChops.multiply(green_mask, ImageChops.multiply(red_difference, blue_difference))
    box = mask.getbbox()
    if box is None:
        return None
    x0, y0, x1, y1 = box
    y0, y1 = y0 + top, y1 + top
    if y1 - y0 > 375:
        label = "First panel" if y0 < 1250 else "Second panel"
    else:
        labels = [name for name, y in BUTTONS.items() if y0 <= y < y1]
        label = labels[0] if len(labels) == 1 else "Unclassified"
    return {"label": label, "bounds": [x0 + left, y0, x1 + left, y1],
            "greenPixels": mask.histogram()[255]}


def replay(root):
    steps = root / "steps"
    previous = log(steps / "replay-start-client.ndjson")
    assert [event for event in previous if event["kind"] == "environment"][-1]["reader"]
    records = {}
    for line in (FIXTURE / "replay.tsv").read_text().splitlines():
        name, action, *coords = line.split()
        screenshot = steps / f"{name}.png"
        stamped_input = json.loads((steps / f"{name}-input.json").read_text())
        transport = "agent-device app touch" if action == "direct" else "emulator touchscreen"
        assert stamped_input["input"] == transport
        assert stamped_input["action"] == action and stamped_input["arguments"] == coords
        captured = log(steps / f"{name}-client.ndjson")
        assert previous == captured[:len(previous)], name
        records[name] = {
            "input": stamped_input,
            "outline": focus(screenshot),
            "screenshotSha256": digest(screenshot),
            "events": captured[len(previous):],
        }
        previous = captured
    return records


def expect_focus(records):
    expected = {
        "Background before": [
            "baseline-before", "nonmodal-before", "recovery-before",
            "caller-exposed-before", "caller-recovered-before", "out-order-background-return",
            "out-order-caller-hidden",
        ],
        "Background after": [
            "baseline-next", "baseline-hidden", "baseline-activation", "nonmodal-next",
            "recovery-next", "recovery-caller",
        ],
        "Caller child": ["caller-exposed-next", "caller-exposed-click", "caller-recovered-next"],
        "First choice": [
            "modal-choice", "modal-try-before", "modal-try-after", "parent-return",
            "parent-try-before", "caller-modal-choice", "caller-modal-try-hidden",
        ],
        "Open nested alert": ["modal-next"],
        "Close first": ["modal-close-next"],
        "Second choice": ["nested-choice", "nested-try-first", "nested-try-before",
                          "out-order-alert-choice", "out-order-try-before"],
        "Release first owner": ["nested-next", "out-order-release-focus"],
        "Close second": ["nested-close-next", "out-order-close-focus"],
    }
    for label, names in expected.items():
        for name in names:
            assert (records[name]["outline"] or {}).get("label") == label, (name, records[name])
    for name, panel, close in [
        ("modal-edge", "First panel", "Close first"),
        ("nested-edge", "Second panel", "Close second"),
    ]:
        assert records[name]["outline"]["label"] in (panel, close), (name, records[name])


def expect_events(records):
    for name, record in records.items():
        if record["input"]["action"] == "swipe":
            assert not record["events"], (name, record["events"])
        else:
            expected = ["start", "end"] if record["input"]["action"] == "direct" else []
            phases = [event["phase"] for event in record["events"] if event["kind"] == "touch"]
            assert phases == expected, (name, record["events"])
    for name, identifier in [
        ("baseline-activation", "ordinary-after"),
        ("modal-open", "open-modal"),
        ("caller-exposed-click", "caller-child"),
    ]:
        event = records[name]["events"][0]
        assert event["kind"] == "action" and event["id"] == identifier
        assert event["eventKeys"] == ["target", "timeStamp"]
    for name, owner, open_, reason in [
        ("nonmodal-close", "dialog", False, "close-press"),
        ("nested-open", "alert", True, "trigger-press"),
        ("nested-close", "alert", False, "close-press"),
        ("parent-close", "dialog", False, "close-press"),
        ("out-order-alert", "alert", True, "trigger-press"),
        ("out-order-closed", "alert", False, "close-press"),
    ]:
        changes = [event for event in records[name]["events"] if event["kind"] == "change"]
        assert [(event["owner"], event["open"], event["reason"]) for event in changes] == [
            (owner, open_, reason)
        ], (name, changes)
    for name, dialog, alert, caller_hidden in [
        ("nonmodal-open", True, False, True),
        ("modal-open", True, False, True),
        ("nested-open", True, True, True),
        ("nested-close", True, False, True),
        ("parent-close", False, False, True),
        ("caller-show", False, False, False),
        ("caller-modal-open", True, False, False),
        ("caller-modal-close", False, False, False),
        ("caller-hide", False, False, True),
        ("out-order-release", False, True, True),
        ("out-order-closed", False, False, True),
    ]:
        state = [event for event in records[name]["events"] if event["kind"] == "state"]
        assert [(s["dialog"], s["alert"], s["callerHidden"]) for s in state] == [
            (dialog, alert, caller_hidden)
        ], (name, state)
    assert any(event["kind"] == "release-first" for event in records["out-order-release"]["events"])


def service(path):
    dump = path.read_text()
    assert "Bound services:{Service[label=TalkBack" in dump
    assert "touchExplorationEnabled=true" in dump and "serviceHandlesDoubleTap=true" in dump
    identifier = int(re.search(r"Accessibility Focused Window Id = (\d+)", dump)[1])
    assert re.search(rf"A11yWindow\[.*id={identifier},.*type=TYPE_APPLICATION", dump)
    return {"talkBackBound": True, "touchExplorationEnabled": True,
            "serviceHandlesDoubleTap": True, "accessibilityFocusedApplicationWindowId": identifier}


def identity(root):
    intake, release = root / "intake", root / "release"
    apk = (intake / "apk.txt").read_text().split()[0]
    choices = ("host", "dialog", "alert-dialog", "button")
    entries = {}
    for line in (root / "app/resolution.ndjson").read_text().splitlines():
        row = json.loads(line)
        prefix = "@rnbase-ui/react/"
        if row["name"].removeprefix(prefix) in choices and row["name"].startswith(prefix):
            assert row["platform"] == "android"
            entries[row["name"]] = row["path"].split("/node_modules/", 1)[1]
    assert len(entries) == len(choices) and all("/dist/native/" in path for path in entries.values())
    assert digest(FIXTURE / "App.tsx.txt") == digest(root / "app/App.tsx")
    version = (intake / "talkback-version.txt").read_text()

    quiet = log(root / "off-client.ndjson")
    start = max(i for i, event in enumerate(quiet) if event["kind"] == "environment")
    off_trial = quiet[start:]
    assert off_trial[0]["reader"] is False and off_trial[0]["fabric"] is True
    assert [event["kind"] for event in off_trial] == [
        "environment", "touch", "action", "touch", "state",
    ]
    assert off_trial[2]["id"] == "open-modal" and "changedTouches" in off_trial[2]["eventKeys"]
    assert focus(root / "off-modal.png") is None
    inspection = json.loads((root / "off-modal-ax.json").read_text())
    inspected = {node.get("identifier") for node in inspection["data"]["nodes"]}
    assert {"ordinary-before", "ordinary-after", "caller-child", "dialog-action"} <= inspected

    preflight = root / "preflight"
    pending = log(preflight / "retry-nested-trigger-client.ndjson")
    attempt = preflight / "retry-nested-open"
    assert pending == log(attempt.with_name(f"{attempt.name}-client.ndjson"))
    outcome = focus(attempt.with_suffix(".png"))
    assert outcome["label"] == "Open nested alert"
    attempt_input = json.loads(attempt.with_name(f"{attempt.name}-input.json").read_text())
    assert attempt_input["action"] == "double-tap"

    clean = json.loads((release / "state-verified.json").read_text())
    clean["talkBackPermission"] = (release / "talkback-notifications.txt").read_text().strip().splitlines()[-1].strip()
    clean["claimsReleased"] = not json.loads(
        (release / "claims-after-shutdown.json").read_text()
    )["data"]["claims"]
    metro = json.loads((release / "stim-stop.json").read_text())["port"]
    clean["metroPortReleased"] = metro["status"] == "freed"
    clean["portsChecked"] = {
        "metro": metro["port"],
        "emulatorConsole": 5556,
        "emulatorAdb": 5557,
        "emulatorGrpc": int((release / "grpc-port.txt").read_text()),
    }
    clean["initialShutdownRestored"] = (
        (release / "shutdown.txt").read_text().splitlines()[-1] == "OK"
        and "emulator-5556" not in (release / "adb.txt").read_text()
    )
    clean["launcherRestored"] = (
        (release / "resumed-before.txt").read_bytes() == (release / "resumed-after.txt").read_bytes()
    )
    clean["emulatorAndMetroPortsClosed"] = not (release / "ports-listening.txt").read_text().strip()
    assert all(clean[key] for key in [
        "claimsReleased", "metroPortReleased", "initialShutdownRestored",
        "launcherRestored", "emulatorAndMetroPortsClosed",
    ])

    return {
        "source": {
            "commit": (intake / "source.txt").read_text().strip(),
            "upstream": (intake / "upstream.txt").read_text().strip(),
            "reactSha256": digest(root / "packs/react.tgz"),
            "utilsSha256": digest(root / "packs/utils.tgz"),
            "fixtureSha256": digest(root / "app/App.tsx"),
            "nativeDistsMatchBuiltSource": all(
                not (root / f"{package}-dist-diff.txt").read_text()
                for package in ("react", "utils")
            ),
            "nativeResolution": entries,
        },
        "device": {
            "avd": "stim-app",
            "installedApkSha256": apk,
            "android": (intake / "android-version.txt").read_text().strip(),
            "reactNative": json.loads((root / "app/package.json").read_text())["dependencies"]["react-native"],
            "fabric": True,
            "talkBackVersion": re.search(r"versionName=(\S+)", version)[1],
            "talkBackVersionCode": int(re.search(r"versionCode=(\d+)", version)[1]),
            "screenSizePx": [1080, 2400],
            "densityDpi": 420,
        },
        "service": {
            "before": service(root / "service-before-replay.txt"),
            "after": service(root / "service-after-replay.txt"),
        },
        "controls": {
            "talkBackOff": {"events": off_trial, "outline": None,
                            "screenshotSha256": digest(root / "off-modal.png")},
            "inspectionTreeIncluded": sorted(name for name in inspected if name),
            "nestedReaderAttempt": {
                "input": attempt_input,
                "outline": outcome,
                "screenshotSha256": digest(attempt.with_suffix(".png")),
                "events": [],
            },
            "renderer": {
                platform: json.loads((root / f"renderer-{platform}.json").read_text())[
                    "numPassedTests"
                ] for platform in ("android", "ios")
            },
        },
        "cleanup": clean,
    }


def contact_sheet(root, output):
    rows = [
        [
            ("nonmodal-before", "Nonmodal · background reachable"),
            ("modal-try-before", "Modal · focus stays in Dialog"),
            ("recovery-next", "Closed · background returns"),
        ],
        [
            ("nested-try-first", "Nested · first Dialog skipped"),
            ("parent-return", "Close AlertDialog · first returns"),
            ("out-order-try-before", "Close Dialog first · Alert remains"),
        ],
        [
            ("recovery-caller", "Caller hides child · swipe skips it"),
            ("caller-exposed-next", "Caller exposes child · swipe reaches it"),
            ("caller-modal-try-hidden", "Modal · exposed child still skipped"),
        ],
    ]
    tile_width = 368
    font = ImageFont.load_default(size=16)
    tiles = []
    for index, row in enumerate(rows):
        for name, caption in row:
            bottom = 1900 if index == 1 else 1400
            with Image.open(root / "steps" / f"{name}.png") as capture:
                crop = ImageOps.contain(capture.convert("RGB").crop((78, 85, 1002, bottom)),
                                        (tile_width - 12, 800))
            tile = Image.new("RGB", (tile_width, crop.height + 40), "white")
            ImageDraw.Draw(tile).text((8, 8), caption, fill="#17233a", font=font)
            tile.paste(crop, (6, 32))
            tiles.append(tile)
    row_heights = [tiles[index].height for index in range(0, len(tiles), 3)]
    sheet = Image.new("RGB", (tile_width * 3, sum(row_heights)), "#e6eaf0")
    for index, tile in enumerate(tiles):
        row, col = divmod(index, 3)
        sheet.paste(tile, (col * tile_width, sum(row_heights[:row])))
    sheet.save(output, optimize=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", type=Path)
    parser.add_argument("--contact-sheet", type=Path)
    parser.add_argument("--steps-only", action="store_true")
    args = parser.parse_args()
    records = replay(args.run)
    expect_focus(records)
    expect_events(records)
    report = {} if args.steps_only else identity(args.run)
    report["steps"] = records
    if args.contact_sheet:
        contact_sheet(args.run, args.contact_sheet)
    print(json.dumps(report, indent=2))
