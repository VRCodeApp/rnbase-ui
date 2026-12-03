"""Verify packed Metro sources and extract the fixture and TalkBack boundary receipts."""

import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
import tarfile


PACKAGE_PREFIX = "node_modules/@rnbase-ui/"
SPEAK = re.compile(
    r'SpeechControllerImpl: Speaking fragment text="(.*?)", utteranceId=(talkback_\d+),'
    r'.* subtype:(TYPE_[A-Z_]+) displayId:\d+ time:(\d+)'
)
EVENT = re.compile(
    r'A11yEventDumper: AccessibilityEvent\s+(TYPE_[A-Z_]+)\b.*? time=(\d+) '
    r' class="([^"]+)"  package="com\.helloworld"(.*)'
)
COMPLETED = re.compile(r'Received utterance completed for "(talkback_\d+)", returned true')
CONTENT_CHANGE = re.compile(r"ContentChangeTypes=([A-Z_,]+)")
BASELINE_PHRASES = {
    "stock-text": ["Saffron island baseline", "Cedar valley changed"],
    "empty-initial": [],
    "empty-appears": [],
    "empty-custom": ["Velvet canyon empty"],
    "status-initial": [],
    "status-appears": [],
    "status-custom": ["Silver meadow ready"],
    "status-rapid": [],
    "status-unmount": [],
    "stock-request": ["Topaz thunder control"],
}
CANDIDATE_PHRASES = {
    **BASELINE_PHRASES,
    "empty-initial": ["Juniper orchard empty"],
    "empty-appears": ["Cobalt glacier vacant"],
    "status-initial": ["Marble lantern ready"],
    "status-appears": ["Copper harbor searching"],
    "status-rapid": ["Apricot river starting", "Indigo summit finished"],
    "status-unmount": ["Quartz forest brief"],
}


def digest(data):
    return sha256(data).hexdigest()


def lines(path):
    return [json.loads(line) for line in path.read_text().splitlines()]


def map_sources(source_map):
    if "sections" in source_map:
        for section in source_map["sections"]:
            yield from map_sources(section["map"])
    else:
        assert len(source_map["sources"]) == len(source_map["sourcesContent"])
        yield from zip(source_map["sources"], source_map["sourcesContent"])


def identity(lane, fixture):
    assert (lane / "map-http.txt").read_text().strip() == "200"
    staged = lane / "app"
    bundled = dict(map_sources(json.loads((lane / "index.map").read_text())))

    def source(path):
        matches = [text for key, text in bundled.items() if key == path or key.endswith("/" + path)]
        assert len(matches) == 1 and matches[0] is not None, path
        return matches[0].encode()

    assert source("App.tsx") == (staged / "App.tsx").read_bytes() == fixture.read_bytes()
    resolution = {
        row["path"]: row["sha256"] for row in lines(staged / "resolution.ndjson")
        if row["platform"] == "android"
    }
    checked = {}
    archives = {}
    for name in ("react", "utils"):
        archive = lane / "packs" / f"{name}.tgz"
        archives[name] = digest(archive.read_bytes())
        prefix = PACKAGE_PREFIX + name + "/"
        with tarfile.open(archive) as packed:
            for path, expected in resolution.items():
                if not path.startswith(prefix):
                    continue
                member = packed.extractfile("package/" + path.removeprefix(prefix))
                assert member is not None, path
                data = member.read()
                assert digest(data) == expected and data == (staged / path).read_bytes() == source(path), path
                checked[path.removeprefix(PACKAGE_PREFIX)] = expected

    assert len(checked) == len(resolution)
    names = ("@exports/combobox/index.js", "ComboboxEmpty.native.js", "ComboboxStatus.native.js",
             "useNativeLiveRegionAnnouncement.native.js", "rn-host.native.js")
    modules = {path: value for path, value in checked.items() if path.endswith(names)}
    assert len(modules) == len(names), modules
    return {"sourceCommit": (lane / "source.txt").read_text().strip(), "archives": archives,
            "fixtureSha256": digest(fixture.read_bytes()), "checkedNativeModules": len(checked),
            "regionModules": modules}, checked


