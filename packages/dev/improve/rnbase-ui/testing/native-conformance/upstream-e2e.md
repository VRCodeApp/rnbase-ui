# Pinned upstream browser e2e replays

Build the native packages with `vp run build:rn`, then run `vp run test:rn:native-e2e` from the repository root. The runner reads `test/e2e/index.test.ts` from the committed Base UI submodule revision and compares the exact suite and declaration titles with both the scenario list and executed Jest results. Run `vp run test:rn:native-e2e -- --report /absolute/path/to/report.json` to save the per-original JSON. These counts are independent of the component unit inventory.

The fixtures import the public `@rnbase-ui/react` entry points under the React Native export condition. For a tarball check, pack both workspace packages with `pnpm pack --ignore-scripts`, extract the archives, and run the same suite with their extracted `dist` directories in the matching package roots of an isolated checkout. Verify the exported manifests against those in the archives.

| Original group                    | Declarations | Renderer equivalents | Renderer partials | Exact device runs | Partial device runs |
| --------------------------------- | -----------: | -------------------: | ----------------: | ----------------: | ------------------: |
| Field text and Select validation  |            2 |                    2 |                 0 |                 2 |                   0 |
| Radio focus loop                  |            1 |                    0 |                 1 |                 1 |                   0 |
| Slider measured overlap and inset |            3 |                    0 |                 3 |                 3 |                   0 |
| Menu link activation              |            3 |                    0 |                 3 |                 1 |                   2 |
| NavigationMenu inline branch      |            1 |                    0 |                 1 |                 1 |                   0 |
| Total                             |           10 |                    2 |                 8 |                 8 |                   2 |

The Field cases replay the upstream values, option choices, and error visibility. The Radio case observes focus commands and delivers native focus events in order. The Slider cases use the original dimensions, contact coordinates, and status text through the native responder handlers. The Menu cases exercise the compiled default link handler and a consumer-rendered link, with URI handoff observed at Linking and a local fixture router for destination text and Back. The NavigationMenu case computes the submenu gap from the supplied layout and the actual positioner style and delivers 24 pointer positions. The scenario list records the residuals for each declaration.

The iPhone 17e simulator independently replayed all three Slider touch scenarios at the pinned coordinates on both packed builds. The original overlapping-thumb case produced `100 – 100` on the baseline and `25 – 100` on the candidate. Both builds produced the expected maximum and inset results. The device column counts candidate passes. The JSON report separately counts the three baseline trials. [Slider touch replay and observations](../device/upstream-e2e/README.md)

The same iPhone simulator replayed the two original Field validation cases on the packed candidate. It records ten native TextInput key and edit events with verified input focus, and five actual Select option touches with matching activation and close reasons. These two device passes are tallied separately from their renderer runs and the three Slider device passes. [Validation replay and observations](../device/upstream-e2e/validation-observations.json)

On the Android emulator, Tab focused the first radio. Right, Left and Left then moved focus and selection to the second, first and third radios. Android’s focused and checked states agreed with the app’s focus callbacks at each step. [Android Radio observations](../device/upstream-e2e/radio-android.md)

On the Android emulator, Tab established native trigger focus. Enter, ArrowDown, and Enter then focused `link-one`, focused `link-two`, and displayed Page two at the original path in Android's URL handler. The iPhone touch trials still cover both links and the system return in Safari, plus a custom link that used a fixture Back action. Browser history, React Router integration, and iOS keyboard delivery remain open. [Android Enter observations](../device/upstream-e2e/menu-android-enter-observations.json) · [iPhone Menu observations](../device/upstream-e2e/menu-navigation-observations.json)

On a pointer-enabled Android Fabric host, button-free hover opened Product and Composition. The mouse then traversed the measured 9.90 dp gap in 24 moves, entered the portaled viewport and left all three panels visible. Disabling the trigger-to-popup hover path closed the menus on the same route. The earlier stock host verified press-opened crossing with pointer dispatch disabled. [Android NavigationMenu replay](../device/upstream-e2e/navigation-hover-android.md)

The related Android Field and Radio replay used two radios and different keys. The Android Slider replay used a 240 dp track and different values. The iOS Select replay checked scroll, selection, and dismissal. The Android NavigationMenu replay checked measured growth, nesting, and dismissal. These captures provide supplemental observations. [Field and Radio](./field-radio-device.md) · [Slider](../device/slider-otp/README.md) · [Select](../device/select/README.md) · [NavigationMenu](../device/navigation-menu/README.md)
