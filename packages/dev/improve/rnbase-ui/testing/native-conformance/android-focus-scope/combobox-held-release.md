# Combobox selection on a held trigger release

The pinned case is `ComboboxRoot.test.tsx:7793`, “keeps the filter text when a drag-select release commits the selection,” at Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`, blob `a630eae0cecc4ec2c4e604c9b34211abe9ac9119`. The original types `app` into a default-open multiple Combobox, moves the mouse over Apple, and dispatches a primary `mouseup` on Apple. Its sequence supplies no preceding mouse down. The packed renderer test delivers a closed trigger down, a held move and an item release. [Pinned declaration](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L7793-L7830) · [Existing renderer](../combobox-selection-ownership.native.test.tsx)

| Original assertion                               | Packed renderer                                                                                     | Mounted Android Window                                                                                                                    |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Apple has `data-highlighted` after mouse move.   | Delivered pointer move sets `data-highlighted` before a value callback.                             | A stock held move hits Apple. Its public highlighted state is true, and the callback names Apple with reason `pointer`.                   |
| The input still has value `app` after release.   | The release attempts one canceled clear and the rendered input displays `app`.                      | A stock InputConnection enters `app`. The same stock `ReactEditText` keeps the text and Window focus through move, release, and settling. |
| Apple has `aria-selected="true"`.                | The option exposes selected accessibility state and the value callback runs once with `["apple"]`.  | The host's selected state and native accessibility node report true. One value callback carries `["apple"]` with reason `item-press`.     |
| The last input callback's `isItemPress` is true. | One canceled `input-clear` callback has `isItemPress: true` and carries the item's release payload. | The same callback fields and release payload identity hold with the stock pointer-up.                                                     |

On the packed public packages from `de4615c41b9eba684374c7a1abc0bb0549f6d43a`, the primary down hits the trigger at `(180, 20)`. The move and release hit Apple at `(280, 176)`. The masks are `1`, `1`, and `0`, with one shared Android down time. RN dispatches `topTouchEnd` to the trigger, `topPointerUp` to Apple, and `topClick` to their common ancestor. The selection and canceled clear carry Apple's pointer-up payload. The phase receipts keep the initial typing callbacks separate from the release callbacks. [Mounted test](../combobox-held-release-window.native.test.tsx)

The bare-release control completes the editor's ordinary focus click, hovers Apple with a zero button mask, and sends an unpaired up at the same Apple coordinates. Android forwards neither pointer-up nor click and Apple stays highlighted and unselected. The independent canceled-clear control uses a completed mouse click whose down and up both hit Apple. It cancels by reason `input-clear`, keeps the same editor focused with `app`, and commits one value with the stock click payload. This control corresponds to the ordinary-click path in the separately mapped line 7459. The DOM `aria-activedescendant` mutation count in that declaration remains browser coverage. [Pinned canceled-clear control](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L7459-L7510)

The API 35 Robolectric Activity dispatches mouse `MotionEvent`s through `ViewRootImpl` and uses stock RN 0.88.1 hit testing, input focus, and accessibility nodes. The exchange supplies layout and cursor coordinates. It relays RN's emitted pointer, touch, and editor events to the packed Fabric renderer. The literal DOM attributes, the original default-open `fireEvent.mouseUp` dispatch, installed native mouse transport, and iOS remain outside the mounted replay. The existing catalog statuses stay partial. The public runtime passed without a change. [Coordinate driver](src/test/java/com/rnbaseui/keyboard/PopupListOutsideMouseTest.java)

## Single-selection trigger drags

ComboboxTrigger lines 547, 585 and 728 start a primary mouse press on the trigger and release on Beta. With RN pointer events enabled, the held move highlighted Beta with the editor inside or outside the popup. Releasing selected Beta exactly once and closed the popup. The value and close callbacks both carried Beta’s pointer-up payload. The outside editor kept focus and displayed `beta`. With the editor inside, the open cleared the input before selection. Moving directly from trigger down to Beta up without a move event committed no value. [Pinned original tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/trigger/ComboboxTrigger.test.tsx#L547)

The matched public React and Utils archives at `8fc4ec54` had SHA-256 digests `acee958d83adc0da17b39fcd223c0079a837d91c6c410491f3daaf1edffd131b` and `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. Suppressing item drag release lost both Beta selections and the multiple-selection Apple release. Letting any primary item release activate the item selected Beta without a hover and broke the independent ordinary-click control. Removing only the highlighted-item guard left the other release guards effective in this sequence.

## Stock Android responder

On the parent `c2d03dcd`, the stock Android responder opened the popup after the primary mouse release. All three trigger cases needed the popup while the button was still down. With the repair, the same down event opens the popup. Android delivers subsequent responder events to the trigger, so the native module records the View hierarchy under the mouse when the Window receives each held move and release. A selection requires a move onto the active option and a release on that same option. [Stock trigger mouse phases](combobox-chip-remove.md)

