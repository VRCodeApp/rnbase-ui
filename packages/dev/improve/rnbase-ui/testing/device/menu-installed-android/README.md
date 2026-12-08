# Installed Android Menu and ContextMenu replay

The packed Menu and ContextMenu run in a React Native 0.88.1 Fabric debug app on an Android API 36 emulator. A virtio mouse supplies movement and both buttons, and Android supplies the keys. The driver reads the accessibility tree for what is on screen and which view has focus, and the app logs its public callbacks. [Recorded results, callbacks, hashes and controls](receipt.json)

The host sets `ReactFeatureFlags.dispatchPointerEvents`. Hover and secondary-button behaviour was measured with that flag only. An app that leaves it off receives no pointer events from React Native.

| Upstream case                   | Installed result                                                                                                                    |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| MenuFilterSubmenuRoot 695       | In all three filter combinations, ArrowLeft closed the vertical submenu and moved the horizontal parent's highlight to `First`.     |
| MenuRoot.detached-triggers 834  | After the menu moved to the second popover trigger, Enter on the nested item closed the whole menu.                                 |
| MenuSubmenuTrigger 31           | Enter and Space on a hover-opened trigger left both menus open.                                                                     |
| MenuRoot 1166                   | Escape closed only the hover-opened submenu, with focus on its trigger.                                                             |
| MenuRoot 1307                   | Shift+Tab from `Item 4.1` closed the submenu, focused its trigger and kept the parent open.                                         |
| MenuRoot 2491, 2671             | Both menus stayed open while the mouse moved into the submenu.                                                                      |
| MenuRoot 2721                   | A sibling hover closed the third level, and the second level stayed open after the mouse left it.                                   |
| MenuRoot 3019                   | Crossing onto the trigger's own child before the 100 ms delay still opened the submenu.                                             |
| MenuFilterRoot 4384, 4395, 4407 | Moving to a parent row closed the filtered submenu. Reopening it after typing `em` showed an empty editor.                          |
| ContextMenuRoot 286, 315        | With the popup focused after a secondary click, Shift+Tab and Tab each closed the menu and returned focus to the surface.           |
| ContextMenuRoot 101             | Releasing the held secondary button over a submenu trigger opened nothing.                                                          |
| ContextMenuRoot 151, 187        | A stationary release reached the item under the cursor and the menu stayed open with one callback.                                  |
| ContextMenuTrigger 98, 128, 207 | A release outside kept the menu before 500 ms and canceled it after. After the trigger unmounted, the late release changed nothing. |
| MenuPopup 367                   | A drag release on an item closed the menu and `finalFocus` received `mouse`.                                                        |
| MenuItem 58                     | Hover left focus on the editor. The button press focused the item before release and click, for both item hosts.                    |

The mouse rows use the non-Mac activation policy, which is Android's. The menubar declarations were not measured. Nothing here covers iOS.

## Faults found and fixed

- Fabric pointer payloads carry no event type, so Enter or Space on a hover-opened submenu trigger closed it as a press.
- A mouse that reached a submenu before the parent trigger's deferred leave settled lost focus to the parent popup.
- A secondary button held for 500 ms also fired the ContextMenu trigger's long press, which moved the popup and discarded the release that should cancel it.

- PortalHost flattened its underlay view until a modal popup hid the app from accessibility. Opening or closing one reparented the app and dropped the focused view.
- Fabric could run the context popup's focus command before mounting the popup, so the popup never took focus.

The recorded packages are the sources of `cf8bad43`. The first three faults were fixed earlier; their parent and broken-tarball controls under `controls` ran on an earlier host APK whose native code came from another lane's cached project, and were not repeated. The parent of the last two fixes (`98d868e3`) failed both context Tab cases on a host rebuilt from it. After copying a host project, delete `android/build/generated/autolinking` before building, or Gradle keeps compiling the original project's native sources.

## Open fault

On the installed app, Tab or Shift+Tab inside a modal Dialog moves focus to its full-screen backdrop and then outside the Dialog. A plain Dialog does this on `98d868e3` too. From a Dialog opened by a menu item, a second press reaches a menu item and closes the menu.

## Replay

Use a dedicated API 36 emulator started with `ANDROID_EMULATOR_FEATURES=VirtioMouse` and a token-protected gRPC port. Turn off `secure stylus_handwriting_enabled` and `system mouse_pointer_acceleration_enabled`; the keyboard's handwriting onboarding otherwise covers the app and receives the hover. Install the `com.rnbaseui.hoveraudit` debug host and point it at Metro. The staged app holds `App.jsx` from `App.jsx.template`, the matched React and Utils tarballs, and `source-commit.txt`. The mouse transport and its Python requirements are those of the [installed Android harness](../upstream-e2e/navigation-hover-android.md).

```sh
python run.py --app "$APP" --evidence "$RUN" --discovery "$EMULATOR_INI" \
  --serial "$SERIAL" --metro-port "$PORT" submenu-enter context-late
```

Without case names the driver runs every case. Extracted package files share one modification time, so touch them and restart Metro with `--reset-cache` after swapping tarballs. Several cases measure 100 ms and 500 ms windows and can fail on a heavily loaded host.
