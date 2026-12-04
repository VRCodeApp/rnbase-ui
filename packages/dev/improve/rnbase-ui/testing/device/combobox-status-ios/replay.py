"""Verify recorded iPhone evidence or replay the six phases in an open device session."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import time

HERE = Path(__file__).resolve().parent
PHASES = (
    ("original", "Searching…", 1),
    ("hidden", "Draft", 0),
    ("revealed", "Draft", 1),
    ("closed", "Draft", 0),
    ("hidden-update", "Finished", 0),
    ("reopened", "Finished", 1),
)


def verify(run, build):
    observations = run["observations"]
    assert run["fabric"]
    assert run["exposedStatusHosts"] == {phase: number for phase, _, number in PHASES}
    samples = [entry for entry in observations if entry["event"] == "sample"]
    assert [(e["phase"], e["checkpoint"]) for e in samples] == [
        (phase, checkpoint) for phase, _, _ in PHASES for checkpoint in ("mounted", "after-delay")
    ]
    assert all(e["connected"] and e["control"] == "Control\u2060" for e in samples)
    for index, (_, message, _) in enumerate(PHASES):
        first, later = samples[2 * index:2 * index + 2]
        assert first["text"] == later["text"] == message
        assert first["tag"] == later["tag"] and later["elapsed"] >= 200
    assert samples[0]["tag"] != samples[2]["tag"]
    assert len({entry["tag"] for entry in samples[2:]}) == 1
    announced = [(e["phase"], e["message"], e["queue"]) for e in observations
                 if e["event"] == "announcement"]
    first, second = ("hidden", "hidden-update") if build == "baseline" else ("revealed", "reopened")
    assert announced == [("original", "Searching…", True), (first, "Draft", True), (second, "Finished", True)]


def capture(session):
    def device(*args):
        out = subprocess.check_output(["agent-device", *args, "--session", session, "--json"], timeout=90)
        result = json.loads(out)
        assert result["success"], result
        return result["data"]

    def events():
        out = subprocess.check_output(["stim", "logs", "--source", "client", "--grep", "^STATUS_IOS ", "--json"])
        return [json.loads(json.loads(line)["msg"].removeprefix("STATUS_IOS ")) for line in out.splitlines()]

    exposed = {}
    for phase, _, _ in PHASES:
        if exposed:
            device("press", "id=advance")
        snapshot = device("snapshot", "--raw")
        assert not snapshot.get("truncated")
        nodes = snapshot["nodes"]
        assert any(n.get("identifier") == "advance" and n.get("label") == phase for n in nodes)
        exposed[phase] = sum(n.get("identifier") == "status" for n in nodes)
        for _ in range(40):
            recorded = events()
            runtime = next((e for e in reversed(recorded) if e["event"] == "runtime"), None)
            current = [e for e in recorded if runtime and e["session"] == runtime["session"]]
            if any(e["phase"] == phase and e.get("checkpoint") == "after-delay" for e in current):
                break
            time.sleep(0.2)
        else:
            raise ValueError(f"Missing 200 ms sample for {phase}")
    return {"fabric": runtime["fabric"], "observations": current, "exposedStatusHosts": exposed}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--session", help="agent-device session open at the original phase")
    parser.add_argument("--build", choices=["baseline", "candidate"], default="candidate")
    args = parser.parse_args()
    if args.session:
        verify(capture(args.session), args.build)
    else:
        receipt = json.loads((HERE / "receipt.json").read_text())
        digest = hashlib.sha256((HERE / "App.jsx.template").read_bytes()).hexdigest()
        for build in ("baseline", "candidate"):
            run = receipt[build]
            verify(run, build)
            assert run["fixtureSha256"] == digest
        before, after = receipt["baseline"], receipt["candidate"]
        assert before["restoredSha256"] == after["restoredSha256"]
        assert before["packages"]["utils"] == after["packages"]["utils"]
        assert before["packages"]["react"]["archiveSha256"] != after["packages"]["react"]["archiveSha256"]
    print("Verified the iOS status text, retained host, exposure, and queued announcements.")
