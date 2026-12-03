import argparse
import json
import os
from pathlib import Path
import subprocess


TAG = "[combobox-dialog-device] "
INITIAL = "initial | request popup | editor idle | registry empty"
POSITIVE = "positive | request popup | editor focused | registry match"


def verify(records, source):
    assert any(row == {"event": "source", "source": source} for row in records), records
    for index in range(4):
        case = [row for row in records if row.get("index") == index]
        for cycle in (1, 2):
            observed = [row for row in case if row.get("cycle") == cycle]
            opener, = (
                row for row in observed
                if row["event"] == "dialog-open-change" and row["open"]
            )
            assert opener["reason"] == "trigger-press", opener
            assert opener["originMatches"] and opener["triggerMatches"], opener
            request_index = next(
                pos for pos, row in enumerate(observed)
                if row["event"] == "accessibility-request" and row["target"] == "popup"
            )
            initial_index = next(
                pos for pos, row in enumerate(observed)
                if row["event"] == "focus-sample" and row["phase"] == "initial"
            )
            initial = observed[initial_index]
            assert request_index < initial_index, observed
            assert initial["request"] == "popup", initial
            assert not initial["inputFocused"] and not initial["registryMatch"], initial
            assert all(row["event"] != "editor-focus" for row in observed[:initial_index]), observed
            if cycle == 1:
                command_index = next(
                    pos for pos, row in enumerate(observed) if row["event"] == "editor-focus-command"
                )
                focus_index = next(
                    pos for pos, row in enumerate(observed) if row["event"] == "editor-focus"
                )
                positive_index = next(
                    pos for pos, row in enumerate(observed)
                    if row["event"] == "focus-sample" and row["phase"] == "positive"
                )
                positive = observed[positive_index]
                assert initial_index < command_index < min(focus_index, positive_index), observed
                assert observed[focus_index]["hostFocused"], observed[focus_index]
                assert positive["inputFocused"] and positive["registryMatch"], positive
                if index in (1, 3):
                    assert any(
                        row["event"] == "editor-text" and row["text"] == "Ba"
                        for row in observed[positive_index:]
                    ), observed
            closer, = (
                row for row in observed
                if row["event"] == "dialog-open-change" and not row["open"]
            )
            assert closer["reason"] == "close-press" and closer["originMatches"], closer


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("run", type=Path, help="Scratch run containing app and Stim metro.json")
    parser.add_argument("--udid", required=True)
    parser.add_argument("--app-id", required=True)
    parser.add_argument("--source", required=True)
    parser.add_argument("--skip-open", action="store_true")
    args = parser.parse_args()
    metro = json.loads((args.run / "metro.json").read_text())
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}

    def device(name, *command):
        result = subprocess.run(
            ["agent-device", *command, "--platform", "ios", "--udid", args.udid,
             "--session", "rnbase-combobox-dialog", "--json"],
            env=env, capture_output=True, text=True, check=False,
        )
        (args.run / f"{name}.json").write_text(result.stdout)
        if result.returncode:
            raise RuntimeError(result.stderr + result.stdout)
        return json.loads(result.stdout)

    if not args.skip_open:
        device("open", "open", args.app_id, "--metro-port", str(metro["port"]),
               "--foreground", "--relaunch", "--timeout", "90000")
    for index in range(4):
        device(f"row-{index}-choose", "press", f"id=case-{index}", "--settle")
        device(f"row-{index}-open", "press", "id=open-dialog", "--settle")
        device(f"row-{index}-initial", "wait", "text", INITIAL)
        device(f"row-{index}-focus", "press", "id=focus-positive", "--settle")
        device(f"row-{index}-positive", "wait", "text", POSITIVE)
        if index in (1, 3):
            device(f"row-{index}-type", "type", "Ba")
            device(f"row-{index}-typed", "wait", "text", "Editor Ba")
        device(f"row-{index}-close", "press", "id=done", "--settle")
        device(f"row-{index}-reopen", "press", "id=open-dialog", "--settle")
        device(f"row-{index}-reopened", "wait", "text", INITIAL)
        device(f"row-{index}-final-close", "press", "id=done", "--settle")

    output = subprocess.check_output(
        ["stim", "logs", "--source", "client", "--grep", TAG.strip()[1:-1], "--json"],
        cwd=args.run / "app", text=True,
    )
    (args.run / "focus-client.ndjson").write_text(output)
    records = [json.loads(json.loads(line)["msg"].split(TAG, 1)[1]) for line in output.splitlines()]
    verify(records, args.source)
    print("Verified four Dialog rows, eight initial focus observations, and four positive controls")


if __name__ == "__main__":
    main()
