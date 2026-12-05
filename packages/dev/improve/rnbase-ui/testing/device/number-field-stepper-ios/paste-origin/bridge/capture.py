"""Replay the packaged NumberField UIKit paste route in the retained app."""

import json
from pathlib import Path
import runpy
import subprocess
import sys
import time

HERE = Path(__file__).resolve().parent
DEVICE = HERE.parents[2]
SHARED = runpy.run_path(str(DEVICE / "trigger-disabled-ios/capture.py"))
DRIVER = SHARED["DRIVER"]
LOCALIZED = (
    ("Persian", "۱۲۳"), ("Arabic-Indic", "١٢٣"), ("fullwidth", "１２３"), ("Han", "一二三"),
)


def measure(args, device, records, trials):
    run, udid = args.run, args.udid
    metro = json.loads((run / "metro.json").read_text())
    archive = run / "clipboard.original.archive"

    def pid():
        pattern = f"{udid}/.*/HelloWorld.app/HelloWorld$"
        running, = subprocess.check_output(["pgrep", "-f", pattern], text=True).split()
        return running

    def inspect(expressions, name):
        command = ["xcrun", "lldb", "--batch", "-p", pid(), "-o", "thread select 1",
                   "-o", "expression -l objc++ -- @import UIKit;"]
        for expression in expressions:
            command.extend(["-o", expression])
        result = subprocess.run(command + ["-o", "process detach"], text=True, capture_output=True, timeout=50)
        (run / (name + ".log")).write_text(result.stdout + result.stderr)
        assert result.returncode == 0 and not any(line.startswith("error:") for line in (result.stdout + result.stderr).splitlines())
        return result.stdout

    def board(text):
        subprocess.run(["xcrun", "simctl", "pbcopy", udid], input=text.encode(), check=True, timeout=15)

    def sample(name):
        time.sleep(0.55)
        snapshot = device("snapshot", "--raw", "--observe-only")
        observed = {item["identifier"]: {k: item[k] for k in ("label", "value") if k in item}
                    for item in snapshot["nodes"]
                    if item.get("identifier") in {"number-a", "number-b", "outside", "numeric-a", "numeric-b"}}
        trial["steps"].append({"action": name, "views": observed, "eventCount": len(records())})
        (run / "partial-trials.json").write_text(json.dumps(trials, ensure_ascii=False, indent=2) + "\n")
        print(trial["case"], name, observed, flush=True)

    def press(id):
        device("press", "id=" + id)

    def field(name):
        press("number-" + name)
        key(4, meta=True)

    def paste(text):
        board(text)
        key(25, meta=True)

    def begin_case(name, next=False):
        if next:
            press("next")
        device("wait", "text", name, 15_000)
        result = {"case": name, "fromEvent": len(records()), "steps": []}
        trials.append(result)
        return result

    try:
        inspect([f'expression -l objc++ -O -- @([[NSKeyedArchiver archivedDataWithRootObject:'
                 f'UIPasteboard.generalPasteboard.items requiringSecureCoding:NO error:nil] '
                 f'writeToFile:@"{archive}" atomically:YES])'], "clipboard-backup")
        assert archive.is_file()
        archive.chmod(0o600)
        with SHARED["companion"](run, udid) as socket:
            def key(usage, meta=False):
                command = [sys.executable, str(SHARED["HID"]), str(socket), udid, str(usage), "--hold-ms", "95"]
                subprocess.run(command + (["--meta"] if meta else []), check=True, timeout=25)

            press("begin")
            device("wait", "id=number-a", 30_000)
            trial = begin_case("Persian")
            trial["case"] = "old-app"
            field("a")
            paste(LOCALIZED[0][1])
            sample("paste")
            press("outside")
            sample("blur")
            fallback = records()[trial["fromEvent"]:]
            assert any(row["event"] == "change" and row["value"]["reason"] == "input-change"
                       and row["value"]["value"] == 123 for row in fallback)

            device("open", args.app_id, "--foreground", "--relaunch", "--metro-port", metro["port"], "--timeout", 90_000)
            device("wait", "id=begin", 30_000)
            load = subprocess.run(["xcrun", "lldb", "--batch", "-p", pid(),
                                   "-o", f'process load "{run / "packed-paste.dylib"}"',
                                   "-o", "process detach"], text=True, capture_output=True, timeout=50)
            (run / "dylib-load.log").write_text(load.stdout + load.stderr)
            assert load.returncode == 0 and "Image 0 loaded." in load.stdout
            press("begin")
            device("wait", "id=number-a", 30_000)
            for index, (name, text) in enumerate(LOCALIZED):
                trial = begin_case(name, next=index != 0)
                field("a")
                if index == 0:
                    delegate = subprocess.run(
                        ["xcrun", "lldb", "--batch", "-p", pid(), "-s", str(HERE / "editor.lldb"),
                         "-o", "expression -l objc++ -O -- NSStringFromClass([(NSObject *)$editor.pasteDelegate class])",
                         "-o", "process detach"], text=True, capture_output=True, timeout=45)
                    (run / "paste-delegate.log").write_text(delegate.stdout + delegate.stderr)
                paste(text)
                sample("paste")
                press("outside")
                sample("blur")
                changes = [row["value"] for row in records()[trial["fromEvent"]:] if row["event"] == "change"]
                assert [(row["value"], row["reason"]) for row in changes] == [(123, "input-paste")], changes

            trial = begin_case("limit", next=True)
            field("a")
            key(79)
            paste("7")
            sample("rejected-limit")
            field("a")
            key(33)
            sample("ordinary-4")
            press("outside")
            sample("blur")

            trial = begin_case("clipped", next=True)
            field("a")
            paste("１２３")
            sample("clipped")
            press("outside")
            sample("blur")

            trial = begin_case("identical", next=True)
            field("a")
            paste("4")
            sample("clipboard-4")
            field("b")
            key(33)
            sample("typed-4-same-clipboard")
            field("a")
            paste("１２３")
            sample("clipboard-fullwidth")
            field("b")
            insert = subprocess.run(["xcrun", "lldb", "--batch", "-p", pid(),
                                     "-s", str(HERE / "editor.lldb"),
                                     "-o", 'expression -l objc++ -- (void)[$editor insertText:@"１２３"]',
                                     "-o", "process detach"], text=True, capture_output=True, timeout=45)
            (run / "programmatic-insert.log").write_text(insert.stdout + insert.stderr)
            assert insert.returncode == 0 and "error:" not in insert.stdout + insert.stderr
            assert "\nnumber-b\n" in insert.stdout, insert.stdout
            sample("programmatic-insert-same-clipboard")
            field("b")
            paste("8")
            sample("independent-b-paste")
            press("set-b")
            sample("programmatic-value")
            press("outside")
            key(4, meta=True)
            paste("１２３")
            sample("unregistered-stock-paste")

            for name in ("veto", "consumer-veto"):
                trial = begin_case(name, next=True)
                field("a")
                paste("１２３")
                sample("vetoed")
                field("a")
                key(33)
                sample("ordinary-4")
                press("outside")
                sample("blur")

            trial = begin_case("toggle", next=True)
            field("a")
            paste("7")
            sample("opted-in")
            press("toggle")
            field("a")
            paste("8")
            sample("opted-out")
            press("toggle")
            field("a")
            paste("9")
            sample("opted-in-again")
            press("outside")
            sample("blur")
    finally:
        (run / "events.json").write_text(json.dumps(records(), ensure_ascii=False, indent=2) + "\n")
        if archive.is_file():
            restored = inspect(
                [f'expression -l objc++ -- NSArray *$items = [NSKeyedUnarchiver unarchiveObjectWithFile:@"{archive}"];',
                 'expression -l objc++ -- UIPasteboard.generalPasteboard.items = $items;',
                 'expression -l objc++ -O -- @([UIPasteboard.generalPasteboard.items isEqualToArray:$items])'],
                "clipboard-restore")
            assert "\n1\n" in restored
            archive.unlink()
            (run / "pasteboard-restored.txt").write_text("Original simulator clipboard items restored.\n")


if __name__ == "__main__":
    args = DRIVER["arguments"](__doc__)
    with SHARED["preserve_preferences"](args.run, args.udid):
        DRIVER["capture"](args, HERE, ("number-field",), "begin", "NUMBER_PASTE_IOS ",
                          lambda device, records, trials: measure(args, device, records, trials),
                          open_timeout=150_000)
