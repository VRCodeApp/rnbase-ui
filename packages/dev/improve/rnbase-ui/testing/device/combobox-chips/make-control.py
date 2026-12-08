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
    "no-chip-focus-close": ("package/dist/native/combobox/chip/ComboboxChip.native.js",
                            "store.setOpen(false, createChangeEventDetails(REASONS.focusOut, event.nativeEvent));",
                            ""),
    "no-chip-keys": ("package/dist/native/combobox/chip/ComboboxChip.native.js",
                     "const nextIndex = handleKeyDown(event);",
                     "const nextIndex = index;"),
    "no-chip-removal-focus": ("package/dist/native/combobox/chip/ComboboxChip.native.js",
                              "queueRemovalFocus({ index: nextIndex, previousCount: selectedValue.length });",
                              ""),
    "allow-disabled-chip": ("package/dist/native/combobox/chip/ComboboxChip.native.js",
                            [("if (disabled || readOnly) {\n                        return;\n                    }",
                              "if (readOnly) {\n                        return;\n                    }"),
                             ("keys: disabled || readOnly ? [] :", "keys: readOnly ? [] :")],
                            None),
}

if __name__ == "__main__":
    name, source, target = sys.argv[1:]
    member, before, after = CONTROLS[name]
    pairs = before if isinstance(before, list) else [(before, after)]
    changed = False
    with tarfile.open(source) as original, tarfile.open(target, "w:gz") as control:
        for entry in original.getmembers():
            data = original.extractfile(entry).read() if entry.isfile() else None
            if entry.name == member:
                text = data.decode()
                for old, new in pairs:
                    assert text.count(old) == 1, f"{member}: expected one match of {old!r}"
                    text = text.replace(old, new)
                data = text.encode()
                entry.size = len(data)
                changed = True
            control.addfile(entry, None if data is None else io.BytesIO(data))
    assert changed, f"No {member} in {source}"
