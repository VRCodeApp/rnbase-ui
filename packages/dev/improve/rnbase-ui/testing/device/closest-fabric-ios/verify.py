"""Verify the baseline and repaired iPhone Fabric selector observations."""
import hashlib
import json
from pathlib import Path


HERE = Path(__file__).resolve().parent


def verify(observations):
    fixture_sha = hashlib.sha256((HERE / "App.jsx.template").read_bytes()).hexdigest()
    for name, matches in (("baseline", False), ("candidate", True)):
        run = observations[name]
        identity = run["identity"]
        assert identity["fixtureSha256"] == fixture_sha
        assert identity["reactNativeVersion"] == "0.88.1"
        assert identity["runtime"]["fabric"] and identity["runtime"]["hermes"]
        assert run["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
        assert [trial["event"] for trial in run["trials"]] == ["attached", "touch", "detached"]
        attached, touch, detached = [trial["value"] for trial in run["trials"]]
        invalid_selector = "SyntaxError" if matches else None
        assert attached == {
            "textNodeType": 3,
            "textNodeValue": "target",
            "textParentIsParagraph": True,
            "nearestButton": matches,
            "fartherButtonMatches": matches,
            "appRootMatches": matches,
            "dataTestIdMatches": matches,
            "wrongDataTestIdIsNull": True,
            "surfaceRootMatches": matches,
            "invalidSelector": invalid_selector,
        }
        assert touch == {
            "sourceIsTarget": True,
            "currentIsButton": True,
            "nearestButton": matches,
        }
        assert detached == {
            "isConnected": False,
            "parentIsNull": True,
            "ownerIsDocument": True,
            "appRootMatches": matches,
            "surfaceRootMatches": matches,
            "detachedClassIsNull": True,
            "detachedSurfaceIsNull": True,
            "invalidSelector": invalid_selector,
        }
    assert observations["baseline"]["device"] == observations["candidate"]["device"]
    assert observations["baseline"]["retainedSha256"] == observations["candidate"]["retainedSha256"]


if __name__ == "__main__":
    verify(json.loads((HERE / "observations.json").read_text()))
    print("Both packed iPhone Fabric selector runs verified.")
