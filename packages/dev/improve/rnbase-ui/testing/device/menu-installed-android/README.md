# Installed Android Menu and ContextMenu replay

The packed Menu and ContextMenu run in a React Native 0.88.1 Fabric debug app on an Android API 36 emulator. A virtio mouse supplies movement and both buttons, and Android supplies the keys. The driver reads the accessibility tree for what is on screen and which view has focus, and the app logs its public callbacks. [Recorded results, callbacks, hashes and controls](receipt.json)

The host sets `ReactFeatureFlags.dispatchPointerEvents`. Hover and secondary-button behaviour was measured with that flag only. An app that leaves it off receives no pointer events from React Native.

| Upstream case                     | Installed result                                                                                                                    |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| MenuFilterSubmenuRoot 695         | In all three filter combinations, ArrowLeft closed the vertical submenu and moved the horizontal parent's highlight to `First`.     |
| MenuRoot.detached-triggers 834    | After the menu moved to the second popover trigger, Enter on the nested item closed the whole menu.                                 |
| MenuSubmenuTrigger 31             | Enter and Space on a hover-opened trigger left both menus open.                                                                     |
| MenuRoot 1166                     | Escape closed only the hover-opened submenu, with focus on its trigger.                                                             |
| MenuRoot 1307                     | Shift+Tab from `Item 4.1` closed the submenu, focused its trigger and kept the parent open.                                         |
| MenuRoot 2491, 2671               | Both menus stayed open while the mouse moved into the submenu.                                                                      |
| MenuRoot 2721                     | A sibling hover closed the third level, and the second level stayed open after the mouse left it.                                   |
| MenuRoot 3019                     | Crossing onto the trigger's own child before the 100 ms delay still opened the submenu.                                             |
| MenuFilterRoot 4384, 4395, 4407   | Moving to a parent row closed the filtered submenu. Reopening it after typing `em` showed an empty editor.                          |
| ContextMenuRoot 286, 315          | With the popup focused after a secondary click, Shift+Tab and Tab each closed the menu and returned focus to the surface.           |
| ContextMenuRoot 101               | Releasing the held secondary button over a submenu trigger opened nothing.                                                          |
| ContextMenuRoot 151, 187          | A stationary release reached the item under the cursor and the menu stayed open with one callback.                                  |
| ContextMenuTrigger 98, 128, 207   | A release outside kept the menu before 500 ms and canceled it after. After the trigger unmounted, the late release changed nothing. |
| MenuPopup 367                     | A drag release on an item closed the menu and `finalFocus` received `mouse`.                                                        |
| MenuItem 58                       | Hover left focus on the editor. The button press focused the item before release and click, for both item hosts.                    |
| Menubar 398                       | Tab focused `File` without opening it, and Enter opened its menu, in all three trigger arrangements.                                |
| MenuPositioner 768                | `nodeOpenChange` reported open and close with the Popover's node id while the positioner was mounted.                               |
| MenuRoot 2781                     | After a click within 500 ms of a hover open and an item press, hovering the trigger reopened the menu.                              |
| MenuTrigger 406                   | After the mouse left and returned, a click within 500 ms of the reopening kept the menu open.                                       |
| MenuRoot 3105, 3148, 3184         | A drag release checked the checkbox item, focused a disabled item without activating it, or canceled the opening from outside.      |
| MenuRoot.detached-triggers 551    | A drag release on a submenu item clicked once and closed both menus. The second trigger then opened the menu.                       |
| MenuRoot 4898                     | A kept submenu reopened on hover while focus stayed on the outside editor.                                                          |
| MenuFilterRoot 4779               | A canceled opening requested once and showed no popup.                                                                              |
| MenuFilterRoot 5459, 5520         | A mouse returning to the submenu trigger focused the parent editor and restored its highlight.                                      |
| MenuFilterRoot.scoping 1063, 1173 | A menu opened by hover or by touch left the outside editor in the accessibility tree.                                               |
| MenuRoot 1506, 1575, 1638         | Both popups stayed mounted, and focus stayed in the nested Dialog. 1506 and 1638 stay partial.                                      |
| MenuPositioner 821                | Escape closed the nested Popover and focused its trigger. The next Escape closed the menu with the second `nodeOpenChange`.         |
| MenuRoot 214                      | The mouse took longer than 40 ms to cross a 24 point gap, and the hover-opened menu stayed open.                                    |
| MenuFilterRoot 1347               | Tab from the click-opened submenu editor focused the field after the menu and closed both popups.                                   |
| Filterable popup conformance      | Only a mouse open focused the editor. A controlled open after an ignored or earlier keyboard open highlighted no item.              |

The mouse rows use the non-Mac activation policy, which is Android's. Of the menubar declarations only 398 was measured.

`ref.focus()` does nothing on a filterable `Menu.List` or its items in this app, so the list focus conformance cases and MenuList 63 were not replayed. Nothing here covers iOS.

## Faults found and fixed

- Fabric pointer payloads carry no event type, so Enter or Space on a hover-opened submenu trigger closed it as a press.
- A mouse that reached a submenu before the parent trigger's deferred leave settled lost focus to the parent popup.
- A secondary button held for 500 ms also fired the ContextMenu trigger's long press, which moved the popup and discarded the release that should cancel it.

- PortalHost flattened its underlay view until a modal popup hid the app from accessibility. Opening or closing one reparented the app and dropped the focused view.
- Fabric could run the context popup's focus command before mounting the popup, so the popup never took focus.
- A menu item's late pointer leave pulled focus back to the menu after it had moved into a Dialog that the item opened.
- A hover-opened menu highlighted and focused its first item. Upstream focuses the popup and highlights nothing.
- Escape closed a Popover without returning focus to its trigger.
- A hover-opened menu closed when the mouse took more than 40 ms to cross the gap to its popup.

The recorded packages are the sources of the commit that adds this receipt. Controls named after `f4b7e888` ran against that earlier package. Every control under `controls` ran on a host whose autolinked native project is the replay app itself. Parent packages and packages with one deliberate break each fail their cases. After copying a host project, delete `android/build/generated/autolinking` before building, or Gradle keeps compiling the original project's native sources.

## Limits and open faults

A leave that lands in the gap toward a hover popup allows the slowest crossing upstream's safe polygon accepts, 0.1 point per millisecond up to 500 ms. A pointer resting in the gap longer than that closes the menu, where upstream keeps it open.

A modal Popover opened from the keyboard leaves focus outside the popup, so Escape cannot close it. That fault is open.

## Replay

Use a dedicated API 36 emulator started with `ANDROID_EMULATOR_FEATURES=VirtioMouse` and a token-protected gRPC port. Turn off `secure stylus_handwriting_enabled` and `system mouse_pointer_acceleration_enabled`; the keyboard's handwriting onboarding otherwise covers the app and receives the hover. Install the `com.rnbaseui.hoveraudit` debug host and point it at Metro. The staged app holds `App.jsx` from `App.jsx.template`, the matched React and Utils tarballs, and `source-commit.txt`. The mouse transport and its Python requirements are those of the [installed Android harness](../upstream-e2e/navigation-hover-android.md).

```sh
python run.py --app "$APP" --evidence "$RUN" --discovery "$EMULATOR_INI" \
  --serial "$SERIAL" --metro-port "$PORT" submenu-enter context-late
```

Without case names the driver runs every case. Extracted package files share one modification time, so touch them and restart Metro with `--reset-cache` after swapping tarballs. Several cases measure 100 ms and 500 ms windows and can fail on a heavily loaded host. `open-hover` has closed shortly after opening on a host with a load average above 150.
