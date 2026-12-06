# Menu and Select filter highlight after a row moves on Android

The Base UI pin is `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. [The shared test at line 199](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/filterablePopupConformanceTests.tsx#L199-L218) opens with a mouse click, types `a`, hovers Gamma, types `m`, waits for Alpha to disappear, then explicitly dispatches `pointerleave` to Gamma. It checks that the focused editor still identifies Gamma via its HTML active-descendant attribute. MenuFilterRoot registers the test at line 90 and SelectFilterRoot at line 67.

The [mounted suite](../filter-resting-mouse-window.native.test.tsx) renders the public components from matched packages. It projects ReactFabric commits through real Yoga into a focused Robolectric Android API 35 Activity with the stock React Native 0.88.1 View, TextInput and pointer dispatcher. Android sends primary mouse down and up to the trigger. The actual `ReactEditText` then receives Android key down and up for both letters and stays focused. Both profiles enable React Native pointer dispatch and imperative focus and events. The generic key flag is tested both off and on.

| Scene  | Gamma tag | Gamma bounds at `a` | Same row at `am`   | Hit at `(117, 186)` after reflow | Focused editor tag |
| ------ | --------- | ------------------- | ------------------ | -------------------------------- | ------------------ |
| Menu   | 40        | `(5, 166, 224, 40)` | `(5, 86, 224, 40)` | 56                               | 22                 |
| Select | 108       | `(5, 166, 224, 40)` | `(5, 86, 224, 40)` | 128                              | 90                 |

Each row retains its Android View identity and Fabric tag. After `m`, the list loses Alpha and Beta and the surviving Gamma occupies the former first row. A coordinate probe through stock React Native hit testing shows the old point targets another host. The focus, text and active option are read from the stock editor and its Android accessibility node. The editor still reports `am` and Gamma.

- Applying the new frames and idling the mounted Activity does not emit a leave in this projection. The stock hit probe itself sends no event.
- An Android `ACTION_HOVER_MOVE` sample from an idle mouse at the same `(117, 186)` coordinates makes the stock React Native dispatcher emit Gamma’s `topPointerLeave`, with no `topPointerMove`. The public Gamma leave handler runs once and the focused editor continues to report Gamma.
- Moving the mouse to Gamma at `(117, 106)` and then to the outside sibling at `(340, 172)` emits a second Gamma leave and clears the editor’s active option. The popup stays open, the editor keeps focus and the item is never activated.

This exchange measures projected Yoga geometry, stock Window event routing and the packed component’s reaction after the captured event is delivered into Fabric JavaScript. The HTML IDREF assertion, browser layout semantics, asynchronous hover synthesis after layout by an installed Android app, installed Fabric and input delivery, and UIKit remain outside this evidence.

## Matched archives and control

The exact base `210e3b5a183e158314d9b6ff1e82d9d6a8fb51ea` passes both scenes in each profile. The React archive SHA-256 is `d92049832c7a39b7a28c4e572e14c95aa8841ad8079d8fca96fb65812cb50a34`. Both the base and the control use Utils `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`.

The packed control, React archive `71b63fcefa1ad8b3c73ab9ce985286c6f99e8d7612f5f330d00535f8eae1bdf6`, removes the virtual reference’s switch from pointer modality on editor change in `package/dist/native/utils/popups/interactions/useListNavigation.native.js`. The same row still moves, the same hit and leave are observed, and the editor still has focus and `am`. Both tests fail at the following editor checkpoint because the active option has cleared. The exact base already resets pointer modality on editor change. This adds coverage without a production change.

Both line 199 entries remain dedicated shared partial with mounted evidence. The separate window contract registers each exact title once. The 10,726 ordinary declaration identities and classifications are preserved. The eight neighboring renderer suites pass 104 tests and the shared Yoga helper still passes the mounted NavigationMenu 3558 and 3622 cases. The strict native fixture compiler passes against the workspace and the packed public types. The packed public consumer also compiles with strict NodeNext and Bundler resolution.

## Replay

Stage matching tarballs for the [packed resolver](../composite-form-space.md#reproduce-with-isolated-package-archives) and use the [Android JVM prerequisites](README.md). Reuse the `yoga` executable built by [the existing NavigationMenu window script](navigation-menu-sizing-window.sh). Give each run a fresh exchange directory. Run the Jest and Android commands concurrently, with `generic_keys` set to `false` or `true` in both. For the second command, start after Jest writes `scenarios.json` to the exchange if the machine is busy.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
SELECT_PACKAGE_STAGE="$stage" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  RNBASE_FILTER_RESTING_MOUSE_EXCHANGE="$exchange" \
  RNBASE_FILTER_RESTING_MOUSE_GENERIC="$generic_keys" \
  RNBASE_FILTER_RESTING_MOUSE_YOGA="$yoga" \
  node "$fixture/__run.cjs" --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --testPathPattern='filter-resting-mouse-window\.native\.test\.tsx$' \
  --json --outputFile="$exchange/jest.json"

gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*TextPopupFieldWindowTest.dispatchFieldInputInTheActivity' \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir" \
  -PtextPopupFieldExchange="$exchange" -PtextPopupFieldGenericKeys="$generic_keys"

python3 "$fixture/android-focus-scope/mutate-private-list-mouse.py" filter-resting-mouse \
  "$react_tarball" "$fault_react_tarball"
```

