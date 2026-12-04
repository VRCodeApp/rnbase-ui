"""Replay a three-row public Combobox on a retained iOS simulator."""
import runpy
from pathlib import Path

HERE = Path(__file__).resolve().parent
driver = runpy.run_path(str(HERE.parent / "retained-field-capture.py"))


def measure(device, records, trials):
    for index, mode in enumerate(("hidden", "visible", "transparent", "contents")):
        if index:
            device("press", "id=next", "--settle")
        device("press", "id=editor", "--settle")
        snapshot = device("snapshot")["nodes"]
        cell_ids = [node["identifier"] for node in snapshot if node.get("identifier", "").startswith("cell-")]
        start = len(records())
        for key in ("down", "right", "right", "right", "right", "down", "down"):
            device("press", f"id={key}", "--settle")
        device("keyboard", "enter")
        snapshot = device("snapshot")["nodes"]
        editor, = [node for node in snapshot if node.get("identifier") == "editor"]
        trial = {"mode": mode, "cells": cell_ids, "editor": editor.get("value"), "events": records()[start:]}
        print(mode, trial["editor"], [r["value"].get("item") for r in trial["events"] if r["event"] == "highlight"], flush=True)
        trials.append(trial)


if __name__ == "__main__":
    driver["capture"](driver["arguments"](__doc__), HERE, ("combobox",), "editor", "GRID_VISIBILITY ", measure)
