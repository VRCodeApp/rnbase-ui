"""Verify archive, event-order and host-ownership receipts for MenuRoot line 3423."""

import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tarfile


PIN = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
FILE = "packages/react/src/menu/root/MenuRoot.test.tsx"
BLOB = "deefcfd18e3ace6ec364a706ca1005a1da0b570f"
LINE = 3423
IDS = ("3423", "early", "ordinary", "unmounted")
MENU = "package/dist/native/menu/utils/useNativeMenuOpenMethod.native.js"
PORTAL = "package/dist/native/utils/popups/portal/NativePortalHost.native.js"


def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()


def read(file):
    return json.loads(file.read_text())


def digest(data):
    return hashlib.sha256(data).hexdigest()


def members(path):
    with tarfile.open(path) as tar:
        return {entry.name: digest(tar.extractfile(entry).read()) for entry in tar if entry.isfile()}


def status(exchange):
    result = read(exchange / "receipt.json")
    assert result["android"] == 0
    assert result["fabric"] == int(bool(result["failed"]))
    return result


def record(exchange, stage, expected_failures):
    result = status(exchange)
    assert result["passed"] == 4 - len(expected_failures)
    receipts = [json.loads(line) for line in (exchange / "resolution.ndjson").read_text().splitlines()]
    assert all(Path(row["resolved"]).is_relative_to(stage) for row in receipts)
    for export in ("menu", "dialog", "host"):
        assert any(row["request"] == f"@rnbase-ui/react/{export}" for row in receipts)
    data = {}
    for case in IDS:
        summary = read(exchange / f"menu-held-dialog-{case}-summary.json")
        failed = case in expected_failures
        assert (summary["title"] in result["failures"]) == failed
        steps = {step["label"]: step for step in summary["trace"]}
        down, move, up = (steps[name]["receipt"] for name in ("held down", "held move", "held up and compatibility click"))
        raw = [event for event in up["events"] if event["type"] in ("topTouchEnd", "topPointerUp", "topClick")]
        assert [event["type"] for event in raw] == ["topTouchEnd", "topPointerUp", "topClick"]
        touch, pointer, click = raw
        common = next(tag for tag in up["hitAncestors"] if tag in down["hitAncestors"])
        assert [event["tag"] for event in raw] == [down["hit"], move["hit"], common]
        assert up["hit"] == move["hit"] and common not in (down["hit"], up["hit"])
        duration = 199 if case == "early" else 200
        for phase, (packet, action, buttons, elapsed) in enumerate(((down, 0, 1, 0), (move, 2, 1, 160), (up, 1, 0, duration))):
            sample = packet["input"]
            assert (sample["action"], sample["buttons"], sample["source"], sample["tool"]) == (action, buttons, 8194, 3), phase
            assert sample["downTime"] == down["input"]["downTime"]
            assert sample["eventTime"] - sample["downTime"] == elapsed
        event_time = up["input"]["eventTime"]
        assert all(event["payload"]["timeStamp"] == event_time for event in raw)
        assert pointer["payload"]["pointerId"] == click["payload"]["pointerId"] == touch["payload"]["identifier"]

        delivered = [step for step in steps["held up and compatibility click"]["delivered"] if step["type"] in {event["type"] for event in raw}]
        assert [entry["tag"] for entry in delivered] == [event["tag"] for event in raw]
        current = {
            "title": summary["title"], "status": "failed" if failed else "passed", "elapsedMs": duration,
            "hits": {"trigger": down["hit"], "item": up["hit"], "commonAncestor": common},
            "points": {"down": down["input"]["point"], "up": up["input"]["point"]},
            "downPath": down["hitAncestors"], "upPath": up["hitAncestors"],
            "raw": [{"type": event["type"], "tag": event["tag"],
                     "pointerType": event["payload"].get("pointerType"),
                     "pointerId": event["payload"].get("pointerId", event["payload"].get("identifier"))} for event in raw],
            "delivered": delivered,
            "menuChanges": [[entry["open"], entry["reason"], entry["event"]["target"]] for entry in summary["menuChanges"]],
            "dialogChanges": [[entry["open"], entry["reason"], entry["event"]["target"]] for entry in summary["dialogChanges"]],
            "itemActivations": [entry["currentTarget"] for entry in summary["item"]],
        }
        if not failed and case in ("3423", "unmounted"):
            assert [row["dialogAfter"] for row in delivered] == [False, True, True]
            assert not delivered[-1]["menuBefore"] and delivered[-1]["dialogBefore"]
            visible = steps["held up and compatibility click"]["beforeCompatibility"]
            assert visible["dialogShown"] and visible["clickTargetAttached"]
            assert visible["menuItemAttached"] == (case == "3423")
            assert visible["menuItemShown"] is (False if case == "3423" else None)
            current["beforeCompatibility"] = visible
            outside = steps["independent outside up"]["receipt"]
            outside_down = steps["independent outside down"]["receipt"]
            assert outside["hit"] == outside_down["hit"] == current["dialogChanges"][0][2]
            assert outside["input"]["point"] == up["input"]["point"]
            assert outside["input"]["downTime"] == outside_down["input"]["downTime"] > event_time
            assert current["dialogChanges"] == [[False, "outside-press", outside["hit"]]]
            [close] = summary["dialogChanges"]
            assert close["event"] == next(evt["payload"] for evt in outside["events"] if evt["type"]=="topTouchEnd")
            current["outside"] = {"hit": outside["hit"], "point": outside["input"]["point"], "event": "topTouchEnd"}
            if case == "3423":
                finger = steps["independent finger up on trigger"]["receipt"]
                assert finger["hit"] == down["hit"] and finger["input"]["source"] == 4098
                current["freshTouch"] = {"hit": finger["hit"], "opened": steps["independent finger up on trigger"]["menu"]}
        data[case] = current
    return data


