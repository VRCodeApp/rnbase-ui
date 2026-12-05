"""Verify the current archive replay and the stock UIKit controls."""

import hashlib
import json
from pathlib import Path
import re
import subprocess


HERE = Path(__file__).resolve().parent
PIN = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
SCENARIOS = ["accordion", "accordion-view", "collapsible", "disabled", "pressable"]
PHASES = [
    "initial",
    "tab",
    *(f"{key}-{n}-{edge}" for key in ("return", "space") for n in (1, 2) for edge in ("down", "up")),
    "touch",
]


def read_rows(filename):
    return [json.loads(line) for line in (HERE / filename).read_text().splitlines()]


def verify_pin():
    root = Path(subprocess.check_output(["git", "rev-parse", "--show-toplevel"], cwd=HERE, text=True).strip())
    upstream = root / "repos/com/github/mui/base-ui"
    for component, declarations in {
        "Accordion": {
            492: "key: $key toggles the Accordion open state with $triggerKind triggers",
            540: "opens and closes on Space keyup when rendering $triggerKind triggers",
        },
        "Collapsible": {
            347: "key: $key does not toggle or call onOpenChange when disabled",
            372: "key: $key should toggle the Collapsible",
        },
    }.items():
        path = f"packages/react/src/{component.lower()}/root/{component}Root.test.tsx"
        lines = subprocess.check_output(["git", "show", f"{PIN}:{path}"], cwd=upstream, text=True).splitlines()
        for registration, title in declarations.items():
            assert "it.each(" in lines[registration - 1], (path, registration)
            assert f"'{title}'" in "\n".join(lines[registration:registration + 8]), (path, title)


def verify_fabric():
    identity = json.loads((HERE / "fabric-identity.json").read_text())
    archived_fixture = hashlib.sha256((HERE.parent / "App.jsx.template").read_bytes()).hexdigest()
    assert identity["source"] == "44fa4c3c7326acaf1f7c96dc07285322575e830e"
    assert identity["fixtureSha256"] == archived_fixture
    assert identity["runtime"]["fabric"] and identity["runtime"]["hermes"]
    exports = identity["packages"]["react"]["publicNativeExports"]
    for name in ("accordion", "collapsible", "host"):
        assert exports[f"@rnbase-ui/react/{name}"] == f"dist/native/@exports/{name}/index.js"
    rows = read_rows("fabric-observations.ndjson")
    assert [(row["scenario"], row["phase"]) for row in rows] == [
        (scene, phase) for scene in SCENARIOS for phase in PHASES
    ]
    for row in rows:
        scene, phase = row["scenario"], row["phase"]
        opened = scene in SCENARIOS[:3] and phase == "touch"
        assert (row["expanded"], row["mounted"], row["changes"]) == (opened, opened, [True] if opened else []), row
        assert row["presses"] == int(scene == "pressable" and phase == "touch"), row
        if phase in ("tab", "touch"):
            native = row["native"]
            assert (native["trigger"], native["focus"], native["focusClass"]) == (
                "RCTViewComponentView", "trigger", "RCTViewComponentView",
            ), row
            assert (native["button"], native["disabled"]) == ("1", str(int(scene == "disabled"))), row
            assert native["panelMounted"] == native["panelVisible"] == str(int(opened)), row
    return len(rows)


def verify_uikit():
    rows = read_rows("uikit-observations.ndjson")
    by_case = {}
    for row in rows:
        by_case.setdefault(row["case"], []).extend(row["events"])
    assert by_case["off-touch-stock"].count("Stock first primaryAction") == 1
    for key, code in (("i", 12), ("space", 44), ("return", 40)):
        for edge, phase in (("down", 0), ("up", 3)):
            assert any(event.startswith(f"window press - {code}:{phase}:") for event in by_case[f"off-editor-{key}-{edge}"])
    assert "editor input I" in by_case["off-editor-i-down"]
    assert "editor return" in by_case["off-editor-return-down"]
    on_events = [event for label, events in by_case.items() if not label.startswith("off-") for event in events]
    assert not any(re.search(r"\b44:[0-9]+:", event) for event in on_events)
    assert not any(event.endswith(("primaryAction", "touchUpInside", "accessibilityActivate")) for event in on_events)
    assert any(event.startswith("window press Stock first 40:0:") for event in on_events)
    assert any(event.startswith("window press Stock first 40:3:") for event in on_events)
    assert "resign active" in by_case["on-cancel-background"]
    assert "focus Stock first -> -" in by_case["on-cancel-background"]
    assert "focus - -> Stock first" in by_case["on-cancel-foreground"]
    assert "focus - -> Accessible View" in by_case["preferred-start-view"]
    assert any(event.startswith("view began 40:0:") for event in by_case["preferred-view-return"])
    assert any(event.startswith("view ended 40:3:") for event in by_case["preferred-view-return"])
    assert "focus - -> Stock next" in by_case["preferred-start-unrelated"]
    assert "focus - -> Stock first" in by_case["preferred-start-disabled"]
    assert "focus - -> Accessible View" in by_case["priority-start-view"]
    assert "priority command space" not in on_events
    assert "priority command return" in by_case["priority-view-1-return-down"]
    assert on_events.count("priority command return") == 4
    return len(rows)


if __name__ == "__main__":
    verify_pin()
    print(f"Verified four pinned declarations, {verify_fabric()} Fabric checkpoints, and {verify_uikit()} UIKit checkpoints")
