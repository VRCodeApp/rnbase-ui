"""Verify native selection receipts independently of the renderer test inventory."""

import argparse
import hashlib
import json
from pathlib import Path
import re
import sys

from PIL import Image, ImageChops

HERE = Path(__file__).resolve().parent
FIXTURE = HERE.parents[1] / "native-conformance/drawer-android-text-selection-fixture.tsx"
PIN = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
APK = "54b7e3c8800101878fe3e4244c020b379be6290a8725472d5017d380e65fa2ae"
# Checked-in receipts omit the full Metro bundle. Pin the recorded artifacts independently
# of their identity JSON so the offline verifier can detect source or archive relabeling.
ARCHIVED_CAPTURES = {
    "d046f53b0be8007400116143d002d8f520a1d554": {
        "bundle": "9b309edd854cd14b1236a7873381d6bd96e23566e18ef9c8aa07be835112ef6d",
        "packs": {
            "react": "8e38549776aee462e598eca9da252e775305222282e77a83f5ba7bac14938be7",
            "utils": "17d6bebd5d176cf559f86b594ebe90e755b036bdb5cae879501b15fc1bd4615a",
        },
    },
    "cec2d6521372187822f0d0e6ae0aae0e1b405465": {
        "bundle": "09a0685a9c34cb6c64e6f6a3a54aba44eb565c404fc965fdd6db739e6a95032b",
        "packs": {
            "react": "be90e6dd0747aa534d04fd8bae7471b670f2f5900e10b7a88c4f550ec664f20c",
            "utils": "5767dd91626874f135f96587dbc281306131311a87a313e388cc246a91f8cd07",
        },
    },
}
RUNTIME = (
    "dist/native/drawer/content/DrawerContent.native.js",
    "dist/native/drawer/viewport/DrawerViewport.native.js",
    "dist/native/drawer/viewport/useNativeDrawerPan.native.js",
)
APP = "com.helloworld"
AVD = "stim-app"
SCREEN = (1080, 2400)
DENSITY = 420
CROP = (0, 1250, 1080, 1800)
PARAGRAPH = "alpha bravo charlie delta\necho foxtrot golf hotel\nindia juliet kilo lima"
WORD = "bravo"
EXPANDED = "bravo charlie delta\necho foxtrot"
HOLD = (800, 1950)
HANDLE_START = (455, 1628)
HANDLE_END = (515, 1805)
PAN_START = (750, 1940)
PAN_END = (810, 2117)
SOURCE = "EmulatorController.streamInputEvent TouchEvent"
TRACE = "DRAWER_TEXT_SELECTION "
TEXT_X = 47
TEXT_Y = 1507
LINE = 92
PANEL_Y = 1319


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read_json(path):
    return json.loads(path.read_text())


def ndjson(path):
    return [json.loads(line) for line in path.read_text().splitlines() if line]


def is_sha(value, size=64):
    return isinstance(value, str) and bool(re.fullmatch(rf"[0-9a-f]{{{size}}}", value))


def read_clipboard(raw):
    # Fixture text fits in the emulator Clipboard message's single short field.
    if len(raw) < 2 or raw[0] != 10 or raw[1] != len(raw) - 2 or raw[1] >= 128:
        raise ValueError("Expected one short Clipboard.text protobuf field")
    return raw[2:].decode()


def contains(rect, point):
    return (rect["x"] <= point[0] < rect["x"] + rect["width"]
            and rect["y"] <= point[1] < rect["y"] + rect["height"])


def copied_with_toolbar(receipt):
    response = receipt["response"]
    hit = response["data"]
    return response["success"] and hit["targetKind"] == "point" and any(
        item.get("label") == "Copy" and item.get("bundleId") == APP
        and item.get("visibleToUser") and item.get("hittable")
        and item.get("enabled") and contains(item["rect"], (hit["x"], hit["y"]))
        for item in receipt["toolbarNodes"]
    )


def right_handle_owned(raw, point):
    windows, state = raw.split("TouchStatesByDisplay:", 1)
    owners = re.findall(r"name='([^']+)', targetFlags=FOREGROUND[^\n]*Pointer\(id=\d+, FINGER\)", state)
    if len(owners) != 1 or " PopupWindow:" not in owners[0]:
        return False
    region = re.search(
        r"name=" + re.escape(owners[0]) + r",[^\n]*applicationInfo\.name=[^\n]*com\.helloworld"
        r"[^\n]*touchableRegion=\[(\d+),(\d+)\]\[(\d+),(\d+)\]", windows,
    )
    if not region:
        return False
    left, top, right, bottom = map(int, region.groups())
    return left <= point[0] < right and top <= point[1] < bottom