def observations(lane):
    assert json.loads((lane / "trials-complete.json").read_text())["success"]
    assert not (lane / "stim-errors.ndjson").read_bytes()
    assert "Bound services:{Service[label=TalkBack" in (lane / "accessibility-before.txt").read_text()
    assert "Bound services:{Service[label=TalkBack" in (lane / "accessibility-after.txt").read_text()
    trace = [json.loads(row["msg"].split(" ", 1)[1]) for row in lines(lane / "fixture.ndjson")]
    assert any(row["event"] == "reader" and row["enabled"] for row in trace)
    names = list(dict.fromkeys(row["name"] for row in trace if row["event"] == "commit"))
    assert trace and len(names) == 10, names
    text = {row["text"] for row in trace if row["event"] == "commit" and row["text"]}

    os_events = {}
    spoken = []
    completed = set()
    for line in (lane / "talkback.raw.log").read_text().splitlines():
        if match := EVENT.search(line):
            ms = round(float(line.split()[0]) * 1000)
            kind, event_time, class_name, details = match.groups()
            types = CONTENT_CHANGE.search(line)
            os_events[(kind, event_time)] = (ms, class_name, details.strip(),
                                            types[1].split(",") if types else [])
        if match := SPEAK.search(line):
            phrase, utterance, kind, event_time = match.groups()
            if phrase in text:
                ms = round(float(line.split()[0]) * 1000)
                spoken.append((ms, phrase, utterance, kind, event_time))
        if match := COMPLETED.search(line):
            completed.add(match[1])

    trials = {}
    for index, name in enumerate(names):
        commits = [row for row in trace if row["event"] == "commit" and row["name"] == name]
        phrases = set(row["text"] for row in commits) - {"", None}
        next_name = names[index + 1] if index + 1 < len(names) else None
        stop_ms = (next(row["ms"] for row in trace if row.get("name") == next_name)
                   if next_name else float("inf"))
        content_events = sum(
            commits[0]["ms"] <= os_ms < stop_ms
            for (kind, _), (os_ms, _, _, _) in os_events.items()
            if kind == "TYPE_WINDOW_CONTENT_CHANGED"
        )
        speech = []
        for spoken_ms, phrase, utterance, kind, event_time in spoken:
            if phrase not in phrases:
                continue
            os_ms, view_class, details, changes = os_events[(kind, event_time)]
            speech.append({"text": phrase, "utteranceId": utterance, "spokenMs": spoken_ms,
                           "event": kind, "eventUptimeMs": int(event_time), "eventEpochMs": os_ms,
                           "eventClass": view_class, "contentChangeTypes": changes, "eventDetails": details,
                           "ttsCompleted": utterance in completed})
        trials[name] = {"commits": commits, "contentChangeEvents": content_events, "speech": speech}
    return {"screenReaderEnabled": True, "appsHadNoStimErrors": True,
            "applicationRequests": [row for row in trace if row["event"] == "request"],
            "trials": trials}


def verify_lane(observed, expected):
    assert [row["text"] for row in observed["applicationRequests"]] == ["Topaz thunder control"]
    assert observed["trials"].keys() == expected.keys()
    for name, phrases in expected.items():
        trial = observed["trials"][name]
        event = "TYPE_ANNOUNCEMENT" if name == "stock-request" else "TYPE_WINDOW_CONTENT_CHANGED"
        assert [item["text"] for item in trial["speech"]] == phrases, name
        assert all(item["ttsCompleted"] and item["event"] == event for item in trial["speech"]), name
        if name in {"stock-request", "status-unmount"}:
            continue
        update, repeat = (next(row for row in trial["commits"] if row["step"] == step) for step in (1, 2))
        assert update["sameHost"] and repeat["sameHost"] and update["text"] == repeat["text"], name
        assert all(row["eventEpochMs"] < repeat["ms"] for row in trial["speech"]), name

    rapid = next(row for row in observed["trials"]["status-rapid"]["commits"] if row["step"] == 1)
    assert rapid["sameHost"] and 0 < rapid["elapsedSinceAttach"] < 200
    removal = next(row for row in observed["trials"]["status-unmount"]["commits"] if row["step"] == 1)
    assert removal["text"] is None and 0 < removal["elapsedSinceAttach"] < 200
    assert all(row["eventEpochMs"] < removal["ms"]
               for row in observed["trials"]["status-unmount"]["speech"])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", type=Path)
    parser.add_argument("--candidate", default="fixed", help="directory name for the final replay")
    args = parser.parse_args()
    fixture = Path(__file__).resolve().parents[2] / "native-conformance/combobox-talkback-device-fixture.tsx"
    report = {}
    modules = {}
    for name, directory in (("baseline", "baseline"), ("candidate", args.candidate)):
        lane = args.run / directory
        packed, modules[name] = identity(lane, fixture)
        observed = observations(lane)
        verify_lane(observed, BASELINE_PHRASES if name == "baseline" else CANDIDATE_PHRASES)
        report[name] = {"packed": packed, **observed}
    assert modules["baseline"].keys() == modules["candidate"].keys()
    report["changedBundledModules"] = [path for path, digest_ in modules["baseline"].items()
                                       if modules["candidate"][path] != digest_]
    report["upstreamCommit"] = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
    report["restoration"] = json.loads((args.run / "release/restoration.json").read_text())
    report["restoration"]["readOnlyDiskMatched"] = all(
        line.endswith(": OK") for line in (args.run / "release/avd.check").read_text().splitlines()
    )
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
