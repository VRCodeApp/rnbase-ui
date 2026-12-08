# select-installed

Replays pinned upstream Select declarations on an installed React Native 0.88.1
Fabric app, on an Android API 36 emulator and an iOS 27.2 simulator. The app
imports only the public `@rnbase-ui/react` exports.

| Scene                                              | Upstream declaration                              | Pointer      |
| -------------------------------------------------- | ------------------------------------------------- | ------------ |
| `popover-gala`                                     | `root/SelectRoot.test.tsx:2760`                   | mouse, touch |
| `popover-reopen`                                   | `root/SelectRoot.test.tsx:2808`                   | mouse, touch |
| `popover-modal`                                    | `root/SelectRoot.test.tsx:2869`                   | mouse, touch |
| `portalled`                                        | `root/SelectRoot.test.tsx:1234`                   | mouse, touch |
| `replace-closed`, `replace-reset`, `replace-stale` | `root/SelectRoot.test.tsx:5185`, `:5247`, `:5315` | mouse, touch |
| `filter-scroll`                                    | `filter-root/SelectFilterRoot.test.tsx:838`       | mouse, touch |
| `side-right`                                       | `trigger/SelectTrigger.test.tsx:377`              | mouse, touch |
| `side-aligned`                                     | `trigger/SelectTrigger.test.tsx:405`              | mouse        |
| `first-selected`                                   | `root/SelectRoot.test.tsx:6406`                   | mouse        |
| `release-later`                                    | `trigger/SelectTrigger.test.tsx:142`              | mouse        |

The mouse scenes run on Android only: aligned item positioning needs a mouse
opening, and the iOS simulator delivers touch only.

## Run

Stage the app with `../collections/stage.sh <app> App.jsx.template`, install it on
your own devices, and start Metro in the app directory. Then, per platform:

```sh
JAVA_HOME=$(/usr/libexec/java_home -v 17) python3 -B replay.py \
  --platform android --target emulator-5590 --port 8085 \
  --metro-logs <Stim client.ndjson> --agent-state <dir> --session <name> \
  --evidence <dir> --app <app> [scene ...]
```

Before the scenes, it checks that Metro serves the same module bytes as the
tarballs in `<app>`. Restart Metro with `--reset-cache` after changing them:
extracted files share one modification time, so a warm cache can keep running
the previous transform. The command exits 1 when a scene
fails and writes `<platform>.json` with each
scene's observations and inputs. iOS reads fixture records from the Metro log;
Android reads them from logcat.

## Input notes

- `MouseGesture.java` sends a `TOOL_TYPE_MOUSE` press with `BUTTON_PRIMARY`.
  `adb shell input mouse tap` carries no button state, so React Native treats it
  as touch and the popup does not align with the trigger.
- Stock Android starts a scrollbar drag for a primary mouse press within 48 dp of
  a visible thumb. The scrolling popups are wide enough to keep rows clear of it.
- Outside-press dismissal needs the screen content inside `PortalHost`.

## Results

[`receipt.json`](receipt.json) holds the package and served module hashes,
callbacks, visible state and controls. Android passed all twelve scenes on the
packages from `6b5d1b95`. iOS passed its nine on the packages from `12942bde`.

The catalog marks six declarations complete. The replacement scenes still need an
Android run on `12942bde`. The three mouse-only scenes passed but have no
negative control, so their declarations stay partial.

On iOS, the second portal in `portalled` hides the open list from the
accessibility tree, so the driver reads the row's public ref there. That has not
been investigated.

## Port fix found here

After a selection near the end of a scrolled list, the closed popup kept its
`ScrollView` offset. Replacing the options and reopening measured and aligned rows
at that offset. The popup now rewinds when it unmounts, and an opening that drops
its selection in the same update no longer reveals the old row. iOS recreates
a hidden `ScrollView` from its saved offset and drops that command, so a popup
that closed scrolled rewinds again when shown.