def image_measurement(path):
    with Image.open(path) as raw:
        if raw.size != (CROP[2], CROP[3] - CROP[1]):
            raise ValueError(f"Unexpected cropped screenshot dimensions: {path.name}")
        image = raw.convert("RGB")
    offset = TEXT_Y - CROP[1]
    channels = image.crop((TEXT_X, offset, 1033, offset + LINE * 3)).split()
    red, green, blue = (channel.point([255 if i == target else 0 for i in range(256)], "1")
                        for channel, target in zip(channels, (255, 160, 0), strict=True))
    mask = ImageChops.logical_and(ImageChops.logical_and(red, green), blue)
    lines = [mask.crop((0, line * LINE, mask.width, (line + 1) * LINE)).histogram()[255]
             for line in range(3)]
    y = next((n + CROP[1] for n in range(150)
              if image.getpixel((1050, n)) == (255, 255, 255)), None)
    handle_pixel = image.getpixel((HANDLE_START[0], HANDLE_START[1] - CROP[1]))
    return mask, lines, y, handle_pixel


def is_word(measurement):
    mask, lines, _, _ = measurement
    bounds = mask.getbbox()
    # The glyph run for bravo begins after 'alpha ' and occupies a single line.
    return (bounds is not None and 207 <= bounds[0] <= 211 and 380 <= bounds[2] <= 385
            and lines[0] > 13000 and lines[1:] == [0, 0])


def is_expanded(initial, measurement):
    initial_bounds = initial[0].getbbox()
    mask, lines, _, _ = measurement
    first_line = mask.crop((0, 0, mask.width, LINE)).getbbox()
    second_line = mask.crop((0, LINE, mask.width, LINE * 2)).getbbox()
    return (initial_bounds is not None and first_line is not None and second_line is not None
            and abs(first_line[0] - initial_bounds[0]) <= 2 and second_line[0] <= 3
            and lines[0] > initial[1][0] * 2 and lines[1] > 20000 and lines[2] == 0)


def same_mask(a, b):
    return a[0].tobytes() == b[0].tobytes()


def trace_events(path):
    return [(record["ts"], json.loads(record["msg"][len(TRACE):]))
            for record in ndjson(path)
            if record.get("src") == "client" and record.get("msg", "").startswith(TRACE)]


def still(events):
    for event in events:
        if event["kind"] == "open-request":
            return False
        if event["kind"] == "popup" and (event["swiping"] or not event["open"] or abs(event["y"]) > 0.1):
            return False
        if event["kind"] == "backdrop" and (event["swiping"] or abs(event["progress"]) > 0.001):
            return False
    return True


def contact_matches(events, mode, start, end, moved):
    touches = [event for event in events if event["kind"] == "touch"
               and event["mode"] == mode and event["scope"] == "plain-surface"]
    if len(touches) < 2:
        return False
    first, last = touches[0], touches[-1]
    middle = touches[1:-1]
    if first["phase"] != "start" or last["phase"] != "end" or bool(middle) != moved:
        return False
    if any(event["phase"] != "move" for event in middle):
        return False
    if any(event["prevented"] or not isinstance(event["nativeTarget"], int)
           or event["nativeTarget"] != first["nativeTarget"] for event in touches):
        return False
    if not first["timestamp"] < last["timestamp"]:
        return False
    scale = DENSITY / 160
    return all(abs(event[axis] * scale - point[i]) <= 2
               for event, point in ((first, start), (last, end))
               for i, axis in enumerate(("x", "y")))


