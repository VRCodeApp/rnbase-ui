"""Pack a React tarball with one behavior broken."""
import io
import sys
import tarfile

CONTROLS = {
    "no-chip-entry": ("package/dist/native/combobox/input/ComboboxInput.native.js",
                      "nextIndex = renderedChipsCount > 0 ? renderedChipsCount - 1 : undefined;",
                      "nextIndex = undefined;"),
    "no-typeahead": ("package/dist/native/combobox/trigger/ComboboxTrigger.native.js",
                     "enabled: !open && !readOnly && !comboboxDisabled && selectionMode === 'single',",
                     "enabled: false,"),
    # The release of a mouse press activates again, after its down was vetoed.
    "no-release-guard": ("package/dist/native/combobox/chips/ComboboxChips.native.js",
                         "mousePointer.current = undefined;\n                        return;\n                    }\n                    trackOpenMethod",
                         "mousePointer.current = undefined;\n                    }\n                    trackOpenMethod"),
    "no-motion": ("package/dist/native/combobox/clear/ComboboxClear.native.js",
                  "useNativeAnimatedPresence(visible, store.context.clearRef, onEnter, onExit)",
                  "useNativeAnimatedPresence(visible, store.context.clearRef, undefined, undefined)"),
}

if __name__ == "__main__":
    name, source, target = sys.argv[1:]
    member, before, after = CONTROLS[name]
    changed = False
    with tarfile.open(source) as original, tarfile.open(target, "w:gz") as control:
        for entry in original.getmembers():
            data = original.extractfile(entry).read() if entry.isfile() else None
            if entry.name == member:
                text = data.decode()
                assert text.count(before) == 1, f"{member}: expected one match of {before!r}"
                data = text.replace(before, after).encode()
                entry.size = len(data)
                changed = True
            control.addfile(entry, None if data is None else io.BytesIO(data))
    assert changed, f"No {member} in {source}"
