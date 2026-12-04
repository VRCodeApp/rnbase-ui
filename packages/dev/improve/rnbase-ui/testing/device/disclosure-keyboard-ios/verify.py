"""Check the saved simulator checkpoints and packed source identities."""
import hashlib
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCENARIOS = ["accordion", "accordion-view", "collapsible", "disabled", "pressable"]
PHASES = ["initial", "tab", *(f"{key}-{n}-{edge}" for key in ["return", "space"]
                              for n in [1, 2] for edge in ["down", "up"]), "touch"]


def check(name, actual, expected):
    if actual != expected:
        raise ValueError(f"{name}: expected {expected!r}, received {actual!r}")


def verify(directory=HERE):
    identity = json.loads((directory / "identity.json").read_text())
    rows = [json.loads(line) for line in (directory / "observations.ndjson").read_text().splitlines()]
    expected = [(rev, scenario, phase) for rev in ["baseline", "repair"]
                for scenario in SCENARIOS for phase in PHASES]
    check("checkpoint order", [(r["build"], r["scenario"], r["phase"]) for r in rows], expected)
    fixture = hashlib.sha256((directory / "App.jsx.template").read_bytes()).hexdigest()
    for filename in ["measure.lldb", "key-edge.py"]:
        check(filename, hashlib.sha256((directory / filename).read_bytes()).hexdigest(), identity["probeSha256"][filename])
    for name, run in identity["runs"].items():
        check(name + " fixture", run["fixtureSha256"], fixture)
        check(name + " Full Keyboard Access", run["fullKeyboardAccess"], True)
        check(name + " commands", run["commands"], {"Move forward": "⇥", "Activate": "Space"})
        check(name + " runtime", [run["fabric"], run["hermes"]], [True, True])
        for part in ["accordion", "collapsible", "host"]:
            check(name + " " + part, run["packages"]["react"]["publicNativeExports"]["@rnbase-ui/react/" + part],
                  f"dist/native/@exports/{part}/index.js")
    baseline, repair = [identity["runs"][name] for name in ["baseline", "repair"]]
    check("restored product and preferences", baseline["restoredSha256"], repair["restoredSha256"])
    check("restored system preferences", baseline["systemPreferences"], repair["systemPreferences"])
    check("utils package", baseline["packages"]["utils"], repair["packages"]["utils"])
    if baseline["packages"]["react"]["archiveSha256"] == repair["packages"]["react"]["archiveSha256"]:
        raise ValueError("Expected separate React archives")
    for entry in baseline["treeAfterStart"][:2]:
        check("original Accordion accessibility node", entry.split(" ", 1)[1], '[text] "\ufffc"')
    for entry in repair["treeAfterStart"][:2]:
        check("repaired accessibility target", [entry["kind"], entry["label"], entry["hittable"]],
              ["button", "Trigger", True])
        rect = entry["rect"]
        if not (rect["x"] <= 80 < rect["x"] + rect["width"] and rect["y"] <= 137 < rect["y"] + rect["height"]):
            raise ValueError("The control tap falls outside the repaired trigger")
    for row in rows:
        build, scenario, phase = row["build"], row["scenario"], row["phase"]
        where = f"{build} {scenario} {phase}"
        old_header = build == "baseline" and scenario.startswith("accordion")
        opens = phase == "touch" and scenario in SCENARIOS[:3] and not old_header
        check(where + " focus", row["focus"], "none" if old_header else "trigger")
        check(where + " button", row["button"], True)
        check(where + " disabled", row["disabled"], scenario == "disabled")
        check(where + " expanded", row["expanded"], opens)
        check(where + " Fabric panel ref", row["mounted"], opens)
        check(where + " UIKit panel", [row["panelMounted"], row["panelVisible"]], [opens, opens])
        check(where + " disclosure callbacks", row["changes"], [True] if opens else [])
        check(where + " Pressable activations", row["presses"], int(phase == "touch" and scenario == "pressable"))
    return len(rows)


if __name__ == "__main__":
    print(f"Verified {verify()} simulator checkpoints")
