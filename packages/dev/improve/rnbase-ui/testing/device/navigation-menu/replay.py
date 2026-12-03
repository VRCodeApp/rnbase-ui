"""Replay the packed NavigationMenu against an exclusively handed-off emulator."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import time

parser = argparse.ArgumentParser()
parser.add_argument("--serial", required=True)
parser.add_argument("--metro", type=Path, required=True)
parser.add_argument("--evidence", type=Path, required=True)
parser.add_argument("--session", default="rnbase-navigation-next")
args = parser.parse_args()
if not args.serial.startswith("emulator-"):
    parser.error("--serial must identify an Android emulator")
args.evidence.mkdir(parents=True, exist_ok=True)
metro = json.loads(args.metro.read_text())
env = {**os.environ, "AGENT_DEVICE_STATE_DIR": metro["agentDevice"]["stateDir"]}
checks = {}
last_snapshot = {}
APP = "com.helloworld"


def device(*command):
    full = [
        "agent-device", *map(str, command), "--platform", "android", "--serial",
        args.serial, "--session", args.session, "--json",
    ]
    result = subprocess.run(full, env=env, capture_output=True, text=True, timeout=75)
    record = {
        "command": list(command),
        "returncode": result.returncode,
        "stdout": result.stdout,
        "stderr": result.stderr,
    }
    with (args.evidence / "actions.ndjson").open("a") as handle:
        print(json.dumps(record), file=handle)
    if result.returncode != 0:
        raise RuntimeError(f"{command}: {result.stdout} {result.stderr}")
    reply = json.loads(result.stdout)
    if not reply.get("success"):
        raise RuntimeError(f"{command}: {reply}")
    return reply["data"]


def by_id(snapshot):
    return {node["identifier"]: node for node in snapshot.get("nodes", []) if node.get("identifier")}


def label(node):
    return node.get("label") or node.get("text") or node.get("contentDescription") or node.get("value") or ""


def status(snapshot, id):
    return label(by_id(snapshot).get(id, {}))


def decode_bounds(snapshot):
    try:
        return json.loads(status(snapshot, "bounds"))
    except (TypeError, ValueError):
        return {}


def visible(snapshot, id):
    node = by_id(snapshot).get(id)
    return bool(node and (node.get("visibleToUser", True) or node.get("hittable")))


def settled(name, predicate):
    global last_snapshot
    deadline = time.monotonic() + 12
    matched = False
    while True:
        last_snapshot = device("snapshot")
        matched = bool(predicate(last_snapshot))
        if matched or time.monotonic() >= deadline:
            break
    (args.evidence / f"{name}.json").write_text(json.dumps(last_snapshot, indent=2) + "\n")
    checks[name] = {
        "passed": matched,
        "menu": status(last_snapshot, "root-state"),
        "nested": status(last_snapshot, "nested-state"),
        "focus": status(last_snapshot, "focus-state"),
        "latest": status(last_snapshot, "latest-event"),
        "bounds": decode_bounds(last_snapshot),
    }
    print(f"{name}: {json.dumps(checks[name])}", flush=True)
    return matched


def press(id):
    node = by_id(last_snapshot).get(id, {})
    ref = node.get("ref")
    generation = last_snapshot.get("refsGeneration")
    if ref and generation:
        target = f"@{ref}~s{generation}"
    else:
        target = f"id={id}"
    device("press", target, "--settle")


def placement(expected_label, expected_width):
    def matches(snapshot):
        sample = decode_bounds(snapshot)
        if sample.get("label") != expected_label:
            return False
        position = sample.get("positioner") or {}
        trigger = sample.get("trigger") or {}
        popup = sample.get("popup") or {}
        if not all(axis in position for axis in ("x", "y", "height", "width")):
            return False
        if not all(axis in trigger for axis in ("x", "y")) or "width" not in popup:
            return False
        return (
            abs(position["x"] - trigger["x"]) < 2
            and abs(position["y"] + position["height"] - trigger["y"]) < 2
            and abs(position["width"] - expected_width) < 2
            and abs(popup["width"] - expected_width) < 2
        )
    return matches


def verify(name, predicate):
    if not settled(name, predicate):
        raise RuntimeError(f"Failed {name}. See {args.evidence}")


try:
    launch = ("open", APP, "--foreground", "--metro-host", "10.0.2.2",
              "--metro-port", metro["port"], "--no-test-ime", "--timeout", "35000")
    opened = device(*launch)
    (args.evidence / "open.json").write_text(json.dumps(opened, indent=2) + "\n")
    if not settled("ready", lambda s: visible(s, "products-trigger") and "closed" in status(s, "root-state")):
        device("home")
        reopened = device(*launch, "--relaunch")
        (args.evidence / "relaunch.json").write_text(json.dumps(reopened, indent=2) + "\n")
        if not settled("ready-after-relaunch", lambda s: visible(s, "products-trigger") and "closed" in status(s, "root-state")):
            raise RuntimeError("Fixture did not become ready")

    press("products-trigger")
    if not settled("products-open", lambda s: status(s, "root-state") == "Menu: products" and visible(s, "panel-input")):
        raise RuntimeError("Products did not open")

    press("panel-input")
    verify("panel-native-focus", lambda s: status(s, "focus-state") == "Focus: panel" and by_id(s).get("panel-input", {}).get("focused"))
    press("measure-products")
    verify("products-placement", placement("products-control", 158))

    press("expand-products")
    verify("products-native-resize", lambda s: abs((decode_bounds(s).get("positioner") or {}).get("width", 0) - 204) < 2)
    press("measure-products")
    verify("expanded-products-placement", placement("products-control", 204))

    press("nested-trigger")
    verify("nested-open", lambda s: status(s, "nested-state") == "Nested: nested" and visible(s, "nested-content"))
    press("measure-products")
    verify("parent-press-closes-nested", lambda s: status(s, "nested-state") == "Nested: closed" and status(s, "root-state") == "Menu: products")

    press("outside-input")
    verify("outside-press-and-focus", lambda s: status(s, "root-state") == "Menu: closed" and status(s, "focus-state") == "Focus: outside" and by_id(s).get("outside-input", {}).get("focused"))

    press("learn-trigger")
    verify("learn-open", lambda s: status(s, "root-state") == "Menu: learn" and visible(s, "measure-learn"))
    press("measure-learn")
    verify("learn-placement", placement("learn-control", 124))

    device("back", "--settle")
    verify("back-dismisses-learn", lambda s: status(s, "root-state") == "Menu: closed")
    checks["stock-opener-focus-after-back"] = {
        "focused": by_id(last_snapshot).get("learn-trigger", {}).get("focused") is True,
        "focusStatus": status(last_snapshot, "focus-state"),
    }

    press("show-inline")
    verify("inline-without-portal", lambda s: visible(s, "inline-content"))
    verify("inline-placement", placement("layout", 120))
finally:
    (args.evidence / "checks.json").write_text(json.dumps(checks, indent=2) + "\n")
