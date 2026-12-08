# @rnbase-ui/testing-device-filter-popup-focus-android

Pointer entry into filterable popups, replayed on an installed Android Fabric app (API 36, React Native 0.88.1) built with `dispatchPointerEvents`. The scenes use `Menu.FilterProvider`, which renders the shared FilterDropdown popup. Case names are the line in upstream `FilterDropdownRoot.test.tsx`.

```sh
python3 -B run.py --target <serial> --session <name> --agent-state <dir> --evidence <dir> \
  --app <installed app> --work <dir> --port <metro port> [cases...]
```

- `root_105`, `root_133`: with the parent filter focused, a mouse entering a portalled or inline nested popup focuses the nested filter.
- `root_75`: a mouse entering the popup focuses its filter from an outside control, and so does calling `focus()` on the popup ref while the outside control has focus.

`controls.json` removes the pointer handoff, and all three cases fail. Removing the popup ref focus request fails `root_75`. Removing only the check that keeps a parent popup from claiming the nested popup's pointer event still passes, because the parent also leaves focus alone while it contains the focused filter. That check is not separately controlled.

## What this does not show

- The popup ref focus uses the keyboard scope, so it exists on Android only.
- A host without `dispatchPointerEvents` receives no pointer entry at all.
- Emulator mouse input only.