Both RN pointer profiles select Beta once with either editor arrangement, and both leave the selection empty when the mouse skips the move. In the multiple-selection fixture the same native editor retains focus and the text `app`. The value change and canceled input clear both carry the original release event. The stock responder delivers that event to the trigger. The pointer dispatcher delivers it to Apple. ComboboxTrigger 547 and 585 retain the browser’s literal `data-highlighted` assertion. Line 728’s zero-value assertion has a dedicated RN counterpart.

An Android `ACTION_CANCEL` after hovering Beta closes the popup once with reason `cancel-open`. Moving over Beta and releasing on Alpha, releasing on a disabled option, or dragging in a read-only Combobox produces no value change. An opening veto receives one request. A finger tap still opens on release, and a bridge without the new mouse methods still opens and focuses the editor on click. A separate check consumes the release’s keyboard modifiers before looking up its hit path.

The fresh public archives were React `e32f0f86f1bd96f2da9de8dad209b2510c9ab9fb9b474304378cdd97833fd83e` and Utils `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` (SHA-256). Disabling responder drag tracking in the packed React module reproduces the missed opening. Skipping the hover and active-option checks selects an option on a direct release or after moving over a different row. These checks use an API 35 JVM Window. Installed Fabric input delivery remains unmeasured.

## Releasing near the trigger

The mounted Android tests follow ComboboxTrigger 172, 764, 797 and 839. Each starts a mouse press on the trigger. Android measures the trigger at `(80, 0, 200, 40)` and a neighboring View at `(68, 0, 24, 40)`. The neighbor overlaps the first 12 points of the trigger, so a release can hit another native host even within the trigger rectangle. [Pinned boundary cases](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/trigger/ComboboxTrigger.test.tsx#L763)

| Release or change while held                                 | Result in both Android pointer profiles                                                                     |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| Trigger removed before release on the outside View (172)     | The trigger View detached. The Window delivered the release and the caller received no further open change. |
| Release on the outside View at `(190, 420)` (764)            | The popup closed once with reason `cancel-open`. Vetoing the request kept the same popup visible.           |
| Neighbor at `(81, 1)`, one point inside the trigger (797)    | The same popup stayed attached and visible. A fresh click on the trigger could still close it.              |
| Neighbor at `(75, 20)`, five points left of the trigger      | The same popup stayed open.                                                                                 |
| Neighbor at `(74, 20)`, six points left of the trigger (839) | The popup closed once. Its callback carried the target and timestamp of the release.                        |

On `3dbed9af` with pointer events enabled, Pressability delivered a trigger activation before the pointer-up reached the neighbor. The near release closed the popup, and vetoing the far release received two close requests. Matching the trigger’s touch and mouse down by target, pointer ID and Android timestamp prevents that second activation. The stock responder uses its native release hit path. The upstream tests dispatch on the browser document body. The renderer and mounted checks use a neighboring native host, and the mounted releases stay within one Android Window.

The repaired React archive has SHA-256 `f4cb974c39a2748d3c0ea3e2ba6d8e0e13efa631323f8156d4d14ff71476de6e`. The Utils archive has SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. Removing the touch and mouse match reproduced all five pointer-profile failures. Changing the tolerance to zero closed the five-point case. Changing it to six kept the six-point case open. All three controls changed one packed module.

## Replay

Extract a fresh matched React and Utils archive pair into `packed_app`. Use JDK 17 and the [Android dependency paths](README.md). The shared coordinate exchange uses `-PpopupOutsideMouseExchange`. Use the same fresh exchange directory for the paired commands. Set `RNBASE_COMBOBOX_HELD_RELEASE_POINTER_EVENTS=false` for the stock responder and `true` for the pointer dispatcher before starting Jest. Set `RNBASE_COMBOBOX_HELD_RELEASE_FILTER=^boundary-` to run just the boundary cases. With the older Android mouse module, also set `RNBASE_COMBOBOX_HELD_RELEASE_LEGACY=1` in the stock run.

```sh
repo="$PWD"
fixture="$repo/packages/dev/improve/rnbase-ui/testing/native-conformance"
gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*PopupListOutsideMouseTest' -PpopupOutsideMouseExchange="$exchange" \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir"
```

```sh
cd "$fixture"
SELECT_PACKAGE_STAGE="$packed_app" SELECT_PEER_ROOT="$repo/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  RNBASE_COMBOBOX_HELD_RELEASE_EXCHANGE="$exchange" \
  node ./node_modules/jest/bin/jest.js --config jest.config.cjs \
    --resolver "$fixture/select-aligned-packed-resolver.cjs" --runInBand \
    --runTestsByPath combobox-held-release-window.native.test.tsx
```
