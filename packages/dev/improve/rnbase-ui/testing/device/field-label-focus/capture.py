"""Capture Field.Label activation and control removal on a retained iOS Simulator."""
from pathlib import Path
import runpy

HERE = Path(__file__).resolve().parent
driver = runpy.run_path(str(HERE.parent / "retained-field-capture.py"))


def measure(device, records, trials):
    def editors():
        nodes = device("snapshot")["nodes"]
        return {n["identifier"]: {"role": n["role"], "text": n.get("value") or "",
                                  "focused": n.get("focused", False), "name": n.get("label", "")}
                for n in nodes if n.get("identifier") in ("a", "b", "outside")}

    for mode in ("automatic", "custom", "remove-b", "remove-a", "prevented", "disabled"):
        if mode != "automatic":
            device("press", "id=next", "--settle")
        for removed in ([None, mode[-1]] if mode.startswith("remove-") else [None]):
            if removed:
                device("press", "id=remove", "--settle")
            device("press", "id=outside", "--settle")
            outside = editors()
            offset = len(records())
            device("press", "id=field-label", "--settle")
            pressed = editors()
            digit = str(len(trials) + 1)
            device("type", digit)
            typed = editors()
            events = records()[offset:]
            trials.append(dict(mode=mode, removed=removed, digit=digit, outside=outside,
                                         pressed=pressed, typed=typed, events=events))
            print(mode, removed, [(k, v["text"]) for k, v in typed.items() if v["focused"]], flush=True)


if __name__ == "__main__":
    driver["capture"](driver["arguments"](__doc__), HERE, ("field",), "field-label", "FIELD_LABEL ", measure)