Stage the mutated React tarball with the unchanged Utils tarball for the control. Each exchange contains Window requests and responses, named Menu and Select traces, Jest results and packed resolution paths. The trace separates events collected during layout from the events emitted when the Window receives the same-point sample.

## Space in the focused filter editor

The shared tests at lines 235, 249 and 263 run on Menu and Select. Each script opens its popup with a primary mouse click and checks that Android focused the search editor. ArrowDown highlights Alpha when requested. The editor's active descendant matches Alpha's public host ID, and the Android accessibility node names Alpha. [Original Space tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/filterablePopupConformanceTests.tsx#L235)

| Editor before Space              | Result in both components                                                                               |
| -------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Empty, Alpha highlighted         | One click on Alpha, one close, and no inserted text.                                                    |
| Empty, no highlight              | The same editor keeps focus and stays empty. The popup remains visible and no item receives a click.    |
| Contains `al`, Alpha highlighted | The same editor emits a native text change to `al `. The popup stays open and no item receives a click. |

The Window dispatched both phases of Android `KEYCODE_SPACE` through the keyboard input source. The two empty cases received the scoped hardware key. In the nonempty case, the stock editor inserted the space. Each case passed with generic key events on and off. These tests measure mounted Android JVM delivery. Installed-device and soft-keyboard delivery are separate measurements.

Set `RNBASE_FILTER_RESTING_MOUSE_FILTER=space-` for these six cases or `RNBASE_FILTER_RESTING_MOUSE_FILTER=199` for the original hover pair. The four single-member controls change the key registrations in `menu/input/nativeMenuInput.native.js` or `select/input/SelectInput.native.js`. Removing each component's empty-editor Space binding fails both empty cases for that component. Registering an unconditional Space binding also for a nonempty editor fails its typing case. React SHA-256 is `70d1c4f77f826cfa713cd44f63ecb18679a1961d46171bef9697169d4ce06b7f`. Utils SHA-256 is `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`.

## Keys on the open trigger

Lines 424 and 437 open a nonmodal popup, focus its trigger again and press ArrowDown or `b`. Both the Menu and Select scripts start with a visible popup, a focused trigger and no active descendant. Each key returns focus to the original Android editor. ArrowDown highlights Alpha and links its public ID to the editor. Typing `b` changes the native editor value once and leaves Beta as the only visible option. The popup stays open throughout both scripts. [Original trigger scripts](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/filterablePopupConformanceTests.tsx#L424)

Set `RNBASE_FILTER_RESTING_MOUSE_FILTER=relay-` to select these four cases. Both halves of each Window KeyEvent share a down time. The stock profile delivers key-down through the hardware scope, and the generic profile delivers key-down on the trigger View. The typing script also checks the text change from the mounted ReactEditText. Disabling arrow forwarding separately in Menu and Select left each corresponding editor without the expected highlight. Omitting the shared `commitFilterKey` command lost both typed letters while Space still edited a nonempty filter normally. The fixtures use the same matched React and Utils archives as the Space cases.
