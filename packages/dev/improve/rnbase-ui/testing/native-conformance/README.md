# @-/dev.improve.rnbase-ui.testing.native-conformance

Build the public package with `vp run build:rn`, then run `vp run test:rn:native-conformance` from the workspace root. The parity gate runs this suite and both strict native consumer type checks. Jest uses the React Native preset, React Native Testing Library, and the public package's `react-native` export condition.

```sh
vp run test:rn:native-conformance -- --testPathPattern 'behavior--(tabs--root|checkbox-group)'
vp run @-/dev.improve.rnbase-ui.testing.native#typecheck
vp run @-/dev.improve.rnbase-ui.testing.native-conformance#typecheck
vp run @-/dev.improve.rnbase-ui.testing.native-conformance#inventory
RNBASE_CONFORMANCE_REPORT_FILE=/tmp/rnbase-native-jest.json vp run --no-cache test:rn:native-conformance
vp run @-/dev.improve.rnbase-ui.testing.native-conformance#inventory -- --results /tmp/rnbase-native-jest.json
```

## Slider mouse capture

The packed React package built from `82e57a9f` produced no value changes for the mouse sequence from `SliderRoot.test.tsx:1734` and no release call for pointer `7` from `SliderControl.test.tsx:203`. The repaired package changes to `[1, 10]` after a primary press at `1`, a held move to `10`, and a buttons-zero move to `11`. It then commits `10` once. A separate press and release for pointer `7` requests capture and releases it once on the mounted native control. [Fabric replay](slider-mouse-capture.native.test.tsx)

The compatibility cases deliver both orders through ReactFabric on React Native 0.88.1. Payloads carrying an Android MotionEvent timestamp share a contact ID. For iOS-style payloads with separate IDs and no pointer timestamp, the handoff uses the original target and position. Both orders retain one responder claim, one change per value and one commit. Standalone touch and pen continue through the responder. [Exact upstream mappings](slider-behavior-catalog.cjs)

The packed React archive hashes were `6ca2bd274e76801d7175d69a6c8033712d5f28450bc81686d98d5295b48ca024` for the baseline and `d9799f0fb5f6bf629880a135fff1bc34a707906b046ac0b0db93bc648d1a0dfc` for the repair. In separate repacked controls, bypassing the buttons check produced `[1, 10, 11]` and omitting the native release produced zero release calls. Each control failed only its corresponding pinned test.

The fixture uses the real public View methods and records their NativeDOMCxx calls against a stub backed by the committed Fabric tree. Device pointer delivery, capture retargeting, physical hit testing, and browser document routing remain outside this replay. Stock device configurations that deliver only responder events have no pointer button state for the dropped-release check.

## Upstream utility runtime tests

After `vp run build:rn`, run `vp run test:rn:native-utils` to replay the runtime suites pinned under upstream `packages/utils/src`. The parity gate runs this command alongside the React conformance lane. It reads the originals at the tracked upstream commit and checks the resolved native entry of every utility imported by a fixture.

```sh
vp run @-/dev.improve.rnbase-ui.testing.native-conformance#inventory:utils
RNBASE_UTILS_RUNTIME_REPORT_FILE=/tmp/rnbase-utils-jest.json vp run --no-cache test:rn:native-utils
```

The utility inventory covers 183 original rows in 27 files. Each row records the pinned declaration and its exact test title, including parameter expansions. The result report adds the native test outcome. Utility counts are independent of the React inventory below.

The utility replay passes 176 of 183 rows across all 27 suites. Sixteen passing rows retain browser or hydration assertions. Seven originals remain open. Two require HTML form element semantics, and five use CSS selectors or Shadow DOM. On a mounted native Form, the utility returns the first registered submitter even when it is disabled or associated from outside the form. It returns null for a form without a submitter. Stock Fabric hosts also tolerate an ancestor lookup without a selector method. [Form cases](utils-runtime-adapters.cjs) · [Fabric selector evidence](shadow-dom-native-boundaries.md)

All 11 visuallyHidden rows run against stock native hosts. On iPhone, neither hidden editor scrolled the page when focused, all eight layout direction combinations stayed within their 100-point viewport, and the bottom of the one-point hidden text measured zero at the window edge. The preceding package scrolled one hidden editor by 340 points and placed the text 512 points below the origin. [iPhone measurements and controls](../device/visually-hidden/README.md)

Two event cases exercise React Native’s dispatcher with a supplied parent relationship. A parent listener sees the child at the start of the composed path. After dispatch the path is empty and the utility still returns the original target.

The StoreInspector replay checks the circular-reference label for a store reached through a Map. The inline native development panel reads live store and handle updates, labels repeated objects as shared references, and summarizes native host handles. The browser inspector uses a separate window with drag and resize controls.

The current client-only mount starts with `useIsHydrating() === false`. The simulated React 17 fallback starts with `true` and settles to `false` after the mount effect. The two original React 17 server cases run separately on the real React 17.0.2 server dispatcher and check that the hooks report hydrating and return false from `useIsHydrated`.

The ID cases check a caller-supplied or generated ID in server markup and the corresponding props on a fresh native mount. The simulated React 17 fallback has no ID in server markup or on the first native render, then assigns one after mount. The standalone server assertions verify an undefined ID on real React 17.0.2 and a generated ID on real React 18.3.1. The ID cases involving same-tree hydration retain their partial status.

The versioned probes use matched React and React DOM development dependencies in separate processes. They load the packed `@rnbase-ui/utils` native exports and compare the resolved module paths, renderer version and React instance. React DOM only renders the server text or ID markup in these probes. The React Native 0.88.1 renderer continues to use React 19, and the historical client cases simulate the older capabilities there. Browser and Fabric hydration, historical native clients, and the published peer ranges are outside these server observations. React 17 is outside the published React peer range.

The React fixtures keep the original synchronous `act` batching, Strict Mode warning counts, and cleanup assertions. ID associations use rendered `nativeID` and `accessibilityLabelledBy` props. The animation frame fixture checks that canceling twice still delivers the second callback exactly once. It also checks native cancellation of the released frame and ignores its stale delivery.

## Upstream mapping

The generator lowers tests from the pinned Base UI checkout. It preserves upstream fixture names, case bodies, and parameter tables. [`selection.cjs`](selection.cjs) identifies reviewed files and suites, deliberate exceptions, and cases that require a different native tree or action. [`behavior-planning.cjs`](behavior-planning.cjs) selects portable cases in reviewed suites from their operations and local fixture dependencies. [`shared-selection.cjs`](shared-selection.cjs) maps each shared helper case to the specific upstream invocation and native case.

The collections, controls, overlay, and utility selection modules use the same mapping. `behaviorCases` and `dedicatedCases` use source paths relative to upstream `packages/react/src`. A dedicated mapping adds the native fixture filename and the exact full upstream title. `behaviorGaps` records a `src/` path, full title, classification, and reason. A case declared both executable and a gap fails the audit. `behaviorResiduals` and a shared mapping's `remaining` field record the upstream assertions still to verify alongside the audited native case.

