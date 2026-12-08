# select-installed

Replays pinned upstream Select declarations on an installed React Native 0.88.1
Fabric app, on an Android API 36 emulator and an iOS 27.2 simulator. The app
imports only the public `@rnbase-ui/react` exports.

| Scene                                              | Upstream declaration                              | Pointer      |
| -------------------------------------------------- | ------------------------------------------------- | ------------ |
| `popover-gala`                                     | `root/SelectRoot.test.tsx:2760`                   | mouse, touch |
| `popover-reopen`                                   | `root/SelectRoot.test.tsx:2808`                   | mouse, touch |
| `popover-drag`                                     | `root/SelectRoot.test.tsx:2996`                   | mouse        |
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

## Pointer-event host

Stock React Native 0.88 does not send pointer events on Android, so a Select
without a filter opens when the press is released. Behaviors of the held opening
press need a debug host that sets
`ReactFeatureFlags.dispatchPointerEvents = true` before `loadReactNative()` in
`MainApplication.kt`. `popover-drag` runs only there.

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

[`receipt.json`](receipt.json) holds the first run: Android on the packages from
`6b5d1b95`, iOS on those from `12942bde`, with its iOS controls.

[`android-pointer.json`](android-pointer.json) holds the Android rerun on the
packages from `5b0a604f` plus the fix in `339a66ca`. All thirteen scenes passed in the pointer-event host,
and the twelve other than `popover-drag` passed in the stock host. Controls failed
the Popover scenes, the replacement scenes, `side-aligned`, `first-selected` and
`release-later`. The replacement control ran in the stock host, the others in the
pointer-event host. iOS was not rerun on these packages.

The catalog marks thirteen declarations complete. `popover-modal` (`:2869`) has no
failing control: it was marked complete on its passing runs alone.

The driver holds the mouse for 150 ms when it reopens an aligned popup. A release
on the selected row more than 400 ms after opening selects it.

## Port fix found here

After a selection near the end of a scrolled list, the closed popup kept its
`ScrollView` offset. Replacing the options and reopening measured and aligned rows
at that offset. The popup now rewinds when it unmounts, and an opening that drops
its selection in the same update no longer reveals the old row. iOS recreates
a hidden `ScrollView` from its saved offset and drops that command, so a popup
that closed scrolled rewinds again when shown.

An opening drag released on a modal Select's backdrop left the popup open: the
portal claimed the whole surface, backdrop included. The release now cancels the
opening with `cancel-open`. The package from before that change fails
`popover-drag`.

A second `Select.Portal` inside an open popup hid the popup's own list from
accessibility: the later modal entry hid every earlier portal, including those of
its own popup. [`ios-portal.json`](ios-portal.json) records `portalled` passing
with the row in the iOS accessibility tree, and failing with the old rule.
Android's `uiautomator` dump includes hidden views, so it did not show this.