def verify(root):
    identity = read_json(root / "identity.json")
    actions = read_json(root / "actions.json")
    copy_actions = read_json(root / "copy-actions.json")
    timeline = trace_events(root / "trace.ndjson")
    resolved = {entry["path"]: entry for entry in ndjson(root / "resolution.ndjson")
                if entry.get("platform") == "android"}
    packages = identity["packages"]
    checks = {}

    def check(name, passed):
        checks[name] = bool(passed)

    check("identity.fixture-apk-platform",
          identity["upstreamCommit"] == PIN and identity["fixtureSha256"] == digest(FIXTURE)
          and identity["apkBefore"] == APK == identity["apkAfter"]
          and is_sha(identity["sourceCommit"], 40) and is_sha(identity["bundleSha256"])
          and identity["app"] == APP and identity["avd"] == AVD and identity["api"] == 36
          and identity["serial"].startswith("emulator-") and tuple(identity["displaySize"]) == SCREEN
          and identity["density"] == DENSITY and tuple(identity["crop"]) == CROP
          and identity["reactNative"] == "0.88.1" and identity["renderer"] == "Fabric")

    archived_source, archived = next(
        ((source, record) for source, record in ARCHIVED_CAPTURES.items()
         if source == identity["sourceCommit"] or record["bundle"] == identity["bundleSha256"]
         or record["packs"]["react"] == packages["react"]["archive_sha256"]),
        (None, None),
    )
    bundle = root / "android.bundle"
    if bundle.is_file():
        check("identity.bundle", digest(bundle) == identity["bundleSha256"])
    else:
        check("identity.bundle", archived and identity["bundleSha256"] == archived["bundle"])
    check("identity.archives",
          all(is_sha(packages[name]["archive_sha256"]) and packages[name]["verified_regular_files"] > 0
              for name in ("react", "utils"))
          and (not archived or (identity["sourceCommit"] == archived_source
                                 and all(packages[name]["archive_sha256"] == sha
                                         for name, sha in archived["packs"].items()))))
    check("identity.native-public-resolution",
          all(resolved.get(f"node_modules/{name}/dist/native/@exports/{part}/index.js", {}).get("name")
              == f"{name}/{part}" for name, part in (("@rnbase-ui/react", "drawer"), ("@rnbase-ui/react", "host")))
          and any(path.startswith("node_modules/@rnbase-ui/utils/dist/native/") for path in resolved)
          and all(is_sha(entry["sha256"]) for entry in resolved.values())
          and all(resolved.get(f"node_modules/@rnbase-ui/react/{path}", {}).get("sha256")
                  == packages["react"]["runtime"].get(path)
                  and path in packages["react"]["runtime"] for path in RUNTIME))

    def interval(action, begin="pressuredAtMs", end="releasedAtMs"):
        start, finish = action[begin], action[end]
        return [event for ts, event in timeline if start <= ts <= finish + 250]

    ordered = (
        ("drawer-hold", "pressuredAtMs", "releasedAtMs"),
        ("drawer-handle", "pressuredAtMs", "releasedAtMs"),
        ("positive-drag", "beginMs", "endMs"),
        ("plain-hold", "pressuredAtMs", "releasedAtMs"),
        ("plain-handle", "pressuredAtMs", "releasedAtMs"),
    )
    timeline_bounds = [actions[name][timestamp] for name, start, end in ordered for timestamp in (start, end)]
    check("controls.separate-ordered-inputs", all(a < b for a, b in zip(timeline_bounds, timeline_bounds[1:])))

    measures = {}
    copies = {}
    for mode in ("drawer", "plain"):
        for kind in ("hold", "handle"):
            stem = f"{mode}-{kind}"
            action = actions[stem]
            for phase in ("before", "during", "after"):
                measures[stem, phase] = image_measurement(root / f"{stem}-{phase}.png")
            before, during, after = (measures[stem, phase] for phase in ("before", "during", "after"))
            events = interval(action)
            check(f"{stem}.input-receipt", action["source"] == SOURCE
                  and 250 <= action["releasedAtMs"] - action["pressuredAtMs"] <= 25000)
            check(f"{stem}.panel-stationary", all(frame[2] == PANEL_Y for frame in (before, during, after)))
            check(f"{stem}.initial-word-mask", is_word(before))
            if kind == "hold":
                check(f"{stem}.surface-contact",
                      tuple(action["coordinates"]) == HOLD and contact_matches(events, mode, HOLD, HOLD, False))
                check(f"{stem}.range-retained", same_mask(before, during) and same_mask(before, after))
            else:
                check(f"{stem}.handle-owner",
                      tuple(action["startPixels"]) == HANDLE_START and tuple(action["endPixels"]) == HANDLE_END
                      and before[3] == (0, 133, 119) and right_handle_owned(
                          (root / f"{stem}-input-dispatch.txt").read_text(), HANDLE_START))
                check(f"{stem}.range-expanded", is_expanded(before, during) and is_expanded(before, after))
                check(f"{stem}.no-fabric-touch", not any(event["kind"] == "touch" for event in events))
            check(f"{stem}.no-drawer-swipe", still(events))
            # The original plain-hold replay recorded pixel equality. Its Copy was
            # taken after the subsequent handle drag, so no earlier plain Copy is required.
            if stem != "plain-hold" or (root / f"{stem}.clipdata").exists():
                copied = read_clipboard((root / f"{stem}.clipdata").read_bytes())
                copies[stem] = copied
                check(f"{stem}.copy-toolbar-hit", copied_with_toolbar(copy_actions[stem]))
                check(f"{stem}.native-copy",
                      copied == (WORD if kind == "hold" else EXPANDED))

    drawer_nodes = read_json(root / "drawer-snapshot.json")["data"]["nodes"]
    plain_nodes = read_json(root / "plain-snapshot.json")["data"]["nodes"]
    control_nodes = read_json(root / "control-snapshot.json")["data"]["nodes"]

    def node(nodes, name):
        return next((item for item in nodes if item.get("identifier") == name), {})

    check("controls.matched-native-hosts",
          node(drawer_nodes, "mode").get("label") == "drawer" and node(plain_nodes, "mode").get("label") == "plain"
          and bool(node(drawer_nodes, "popup")) and not node(plain_nodes, "popup")
          and bool(node(plain_nodes, "ordinary-panel"))
          and node(drawer_nodes, "popup")["rect"] == node(plain_nodes, "ordinary-panel")["rect"]
          and node(drawer_nodes, "paragraph").get("label") == node(plain_nodes, "paragraph").get("label") == PARAGRAPH
          and node(drawer_nodes, "paragraph")["rect"] == node(plain_nodes, "paragraph")["rect"]
          and node(drawer_nodes, "plain-surface")["rect"] == node(plain_nodes, "plain-surface")["rect"])
    check("controls.matched-hold-and-handle-ranges",
          all(same_mask(measures[f"drawer-{kind}", "after"], measures[f"plain-{kind}", "after"])
              for kind in ("hold", "handle")) and copies["drawer-handle"] == copies["plain-handle"])

    drag = actions["positive-drag"]
    response = drag["response"]["data"]
    events = interval(drag, "beginMs", "endMs")
    popup = [event for event in events if event["kind"] == "popup"]
    peak = max((event["y"] for event in popup if event["swiping"]), default=0)
    check("controls.positive-surface-pan",
          drag["response"]["success"] and response["executionProfile"] == "timed-pan"
          and response["backend"] == "android-helper" and response["pointerCount"] == 1
          and response["durationMs"] == 1300 and response["injectedEvents"] > 5
          and (response["from"]["x"], response["from"]["y"]) == PAN_START
          and (response["to"]["x"], response["to"]["y"]) == PAN_END
          and contact_matches(events, "drawer", PAN_START, PAN_END, True))
    check("controls.positive-drawer-motion", 60 <= peak <= 70)
    check("controls.positive-backdrop-swiping",
          any(event["kind"] == "backdrop" and event["swiping"] and event["progress"] > 0
              for event in events))
    check("controls.positive-returns-open",
          bool(popup) and popup[-1]["open"] and not popup[-1]["swiping"]
          and abs(popup[-1]["y"]) <= 0.1
          and not any(event["kind"] == "open-request" for event in events)
          and bool(node(control_nodes, "popup")) and not any(item.get("label") == "Copy" for item in control_nodes))

    return {
        "sourceCommit": identity["sourceCommit"],
        "checks": checks,
        "observed": {
            "copiedOffsets": {name: [PARAGRAPH.find(value), PARAGRAPH.find(value) + len(value)]
                              for name, value in copies.items() if value in PARAGRAPH},
            "retainedHighlightPixels": measures["drawer-hold", "during"][1][0],
            "panelTopPixels": measures["drawer-handle", "after"][2],
            "positivePanPeakPoints": peak,
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("receipts", type=Path, nargs="?", default=HERE / "retained")
    args = parser.parse_args()
    try:
        report = verify(args.receipts)
    except (ValueError, OSError, KeyError, TypeError) as error:
        print(f"Invalid device receipts: {error}", file=sys.stderr)
        return 1
    print(json.dumps(report, indent=2))
    return int(not all(report["checks"].values()))


if __name__ == "__main__":
    sys.exit(main())
