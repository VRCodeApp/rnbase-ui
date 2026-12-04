"""Check the observed NumberField edits and individual touch lifetimes."""
import hashlib
import json
from pathlib import Path


HERE = Path(__file__).resolve().parent


def values(rows, event):
    return [row["value"] for row in rows if row["event"] == event]


def verify_stepper(data):
    baseline, repair = data["baseline"], data["repair"]
    for receipt in (baseline, repair):
        assert receipt["ready"]["fabric"] and receipt["ready"]["hermes"]
        assert receipt["ready"]["formatToParts"] == "undefined"
        assert receipt["ready"]["format"] == "function"
        assert receipt["fixtureSha256"] == hashlib.sha256((HERE / "App.jsx.template").read_bytes()).hexdigest()
        assert "@rnbase-ui/react/number-field" in receipt["packages"]["react"]["publicNativeExports"]
    assert baseline["restoredSha256"] == repair["restoredSha256"]
    assert baseline["packages"]["react"]["archiveSha256"] != repair["packages"]["react"]["archiveSha256"]
    assert baseline["packages"]["utils"]["archiveSha256"] == repair["packages"]["utils"]["archiveSha256"]
    assert baseline["stack"][1]["fn"] == "formatPartsOf"
    assert baseline["stack"][1]["file"].endswith("/number-field/utils/parse.js")
    assert all(row.get("text") != "-" for row in baseline["trials"][-1]["events"])
    trials = {trial["action"]: trial["events"] for trial in repair["trials"]}
    previous = 0
    for name, step in (("tap-increase", 1), ("hold-increase", 1), ("hold-decrease", -1)):
        rows = trials[name]
        down, up = [r for r in rows if r["event"] in ("down", "up")]
        assert (down["contacts"], up["contacts"]) == (1, 0)
        assert down["identifier"] == up["identifier"] and down["timestamp"] < up["timestamp"]
        changes = values(rows, "change")
        assert len(changes) == 1 if name.startswith("tap") else len(changes) > 1
        assert changes == list(range(previous + step, changes[-1] + step, step))
        assert values(rows, "commit") == [changes[-1]]
        previous = changes[-1]
    assert [r["text"] for r in trials["dirty"] if r["event"] == "edit"] == ["", "-"]
    assert values(trials["dirty"], "change") == [None]
    vetoed, = [r for r in trials["vetoed-hold"] if r["event"] == "change"]
    assert vetoed["canceled"] and values(trials["vetoed-hold"], "commit") == []
    assert values(trials["fresh-tap"], "commit") == [vetoed["value"]]
    assert values(trials["edit-number"], "change") == [None, 2, 23]


if __name__ == "__main__":
    verify_stepper(json.loads((HERE / "stepper.json").read_text()))
    print("Verified the Hermes editing regression, both held directions, veto, and fresh tap.")