def main(root):
    stages = {lane: root / f"{lane}-pack" for lane in ("base", "final", "no-responder-match", "early-release", "late-owner")}
    archive_ids = {lane: {name: digest((stage / f"rnbase-ui-{name}-0.1.0.tgz").read_bytes()) for name in ("react", "utils")}
                   for lane, stage in stages.items()}
    assert len({value["utils"] for value in archive_ids.values()}) == 1
    final = members(stages["final"] / "rnbase-ui-react-0.1.0.tgz")
    for lane, stage in stages.items():
        archive = members(stage / "rnbase-ui-react-0.1.0.tgz")
        changed = {name for name in final.keys() | archive.keys() if final.get(name) != archive.get(name)}
        expected = {MENU}
        if lane == "base":
            expected |= {MENU.replace("dist/native/", "dist/").replace(".js", ".ts"),
                         MENU.replace("dist/native/", "dist/types/native/").replace(".js", ".d.ts")}
        elif lane == "late-owner":
            expected = {PORTAL}
        elif lane == "final":
            expected = set()
        assert changed == expected, (lane, changed)
        for member in (MENU, PORTAL):
            extracted = stage / "node_modules/@rnbase-ui/react" / member.removeprefix("package/")
            assert digest(extracted.read_bytes()) == archive[member]

    positive = record(root / "verified", stages["final"], set())
    controls = {lane: record(root / f"verified-{lane}", stages["base" if lane=="baseline" else lane], fails)
                for lane, fails in (("baseline", set(IDS)), ("no-responder-match", set(IDS)),
                                    ("early-release", {"early"}), ("late-owner", {"3423", "early", "unmounted"}))}
    for lane in ("baseline", "no-responder-match"):
        assert controls[lane]["3423"]["delivered"][0]["menuAfter"] is False
        assert controls[lane]["3423"]["menuChanges"][-1][1] == "trigger-press"
    assert controls["late-owner"]["3423"]["delivered"][-1]["dialogAfter"] is False
    assert controls["late-owner"]["3423"]["dialogChanges"][0][1] == "outside-press"

    upstream = ["-C", "repos/com/github/mui/base-ui"]
    assert git(*upstream, "rev-parse", f"{PIN}:{FILE}") == BLOB
    declaration = git(*upstream, "show", f"{PIN}:{FILE}").splitlines()[LINE-1]
    assert re.search(r"it\('([^']+)'", declaration).group(1) == positive["3423"]["title"]
    neighbor_totals = {lane: status(root/lane)["passed"] for lane in ("final-outside", "final-context", "final-ordinary", "final-dialog", "context-pointer-stock", "context-pointer-mac-policy")}
    assert list(neighbor_totals.values()) == [6, 5, 7, 6, 12, 12]
    renderer = read(root/"renderer-final.json")
    assert (renderer["numPassedTests"], renderer["numPassedTestSuites"], renderer["numFailedTests"]) == (57, 6, 0)
    return {"base": git("rev-parse", "3baf52c3"), "upstream": {"commit": PIN, "file": FILE, "blob": BLOB, "line": LINE},
            "platform": {"sdk": 35, "reactNative": "0.88.1", "source": "SOURCE_MOUSE"},
            "archives": archive_ids, "repaired": positive, "controls": controls,
            "neighbors": {"mounted": neighbor_totals, "renderer": {"passed": 57, "suites": 6}}}


if __name__ == "__main__":
    print(json.dumps(main(Path(sys.argv[1]).resolve()),indent=2))
