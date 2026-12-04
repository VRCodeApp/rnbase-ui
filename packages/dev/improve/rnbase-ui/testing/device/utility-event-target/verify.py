"""Verify the utility's event target during and after dispatch on iOS."""
import hashlib
import json
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent


def verify(result):
    assert result["identity"]["fixtureSha256"] == hashlib.sha256((HERE / "App.jsx.template").read_bytes()).hexdigest()
    assert result["identity"]["runtime"]["fabric"] and result["identity"]["runtime"]["hermes"]
    target = result["utilityExport"]
    assert target["entry"] == "@rnbase-ui/utils/shadowDom"
    assert target["module"] == "dist/native/shadowDom.js"
    assert len(target["sha256"]) == 64
    assert result["restored"] == {"fileHashesMatch": True, "metroExit": 0, "power": "Shutdown"}
    assert [t["control"] for t in result["trials"]] == ["child", "sibling", "dispatch"]
    for trial in result["trials"][:2]:
        assert trial["events"] == [{"event": "touch", "value": {
            "current": "parent", "target": trial["control"], "hasComposedPath": True,
        }}]
    during, after = result["trials"][2]["events"]
    assert during["event"] == "during" and after["event"] == "after"
    data = during["value"]
    assert data["sameEvent"] and data["current"] == "parent"
    assert data["target"] == data["differentFallback"] == "child"
    assert data["path"][:2] == ["child", "parent"] and data["path"][-1] == "#document"
    assert after["value"]["pathLength"] == 0 and after["value"]["current"] is None
    assert after["value"]["target"] == "child"


if __name__ == "__main__":
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE / "observations.json"
    verify(json.loads(path.read_text()))
    print("Verified both touch destinations and the target before and after dispatch.")
