"""Check the retained native partials without a running simulator."""

import argparse
import json
from pathlib import Path


def verify(steps):
    rows = {row["step"]: row for row in steps}
    assert len(rows) == len(steps)

    def event(row, kind):
        return [item for item in rows[row]["events"] if item["kind"] == kind]

    def fields(row, kind):
        return [item["field"] for item in event(row, kind)]

    def focus(row, field):
        assert rows[row]["sample"]["focus"] == field, rows[row]
        editors = [editor["identifier"] for editor in rows[row]["editors"] if editor.get("focused")]
        assert editors == ([] if field is None else [field]), rows[row]

    def bottom(rect):
        return rect["y"] + rect["height"]

    def geometry(row, y, content, offset, height, editor_bottom):
        sample = rows[row]["sample"]
        assert bottom(sample["scroll"]) == y, rows[row]
        assert sample["contentHeight"] == content and sample["offset"] == offset, rows[row]
        assert (sample["keyboard"] or {}).get("height", 0) == height, rows[row]
        if sample["focus"]:
            assert bottom(sample["fields"][sample["focus"]]) == editor_bottom, rows[row]

    def commands(row):
        return [entry["args"][0] for entry in event(row, "command")]

    for name, row in rows.items():
        assert row["start"] <= row["end"] < row["sample"]["ts"], row
        sample = row["sample"]
        assert sample["window"] == {"width": 390, "height": 844, "scale": 3}, row
        assert sample["viewport"] == sample["popup"] == {
            "x": 0, "y": 0, "width": 390, "height": 844,
        }, row
        target = row.get("target")
        if target and "field" in target:
            if name.endswith("-undelivered"):
                assert row["events"] == [] and sample["focus"] is None and sample["keyboard"] is None
                continue
            assert fields(name, "touch") == [target["field"]], row
            touch, = event(name, "touch")
            assert (touch["x"], touch["y"]) == tuple(row["action"][1:3]), row

    for name in ("direct-first", "direct-next", "direct-number-tap", "direct-last-tap"):
        field = name.removeprefix("direct-") if name != "direct-next" else "last"
        field = field.removesuffix("-tap")
        focus(name, field)
        assert fields(name, "focus") == [field], rows[name]
    assert fields("direct-first", "blur") == []
    assert fields("direct-next", "touch") == [] and fields("direct-next", "blur") == ["first"]
    assert fields("direct-next", "submit") == ["first"]
    assert fields("direct-number-tap", "blur") == ["last"]
    assert fields("direct-last-tap", "blur") == ["number"]
    assert fields("direct-last-retap", "focus") == fields("direct-last-retap", "blur") == []
    focus("direct-last-retap", "last")
    focus("direct-done", None)
    assert fields("direct-done", "blur") == fields("direct-done", "submit") == ["last"]
    for name, value in (("direct-first-edit", "firstx"), ("direct-number-edit", "427")):
        item, = event(name, "value")
        assert item["value"] == value
        assert any(editor.get("focused") and editor.get("value") == value for editor in rows[name]["editors"])
    direct = [row["sample"] for name, row in rows.items() if name.startswith("direct-")]
    assert all(sample["fields"] == direct[0]["fields"] and sample["scroll"] is None for sample in direct)
    assert rows["direct-done"]["sample"]["keyboard"] is None

    for mode in ("stock", "drawer"):
        focus(f"{mode}-tail-tap", "last")
        assert fields(f"{mode}-tail-tap", "focus") == ["last"]
        assert rows[f"{mode}-tail-tap"]["action"] == ["press", 195, 797, "--settle"]
        focus(f"{mode}-tail-blur", None)
        assert rows[f"{mode}-tail-blur"]["sample"]["contentHeight"] == 691
    geometry("stock-tail-tap", 824, 691, 0, 328, 821)
    geometry("drawer-tail-tap", 824, 999, 313, 328, 508)
    assert commands("stock-tail-tap") == []
    assert commands("drawer-tail-tap") == [{"y": 313, "animated": False}]

    focus("scroll-first", "first")
    geometry("scroll-first", 824, 999, 0, 328, 190)
    focus("scroll-next", "last")
    geometry("scroll-next", 824, 999, 313, 328, 508)
    assert fields("scroll-next", "touch") == []
    assert fields("scroll-next", "submit") == ["first"]
    focus("scroll-number-tap", "number")
    focus("scroll-number-to-last", "last")
    assert rows["scroll-number-tap"]["sample"]["keyboard"]["height"] == 350
    assert rows["scroll-number-tap"]["sample"]["contentHeight"] == 1021
    assert rows["scroll-number-to-last"]["sample"]["keyboard"]["height"] == 328

    for name, keyboard, height in (("taller", 350, 1021), ("shorter", 328, 999)):
        row = f"scroll-same-field-{name}"
        focus(row, "last")
        assert fields(row, "focus") == fields(row, "blur") == []
        sample = rows[row]["sample"]
        assert sample["contentHeight"] == height and sample["keyboard"]["height"] == keyboard, rows[row]
        assert bottom(sample["fields"]["last"]) <= sample["keyboard"]["screenY"], rows[row]
        assert any(item["name"] == "keyboardDidChangeFrame" and item["end"]["height"] == keyboard
                   for item in event(row, "keyboard")), rows[row]

    state = rows["scroll-same-field-shorter"]["sample"]
    field_bottom = bottom(state["fields"]["last"])
    geometry("scroll-step50", 774, 949, state["offset"], 328, field_bottom)
    geometry("scroll-step300", 524, 699, state["offset"], 328, field_bottom)
    geometry("scroll-fit", 496, 691, max(state["offset"], 333) if field_bottom > 497 else state["offset"],
             328, 488 if field_bottom > 497 else field_bottom)
    assert commands("scroll-step50") == commands("scroll-step300") == []
    for row in ("scroll-step50", "scroll-step300", "scroll-fit"):
        focus(row, "last")
        assert fields(row, "focus") == fields(row, "blur") == [] and event(row, "keyboard") == []

    for name, y in (("focus", 824), ("step50", 774), ("step300", 524),
                    ("landscape-request", 524), ("restore-portrait", 524)):
        row = f"resize-{name}"
        focus(row, "first")
        geometry(row, y, 691, 0, 0, 190)
        assert commands(row) == []
        assert not any(item["name"].endswith("Show") for item in event(row, "keyboard"))
    focus("resize-blur", None)
    assert rows["resize-landscape-request"]["result"]["orientation"] == "landscape-left"
    assert rows["resize-restore-portrait"]["result"]["orientation"] == "portrait"
    print(f"{len(rows)} UIKit action receipts passed")


