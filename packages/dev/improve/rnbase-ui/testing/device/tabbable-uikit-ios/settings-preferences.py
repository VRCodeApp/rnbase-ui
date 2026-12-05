"""Save the simulator's settings domains before enabling Full Keyboard Access and restore them in Shutdown."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess


DOMAINS = (
    "com.apple.Accessibility.plist", "com.apple.Preferences.plist", "com.apple.keyboard.plist",
    "com.apple.keyboard.preferences.plist", "com.apple.springboard.plist", ".GlobalPreferences.plist",
    "com.apple.FullKeyboardAccess.plist", "com.apple.accessibility.api.plist",
)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest() if path.is_file() else None


def preferences(udid):
    return Path.home() / "Library/Developer/CoreSimulator/Devices" / udid / "data/Library/Preferences"


def save(run, udid):
    source = preferences(udid)
    backup = run / "settings-original"
    backup.mkdir(exist_ok=True)
    manifest = backup / "hashes.json"
    if manifest.exists():
        raise FileExistsError(manifest)
    for name in DOMAINS:
        if not (backup / name).exists() and (source / name).is_file():
            shutil.copy2(source / name, backup / name)
    manifest.write_text(json.dumps({name: digest(backup / name) for name in DOMAINS}, indent=2) + "\n")


def restore(run, udid):
    devices = json.loads(subprocess.check_output(["xcrun", "simctl", "list", "devices", "-j"]))["devices"]
    state, = [row["state"] for group in devices.values() for row in group if row["udid"] == udid]
    assert state == "Shutdown", state
    source = preferences(udid)
    backup = run / "settings-original"
    after = run / "settings-after"
    after.mkdir(exist_ok=True)
    original = json.loads((backup / "hashes.json").read_text())
    for name, expected in original.items():
        current = source / name
        assert digest(backup / name) == expected
        if digest(current) == expected:
            continue
        if current.is_file():
            current.replace(after / name)
        if expected is not None:
            shutil.copy2(backup / name, current)
    restored = {name: digest(source / name) for name in original}
    assert restored == original
    (run / "settings-restoration.json").write_text(json.dumps({"power": state, "preferences": restored}, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("save", "restore"))
    parser.add_argument("run", type=Path)
    parser.add_argument("udid")
    args = parser.parse_args()
    (save if args.action == "save" else restore)(args.run, args.udid)
