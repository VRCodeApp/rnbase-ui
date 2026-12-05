"""Pack a Menu keyboard regression by changing one generated native module."""

import argparse
import gzip
import io
import tarfile
from pathlib import Path


MENU = "menu/root/MenuRoot.native.js"
TYPEAHEAD = "utils/popups/interactions/useTypeahead.native.js"
CONTROLS = {
    "highlight-only": (
        "utils/popups/interactions/useListNavigation.native.js",
        "cancelInitialFocus();\n            focusListItem(item);",
        "cancelInitialFocus();\n            if (activeIndex === 0) focusListItem(item);",
    ),
    "include-native-disabled": (
        MENU,
        "disabledIndices: (index) => isUnavailableNativeMenuItem(store.context.itemDomElements.current[index]),\n        activeIndex,",
        "disabledIndices: [],\n        activeIndex,",
    ),
    "ignore-label": (
        "menu/item/MenuItem.native.js",
        "label: label ?? nativeMenuLabel(componentProps)",
        "label: nativeMenuLabel(componentProps)",
    ),
    "drop-diacritic": (
        TYPEAHEAD,
        "stringRef.current += key;",
        "stringRef.current += key === 'ą' ? 'a' : key;",
    ),
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("control", choices=CONTROLS)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()

    module, original, replacement = CONTROLS[args.control]
    path = "package/dist/native/" + module
    with tarfile.open(args.source) as source:
        contents = source.extractfile(path).read().decode()
        if contents.count(original) != 1:
            parser.error(f"expected exactly one match in {path}")
        modified = contents.replace(original, replacement).encode()
        with args.output.open("xb") as raw:
            with gzip.GzipFile(filename="", fileobj=raw, mode="wb", mtime=0) as compressed:
                with tarfile.open(fileobj=compressed, mode="w") as output:
                    for entry in source:
                        if entry.name == path:
                            entry.size = len(modified)
                            output.addfile(entry, io.BytesIO(modified))
                        else:
                            output.addfile(entry, source.extractfile(entry) if entry.isfile() else None)


if __name__ == "__main__":
    main()
