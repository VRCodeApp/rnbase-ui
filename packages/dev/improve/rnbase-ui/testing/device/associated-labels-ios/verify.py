"""Verify the retained iPhone Fabric choice-label receipt."""
import hashlib
import json
from pathlib import Path
import re
import runpy

HERE = Path(__file__).resolve().parent
MODES = runpy.run_path(str(HERE / "capture.py"))["MODES"]
SHA256 = re.compile(r"[0-9a-f]{64}")


def association(hosts, control, label, name=None):
    target, source = hosts[control], hosts[label]
    assert target["inputAlias"] and target["id"] and source["id"]
    assert target["id"] != source["id"] and target["tag"] != source["tag"]
    assert target["labelledBy"] == [source["id"]]
    if name is not None:
        assert target["label"] == name


def checked(path, control):
    return [p["hosts"][control]["checked"] for p in path]


def activations(path):
    return [p["events"] for p in path[1:]]


def verify_identity(header, fixture_name):
    assert header["upstreamCommit"] == "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601"
    assert re.fullmatch(r"[0-9a-f]{40}", header["sourceCommit"])
    assert header["device"]["model"] == "iPhone 17e" and header["device"]["osVersion"] == "27.2"
    assert header["restored"] == {"power": "Shutdown", "fileHashesMatch": True, "metroExit": 0}
    identity = header["identity"]
    assert identity["reactVersion"] == "19.3.1" and identity["reactNativeVersion"] == "0.88.1"
    assert identity["runtime"]["fabric"] and identity["runtime"]["hermes"]
    assert SHA256.fullmatch(identity["mapSha256"])
    assert identity["fixtureSha256"] == hashlib.sha256((HERE / fixture_name).read_bytes()).hexdigest()
    assert set(identity["packages"]) == {"react", "utils"}
    for package in identity["packages"].values():
        assert SHA256.fullmatch(package["archiveSha256"])
        assert package["verifiedRegularFiles"] > 0 and package["metroMatchedNativeModules"] > 0


