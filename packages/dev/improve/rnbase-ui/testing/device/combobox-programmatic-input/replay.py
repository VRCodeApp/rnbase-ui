import argparse
import json
import os
from pathlib import Path
import subprocess


TAG = "[combobox-programmatic-device] "
TEXT = "Darlinghurst"
TYPED = TEXT + "X"


def simctl(*args):
    return subprocess.check_output(["xcrun", "simctl", *args], text=True)


def verify(records, source):
    assert records[0] == {"event": "source", "source": source}, records
    results = {}
    for mode in ("stock", "uncontrolled-host"):
        rows = [row for row in records if row.get("mode") == mode]
        focus = next(row for row in rows if row["event"] == "focus")
        assert focus["actual"] and focus["registry"] and focus["target"] == focus["tag"], focus
        commands = [row for row in rows if row["event"] == "command"]
        assert [(row["eventCount"], row["text"]) for row in commands] == [(-1, "Sydney"), (0, TEXT)], rows
        assert all(row["tag"] == row["rawTag"] == focus["tag"] for row in commands), rows
        assert all(row["event"] != "editor-press" for row in rows), rows

        key, = (row for row in rows if row["event"] == "key")
        change, = (row for row in rows if row["event"] == "change")
        query, = (row for row in rows if row["event"] == "input-value")
        opened, = (row for row in rows if row["event"] == "open" and row["open"])
        assert key["key"] == "X" and rows.index(commands[1]) < rows.index(key), rows
        assert all(row["event"] not in {"change", "input-value", "open", "selection"}
                   for row in rows[:rows.index(key)]), rows
        assert rows.index(key) < min(rows.index(row) for row in (change, query, opened)), rows
        assert rows.index(change) < rows.index(query) < rows.index(opened), rows
        assert all(row["text"] == TYPED and row["target"] == focus["tag"] for row in (change, query, opened)), rows
        assert all(row["eventCount"] == 1 for row in (change, query, opened)), rows
        assert change["eventId"] == query["eventId"] == opened["eventId"], rows
        assert query["value"] == TYPED and query["reason"] == opened["reason"] == "input-change", rows
        assert "inputType" not in change["fields"], change
        results[mode] = {"focus": focus, "commands": commands, "change": change, "open": opened}
    return results


def verify_tree(tree, open):
    identifiers = {node.get("identifier") for node in tree["nodes"]}
    assert ("list" in identifiers) == open, tree
    assert ("darlinghurst" in identifiers) == open, tree


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("run", type=Path)
    parser.add_argument("--udid", required=True)
    parser.add_argument("--app-id", required=True)
    args = parser.parse_args()
    run = args.run.resolve()
    metro = json.loads((run / "metro.json").read_text())
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}

    def device(name, *command):
        result = subprocess.run(
            ["agent-device", *command, "--platform", "ios", "--udid", args.udid,
             "--session", "rnbase-programmatic-combobox", "--json"],
            env=env, capture_output=True, text=True, check=False,
        )
        (run / f"{name}.json").write_text(result.stdout)
        if result.returncode:
            raise RuntimeError(result.stderr + result.stdout)
        return json.loads(result.stdout)["data"]

    def state():
        runtimes = json.loads(simctl("list", "devices", "--json"))["devices"]
        return next(d["state"] for devices in runtimes.values() for d in devices if d["udid"] == args.udid)

    def expect_text(name, text):
        node = device(name, "get", "attrs", "id=editor")["node"]
        assert (node.get("value") or "") == text and node["focused"], node

    def closed(name):
        device(name, "wait", "absent", "id=darlinghurst", "5000")

    def run_scenario(mode):
        device(f"{mode}-ready", "wait", "text", mode, "10000")
        expect_text(f"{mode}-empty", "")
        closed(f"{mode}-initially-closed")
        device(f"{mode}-reject", "press", "id=invalid-count", "--settle")
        expect_text(f"{mode}-rejected-text", "")
        closed(f"{mode}-rejected-closed")

        device(f"{mode}-replace", "press", "id=set-text", "--settle")
        expect_text(f"{mode}-programmatic-text", TEXT)
        closed(f"{mode}-programmatic-closed")
        verify_tree(device(f"{mode}-programmatic-tree", "snapshot", "-i"), open=False)
        device(f"{mode}-programmatic-image", "screenshot", str(run / f"{mode}-programmatic.png"))

        device(f"{mode}-type", "type", "X")
        device(f"{mode}-typed-open", "wait", "id=darlinghurst", "5000")
        expect_text(f"{mode}-typed-text", TYPED)
        verify_tree(device(f"{mode}-typed-tree", "snapshot", "-i"), open=True)

    def collect():
        text = subprocess.check_output(
            ["stim", "logs", "--source", "client", "--grep", "combobox-programmatic-device", "--json"],
            cwd=run / "app", text=True,
        )
        (run / "client.ndjson").write_text(text)
        rows = []
        for line in text.splitlines():
            row = json.loads(json.loads(line)["msg"].split(TAG, 1)[1])
            if row["event"] == "source":
                rows.clear()
            rows.append(row)
        return rows

    initial_state = state()
    preferences = None
    initial_preferences = None
    try:
        if initial_state == "Shutdown":
            device("boot", "boot", "--timeout", "90000")
        app_data = Path(simctl("get_app_container", args.udid, args.app_id, "data").strip())
        preferences = app_data / "Library" / "Preferences" / f"{args.app_id}.plist"
        initial_preferences = preferences.read_bytes() if preferences.exists() else None
        device("launch", "open", args.app_id, "--metro-port", str(metro["port"]), "--foreground",
               "--relaunch", "--timeout", "90000")
        run_scenario("stock")
        device("choose-uncontrolled-host", "press", "id=uncontrolled-host", "--settle")
        run_scenario("uncontrolled-host")
        results = verify(collect(), (run / "source.txt").read_text().strip())
        (run / "verified.json").write_text(json.dumps(results, indent=2) + "\n")
    finally:
        try:
            if not (run / "client.ndjson").exists():
                collect()
        finally:
            device("close", "close", *(("--shutdown",) if initial_state == "Shutdown" else ()))
            assert state() == initial_state
            if preferences is not None:
                if initial_preferences is None:
                    preferences.unlink(missing_ok=True)
                else:
                    preferences.write_bytes(initial_preferences)
                (run / "restored.txt").write_text("Simulator boot state and app preferences restored\n")


if __name__ == "__main__":
    main()
