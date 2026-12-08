#!/usr/bin/env python3
"""Assemble contacts.json from the recorded replays, module comparisons and controls.

receipt.py scratch-dir android-fingerprint > contacts.json
receipt.py scratch-dir android-fingerprint --measure commit > size-threshold.json
receipt.py scratch-dir android-fingerprint --ignore commit > swipe-ignore.json
receipt.py scratch-dir android-fingerprint --focus commit > popup-focus.json
receipt.py scratch-dir android-fingerprint --nested commit > nested-swipe.json
receipt.py scratch-dir android-fingerprint --keyboard commit > keyboard-focus.json
receipt.py scratch-dir android-fingerprint --candidates commit > candidates.json

scratch-dir holds android.json, ios.json, modules-<platform>.json, one control-<name>.json,
modules-control-<name>.json and control-<name>/ tarballs for each control, packs-fix2/ with the
tarballs under test, app/ and injector/contact.jar.
"""

import hashlib
import json
import pathlib
import sys

from verify import judge

CONTROLS = {
    "parent": "tarball built from e8b7c5f1, before b25b7aa4 and 75da15ba",
    "never-claim": "useNativeDrawerPan.native.js never claims the responder",
    "claim-all": "useNativeDrawerPan.native.js claims every tracked contact and releases it as a long drag",
    "capture-start": "useNativeDrawerPan.native.js captures every contact as it starts",
    "no-height-guard": "DrawerViewport.native.js resolves snap points before the popup has a height",
}


def load(path):
    return json.loads(path.read_text())


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def observed(record):
    events = record["events"]

    def of(kind):
        return [e for e in events if e["type"] == kind]

    touches = of("touch")
    result = {
        "upstream": f"{record['file']}:{record['line']}",
        "scene": record["scene"],
        "requestedContacts": record.get("contacts", []),
        **({"listSwipe": record["list"]} if "list" in record else {}),
        "callbacks": [
            {k: e[k] for k in ("type", "open", "reason", "point") if k in e}
            for e in events
            if e["type"] in ("openChange", "snapChange", "click", "outsidePress")
        ],
        "backdropSwiping": [e["swiping"] for e in of("backdrop")],
        "visibleAtMarks": {m["name"]: m["visible"] for m in record["marks"]},
        **(
            {"focusedAtMarks": {m["name"]: m["focused"] for m in record["marks"]}}
            if any("focused" in m for m in record["marks"])
            else {}
        ),
        **(
            {
                "keys": [
                    {"type": e["type"], "name": e["name"]}
                    for e in events
                    if e["type"] in ("fieldKey", "outerKey")
                ]
            }
            if of("fieldKey")
            else {}
        ),
        "visible": record["visible"],
        "failedChecks": [name for name, passed in judge(record).items() if not passed],
    }
    if touches:
        ends = {"first": touches[0], "last": touches[-1]}
        result["delivered"] = {
            key: {k: touch[k] for k in ("phase", "x", "y")} for key, touch in ends.items()
        }
        result["delivered"]["count"] = len(touches)
    for kind, key in (("area", "swipeArea"), ("popup", "popup")):
        if of(kind):
            result[key] = {k: v for k, v in of(kind)[-1].items() if k not in ("scene", "n", "type")}
    scrolls = of("scroll")
    if scrolls:
        result["lastScroll"] = {k: scrolls[-1][k] for k in ("name", "x", "y")}
    layouts = of("popup-layout")
    snaps = of("parent-snap")
    if snaps:
        result["popupLayouts"] = [{"height": e["height"], "y": e["y"]} for e in layouts]
        result["parentSnaps"] = [e["translateY"] for e in snaps]
    return result


def against_parent(scratch, host, commit, run, control, label="parent"):
    """A full replay on the package under test, with the failing cases on its parent."""
    receipt = {
        "upstreamCommit": "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601",
        "packageSource": commit,
        "host": host,
    }
    for platform, short in (("android", "a"), ("ios", "i")):
        records = load(scratch / f"{platform}-{run}.json")
        parent = load(scratch / f"{control}-{short}.json")
        receipt[platform] = {
            "modules": load(scratch / f"modules-{platform}-{run}.json"),
            "cases": {key: observed(record) for key, record in records.items()},
            label: {
                "tarballs": load(scratch / f"modules-{control}-{platform}.json")["tarballs"],
                "cases": {key: observed(record) for key, record in parent.items()},
            },
        }
    return receipt


def focus(scratch, host, commit):
    """The popup focus replays with enableKeyEvents on, the same run before the fix, and controls."""
    controls = {}
    for name in ("no-popup-focus-option", "ignore-initial-false", "let-navigation-bubble"):
        records = load(scratch / f"control-{name}.json")
        controls[name] = {
            "tarballs": load(scratch / f"modules-control-{name}.json")["tarballs"],
            "cases": {key: observed(record) for key, record in records.items()},
        }
    records = load(scratch / "focus.json")
    host["android"]["featureFlags"] = {"enableKeyEvents": True}
    del host["ios"]
    return {
        "upstreamCommit": "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601",
        "packageSource": commit,
        "host": host,
        "android": {
            "modules": load(scratch / "modules-android-focus.json"),
            "cases": {key: observed(record) for key, record in records.items()},
        },
        "beforeFix": {
            key: observed(record) for key, record in load(scratch / "nb-before.json").items()
        },
        "controls": controls,
    }