def verify(header, trials):
    verify_identity(header, "App.jsx.template")
    assert [trial["mode"] for trial in trials] == list(MODES)
    paths = {trial["mode"]: trial["checkpoints"] for trial in trials}
    accessibility = {
        trial["mode"]: {node["identifier"]: node for node in trial["accessibility"]}
        for trial in trials
    }
    for mode, path in paths.items():
        assert [p["target"] for p in path] == [None, *MODES[mode]]
        for point in path:
            hosts = point["hosts"]
            assert hosts and all(h["mounted"] and isinstance(h["tag"], int) for h in hosts.values())
            assert len({h["tag"] for h in hosts.values()}) == len(hosts)

    simple_labels = {
        "checkbox-wrapping": ("OK", None),
        "checkbox-sibling": ("Toggle", "myCheckbox"),
        "checkbox-button": ("Toggle", "myCheckbox"),
        "checkbox-empty": ("Label", None),
        "switch-wrapping": ("OK", None),
        "switch-sibling": ("Toggle", "mySwitch"),
        "switch-button": ("Toggle", "mySwitch"),
        "switch-custom-control": ("Toggle", None),
    }
    for mode, (name, native_id) in simple_labels.items():
        path = paths[mode]
        for p in path:
            association(p["hosts"], "choice", "label", name)
            if native_id:
                assert p["hosts"]["choice"]["id"] == native_id
        if MODES[mode]:
            assert checked(path, "choice") == [False, True]
            assert activations(path) == [[["press:label", None], ["checked:choice", True]]]

    direct = paths["checkbox-direct"]
    assert len({p["hosts"]["choice"]["tag"] for p in direct}) == 1
    assert checked(direct, "choice") == [False, True, False]
    assert activations(direct) == [
        [["press:choice", None], ["checked:choice", True]],
        [["press:choice", None], ["checked:choice", False]],
    ]
    for mode in ("switch-custom-label", "unassociated"):
        path = paths[mode]
        assert checked(path, "choice") == [False, False, True]
        assert activations(path) == [
            [["press:label", None]],
            [["press:choice", None], ["checked:choice", True]],
        ]
    association(paths["switch-custom-label"][0]["hosts"], "choice", "label")
    assert paths["unassociated"][0]["hosts"]["choice"]["labelledBy"] is None

    for mode in ("radio-wrapping", "radio-sibling", "radio-button"):
        path = paths[mode]
        for p in path:
            association(p["hosts"], "apple", "apple-label", "Apple")
            association(p["hosts"], "banana", "banana-label", "Banana")
        assert checked(path, "apple") == ([False, True] if mode == "radio-button" else [False, True, False])
        assert checked(path, "banana") == ([True, False] if mode == "radio-button" else [False, False, True])
        expected_values = ["apple"] if mode == "radio-button" else ["apple", "banana"]
        assert [[event for event in p["events"] if event[0] in ("value", "press:" + v + "-label")]
                for p, v in zip(path[1:], expected_values, strict=True)] == [
            [["press:" + v + "-label", None], ["value", v]] for v in expected_values
        ]
    assert paths["radio-button"][0]["hosts"]["apple"]["id"] == "myRadio"
    for key, expected in (("apple", "RadioA"), ("banana", "RadioB")):
        assert paths["radio-sibling"][0]["hosts"][key]["id"] == expected
    assert accessibility["checkbox-sibling"]["choice"]["value"] == "checkbox, checked"
    assert accessibility["switch-sibling"]["choice"]["value"] == "1"
    assert accessibility["radio-sibling"]["apple"]["value"] == "radio button, unchecked"
    assert accessibility["radio-sibling"]["banana"]["value"] == "radio button, checked"

    for kind, name in (("checkbox", "notes.txt"), ("switch", "Bluetooth"), ("radio", "Apple")):
        hosts = paths[kind + "-names"][0]["hosts"]
        for key in ("direct", "rendered"):
            assert hosts[key]["label"] == name and hosts[key]["labelledBy"] is None

    name = "Associated label"
    dynamics = {
        "dynamic-name": [name, "Custom name", name, "Custom name", name],
        "dynamic-label": [None, name, None, "Custom name", "Custom name", "Custom name", name],
    }
    for mode, names in dynamics.items():
        path = paths[mode]
        assert [p["phase"] for p in path] == list(range(len(names)))
        assert len({p["hosts"]["choice"]["tag"] for p in path}) == 1
        for p, expected in zip(path, names, strict=True):
            hosts = p["hosts"]
            assert hosts["choice"]["id"] == "dynamic-label" and hosts["choice"]["label"] == expected
            if expected == name:
                association(hosts, "choice", "label", name)
            else:
                assert hosts["choice"]["labelledBy"] is None

    for mode, key, value in (("group-wrapping", "granny-smith", True), ("group-sibling", "gala", False)):
        path = paths[mode]
        for p in path:
            for choice_name in ("fuji", "gala", *(("granny-smith",) if value else ())):
                association(p["hosts"], choice_name, choice_name + "-label", choice_name.replace("-", " ").title())
                if not value:
                    assert p["hosts"][choice_name + "-description"]["id"]
        assert checked(path, key) == [not value, value]
        assert activations(path) == [[["press:" + key + "-label", None], ["checked:" + key, value]]]
    for mode in ("group-ids", "group-button-ids"):
        path = paths[mode]
        for p in path:
            hosts = p["hosts"]
            ids = [hosts[k]["id"] for k in ("label", "fuji", "gala", *(("parent",) if p["phase"] == 0 else ()))]
            assert all(ids) and len(set(ids)) == len(ids)
            assert hosts["group"]["labelledBy"] == [hosts["label"]["id"]]
            if p["phase"] == 0:
                assert hosts["parent"]["controls"].split() == [hosts[k]["id"] for k in ("fuji", "gala")]
            else:
                assert "parent" not in hosts
        if mode == "group-ids":
            assert paths[mode][1]["events"] == [["press:label", None]]
            assert all(paths[mode][1]["hosts"][k]["checked"] is False for k in ("parent", "fuji", "gala"))


def verify_focus(focus):
    verify_identity(focus, "Focus.jsx.template")
    positive, prevented = focus["trials"]
    assert [p["prevented"] for p in (positive, prevented)] == [False, True]
    for trial in (positive, prevented):
        assert trial["before"]["outside"]["focused"] and not trial["before"]["name"]["focused"]
        for checkpoint in ("afterPress", "afterType"):
            assert trial[checkpoint]["name"]["focused"] is not trial["prevented"]
            assert trial[checkpoint]["outside"]["focused"] is trial["prevented"]
    assert positive["afterType"]["name"]["text"] == prevented["afterType"]["name"]["text"] == "1"
    assert positive["afterType"]["outside"]["text"] == "" and prevented["afterType"]["outside"]["text"] == "2"
    press, native_focus, value = positive["events"]
    assert press == {"event": "press", "value": False}
    assert native_focus["event"] == "focus" and isinstance(native_focus["value"], int)
    assert value == {"event": "name", "value": "1"}
    assert prevented["events"] == [{"event": "press", "value": True}, {"event": "outside", "value": "2"}]


if __name__ == "__main__":
    header, *trials = [json.loads(line) for line in (HERE / "observations.ndjson").read_text().splitlines()]
    verify(header, trials)
    verify_focus(json.loads((HERE / "focus.json").read_text()))
    print(f"Verified {len(trials)} iPhone Fabric trials, {sum(len(t['checkpoints']) for t in trials)} choice checkpoints, and both portal focus outcomes.")
