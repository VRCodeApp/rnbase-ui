# Private EmojiPicker editor focus and virtual navigation

Base UI is pinned at `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. Both declarations open a nonmodal FloatingFocusManager through the Choose emoji button and wait for the search input to receive focus. The original picker uses a separate opening button and virtual list reference, a three-column grid with nine fruits, an active index reset on each edit, and an independent selected emoji. [Pinned tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useListNavigation.test.tsx#L1310-L1396) · [Pinned EmojiPicker](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/floating-ui-tests/EmojiPicker.tsx)

The packed replay mounts Base UI's public Button and PortalHost, private FloatingPortal and FloatingFocusManager, and the original click, dismiss and list navigation hooks. A primary mouse contact hits the opening Button on down and up. The stock RN click opens the portal once. The manager's deferred command gives the committed stock `ReactEditText` Window input focus, and its Android input connection opens at selection `[0, 0]`. Both profiles keep that same View identity through hardware edits and virtual navigation. The existing native input scope dispatches the actual arrow key to the list hook. Letters travel through the ordinary Android editor key path. The host-side exchange records consecutive stock text notifications with the same text for each edit. It verifies that they all target the focused editor, match the typed prefix, and carry increasing event counts.

| Pinned declaration                               | Stock Android API 35 observation                                                                                                                                                                                    |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1310, “grid navigation with changing list items” | Hardware `a`, `p`, `p`, `l` yields `appl` and selection `[4, 4]`. Apple and pineapple remain. From a null active index, two Down presses settle on `0, 0`. The virtual descendant names apple.                      |
| 1340, “grid navigation with disabled list items” | Hardware `o` yields orange and watermelon with selection `[1, 1]`. The two Down presses settle on `1, 1`. Orange's mounted accessibility state remains disabled and it stays inactive.                              |
| 1340, fresh picker                               | Down, Down, Right, Up settles on `0, 3, 4, 7`. Cherry is active, its Android accessibility node is unselected, and the editor still owns Window focus. A separate Enter press commits cherry and closes the picker. |

On `e0aae7b4`, the real click opens the popup with a mounted, focusable editor. The editor never takes Window focus, so the focused-input connection is unavailable and all three cases fail before typing in both key profiles. The repair lets Android's default nonmodal manager discover a stock editor in a clicked private floating root and reuse the guarded deferred focus path. The matched `initialFocus={false}` control keeps this editor unfocused. Restoring just the emitted manager module reproduces the base failure. A separate one-member mutation makes orange eligible for navigation while its stock host remains disabled. It passes initial editor focus and the hardware input path, then fails the filtered and fresh grid navigation assertions in both profiles.

The two exact catalog rows retain their existing partial renderer bindings and gain the mounted replay. The Window uses stock React Native 0.88.1 Views under Robolectric with a projected Fabric tree, fixture layout and an event and command exchange. The fresh grid opens in a separate Activity and follows the original three-column algorithm. Browser DOM focus, `data-active-index`, `data-active`, browser grid layout and installed Fabric and physical input delivery remain outside these receipts.

The matched archive SHA-256 values are `b82844ce481ca2e327704631f3793e9002e1788834e56810280891641f6f3318` for React and `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` for Utils. Both profiles also pass the adjacent private selection and focus-manager exchanges and the existing public Combobox grid and popup focus exchanges.

## Repeat the exchange

Build and pack matching React and Utils archives, then extract them under `$packed/node_modules/@rnbase-ui`. Use the [API 35 dependency paths](README.md), a fresh `$exchange` directory and the [packed resolver](../README.md#native-useclick-phases).

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_PRIVATE_EMOJI_GRID_EXCHANGE="$exchange" \
RNBASE_PRIVATE_EMOJI_GRID_GENERIC_KEYS=1 \
SELECT_PACKAGE_STAGE="$packed" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --runTestsByPath "$fixture/private-emoji-grid-window.native.test.tsx" \
  --resolver "$fixture/select-aligned-packed-resolver.cjs" --json --outputFile="$exchange/jest.json"

gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*TextPopupFieldWindowTest.dispatchFieldInputInTheActivity' \
  -PtextPopupFieldExchange="$exchange" -PtextPopupFieldGenericKeys=true \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir"
```

Run both sides concurrently. Set the generic-key flag to `0` in Jest and `false` in Gradle for the other profile. Both profiles keep imperative focus and event flags available and use the same packed editor scope for arrow keys. Apply `RNBASE_PRIVATE_EMOJI_GRID_FILTER='^1340-'` to repeat only the disabled and fresh cases against the orange eligibility control.