def verify_frames(comparison):
    assert len(comparison) == 36
    for archive in ("parent", "start", "repaired"):
        for direction in ("taller", "shorter"):
            entries = [row for row in comparison
                       if row["archive"] == archive and row["step"].startswith(f"frame-{direction}-")]
            assert len(entries) == 6
            for row in entries:
                taller = direction == "taller"
                assert row["action"] == ["press", "id=keys", "--settle"]
                assert row["focus"] == "last" and row["focusEvents"] == []
                assert row["keyboardTop"] == (494 if taller else 516)
                assert row["fieldBottom"] == (486 if taller else 496)
                assert row["contentHeight"] == (1021 if taller else 999)
                assert row["offset"] == (335 if taller else 325)
                assert any(frame["endY"] == row["keyboardTop"] for frame in row["frames"]), row
                assert row["offsets"][-1] == row["offset"], row
                if taller:
                    assert any(frame["endY"] == 542 for frame in row["frames"]), row
                    assert row["commands"] == [335], row
                    assert row["offsets"] == ([335] if archive == "repaired" else [299, 335]), row
                    assert row["sizes"] == ([1021] if archive == "repaired" else [973, 1021]), row
                elif archive == "repaired":
                    assert row["sizes"] == [999] and row["offsets"] == [325] and row["commands"] == [], row
    print("36 focus-preserving UIKit frame transitions passed")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("steps", type=Path, nargs="?",
                        default=Path(__file__).with_name("observations.ndjson"))
    args = parser.parse_args()
    content = args.steps.read_text()
    verify(json.loads(content) if content.startswith("[") else
           [json.loads(line) for line in content.splitlines()])
    if args.steps == Path(__file__).with_name("observations.ndjson"):
        verify([json.loads(line) for line in
                args.steps.with_name("repaired-observations.ndjson").read_text().splitlines()])
        verify_frames([json.loads(line) for line in
                       args.steps.with_name("frame-comparison.ndjson").read_text().splitlines()])
