"""Replay a cache-only Avatar error, or verify the saved iOS and HTTP observations."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import time

HERE = Path(__file__).resolve().parent
PHASES = ("seed", "warm", "miss", "reload", "valid-warm")


def lines(path):
    return [json.loads(line) for line in path.read_text().splitlines()]


def verify(trial):
    checkpoints = trial["checkpoints"]
    assert list(checkpoints) == list(PHASES)
    events = trial["events"]
    assert [e for e in events if e["event"] == "runtime"][0]["fabric"]
    assert [checkpoints[p]["requests"] for p in PHASES] == [1, 1, 1, 2, 2]
    assert [checkpoints[p]["hosts"] for p in PHASES] == [[], ["fallback"], ["fallback"], ["avatar"], ["avatar"]]
    requests = trial["requests"]
    assert len(requests) == 2 and requests[0]["path"] == requests[1]["path"]
    assert requests[0]["path"].endswith("/avatar.png")
    assert [(r["ordinal"], r["corrupt"]) for r in requests] == [(1, True), (2, False)]
    for phase in PHASES:
        local = [e for e in events if e.get("phase") == phase]
        statuses = [e["status"] for e in local if e["event"] == "status"]
        expected = [] if phase == "seed" else ["loading", "error" if phase in ("warm", "miss") else "loaded"]
        assert statuses == expected, (phase, statuses)
        cached, = [e["cached"] for e in local if e["event"] == "cache"]
        assert (cached is None if phase == "miss" else cached in ("memory", "disk", "disk/memory"))
        results = [e for e in local if e["event"] in ("image-error", "image-load")]
        assert len(results) == 1
        if phase in ("seed", "warm"):
            assert "Error decoding image data" in results[0]["error"]
        elif phase == "miss":
            assert results[0]["error"] == "resource unavailable"
        else:
            assert results[0]["event"] == "image-load"


def capture(session, requests_file):
    def device(*args):
        out = subprocess.check_output(["agent-device", *args, "--session", session, "--json"], timeout=90)
        result = json.loads(out)
        assert result["success"], result
        return result["data"]

    def events():
        raw = subprocess.check_output(["stim", "logs", "--source", "client", "--grep", "^CACHED_ERROR ", "--json"])
        parsed = [json.loads(json.loads(l)["msg"].removeprefix("CACHED_ERROR ")) for l in raw.splitlines()]
        runtime = next((e for e in reversed(parsed) if e["event"] == "runtime"), None)
        return [e for e in parsed if runtime and e["session"] == runtime["session"]]

    checkpoints = {}
    for phase in PHASES:
        if checkpoints:
            device("press", "id=advance")
        for _ in range(60):
            observed = events()
            if any(e["event"] == "cache" and e["phase"] == phase for e in observed):
                break
            time.sleep(0.25)
        else:
            raise ValueError(f"No terminal image event for {phase}")
        snapshot = device("snapshot", "--raw")
        assert not snapshot.get("truncated")
        nodes = snapshot["nodes"]
        assert any(n.get("identifier") == "advance" and n.get("label") == phase for n in nodes)
        prefix = "/" + observed[0]["session"] + "/"
        requests = [r for r in lines(requests_file) if r["path"].startswith(prefix)]
        checkpoints[phase] = {
            "requests": len(requests),
            "hosts": [n["identifier"] for n in nodes if n.get("identifier") in ("avatar", "fallback")],
        }
    return {"checkpoints": checkpoints, "requests": requests, "events": observed}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--session", help="Open agent-device session on the seed phase")
    parser.add_argument("--requests", type=Path, help="JSON-lines output from serve.py")
    args = parser.parse_args()
    if args.session:
        if not args.requests:
            parser.error("--session requires --requests")
        verify(capture(args.session, args.requests))
    else:
        trial = json.loads((HERE / "receipt.json").read_text())
        assert trial["fixtureSha256"] == hashlib.sha256((HERE / "App.jsx.template").read_bytes()).hexdigest()
        verify(trial)
    print("Verified the cached decode error, cache miss, reload and successful cache-only load.")