The native adapters use actual press, text-change, focus, blur, and image events. Accessibility assertions read native state and value props. Textbox queries locate actual TextInput hosts and preserve the label constraint. Structural role queries check the native layout host, visibility, and accessible label so actionable descendants can stay independently accessible. Separator uses the React Native Testing Library role query.

The unfiltered gate compares actual Jest results with every harness mapping. Missing, extra, duplicate, skipped, and pending cases fail the audit. Test failures keep their original Jest diagnostics. Each run uses its own temporary generation directory. Jest starts in UTC to match upstream's unit command for the date-fns and Luxon fixtures.

The exact parameter audit expands the pinned Slider keyboard and indicator tables into 68 titles across eight declarations. It also expands the Menu popup transition table into 16 titles across controlled and uncontrolled, initially open and closed, kept and unmounted, and nearest and explicit ancestor portal hosts. The Menu fixture supplies a measured anchor and checks committed states, entry callback counts, explicit enter completion, close retention, and reopening the same host during a retained exit. The ledger preserves browser CSS animation and RAF timing and OS paint as separate evidence gaps.

```sh
vp run test:rn:native-conformance -- --testPathPattern 'menu-popup-transition-state|slider-keyboard'
node --test packages/dev/improve/rnbase-ui/testing/native-conformance/parameter-audit.node-test.cjs
```

### Native `useClick` phases

