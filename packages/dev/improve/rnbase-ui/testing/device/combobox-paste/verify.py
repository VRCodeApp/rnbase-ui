import argparse
import json
from pathlib import Path


TAG = "[combobox-paste-device] "
VALUE = "Darlinghurst"


def read_records(path):
    records = []
    for line in path.read_text().splitlines():
        message = json.loads(line)["msg"]
        if TAG in message:
            record = json.loads(message.split(TAG, 1)[1])
            if record["event"] == "source":
                records.clear()
            records.append(record)
    return records


def agree_on_text(change, query, opened, editor):
    assert change["text"] == query["text"] == opened["text"], (change, query, opened)
    assert change["target"] == query["target"] == opened["target"] == editor, (
        change, query, opened, editor,
    )
    assert change["eventId"] == query["eventId"] == opened["eventId"], (change, query, opened)
    assert change["eventCount"] == query["eventCount"] == opened["eventCount"], (
        change, query, opened,
    )
    assert query["reason"] == opened["reason"] == "input-change", (query, opened)


def verify(records, source):
    assert {"event": "source", "source": source} in records, records
    assert [row["mode"] for row in records if row["event"] == "case"] == ["typed", "programmatic"], records
    paste = [row for row in records if row.get("mode") == "paste"]
    focus = next(row for row in paste if row["event"] == "focus")
    assert focus["actualFocus"] and focus["registryMatch"], focus
    assert focus["target"] == focus["editorTag"], focus
    assert not any(row["event"] == "press-in" for row in paste), paste
    change, = (row for row in paste if row["event"] == "text")
    query, = (row for row in paste if row["event"] == "query")
    opened, = (row for row in paste if row["event"] == "open" and row["open"])
    assert paste.index(focus) < min(map(paste.index, (change, query, opened))), paste
    assert query["value"] == change["text"] == VALUE, paste
    assert "inputType" not in change["fields"] and change["inputType"] is None, change
    assert change["eventCount"] > 0, change
    agree_on_text(change, query, opened, focus["editorTag"])
    layout = next(row for row in paste if row["event"] == "list-layout" and row["height"] > 0)
    assert layout["width"] > 0 and paste.index(layout) > paste.index(opened), paste

    typed = [row for row in records if row.get("mode") == "typed"]
    typed_focus = next(row for row in typed if row["event"] == "focus")
    assert typed_focus["actualFocus"] and typed_focus["registryMatch"], typed_focus
    assert not any(row["event"] == "press-in" for row in typed), typed
    key = next(row for row in typed if row["event"] == "key")
    typed_changes = [row for row in typed if row["event"] == "text"]
    assert len(key["key"]) == 1 and typed.index(key) < typed.index(typed_changes[0]), typed
    typed_opened, = (row for row in typed if row["event"] == "open" and row["open"])
    typed_query = next(row for row in typed if row["event"] == "query")
    assert len(typed_changes[0]["text"]) == 1, typed
    assert typed_changes[-1]["text"].lower() == VALUE.lower(), typed
    agree_on_text(typed_changes[0], typed_query, typed_opened, typed_focus["editorTag"])

    controlled = [row for row in records if row.get("mode") == "programmatic"]
    setter, = (row for row in controlled if row["event"] == "programmatic-set")
    assert setter["text"] == VALUE, controlled
    assert all(row["event"] not in {"text", "query", "open", "key", "press-in"} for row in controlled), (
        controlled
    )
    return {
        "paste": {"focus": focus, "change": change, "query": query, "open": opened, "layout": layout},
        "typed": {"firstKey": key, "changes": typed_changes, "open": typed_opened},
        "controlled": setter,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("client_log", type=Path)
    parser.add_argument("--source", required=True)
    args = parser.parse_args()
    print(json.dumps(verify(read_records(args.client_log), args.source), indent=2))


if __name__ == "__main__":
    main()
