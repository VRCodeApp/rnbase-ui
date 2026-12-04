"""Check the positive iOS replay and both isolated archive controls."""
import hashlib
import json
from pathlib import Path


HERE = Path(__file__).resolve().parent
tags = dict(
    view="RN:View",
    pressable="RN:View",
    input="RN:TextInput",
    text="RN:Paragraph",
    image="RN:Image",
    scroll="RN:ScrollView",
)
classes = {
    "default": [{"test-class"}, {"not-test-class", "second-class"}, set(), set()],
    "element": [
        {"component-classname", "render-prop-classname"},
        {"not-component-classname", "not-render-prop-classname"},
        {"not-render-prop-classname"},
        {"not-component-classname"},
    ],
    "resolved": [
        {"conditional-component-classname", "render-prop-classname"},
        {"not-conditional-component-classname", "not-render-prop-classname"},
        {"not-render-prop-classname"},
        {"not-conditional-component-classname"},
    ],
}
tokens = set.union({"classname", "missing"}, *(phase for mode in classes.values() for phase in mode))
custom = [
    {"element": "render-prop-classname component-classname", "callback": "conditional-component-classname"},
    {"element": "not-render-prop-classname not-component-classname", "callback": "not-conditional-component-classname"},
    {"element": "not-render-prop-classname"},
    {"element": "not-component-classname", "callback": "not-conditional-component-classname"},
]


def verify(report, mode):
    identity = report["identity"]
    assert identity["runtime"]["fabric"] and identity["runtime"]["hermes"]
    assert identity["fixtureSha256"] == hashlib.sha256((HERE / "App.jsx.template").read_bytes()).hexdigest()
    assert identity["reactNativeVersion"] == "0.88.1"
    assert report["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
    assert [trial["phase"] for trial in report["trials"]] == list(range(4))
    for trial in report["trials"]:
        i = trial["phase"]
        assert trial["stateSeen"] and trial["customJsxRef"] and trial["customCallbackRef"]
        assert trial["customClasses"] == custom[i]
        assert trial["bareIdMatches"] and trial["bareClassAbsent"]
        assert trial["isSibling"] and trial["siblingClassAbsent"]
        assert trial["siblingCombinator"] == (i < 2 if mode == "current" else mode == "stale" and i == 0)
        rows = {row["id"]: row for row in trial["rows"]}
        assert len(trial["rows"]) == 20
        assert set(rows) == {f"{host}/{case}" for host in tags for case in classes} | {
            "custom/element", "custom/callback",
        }
        for name, row in rows.items():
            host, case = name.split("/")
            assert row["tag"] == tags.get(host, "RN:View"), row
            assert row["connected"] and row["sameRef"], row
            assert row["classList"] is False and row["className"] is None and row["classAttribute"] is None, row
            assert row["fromRender"] == (host != "custom" and case != "default"), row
            expected = set()
            if host != "custom" and mode != "unregistered":
                expected = classes[case][0 if mode == "stale" else i]
            assert set(row["matches"]) == expected, (mode, i, row)
            assert set(row["none"]) == tokens - expected, (mode, i, row)


if __name__ == "__main__":
    reports = json.loads((HERE / "observations.json").read_text())
    for mode in ("current", "stale", "unregistered"):
        verify(reports[mode], mode)
    assert len({r["identity"]["packages"]["react"]["archiveSha256"] for r in reports.values()}) == 1
    assert len({r["identity"]["packages"]["utils"]["archiveSha256"] for r in reports.values()}) == 3
    assert len({r["identity"]["mapSha256"] for r in reports.values()}) == 3
    print("iOS verified 80 observations per archive and both registration controls")