The audit starts at RNBase UI `e8e1d63855194933cc195bace437c0fb138ac1d1` and Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The pinned test blob is `2526a64a645f98352634ab82b0bd98987b65b7c1` and the hook blob is `817718089def6a4b79383188718a76526a34ba9a`. The installed baseline native hook accepted `event` in its declarations and routed both mouse-down modes through activation. The baseline public `Menu.SubmenuTrigger` with `openOnHover={false}` and `Combobox.Input` made no open request when Fabric delivered only primary mouse pointer-down. [Pinned tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useClick.test.tsx#L122) · [Pinned hook](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useClick.ts)

| Pinned line | Browser sequence                                                                                                           | Native renderer replay                                                                                                                                                                                                                                                                   |
| ----------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 122         | Mouse `pointerdown`, compatibility `mousedown`, `click`, then microtasks open the popup.                                   | Primary mouse pointer-down opens before pointer-up or click. A matching click is ignored, including after pointer cancellation.                                                                                                                                                          |
| 132         | The same sequence closes an initially open popup.                                                                          | Primary mouse pointer-down closes. Pointer-up can move within the trigger and the matching responder release and pointer click leave the popup closed.                                                                                                                                   |
| 142         | The press opens and a second DOM `click` leaves the popup open in `mousedown-only` mode.                                   | Primary mouse pointer-down opens. Both the matching Fabric click and a standalone stock mouse click leave it open.                                                                                                                                                                       |
| 184         | Touch `pointerdown`, `mousedown`, and `click` leave the popup closed. The queued browser frame starts a 100 ms open timer. | A canceled touch never opens. A completed Pressability touch waits 100 ms from activation, touch closing is immediate, and the same configuration opens immediately on primary mouse down. The pristine archive already passed the touch assertions and failed the immediate mouse open. |

The Fabric fixture dispatches through the installed React Native 0.88.1 renderer and uses stock View, Pressable, TextInput, and Pressability. Primary mouse samples carry `pointerType: "mouse"`, the main button, its held `buttons` mask, coordinates, and a pointer ID. Native activation still accepts the sparse legacy responder path and delivered keyboard activation. A full responder and mouse-down pair from the same Android editor contact can arrive with the responder first. The test uses the native timestamp, pointer identity, and coordinates to check that a canceled request gets exactly one callback and a later contact still gets its own request. Literal DOM `mousedown`, browser compatibility-event and animation-frame ordering, and physical input delivery on Android and iOS remain outside these replays. [Renderer fixture](private-click-phases.native.test.tsx) · [Exact partial mappings](selection-private-pointer.cjs)

The public components already had their own mouse handling at the baseline.

- **Select.Trigger** opens on down through `startNativeSelectMouse`. That path owns drag selection, bounds checks, cancellation, and matching release. `useNativeSelectOpenMethod` suppresses the compatibility activation. A separate ordinary press uses the shared click route to close.
- **Menu.Trigger** opens a root menu on down through `useNativeMenuPressCancellation`. It records the held sample and `allowsClick` filters the matching mouse activation. A separate ordinary press still uses the shared click route. `Menu.SubmenuTrigger` with hover disabled uses the shared down route. The default hover-enabled submenu keeps ignoring real mouse presses.
- **Combobox.Trigger** opens on down through `beginNativeComboboxOpeningDrag` and filters the compatibility activation through `suppressNativeComboboxDragPress`. `Combobox.Input` has its own `mousedown-only` hook configuration. The editor keeps its native `onPressIn` touch path and existing zero delay.

The three dedicated trigger paths explicitly choose the native hook's `click` mode. The public owner control checks that each first mouse down opens once, the associated release and click do not close it, and a second contact still closes on ordinary activation. Held selection, release outside, cancellation, submenu hover, and keyboard behavior also run in the adjacent suites.

Build the revision under test in its workspace with `vp run build:rn`. From the workspace containing the fixtures, point `package_root` at the built revision and run the same assertions against both revisions.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
package_root="${package_root:-$PWD}"
run="$(mktemp -d "${TMPDIR:-/tmp}/rnbase-use-click.XXXXXX")"
for pkg in react utils; do
  dest="$run/app/node_modules/@rnbase-ui/$pkg"
  mkdir -p "$dest"
  pnpm -C "$package_root/npm/@rnbase-ui/$pkg" pack --ignore-scripts --pack-destination "$run"
  tar -xzf "$run/rnbase-ui-$pkg-0.1.0.tgz" --strip-components=1 -C "$dest"
done
shasum -a 256 "$run/"*.tgz

SELECT_PACKAGE_STAGE="$run/app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$run/resolution.jsonl" \
  node "$fixture/__run.cjs" --testPathPattern='private-click-phases\.native\.test\.tsx$' \
    --resolver "$fixture/select-aligned-packed-resolver.cjs" --json --outputFile="$run/jest.json"
node "$fixture/__inventory.cjs" --results "$run/jest.json" > "$run/inventory.json"
node --test "$fixture/exact-catalog.node-test.cjs"
```

The baseline React archive SHA-256 is `36f8122b1f20a5a0fd6b74414ca091caf73448bd227986c5d830259dde91f94d`. The repaired React archive is `08283a8276e5dd1293648a828882786ceaadde03c1c8bdd367259e63cc1e4825`. Both runs use Utils `5767dd91626874f135f96587dbc281306131311a87a313e388cc246a91f8cd07`. The pristine archives fail all four exact-title cases and the two mounted caller cases. The three preservation controls pass. An intermediate pack caught both a swallowed sparse legacy release and a double request after a canceled editor press. The repaired archives pass all nine focused cases and the 708-test run across 93 suites. The inventory attaches one result to each upstream declaration, and its negative controls reject missing, renamed, and duplicate titles. The 12 upstream jsdom cases also pass against both the pinned source and the packed web export. The browser runtime and declaration trees compare byte for byte across the baseline and repaired archives.

### Dialog portal destinations

The [Dialog portal fixture](dialog-portal-containers.native.test.tsx) replays the 15 pinned parent-preservation rows across modal Dialog, non-modal Dialog and AlertDialog. The three sibling-host controls add a destination distinct from both the parent and the default root. Trigger and Close requests receive the original native payload, and closing the child preserves the mounted parent and its sibling. The fixture also checks the user backdrop and in-destination background across all three trigger arrangements, and a pointerless activation on the in-destination background.

An activation delivered directly to an enclosing app surface closes the nested modal or non-modal Dialog once. A background control still leaves the modal open. Across all three Popover trigger arrangements, activation at the explicit destination or its enclosing surface reports the expanded trigger and the original native event. A canceled request keeps the popup open, and input in an independent host leaves it alone. ShadowRoot retargeting, closed-root commit timing and physical input delivery remain open. [Popover tests](popover-interactions.native.test.tsx)

### Shared popup completion

The shared fixture uses the pinned `popupConformanceTests` invocations for AlertDialog, Dialog, Menu, Popover, PreviewCard, Select, and Tooltip. It checks seven controlled entries through the public `onEnter` hook and seven controlled exits through public close retention and release. A renderer Escape also exercises `preventUnmountOnClose` after one microtask for all seven families. The original 200 ms opacity animations run on the React Native JS driver. The fixture checks intermediate opacity, host identity, and the order and exact payload of completion callbacks. Select's configured `only-after-open` case uses `Select.Portal keepMounted` after first open and verifies that the same host becomes inaccessible on release. [Shared popup completion fixture](shared-popup-completion.native.test.tsx)

PreviewCard, Select, and Tooltip now use the existing native entry callback contract. They report `true` before an independent animation finishes when the caller omits `onEnter`. A configured entry delays the callback until completion. Closing during a configured entry cancels it, and reopening completes exactly once. The original CSS keyframe discovery and Web Animations API observations remain browser coverage. Physical keyboard dispatch, painted frames, and OS animation timing require separate device evidence. [Exact invocation ledger](shared-selection.cjs)

The seven enabled kept-mounted cases check that the same popup is visible and accessible before and during a 150 ms exit, then remains mounted and inaccessible after release. The pinned Combobox invocation disables the case. Omitting retention fails during exit, and withholding release fails after animation completion in all seven cases.

The focused replay passed 432 tests across 17 suites against the repaired public archives. PreviewCard, Select, and Tooltip each failed the configured entry and interruption tests against `d046f53b` because the baseline never started the animation. The repaired archives preserve the web runtime and declaration files byte for byte.

On the public archives built at `de99a4de`, the focused replay passed 239 tests across seven suites, including 18 mapped declarations and three entry controls in this fixture. The audit found zero missing, duplicate, unmatched, or pending runs in those suites. Both strict native consumer type checks passed. An additional run withholding only the explicit release failed all seven controlled exit cases at the missing `false` callback after the animation finished.

```sh
vp run test:rn:native-conformance -- --testPathPattern 'shared-popup-completion\.native\.test\.tsx$'
```

The Menu hover fixture replays the detached trigger handoff and the controlled close whose triggers sit inside the root. It measures distinct anchors, animates the positioner with the pinned 120 ms and 200 ms durations, and feeds the real animation promise into the existing switch hook. The controlled case observes `trigger-change` after movement completes during the 400 ms pending close, then checks its removal when the closing render starts. All three cases retain the popup through a 250 ms opacity exit. In the overlapping detached case, one hover close starts the exit before movement finishes. The same popup stays in the ending state without `data-instant` when the movement promise resolves, and releasing the popup delivers one close completion. Browser CSS transition discovery and `data-instant` suppression, physical mouse delivery, and painted frames remain open. [Menu hover fixture](menu-detached-hover-close.native.test.tsx)

The packed `c352fcb2` replay passed 211 tests across eight focused Menu, Popover, and shared suites. The exact-title audit matched every test. Both fixtures independently failed against variants that restored `trigger-change` before movement completed or exposed it during the ending render.

The [collection device replay](../device/collections/README.md) checks native Autocomplete scroll offsets and Combobox chip focus on Android and iOS using the built public packages. The [Android Button replay](../device/button/README.md) checks hardware activation, native click propagation, link navigation, and disabled focus behavior.

The pinned [NavigationMenu Positioner test](../../../../../../repos/com/github/mui/base-ui/packages/react/src/navigation-menu/positioner/NavigationMenuPositioner.test.tsx) requires a Portal on the web. The [native placement fixture](navigation-menu-placement.native.test.tsx) verifies that an inline Positioner under Root measures its trigger, positions the popup, and renders the active viewport content. The [native hover fixture](navigation-menu-hover-requests.native.test.tsx) supplies measured rectangles and mouse events to verify that a sibling activates when the cursor leaves the path toward the popup. The pinned assertions about document and list CSS pointer-event locks remain browser coverage. The [Android replay](../device/navigation-menu/README.md) measures both popup layouts and checks focus and dismissal on the emulator.

## Coverage at the upstream revision

The inventory covers 360 test files at `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. Each mapped row records its exact upstream file, line, and suite and case title, plus the native file, title, and expected parameter count. A result report adds each executed Jest title and outcome. The table reports the unfiltered run of package `b48fe74b` and its authenticated fixtures.

| Mapped in this harness                             | Upstream declarations | Observed native runs |
| -------------------------------------------------- | --------------------: | -------------------: |
| Generated public part API across 215 registrations |                 2,285 |                2,285 |
| Generated behavior                                 |                 2,758 |                3,127 |
| Generated behavior with residual assertions        |                   160 |                  216 |
| Dedicated behavior                                 |                   296 |                  305 |
| Dedicated behavior with residual assertions        |                   181 |                  294 |
| Shared helper behavior                             |                   326 |                  479 |
| Shared helper behavior with residual assertions    |                     3 |                    6 |
| **Upstream total**                                 |             **6,009** |            **6,712** |
| Supplemental native contracts                      |                     — |                   99 |

The audit counts 68 exact observed Slider runs from eight pinned parameter tables in the dedicated behavior row with residual assertions. The mappings include 5,665 complete native declarations and 344 with residual assertions. The inventory records residuals for browser Tab order, HTML form value serialization, CSS transitions, Drawer CloseWatcher, and physical opener focus.

## Full packed verification

Package SHA-256 `b48fe74bc06b4163b1caaecd032cc6ffd2fc9d11ea70500e1d8911da3a940d0b` passed all 6,811 conformance tests across 473 suites, all 211 family tests across 19 suites, and both strict native consumer type checks. The audit matched all 6,712 upstream runs and 99 supplemental runs with zero missing, duplicate, unmatched, skipped, or pending cases.

[The RadioGroup Field fixture](radio-group-field.native.test.tsx) adds six upstream declarations and three supplemental cases. It checks focus restoration on the same host after re-enabling, focus ownership after replacement or detachment, and validation when focus leaves an enabled group. It also checks the focus request for ArrowDown and cancellation of pending validation on a move to a sibling. Five upstream mappings retain residual assertions for platform focus retention, disabled-host focus, or physical key delivery.

The first unfiltered run of package SHA-256 `25e18fc583bd5a47557120710e121afa378ee8ad25e3f850c787d75d59ef962c` passed all 6,802 conformance tests across 472 suites, all 211 family tests across 19 suites, and both strict native consumer typechecks. Every process exited zero. The run used the authenticated authored source and fixtures from manifest SHA-256 `2951f9ea0b3b54086c4aeeb3f05770c0cfdbedb7e331242c38534d07ef8327ca`. The strict audit found zero missing, duplicate, unmatched, skipped, or pending cases.

The integrated run preserved all 6,264 conformance and 209 family case identities from the controlled `c05f16e4` replay. It added 538 conformance cases and two Drawer lifecycle cases. The original six `b9a0c16c` failures and the FilterDropdown markup and ARIA case all passed. The Drawer cases verified cancellation of the exact pending frame on unmount and continued delivery when a second root still needed the shared frame. The full family process completed without the earlier post-teardown error.

The integrated catalog classifies the pinned Menu keyboard-activation assertion for DOM click `detail === 0` as browser-only. The `c05f16e4` inventory listed it as unported. The other verified Menu additions passed in the integrated run.

The single-worker replay of package SHA-256 `c05f16e4ab2ec35878272d055af584d952b13b9027abfcd8b2f1aaec2858f69f` passed all 6,264 conformance tests across 461 suites and both strict native consumer type checks. The strict audit matched every result, with zero missing, duplicate, unmatched, skipped, or pending cases.

The replay uses the canonical source manifest SHA-256 `4482dc4ee6558379a188dbf7200c668db7d44c71a00bbf049bb7a2f0afec9a80` and these three external fixture inputs.

| Fixture file                                 | SHA-256                                                            |
| -------------------------------------------- | ------------------------------------------------------------------ |
| `selection-collection-controls.cjs`          | `1c3cb1db52cf9f154069ec3318dcdf015680fddccc554f09a71795fe5ffe51b5` |
| `toolbar-trigger-activation.native.test.tsx` | `fc7cdc2460db3ed6596b80d185dfd45cf79365f5e93da2dbe2d82d945301970d` |
| `utility-filter-dropdown.native.test.tsx`    | `6e3f233d836cda3de19d3f61e6ea86015bfca99141b84a60ae483b120ecff070` |

The first run on the same archive with the two Toolbar files passed 6,263 of 6,264 conformance tests and all 209 family tests. The controlled replay preserved every suite and case identity. Its sole conformance status change was the original FilterDropdown markup and ARIA test, which passed with native Boolean `spellCheck={false}` and `autoCorrect={false}` assertions. All six earlier `b9a0c16c` failures passed in both `c05f16e4` runs.

All 209 native family assertions passed across 18 suites on the replay. The family command exited 1 because a scheduled React Native Jest preset animation frame accessed the test environment after `overlay.native.test.tsx` teardown.

Package SHA-256 `b9a0c16c9c8e575c9035b882a6c43a2afe88166b0912a1858e2a9d05048d61f2` passed 6,215 of 6,221 conformance tests across 458 suites, all 209 family tests, and both strict native consumer type checks. Jest reported zero suite load errors and zero skipped or pending cases. The metadata-only audit registered the existing Combobox touch-focus result against its exact upstream declaration at line 219. The audit preserves all six failures and accounts for every executed test without duplicate mappings.

The failures cover Combobox touch-focus observation and derived-label typeahead, the initial Select auto-highlight reason, and disabled Toolbar compositions with Menu, Select, and Toggle. Both Combobox assertions passed with separately verified fixture updates on the same archive. The first run preserves the original fixture outcomes. The frozen ScrollArea fixtures passed all 133 conformance tests and four family tests.

Package SHA-256 `fc6ad4d455e9d522053336afa0607a8956cf16839c25bcf52f0063e7f8bb59cb` passed all 5,659 tests across 439 conformance suites, all 198 family tests, and both strict native consumer type checks. The Toast activity fixture kept its original source and test title. Its catalog was corrected to record one supplemental run. The strict audit then found zero missing, duplicate, pending, or unmatched runs.

All 26 cases that failed on `46ded245` passed on `fc6ad4d4`. They cover Composite grid navigation, Menu IDs and rendering, NumberField cancellation, Slider thumb collision, and overlay opener focus. The six opener focus runs remain partial across AlertDialog, Dialog, and Popover. Device tests confirmed that touching a stock React Native Pressable leaves input focus unchanged. The native fixture checks the overlay state and opener activation. The original desktop focus assertion remains in the inventory.

The OTP fixtures keep read-only native inputs non-editable. The inventory retains three gaps for focused navigation, Delete and Backspace, and paste on those inputs. The non-editability assertion is a supplemental native contract. Nine subsequent source mappings for Avatar, Button, Progress, and Toggle passed focused runs against the same archive.

The newer `22620efc` snapshot maps 5,376 upstream declarations to 5,871 runs and includes 38 supplemental runs. It passed 5,839 of 5,909 conformance tests and 202 of 203 family tests. The catalog reconciliation accounted for every result and preserved all 70 conformance failures. The five strict conformance type errors came from the viewport fixture's ref types. This snapshot has 2,515 unported public behavior declarations and 1,198 browser-only declarations.

Two controlled popup tests in the full `22620efc` run observed one Escape callback during a 50 ms close delay. The original PreviewCard and Select cases passed a focused replay on both packages. A separate Promise-controlled probe on both packages observed two Escape callbacks before releasing the close and verified that the popup remained mounted afterward.

Android device verification on `e0ba9b59` covers five read-only cases from the inventory. It verifies OTP arrow and Home/End navigation, Delete and Backspace, paste, OTP focus state, and NumberField focus and blur. The evidence covers the Android hardware key scope. Renderer and iOS coverage remain open for these cases.

Package SHA-256 `344137dec07f4af8f5c4973a1d6faefd970865ddfb5b864094a8d05662e90f16` passed 6,064 of 6,076 tests across 455 suites. The 12 failures were nine Drawer keyboard fixture failures, two ScrollArea assertions, and Menu filter Escape focus restoration. Its native family consumer types passed. Strict conformance types reported nine errors in the Drawer and ScrollArea fixtures. The catalog reconciliation used the original Jest output, matched all four parameterized Tabs declarations to disjoint sets of three runs, and accounted for four ScrollArea cases. The audit has zero missing, duplicate, pending, or unmatched runs. All 26 earlier failure identities still pass, including the six partial opener focus runs.

The family gate on the same archive passed 185 of 206 cases and recorded 17 timeouts. A separate packed execution passed 204 of 206 and reproduced both ScrollArea failures. The failures concern the overflow state and measured corner dimensions.

The replacement Drawer keyboard fixture passed 4 of 11 tests on `344137de` and the same 11 of 11 on `7e3029f3`, including viewport restoration and native responder behavior. The ScrollArea successor `9a408888` passed the original scroll timer and Thumb error assertions along with the rest of its 133 scoped tests after a timeout replay. The Menu filter Escape focus return remains open on `344137de`.

## Floating focus manager replay

The [lifecycle](floating-focus-lifecycle.native.test.tsx), [boundary](floating-focus-boundaries.native.test.tsx), and [hover](floating-focus-hover.native.test.tsx) fixtures replay 25 pinned rows from 24 FloatingFocusManager declarations. The other ten declarations retain exact dispositions in the inventory. The two additional hover controls check a mouse payload with no event type and an explicit return-focus resolver.

The renderer observes focus requests on mounted hosts, records editor focus, and drives pending native animation frames individually. For Android Popover traversal it delivers the focus destination separately and verifies that the accepted dismissal keeps the original native event. The inventory records the remaining OS traversal, browser focus guards and markup, and unsupported native focus behaviors.

## Remaining coverage

The packed runtime at `0635d346` passed 11,230 renderer tests across 758 suites. The audit matched 10,659 upstream product executions, 563 supplemental native runs and eight infrastructure checks to their expected titles.

The inventory maps 9,296 upstream declarations, including 8,748 public and 548 private cases. Of these, 6,675 have complete native equivalents and 2,621 retain one or more assertions. The native family suite passes 227 tests. The separate utility suite passes 176 of 183 original rows. All ten end-to-end renderer scenarios pass. Seven have exact device replays and the other three have partial device evidence. Android delivered all 24 NavigationMenu hover steps to the app window, but the retained Fabric binary emitted no JavaScript hover callbacks. [Per-scenario device evidence](upstream-e2e.md)

With a touch-opened iOS Combobox, dragging over the editor held the page at zero when the popup measured 380 points across a 390-point viewport. At 240 points the same drag moved the page 93.67 points. The popup list scrolled at both widths. Four pinned mouse and deferred-touch click cases now exercise public native trigger phases. A programmatic outside click after an inside TextInput press dismisses once. A modal ignores clicks delivered to late third-party controls and closes on its own backdrop. On the retained Android Toolbar, Space release delivered one default click and one Form submission on both package revisions. The packed renderer separately covers submission from a delivered JavaScript keydown. Browser event synthesis and document scroll locking remain open. [Combobox measurements](../device/combobox-ios-page-pan/README.md) · [Native click phases](private-click-phases.native.test.tsx) · [Modal ownership](dismiss-capture-fabric.native.test.tsx) · [Android Toolbar](../device/toolbar-form-space/README.md)

A stopped outside pointer-down closes the outer nonmodal Dialog on the matching completed click with the original down payload. A stopped background Escape keeps both Dialogs open. On iOS Fabric, a touch-opened modal Select holds the scroll view around its trigger when its positioner leaves at most 20 points of total gutter. The stock iPhone replay measured zero page movement for the wide modal and about 93 points for the narrow modal. Composite navigation now distinguishes native disabled controls from accessibility-only disabled controls when callers supply disabled indices. Changing disabled state keeps the native ref attached so disabling the focused Slider thumb explicitly blurs that thumb once. Browser document listeners and scroll locking, HTML tabindex and physical keyboard traversal remain open. [Dialog capture](dismiss-capture-fabric.native.test.tsx) · [Select touch replay](../device/select-ios-page-scroll/repair-report.md) · [Composite navigation](utility-composite-disabled-indices.native.test.tsx)

On the iPhone simulator, Select now keeps the background page still during a trigger swipe when a touch-opened modal popup spans 380 of 390 points. A 240-point modal popup and a full-width nonmodal popup still allow the same swipe to scroll the page by about 93 points. A separate packed Form replay verifies that Space on a stock Toolbar submit button sends one submission on key-down and avoids a second submission on key-up. The HTML document lock and the browser form reset action remain separate. [Select offsets, threshold and nested controls](../device/select-ios-page-scroll/repair-report.md) · [Composite Form key sequence](composite-form-space.md)

The stock native Slider now releases capture for the initiating pointer and ends a mouse drag when the primary button is released between move samples. The renderer recorded values 1 and 10 and ignored the subsequent move. The focus registry kept the one-point Button and Checkbox styled with the packed visuallyHidden exports ahead of their siblings. Six original useDismiss assertions exercise the native normalization function directly. The pointer and focus checks leave system delivery and traversal open. [Slider pointer delivery](slider-mouse-capture.native.test.tsx) · [Clipped focus candidates](tabbable-registry.native.test.tsx) · [Dismissal options](utility-use-dismiss.native.test.tsx)

The Android 15 JVM replay sends two composing edits through a focused stock ReactEditText. The packed Combobox input receives both values while the editor still has a composing span. Separate Fabric checks use a committed child and sibling to verify popup target ancestry. A mounted Select trigger accepts releases five points past each edge and dismisses at six points on the same four edges. OS input delivery and browser hit testing have separate evidence requirements. [Android composing edits](ime-composition-coverage.md) · [Fabric target ancestry](popup-target-ancestry.native.test.tsx) · [Select release coordinates](select-trigger-release.native.test.tsx)

On the retained API 36 emulator, Gboard Pinyin delivered one Combobox callback for `a` while the stock editor still marked offsets 0–1 as composing. Choosing 啊 cleared that mark and delivered one more callback. The English Gboard control had no mark at the first-letter checkpoint. [Gboard observations](../device/combobox-android-ime/README.md)

A nested NavigationMenu now remeasures its positioner when a retained panel switches. In the packed replay the new panel measured 250 × 300 after the previous panel measured 250 × 220. A delayed measurement from the previous panel could not overwrite the new placement. A separate Fabric renderer check confirms that Switch exposes its own mounted control through `inputRef` and clears the ref on unmount. [Retained panel sizing](navigation-menu-retained-sizing.native.test.tsx) · [Switch control ref](switch-input-ref.native.test.tsx)

A 51-step TalkBack replay on Android reached the active Dialog and AlertDialog, skipped hidden siblings and recovered the background controls after both close orders. On the iPhone simulator, a swipe through the Select trigger moved the page with both a 380-point and a 240-point popup. The two Select scroll-lock cases remain open. [TalkBack focus sequence](../device/modal-siblings-talkback/README.md) · [Select page offsets](../device/select-ios-page-scroll/report.md)

The stock Combobox Clear now runs the caller's native entry animation after selection and stays visible until its exit animation finishes. A kept Clear then hides, and an ordinary Clear unmounts. Separate tests preserve filtered options while the editor's popup closes and keep a detached Menu trigger's movement from resetting a close that is already underway. Both CheckboxGroup server variants also produce four distinct native IDs for the label and three actions. [Clear animations](combobox-clear-motion.native.test.tsx) · [Filtered popup exit](combobox-filtered-exit.native.test.tsx) · [Menu trigger handoff](menu-detached-hover-close.native.test.tsx)

On the iPhone simulator the native Select popup previously pivoted 36 points below its top for both options. It now pivots 12 points down for the first option and 60 for the last, matching the selected text. The zero-height and caller-specified pivots stayed stable. The modal tests cover which siblings stay accessible when two overlays share a portal host. The collection Form tests check the server-prepared editor, inherited field name, submitted values and required-state changes. [Select paint measurements](../device/select-origin/README.md) · [Modal accessibility](modal-sibling-exposure.native.test.tsx) · [Collection Form tests](collection-form.native.test.tsx)

On the iPhone simulator, a long press on selectable Drawer text offered Copy for the entire paragraph. The same gesture on an ordinary panel behaved identically. Only the editable control exposed handles for selecting part of the paragraph. The two plain-text range assertions retain their Android device coverage. [iPhone Drawer replay](../device/drawer-ios-text-selection/report.md)

Select now distinguishes a held press released inside the popup from one released on a separate native surface. A portaled Slider label focuses its own thumb even if another host has the same ID. The Android Toast JVM tests cover an F6 cycle that begins and ends with no focused control. The new Dialog and Tooltip tests cover triggers mounted after their popup state changes. [Select release](select-trigger-release.native.test.tsx) · [Toast keyboard replay](toast-f6-no-origin.md) · [Dialog delayed triggers](dialog-delayed-trigger.md) · [Tooltip delayed triggers](tooltip-delayed-triggers.md)

The stock OTP editors now have coverage for numeric and text keyboard hints independently of character validation. The disclosure tests exercise initial server rendering and an Activity reveal. Five previously complete Collapsible cases retain browser animation assertions. On iPhone the autofocus Field editor accepted typing. On Android both touch and Enter on a Combobox link opened its destination once, and returning preserved the open popup and its empty selection. [OTP keyboard tests](otp-keyboard-mode.native.test.tsx) · [Field autofocus](../device/field-server-autofocus/README.md) · [Android link replay](../device/combobox-item-url/README.md)

The Android Select tests verify list autofill by option index and the resulting public value across 15 upstream rows. Installed Fabric delivery and provider selection remain open. Reopening a native indicator during exit now restarts its entry animation. [Select autofill](android-select-autofill/README.md) · [Animation completion](native-animation-completion.native.test.tsx)

Android label actions now activate the intended Checkbox or Switch when several controls share a Field. Native server rendering keeps the provider's initial ID before the mounted controls take their explicit IDs. Six iPhone OTP slots retain their individual accessible names through label updates. The Combobox renderer verifies that releasing an opening mouse press six points past the trigger closes once, while a five-point release stays open. A canceled press cannot dismiss a later opening. [Android choice labels](../device/choice-label-actions/README.md) · [iPhone OTP slots](../device/otp-slot-names/README.md)

A hidden Tabs indicator now has four tests for deferred measurements. It waits for both dimensions and ignores results from a previous selection. NavigationMenu uses the full layout viewport for its shift calculation. On the iPhone simulator, supplying the same keyboard frame moved the baseline popup to y=425 and left the repaired popup at y=450. The popup registry also runs the original dismissal checks for closed descendants, nested blockers and sibling subtrees. [Tabs measurements](tabs-indicator.native.test.tsx) · [NavigationMenu placement](navigation-menu-placement.native.test.tsx) · [Registry containment](private-popup-tree-registry.native.test.tsx)

On Android, Combobox and Autocomplete can receive an autofill attempt through their mounted text input. The packed tests replay 25 original parameter rows, including cancellation and selection by a serialized value or displayed label. Seven JVM tests cover the framework autofill call, sibling focus, typing, paste and native text commands. Provider discovery and installed Fabric delivery remain open. [Autofill replay](android-number-field-autofill/README.md)

On the Android emulator, an undocked Gboard frame formerly left about 13 points of extra Drawer scrolling. The repaired Drawer kept its original scroll extent when the keyboard did not cover the window and continued to adjust for a docked keyboard. A hover-opened Menu now uses the trigger’s measured window bounds when a mouse is released over a separate native host. [Drawer keyboard measurements](../device/drawer-android-keyboard/README.md) · [Menu release tests](menu-hover-release.native.test.tsx)

A native NavigationMenu retains its selected content while a controlled close animation runs. Calling the public unmount action during exit removes the popup and completes the close once. On iPhone a tap on the translated ScrollArea thumb kept the editor focused and the viewport stationary. Dragging the thumb or tapping the track moved the viewport. [NavigationMenu exit](navigation-menu-exit.native.test.tsx) · [ScrollArea contact tests](scroll-area-thumb-contacts.native.test.tsx)

Three native Checkbox cases verify mixed accessibility state alongside the underlying Form value. Two filtered Menu cases verify parent and submenu ID relationships when the fallback ID hook runs on a fresh native mount after server rendering. [Checkbox tests](checkbox-indeterminate.native.test.tsx) · [Menu ID tests](menu-filter-fallback-ids.native.test.tsx)

A Form now validates required checkboxes in separate native portal destinations and requests focus in registration order. With newline Return on Android, the Field validates the latest controlled text even when the Form clears it without submitting. [Form portal replay](form.native.test.tsx) · [Android Field replay](../device/field-editor-enter/README.md)

A stock ScrollArea viewport mounts and settles its timers without a Web Animations API. Finite native width animations update horizontal overflow when ScrollView delivers the resulting content size, including alongside an infinite animation. A late size from a replaced viewport leaves the new viewport’s overflow intact. [Viewport replay](scroll-area-viewport-animation.native.test.tsx)

A secondary-button release outside an open ContextMenu leaves it open at 499 ms and cancels it at 501 ms. ScrollArea tracks the active thumb contact through cancellation and replacement. The Android wheel tests exercise the requested axis at a scroll boundary with mounted native views. The retained emulator reproduced the cross-axis failure on its older binary. [ContextMenu releases](context-menu-gestures.native.test.tsx) · [Thumb contacts](scroll-area-thumb-contacts.native.test.tsx) · [Android wheel dispatch](android-number-field-wheel/README.md)

Toast now exposes the measured vertical stack offset to native style callbacks. A mounted Android viewport delegates both F6 phases when it was focused manually or its opener can no longer receive focus. After an F6 visit with an eligible opener, F6 and Shift+Tab still restore it. Five JVM tests cover the routing change, including an opener disabled between key phases. Physical delivery with the updated binary remains open. [Toast renderer tests](toast-public-contracts.native.test.tsx) · [Keyboard scope tests](android-focus-scope/README.md)

A retained Menu waits for the controlled open state to commit before relinquishing its exit animation. During exit the filtered menu still shows a newly added match and hides the nonmatching item. When the menu reopens, its cleared query exposes both. [Menu exit tests](menu-retained-exit.native.test.tsx)

On iPhone, the painted Popover pivot followed the locally specified RTL start edge. Two pivots beyond the popup bounds matched the expected coordinates within one point, and an explicit caller pivot remained in effect. ScrollArea thumb sizes and endpoint clearances also matched the scrollbar padding and thumb margins on both axes. [Popover paint and screenshots](../device/popover-origin/README.md) · [ScrollArea geometry](../device/scroll-area-insets/README.md)

Four Field email cases verify when errors appear and clear as the user edits, blurs and submits. Editor submission honors the first registered Form submitter, including a disabled button or one whose click handler cancels submission. A Toast swipe starts on a primary pointer and rejects secondary buttons and canceled contacts. [Field validation](field-validation.native.test.tsx) · [Toast pointer tests](toast-pointer-swipe.native.test.tsx)

TalkBack activated a popup’s outside sibling twice on fresh Android launches. Each time, the app received one click and closed the popup once with the original event and the outside-press reason. Neither launch delivered a preceding app touch or pointer event. The browser-generated mouse click properties remain open. [Android TalkBack replay](../device/use-dismiss-talkback/README.md)

On the iPhone simulator, both Field.Error and Tabs.Panel showed intermediate frames during entry and exit. Their original Fabric hosts remained mounted until exit completed. Switching back during exit kept the same visible panel even after the canceled callback ran. A rotated or flipped tab ancestor and a translated active tab also kept the indicator aligned on all four edges. [Animation recordings and checks](../device/field-tabs-presence/README.md) · [Tabs measurements](../device/tabs/README.md)

Focusing a stock Field.Control on iPhone preserved text written through its mounted native ref. The empty and nonempty replacements both survived focus without emitting a change, and typing on the same hosts produced `X` and `abcX`. An initially open Dialog on the iPhone focused its first wrapped editor and accepted typing. Tab inserted literal tabs into that editor. Separate Android JVM checks verify both directions of Tab traversal within the mounted scope. [Field text and focus](../device/field-programmatic-focus/README.md) · [iPhone Dialog replay](../device/dialog-contents-ios/README.md) · [Dialog keyboard checks](android-focus-scope/README.md) · [Collapsible measurements](../device/collapsible-panel/README.md)

On Android, keyboard navigation focused the Menu trigger and both link items. Enter on the second link opened the destination with a successful HTTP response and visible page text. TalkBack separately displayed Fuji’s checked state, name and radio role. Two of three service activations completed the Save filter sequence. The third entered Sae. The timing of Menu announcements and the audible output remain open. [Menu Enter replay](../device/upstream-e2e/README.md) · [TalkBack captions](../device/screen-reader/README.md)

A native ScrollArea thumb suspends the owning ScrollView’s snap interval, offsets and paging while held. Release, responder termination and thumb removal restore the current configuration. On iPhone, the held track reached 900 points and settled at 1,000 after release. A thumb drag settled from 168.33 to 200. With snapping disabled or overridden, the track stayed at 900. The interruption trials delivered ordinary release, leaving physical termination and browser CSS snapping open. [ScrollArea gesture tests](scroll-area-gestures.native.test.tsx) · [iPhone measurements](../device/scroll-area-snap/README.md)

Across six popup families, 14 positioning cases check native host coordinates when the optional viewport is present, absent or toggled. Eight trigger switches across Menu, Popover, PreviewCard and Tooltip also verify that the visible popup carries no lingering scale. Browser transforms and painted frames remain separate assertions. [Shared popup tests](shared-upstream.cjs)

All seven enabled shared popup registrations keep the same host visible and accessible during a retained exit and hide it when the animation completes. Native anchor positioning also rejects an unmeasured host whose coordinates and dimensions are all zero while accepting a virtual point at the origin. [Popup completion checks](shared-popup-completion.native.test.tsx) · [Anchor checks](anchor-positioning.native.test.tsx)

With a Popover and its trigger as the only eligible Android destinations, forward Tab from the popup returns focus to the trigger once. Reverse Tab on that trigger preserves its focus. The packed renderer and four Android JVM tests cover those decisions, modifiers and controlled vetoes. The retained emulator trials used an older bridge. Native trigger-close callbacks also preserve the activation modality and the initiating event. Four upstream click vectors still require a browser-generated event with an empty pointer type. [Popover tests](popover-empty-tab.native.test.tsx) · [Trigger-close tests](floating-focus-trigger-close.native.test.tsx)

On Android, two contained Popover forward Tab trials reached the trigger and kept the popup open. Three reverse trials reached the trailing editor and closed it. The native renderer now verifies accepted focus-out and controlled vetoes across trigger arrangements. On the same platform, dragging a stock text-selection handle inside Drawer extended the selected range from offsets 6–11 to 6–38 with zero popup motion. [Popover traversal](popover-remaining-originals.md) · [Drawer selection](drawer-android-text-selection-evidence.md)

The shared popup-list tests verify that Menu, Select and Combobox prevent the default action on the navigation keys each handles. Eight popup families keep an open popup when a delivered Escape is marked as composing. Numeric browser key code 229 and stock editor composition delivery remain open. [Shared popup tests](shared-upstream.cjs) · [Composing Escape tests](shared-popup-ime.native.test.tsx)

A Dialog opened through the native accessibility activate action requests focus on its first eligible button before the next animation frame, including in React Strict Mode. A mouse opening still waits for a frame. OTP and popup handlers preserve the value or open popup when a delivered key is marked as composing. With the Android composition observer, the stock OTP editor buffers `d`, `dd` and `ddd` and commits once when composition ends. The packed public tests replay the composing spans captured in Android JVM tests. Installed IME delivery and screen-reader activation of this Dialog remain open. [Focus timing](floating-focus-lifecycle.native.test.tsx) · [IME evidence](ime-composition-coverage.md)

On iPhone Fabric, an initially open Dialog focus trap with a `display: contents` ancestor moved initial focus from the popup to the first editor after the fix. The editor accepted simulator HID typing, including three literal tabs from Tab, Tab and Shift+Tab. The original focus cycle remains unsatisfied on iOS. A retained Close stayed mounted and disappeared from accessibility when closed. A tap at its former coordinates reached the underlay. [Dialog replay](../device/dialog-contents-ios/README.md)

On Android, Shift+Tab from the focused Menu trigger dismissed the popup once and focused the preceding button in both modal variants. Forward Tab from the first item still focused the second item. The renderer also verifies that an application can veto a delivered Shift+Tab dismissal and keep the popup focused. On the retained Android binary the physical key stayed inside the popup and produced no dismissal request in that case. Four Android JVM tests exercise the new Menu bridge with mounted native controls, including forward and reverse traversal, editor focus and nested Dialog ownership. The new bridge still needs an emulator replay. [Menu traversal results](device/menu-tab/observations.md)

On iPhone, opening a Combobox with an external editor hid the trigger from the accessibility tree. The editor kept focus, and closing the popup exposed the trigger again. The modal keyboard case also passed the packed renderer and Android JVM checks. Physical modal Tab traversal remains open. [Combobox results](combobox-root-boundaries.md)

A pen press followed by a compatibility touch move previously started dragging the Drawer. On the repaired package, the 10-point move reached the button and left the popup in place. A fresh finger contact still dragged it. The packed Drawer and Menu run passed 448 cases. The Android emulator delivered a stylus event to the app window, but the retained Fabric binary emitted only touch callbacks. Both packages moved the Drawer by 10.27 points on that path. [Drawer gesture tests](drawer-gesture-targets.native.test.tsx) · [Android stylus results](drawer-android-stylus-evidence.md)

The Android emulator matched the original Radio focus sequence and checked state after Tab, Right, Left and Left. This brings exact device scenarios to six. Two additional iPhone Menu link scenarios have partial device evidence, including real navigation to both Safari pages. [End-to-end results](upstream-e2e.md)

The focus registry tests exercise recovery after a control is hidden or removed and selection of an eligible descendant when focus returns to a reference. Hiding a library host now removes its descendants from the focus registry, and showing the host restores them. A hidden stock React Native View can still leave a mounted button eligible. The PreviewCard tests exercise line selection and popup placement from native text layout. Two Drawer cases verify that a later pointerless outside activation dismisses the popup after a swipe. [Focus recovery](floating-focus-fallbacks.native.test.tsx) · [Focus eligibility](tabbable-registry.native.test.tsx) · [PreviewCard text layout](preview-card-inline-rect.native.test.tsx) · [Drawer dismissal](drawer-swipe-outside-activation.native.test.tsx)

On the iPhone simulator, the UIKit Paste command committed `Darlinghurst` to a focused Combobox input once and opened the list. A controlled value update displayed the same text and kept the list closed. A horizontal Drawer swipe showed the popup moving before release in both opening directions. The shorter viewport crossing stayed open and the longer crossing dismissed the Drawer. [Combobox clipboard replay](../device/combobox-paste/README.md) · [Drawer opening measurements](drawer-ios-swipe-release-evidence.md) · [Viewport crossing measurements](drawer-ios-ownership-evidence.md)

The native form tests check that an Autocomplete retains its submitted value across a server render and a fresh mount. Eighteen shared popup cases also exercise animation completion, including the original callback payload and retained host lifetime. [Autocomplete tests](autocomplete-server-form.native.test.tsx) · [Popup animation tests](shared-popup-completion.native.test.tsx)

The public native API audit passed 2,960 tests across 193 suites. It includes 675 partial `className` cases. The 460 render-helper cases check the original token pairs received by consumer-supplied components as JavaScript props, including the state callback where specified. The 215 standalone cases check receipt of `test-class` on stock hosts in the React Native renderer. The inventory retains DOM class-list membership, CSS application, and device styling as residuals. Six shared `className` rows stay browser-only for the NumberField pointer-lock cursor and the private ListboxSeparator.

The [Meter and Progress tests](range-locales-and-layout.native.test.tsx) check the English server value and German runtime value on a fresh native mount, both directly under the root and inside Suspense. Hydration of the same tree remains open. On a 100-point track, the iOS Fabric replay measured a zero leading offset and widths of 33 and 0 points for the two original Meter cases. Doubling the track width produced a 66-point indicator, and overriding the leading offset moved it by 7 points. The replay also measures determinate, zero-value, and indeterminate Progress indicators. [Fixture and measurements](../device/range-indicators/README.md)

A Fieldset without a legend emits no accessibility label reference on the server. With a legend, the server assigns the legend an ID and a fresh native mount links the group to its legend. The original same-tree hydration assertion remains open. [Fieldset tests](fieldset-server.native.test.tsx)

The server rendering tests for NavigationMenu verify that a closed item emits one hidden content panel with its link when `keepMounted` is enabled and omits both when disabled. The native renderer also checks these outcomes on a fresh mount. The two post-hydration originals retain their same-tree hydration requirement. [NavigationMenu tests](navigation-menu-content-server.native.test.tsx)

The [Android NumberField replay](../device/number-field/README.md) covers hardware key delivery and committed text. The [Slider and OTPField replay](../device/slider-otp/README.md) checks thumb focus, range changes and OTP input focus on Android. It also records the secondary mouse input that Fabric delivered as a touch without button metadata.

The inventory classifies source cases and lists the operation dependencies of every unported behavior. Its `unportedBehaviorByScope` totals show how many declarations and parameter rows remain for public behavior and reviewed native internals. For example, DOM focus assertions often need native focus and device accessibility verification, DOM geometry needs native layout measurements, and HTML form serialization needs assertions against the native form registry and submission payload. A declaration can have several dependencies. A case marked for native fixture review has no dependency the classifier recognized.

| Remaining in the source inventory        | Declarations | Statically counted runs |
| ---------------------------------------- | -----------: | ----------------------: |
| Unported public renderer behavior        |            2 |                       2 |
| Reviewed, unported private behavior      |            0 |                       0 |
| Browser-only                             |          328 |                     445 |
| Upstream adapter guard excludes the case |            3 |                       3 |

The two public declarations still awaiting a renderer replay are DrawerViewport lines 204 and 2150. Both have direct Android evidence. On the retained emulator at `cec2d652`, a held contact preserved the selected word at offsets 6–11 and the system selection handle extended the range to 6–38 with zero Drawer movement. The matched surface drag moved the Drawer 65.35 points. The Jest renderer lacks the stock Text selection range and native handle window used by these assertions. [Drawer selection replay](../device/drawer-android-selection/cec2d652.md)

The browser-only cases include DOM class-list assertions, computed CSS placement and motion, inline style and CSP behavior, SSR and hydration, Pointer Lock for NumberField.ScrubAreaCursor, and the HTML image-cache path where `complete` skips a loading notification. Every declaration has a known parameter row count. The inventory retains the original title templates and audits concrete parameter titles for the registered Slider and Menu transition tables. The inventory records 45 shared helper invocations, including 38 with native mappings, and lists the reviewed titles and source definitions for each.

Combobox has a native replay for every upstream declaration. On iPhone, updating a stock editor through its native text command displayed the new value and kept the list closed. Typing on the same host opened the list. On Android, clipboard replacement and selection measurements completed three NumberField paste cases. For all 13 wheel-policy cases, Android JVM tests dispatched mouse wheel input through a stock editor and its scroll parent. The packed renderer verified stepping, clamping, commits and the six cases where the parent handles the event. With Android autofill validation enabled, canceling an attempted `7` leaves the editor empty and validates `7` once. The JVM tests used the stock editor’s autofill entry point. Provider discovery and installed-device delivery for both new managers remain open. [Autofill coverage](android-number-field-autofill/README.md) [Wheel dispatch and captured events](android-number-field-wheel/README.md) [Combobox text command](../device/combobox-programmatic-input/README.md) · [NumberField transport evidence](../device/number-field/README.md)

AvatarImage line 1133 has a partial native replay. After a stock Image warmed the URL, the module-enabled iOS Fabric surface presented the named image with the expected transparent and opaque pixels in the first mounted transaction and first recorded frame under both cache policies. The cold, changed-source, failed-request and decoded-cache eviction controls retained fallback behavior. On the retained Android build, warming the URL through a stock Image still showed the fallback. Other iOS request shapes, unsampled frames, external accessibility delivery and the HTML image-complete path remain open. [iOS Fabric replay and controls](ios-avatar-cache/README.md) · [Android and earlier iOS observations](../device/avatar-presentation/README.md)

Generated web results measure fidelity on web. Native Jest results cover the public native exports, and device verification covers physical input and screen-reader behavior. Root `vp test` runs the source-level web host tests in jsdom before the generated package exists.
