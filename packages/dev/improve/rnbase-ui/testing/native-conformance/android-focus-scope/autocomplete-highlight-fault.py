"""Repack one emitted native member to test an Autocomplete highlight assertion."""

import argparse
import gzip
import hashlib
import io
import shutil
import tarfile
from pathlib import Path


AUTOCOMPLETE = "package/dist/native/autocomplete/root/AutocompleteRoot.native.js"
COMBOBOX = "package/dist/native/combobox/root/AriaCombobox.native.js"
FAULTS = {
    "item-lock": (
        "package/dist/native/combobox/item/ComboboxItem.native.js",
        "if (disabled || readOnly || navigable) {",
        "if (disabled || navigable) {",
    ),
    "pointer-identity": (
        COMBOBOX,
        "onItemHighlighted(value, createGenericEventDetails(type, event, { index }));",
        "onItemHighlighted(value, createGenericEventDetails(type, type === REASONS.pointer && event "
        "? { ...event } : event, { index }));",
    ),
    "blur-reset": (
        "package/dist/native/combobox/input/ComboboxInput.native.js",
        "if (inline && activeIndex !== null && autoHighlightMode !== 'always') {",
        "if (inline && activeIndex !== null) {",
    ),
    "focus": (
        "package/dist/native/rn-host.native.js",
        'Platform.OS === "android" && isTextInput && inputEditable === false && !__nativeReadOnlyFocusable',
        'Platform.OS === "android" && isTextInput && inputEditable === false',
    ),
    "readonly": (
        AUTOCOMPLETE,
        "(mode === 'inline' || mode === 'both') && !props.readOnly;",
        "(mode === 'inline' || mode === 'both');",
    ),
    "early": (
        COMBOBOX,
        "        const storeActiveIndex = store.state.activeIndex;\n"
        "        if (storeActiveIndex == null) {",
        "        const storeActiveIndex = store.state.activeIndex;\n"
        "        if (storeActiveIndex == null && autoHighlightMode === 'input-change'\n"
        "            && open && !inline && openOnInputClick && candidateItems.length > 0) {\n"
        "            store.set('activeIndex', 0);\n"
        "            return;\n"
        "        }\n"
        "        if (storeActiveIndex == null) {",
    ),
    "blur-true": (
        COMBOBOX,
        "(inline &&\n"
        "                        autoHighlightMode !== 'always' &&\n"
        "                        (!input || !isNativeComboboxInputFocused(input)))",
        "false",
    ),
    "blur-always": (
        AUTOCOMPLETE,
        "_jsx(AriaCombobox, { ...other, itemToStringLabel:",
        "_jsx(AriaCombobox, { ...other,\n"
        "        ...(other.inline && other.autoHighlight === 'always' ? { autoHighlight: true } : {}),\n"
        "        itemToStringLabel:",
    ),
}


def members(archive):
    with tarfile.open(archive, "r:gz") as package:
        return {
            member.name: hashlib.sha256(package.extractfile(member).read()).hexdigest()
            for member in package
            if member.isfile()
        }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("case", choices=FAULTS)
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    args.destination.mkdir(parents=True)
    react_name = "rnbase-ui-react-0.1.0.tgz"
    utils_name = "rnbase-ui-utils-0.1.0.tgz"
    source = args.source / react_name
    destination = args.destination / react_name
    changed_member, before, after = FAULTS[args.case]

    with (
        tarfile.open(source, "r:gz") as pristine,
        destination.open("wb") as output,
        gzip.GzipFile(filename="", mode="wb", fileobj=output, mtime=0) as data,
        tarfile.open(fileobj=data, mode="w|") as fault,
    ):
        for member in pristine:
            contents = pristine.extractfile(member) if member.isfile() else None
            if member.name == changed_member:
                script = contents.read().decode()
                if script.count(before) != 1:
                    raise ValueError(f"Missing or ambiguous edit in {member.name}")
                payload = script.replace(before, after).encode()
                member.size = len(payload)
                contents = io.BytesIO(payload)
            fault.addfile(member, contents)

    original, mutated = members(source), members(destination)
    assert original.keys() == mutated.keys()
    assert [name for name in original if original[name] != mutated[name]] == [changed_member]
    shutil.copyfile(args.source / utils_name, args.destination / utils_name)
    for archive in (destination, args.destination / utils_name):
        print(hashlib.sha256(archive.read_bytes()).hexdigest(), archive)


if __name__ == "__main__":
    main()
