# NavigationMenu rows on installed Android

`run.py` replays eight NavigationMenuRoot cases on the React Native 0.88.1 Fabric app on an API 36 emulator, with `dispatchPointerEvents` enabled. Results are in `observations.json`. iOS was not run.

| Row  | Scene           | What it shows                                                                                                               |
| ---- | --------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 1520 | `outside-1520`  | A click opens and focuses the trigger. A click on an outside control closes the menu and that control keeps focus.          |
| 1545 | `hover-1545`    | A buttonless mouse move opens and closes the menu. The trigger expands, collapses and never takes focus.                    |
| 1725 | `keys-1725`     | After a click and scripted focus, Right moves to the second trigger without a change, and Down changes once and expands it. |
| 2031 | `disabled-2031` | A focused disabled trigger stays collapsed on Down, with no content and no change.                                          |
| 2184 | `exit-2184`     | A retained exit survives a click that moves focus away. `unmount` removes it with one close completion.                     |
| 2436 | `tab-2436`      | Tab goes from the trigger to the content control, then out, which unmounts the popup and collapses the trigger.             |
| 2474 | `tab-2474`      | With nothing else focusable, Tab twice leaves the trigger focused and the popup and its expanded state in place.            |
| 4216 | `tab-4216`      | Tab from the last nested link reaches the next top-level trigger, and the nested panel and its trigger stay open.           |

The `aria-expanded` assertions are read as Android exposes them: an expanded node carries the Collapse action and a collapsed one the Expand action. `uiautomator dump` omits actions, so `NodeState.java` reads them through `UiAutomation`. Only one such client can be registered, so the replay stops agent-device's snapshot helper first. The next snapshot restarts it.

The lists use `flexDirection: "row"`, matching their horizontal orientation. In 1520 and 2184 the outside control is a `TextInput` with no keyboard, because an Android `Pressable` does not take focus when clicked.

## Controls

Each control is one broken package that fails its scene. `make-control.py` builds them.

| Control                  | Broken behavior                           | Fails                        |
| ------------------------ | ----------------------------------------- | ---------------------------- |
| `restore-hover-focus`    | Every completed close focuses the trigger | `hover-1545`, `outside-1520` |
| `duplicate-change`       | One request reaches `onValueChange` twice | `keys-1725`                  |
| `disabled-opens`         | The trigger ignores `disabled`            | `disabled-2031`              |
| `blur-drops-opt-out`     | A blur drops the manual unmount opt-out   | `exit-2184`                  |
| `keep-open-on-focus-out` | Focus leaving the menu does not close it  | `tab-2436`                   |
| `no-tab-registration`    | The panel is not in the Android Tab order | `tab-4216`                   |
| `popup-takes-tab`        | The popup is a focus target of its own    | `tab-2474`                   |

## Replay

Stage `App.jsx.template` into an installed app with the packed `@rnbase-ui/react` and `@rnbase-ui/utils`, start Metro, then run:

```sh
python3 run.py --app "$app" --metro "$metro_json" --serial "$serial" --evidence "$evidence" --session navigation-menu-rows
```
