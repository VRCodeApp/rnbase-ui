import argparse
import json
import os
from pathlib import Path
import subprocess
import time


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--serial", required=True)
    parser.add_argument("--bundle-id", required=True)
    parser.add_argument("--metro", type=Path, required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--session", default="rnbase-toast-keyboard")
    parser.add_argument("--phase", choices=["baseline", "entry", "return", "close", "controls", "boundaries", "swipe"], required=True)
    args = parser.parse_args()
    if not args.serial.startswith("emulator-"):
        parser.error("Use the serial of the allocated Android emulator.")
    metro = json.loads(args.metro.read_text())
    env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
    args.evidence.mkdir(parents=True, exist_ok=True)
    observations = {"checkpoints": {}, "checks": {}}
    nodes = {}

    def run(command, structured=False):
        response = subprocess.run(command, env=env, capture_output=True, text=True, timeout=75)
        result = json.loads(response.stdout) if structured and response.stdout.startswith("{") else response.stdout
        with (args.evidence / "actions.ndjson").open("a") as trace:
            print(json.dumps({"command": command, "result": result, "stderr": response.stderr}), file=trace)
        if response.returncode:
            raise RuntimeError(f"{command}: {result} {response.stderr}")
        return result["data"] if structured else result

    def device(*command):
        return run([
            "agent-device", *command, "--platform", "android", "--serial", args.serial,
            "--session", args.session, "--json",
        ], structured=True)

    def key(*codes, combination=False):
        run(["adb", "-s", args.serial, "shell", "input", "keyboard",
             "keycombination" if combination else "keyevent", *codes])

    def snapshot(name):
        nonlocal nodes
        data = device("snapshot", "--raw", "--timeout", "30000")
        nodes = {node["identifier"]: node for node in data["nodes"] if node.get("identifier")}
        (args.evidence / f"{name}.json").write_text(json.dumps(data, indent=2) + "\n")
        observations["checkpoints"][name] = [
            identifier for identifier, node in nodes.items() if node.get("focused")
        ]
        print(f"{name}: {observations['checkpoints'][name]}", flush=True)

    def check(name, condition):
        observations["checks"][name] = bool(condition)
        if not condition:
            print(f"FAILED: {name}", flush=True)

    def focused(identifier):
        return nodes.get(identifier, {}).get("focused") is True

    def tap(identifier):
        device("press", f"id={identifier}", "--timeout", "30000")

    def start(name):
        tap(f"mode-{name}")
        tap("stock-origin")
        snapshot(f"{name}-origin")
        check(f"{name} starts on stock TextInput", focused("stock-origin"))

    def f6():
        key("136")

    def tab(backward=False):
        if backward:
            key("59", "61", combination=True)
        else:
            key("61")

    try:
        device("open", args.bundle_id, "--foreground", "--no-test-ime")
        device("wait", "id=mode-standard", "35000")
        if args.phase in ("entry", "baseline"):
            start("empty")
            f6()
            snapshot("empty-f6")
            check("empty providers leave focus on the TextInput", focused("stock-origin"))
            start("standard")
            f6()
            snapshot("standard-f6")
            if args.phase == "baseline":
                check("stock runtime leaves focus on the TextInput", focused("stock-origin"))
            else:
                check("F6 focuses the viewport", focused("viewport-first"))
                tab()
                snapshot("standard-tab")
                check("Tab reaches the first toast", focused("toast-first-1"))
                f6()
                snapshot("standard-return")
                check("F6 actually returns to the same TextInput", focused("stock-origin"))
                f6()
                tab()
                tab(backward=True)
                snapshot("first-root-shift-tab")
                check("Shift+Tab from the first toast returns to the TextInput", focused("stock-origin"))
                start("two")
                f6()
                snapshot("two-f6")
                check("two providers select the first viewport alone",
                      focused("viewport-first") and not focused("viewport-second"))
                tab(backward=True)
                snapshot("two-shift-tab")
                check("Shift+Tab returns from the viewport to the TextInput", focused("stock-origin"))
                f6()
                snapshot("two-entry-again")
                f6()
                snapshot("two-f6-return")
                check("F6 returns to the TextInput with two providers", focused("stock-origin"))
                start("veto")
                f6()
                snapshot("veto-entry")
                check("veto scenario entered its viewport", focused("viewport-first"))
                f6()
                snapshot("veto-f6")
                check("consumer prevents F6 return", focused("viewport-first"))

        if args.phase == "return":
            start("redirect")
            f6()
            snapshot("redirect-f6")
            check("consumer redirect reaches the toast root", focused("toast-first-1"))
            tab(backward=True)
            snapshot("redirect-return")
            check("consumer redirect retained the origin", focused("stock-origin"))
            start("close-on-entry")
            f6()
            snapshot("close-on-entry-return")
            check("closing the final toast on focus returns without visiting the other viewport",
                  focused("stock-origin") and not focused("viewport-second") and "toast-first-1" not in nodes)
            start("limited")
            f6()
            snapshot("limited-entry")
            check("the limited stack still offers viewport entry", focused("viewport-first"))
            tab()
            snapshot("limited-return")
            check("no eligible toast returns focus to the TextInput", focused("stock-origin"))
        if args.phase == "close":
            start("close-all")
            f6()
            tab()
            snapshot("close-all-before")
            check("closing the focused last toast starts on its root", focused("toast-first-1"))
            key("111")
            snapshot("close-all-return")
            check("closing the focused last toast returns to the TextInput",
                  focused("stock-origin") and "toast-first-1" not in nodes)
        if args.phase == "boundaries":
            start("two-toasts")
            f6()
            snapshot("two-toasts-viewport")
            check("two-toast traversal starts at the viewport", focused("viewport-first"))
            for index, expected in enumerate([
                "toast-first-1", "close-toast-first-1", "action-toast-first-1",
                "toast-first-2", "close-toast-first-2", "action-toast-first-2", "stock-origin",
            ], 1):
                tab()
                snapshot(f"two-toasts-tab-{index}")
                check(f"forward Tab {index} focuses {expected}", focused(expected))

            tap("mode-direct")
            tap("direct-previous")
            tab()
            snapshot("direct-viewport")
            check("ordinary Tab directly focuses the first viewport", focused("viewport-first"))
            check("both providers have a toast before direct F6",
                  "toast-first-1" in nodes and "toast-second-1" in nodes)
            f6()
            snapshot("direct-viewport-f6")
            check("F6 stays on the directly focused viewport with both providers active",
                  focused("viewport-first") and not focused("viewport-second"))
            tap("mode-empty")
            device("wait", "absent", "id=toast-first-1", "5000")
            start("two")
            f6()
            snapshot("arbitration-visited")
            check("F6 visits the first of the two active providers", focused("viewport-first"))
            f6()
            snapshot("arbitration-return")
            check("the visited provider handles F6 and returns to its own origin", focused("stock-origin"))

            tap("mode-disable")
            tap("stock-origin")
            f6()
            tab()
            snapshot("disabled-root")
            check("disabling the origin preserves focus on the first toast", focused("toast-first-1"))
            check("the original input is disabled", nodes.get("stock-origin", {}).get("enabled") is False)
            for expected in ["close-toast-first-1", "action-toast-first-1"]:
                tab()
                snapshot(f"disabled-{expected}")
                check(f"Tab still reaches {expected}", focused(expected))
            time.sleep(4.2)
            snapshot("disabled-paused")
            check("the timer stays paused on the final action", focused("action-toast-first-1") and "toast-first-1" in nodes)
            tab()
            snapshot("disabled-exit")
            check("the final Tab takes ordinary focus to the next input", focused("after-toast"))
            check("the timer does not expire immediately upon focus exit", "toast-first-1" in nodes)
            device("wait", "absent", "id=toast-first-1", "6500")
            snapshot("disabled-expired")
            check("the timer expires after leaving the last toast", "toast-first-1" not in nodes)
        if args.phase == "swipe":
            for target in ["current-swipe-marker", "legacy-swipe-marker", "unmarked-swipe-target"]:
                tap("mode-swipe")
                snapshot(f"swipe-{target}-before")
                rect = nodes[target]["rect"]
                x = rect["x"] + rect["width"] // 2
                y = rect["y"] + rect["height"] // 2
                device("swipe", str(x), str(y), str(x), str(y - 230))
                snapshot(f"swipe-{target}-after")
                check(f"swipe from {target} has the expected dismissal result",
                      ("toast-first-1" not in nodes) == (target == "unmarked-swipe-target"))
        if args.phase == "return":
            tap("mode-timer")
            tap("stock-origin")
            f6()
            time.sleep(4.2)
            snapshot("timer-paused")
            check("the focused viewport keeps the toast alive",
                  focused("viewport-first") and "toast-first-1" in nodes)
            tab(backward=True)
            snapshot("timer-return")
            check("Shift+Tab restores focus and leaves the toast initially visible",
                  focused("stock-origin") and "toast-first-1" in nodes)
            time.sleep(4.2)
            snapshot("timer-resumed")
            check("the toast times out after focus leaves", "toast-first-1" not in nodes)

        if args.phase == "controls":
            tap("mode-standard")
            tap("field-origin")
            snapshot("field-origin")
            check("Field.Control actually starts focused", focused("field-origin"))
            f6()
            snapshot("field-f6")
            check("Field.Control can enter the registered scope", focused("viewport-first"))
            f6()
            snapshot("field-return")
            check("Field.Control retains its native return path", focused("field-origin"))
            run(["adb", "-s", args.serial, "shell", "input", "text", "typed"])
            snapshot("field-edited")
            check("Field.Control accepts text after return", "typed" in json.dumps(nodes.get("field-origin")))
            tap("focus-radio")
            snapshot("radio-start")
            check("Radio imperative focus reaches its native host", focused("radio-a"))
            key("22")
            snapshot("radio-right")
            check("Radio retains Right-arrow navigation", focused("radio-b"))
            tap("menu-trigger")
            device("wait", "id=menu-one", "10000")
            key("20")
            snapshot("menu-down")
            check("Menu retains Down-arrow navigation", focused("menu-one") or focused("menu-two"))
            key("111")
            snapshot("menu-escape")
            check("Menu retains Escape dismissal", "menu-one" not in nodes and "menu-two" not in nodes)
    finally:
        (args.evidence / "observations.json").write_text(json.dumps(observations, indent=2) + "\n")
    if not all(observations["checks"].values()):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