def with_controls(scratch, host, commit, run, names):
    """An Android replay, with one deliberately broken archive for each named control."""
    del host["ios"]
    records = load(scratch / f"{run}.json")
    controls = {}
    for name in names:
        broken = load(scratch / f"control-{name}.json")
        controls[name] = {
            "tarballs": load(scratch / f"modules-control-{name}.json")["tarballs"],
            "cases": {key: observed(record) for key, record in broken.items()},
        }
    return {
        "upstreamCommit": "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601",
        "packageSource": commit,
        "host": host,
        "android": {
            "modules": load(scratch / f"modules-android-{run}.json"),
            "cases": {key: observed(record) for key, record in records.items()},
        },
        "controls": controls,
    }


def candidates(scratch, host, commit):
    """Assemble Drawer candidate replays (145, 238, 1157, 3932) and verify failing controls."""
    del host["ios"]
    host["android"]["featureFlags"] = {"enableKeyEvents": True}
    records = load(scratch / "cur-batch.json")
    for key, record in records.items():
        if observed(record)["failedChecks"]:
            raise SystemExit(f"Main case {key} failed: {observed(record)['failedChecks']}")
    expected_failures = {
        "no-portal-key-bubble": ("focus-keys-hosted",),
        "let-navigation-bubble": ("focus-keys", "focus-keys-hosted"),
        "closed-hit-testable": ("keyboard-closed",),
        "no-a11y-outside-dismiss": ("swipe-virtual-click",),
        "no-nested-height-guard": ("nested-height-stretch",),
    }
    controls = {}
    for name, must_fail in expected_failures.items():
        broken = load(scratch / f"ctl-{name}.json")
        cases_out = {key: observed(record) for key, record in broken.items()}
        for key in must_fail:
            if not cases_out[key]["failedChecks"]:
                raise SystemExit(f"Control {name} did not fail {key}")
        controls[name] = {
            "tarballs": load(scratch / f"modules-ctl-{name}.json")["tarballs"],
            "cases": cases_out,
        }
    return {
        "upstreamCommit": "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601",
        "packageSource": commit,
        "host": host,
        "android": {
            "modules": load(scratch / "modules-android-cur.json"),
            "cases": {key: observed(record) for key, record in records.items()},
        },
        "controls": controls,
    }


def main():
    scratch, fingerprint = pathlib.Path(sys.argv[1]), sys.argv[2]
    receipt = {
        "upstreamCommit": "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601",
        "packageSource": "75da15ba",
        "host": {
            "reactNative": "0.88.1 Fabric",
            "android": {
                "buildFingerprint": fingerprint,
                "appSha256": digest(scratch / "app/android/app/build/outputs/apk/debug/app-debug.apk"),
                "injectorSha256": digest(scratch / "injector/contact.jar"),
                "dispatchPointerEvents": True,
            },
            "ios": {
                "simulator": "iPhone 17e, iOS 27.2",
                "appBinarySha256": digest(
                    scratch / "dd/Build/Products/Debug-iphonesimulator/HelloWorld.app/HelloWorld"
                ),
                "contactSource": "agent-device touch contacts",
            },
        },
    }
    if "--nested" in sys.argv:
        replay = against_parent(scratch, receipt["host"], sys.argv[-1], "nested", "ctl-n", "neverClaim")
        json.dump(replay, sys.stdout, indent=1)
        print()
        return
    if "--candidates" in sys.argv:
        json.dump(candidates(scratch, receipt["host"], sys.argv[-1]), sys.stdout, indent=1)
        print()
        return
    if "--keyboard" in sys.argv:
        replay = with_controls(
            scratch, receipt["host"], sys.argv[-1], "vkp",
            ("blur-and-refocus", "focus-on-contact", "closed-hit-testable"),
        )
        json.dump(replay, sys.stdout, indent=1)
        print()
        return
    if "--focus" in sys.argv:
        json.dump(focus(scratch, receipt["host"], sys.argv[-1]), sys.stdout, indent=1)
        print()
        return
    for mode, run, control in (("--measure", "measure", "ctl"), ("--ignore", "ignore", "ig-ctl")):
        if mode in sys.argv:
            replay = against_parent(scratch, receipt["host"], sys.argv[-1], run, control)
            json.dump(replay, sys.stdout, indent=1)
            print()
            return
    for platform in ("android", "ios"):
        records = load(scratch / f"{platform}.json")
        receipt[platform] = {
            "modules": load(scratch / f"modules-{platform}.json"),
            "cases": {key: observed(record) for key, record in records.items()},
        }
    controls = {}
    for name, change in CONTROLS.items():
        records = load(scratch / f"control-{name}.json")
        modules = load(scratch / f"modules-control-{name}.json")
        tested = receipt["android"]["modules"]["drawerModules"]
        controls[name] = {
            "change": change,
            "tarballs": modules["tarballs"],
            "changedDrawerModules": {
                path: sha for path, sha in modules["drawerModules"].items() if tested.get(path) != sha
            },
            "ran": list(records),
            "failed": {
                key: observed(record)["failedChecks"]
                for key, record in records.items()
                if observed(record)["failedChecks"]
            },
        }
    receipt["controls"] = controls
    json.dump(receipt, sys.stdout, indent=1)
    print()


if __name__ == "__main__":
    main()
