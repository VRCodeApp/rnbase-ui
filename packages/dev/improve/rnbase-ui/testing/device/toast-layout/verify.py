import json
from math import isclose
from pathlib import Path


HERE = Path(__file__).parent


def measured(row):
    height = row["frame"]["height"]
    assert height > 0 and row["frame"]["width"] == 116
    assert isclose(row["layout"]["height"], height, abs_tol=0.01)
    return height


def stack(rows, expected):
    front, older = rows.values()
    assert front["offset"] == 0
    assert isclose(older["offset"], expected, abs_tol=0.01)
    assert isclose(older["frame"]["pageY"] - front["frame"]["pageY"], expected, abs_tol=0.01)


def same_host(first, second):
    assert first["root"] == second["root"]
    assert first["positioner"] == second["positioner"]


def active(row):
    assert row["status"] is None and row["height"] is not None
    assert isclose(row["height"], measured(row), abs_tol=0.01)


def offsets(rows):
    stack(rows["add"], measured(rows["add"]["save"]))
    for step in ("grow", "shrink", "reopen", "remount"):
        stack(rows[step], measured(rows[step]["save"]))
    for step in ("close", "complete-exit"):
        stack(rows[step], 0)
    assert list(rows["remove"]) == ["oldest"] and rows["remove"]["oldest"]["offset"] == 0


def mutation(rows):
    first, grown, shrunk = (rows[step]["save"] for step in ("add", "grow", "shrink"))
    for row in (first, grown, shrunk):
        same_host(first, row)
        active(row)
    assert first["titleLines"] == first["descriptionLines"] == 1
    assert grown["titleLines"] > 1 and grown["descriptionLines"] > 1
    assert measured(grown) > measured(first) == measured(shrunk)


def reopen(rows, before, after):
    ending, reopened = (rows[step]["save"] for step in (before, after))
    same_host(ending, reopened)
    assert ending["status"] == "ending" and ending["height"] is None
    assert ending["layouts"] == reopened["layouts"]
    assert measured(ending) == measured(reopened)
    active(reopened)
    stack(rows[after], measured(reopened))


def remount(rows):
    previous = rows["shorten-before-hide"]["save"]
    mounted = rows["remount"]["save"]
    assert "save" not in rows["hide"]
    assert previous["root"] != mounted["root"] and previous["positioner"] != mounted["positioner"]
    assert previous["titleLines"] == 1 and mounted["titleLines"] > 1
    assert measured(mounted) > measured(previous)
    active(mounted)


def indices(rows):
    before, closing = (rows[step] for step in ("add", "close"))
    for name in ("save", "oldest"):
        same_host(before[name], closing[name])
    assert [row["positionerIndex"] for row in before.values()] == [0, 1]
    assert [row["positionerIndex"] for row in closing.values()] == [0, 0]


def rejected(check, *args):
    try:
        check(*args)
    except AssertionError:
        return
    raise AssertionError(f"Control passed {check.__name__}")


samples = {}
for line in (HERE / "layout.ndjson").read_text().splitlines():
    sample = json.loads(line)
    scenario = samples.setdefault(sample["run"], {})
    assert sample["checkpoint"] not in scenario
    scenario[sample["checkpoint"]] = sample

rows = {
    run: {step: {row["id"]: row for row in sample["rows"]} for step, sample in scenario.items()}
    for run, scenario in samples.items()
}

for run in ("baseline", "candidate"):
    offsets(rows[run])
    mutation(rows[run])
    reopen(rows[run], "close", "reopen")
    remount(rows[run])
    indices(rows[run])
    assert samples[run]["reopen"]["cancels"] == 1
    assert samples[run]["reopen-resized"]["cancels"] == 2
    assert samples[run]["remove"]["starts"] == samples[run]["remove"]["cancels"] == 3
    assert measured(rows[run]["resize-during-exit"]["save"]) > measured(rows[run]["close-again"]["save"])
    stack(rows[run]["resize-during-exit"], 0)

assert rows["baseline"]["reopen-resized"]["save"]["height"] == measured(rows["baseline"]["add"]["save"])
rejected(reopen, rows["baseline"], "resize-during-exit", "reopen-resized")
reopen(rows["candidate"], "resize-during-exit", "reopen-resized")

no_offset = rows["no-offset"]["add"]
assert measured(no_offset["save"]) == measured(rows["candidate"]["add"]["save"])
rejected(stack, no_offset, measured(no_offset["save"]))
assert measured(rows["no-resize"]["grow"]["save"]) > measured(rows["no-resize"]["add"]["save"])
rejected(active, rows["no-resize"]["grow"]["save"])
rejected(reopen, rows["no-restore"], "close", "reopen")
assert rows["visible-index"]["close"]["save"]["positionerIndex"] == -1
rejected(indices, rows["visible-index"])

receipt = json.loads((HERE / "observations.json").read_text())
for name in ("scoped", "generic"):
    before, hidden, after = receipt["focus"][name]
    assert before["root"] != after["root"]
    assert hidden["destination"] == before["origin"] == after["origin"]
    assert before["destination"] == before["root"] and after["destination"] == after["root"]
    assert after["returned"] == after["origin"]
stale = receipt["focus"]["stale-focus"]
assert stale["initialRoot"] != stale["expectedRoot"]
assert stale["destination"] == stale["origin"] != stale["expectedRoot"]
print("Verified five native Toast mappings and five independently packed controls.")
