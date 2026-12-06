# Class selectors on committed Fabric refs

The three pinned className helpers query the default root once with `toHaveClass`, the literal-plus-render tokens twice with `classList.contains`, and the callback-plus-render tokens twice with `classList.contains`. The narrow native counterpart checks each original token with `closest(ref, ".token") === ref`. Self-matching matters because `closest` can also return an ancestor. The pinned helpers make no stylesheet or computed-style assertions. [Default assertion](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/conformanceTests/className.tsx#L21-L24) · [Merge assertions](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/conformanceTests/renderProp.tsx#L127-L159)

| Pinned helper                                   | Public primary | Public alternate | Private | Upstream skipped | Membership assertions |
| ----------------------------------------------- | -------------: | ---------------: | ------: | ---------------: | --------------------: |
| Apply the string className to the default root  |            216 |                0 |       1 |                1 |                   218 |
| Merge the component and stock render classNames |            216 |               15 |       1 |                1 |                   466 |
| Merge the resolved and stock render classNames  |            216 |               15 |       1 |                1 |                   466 |
| Total                                           |            648 |               30 |       3 |                3 |                 1,150 |

The packed Fabric run passed all 684 rows across 196 suites. All 1,150 original membership checks have a selector counterpart in that run. The 678 active public rows account for 1,140 checks. The three private `ListboxSeparator` rows account for five checks. The three `NavigationMenu.Content` rows account for five checks on the adapted fixture, which selects the item to mount its content. The inventory retains their upstream skip and matches all 684 rows to one passing result each. [Generated registrations](../../native-conformance/api-registration.cjs) · [Native assertions](../../native-conformance/api.jsx) · [Inventory](../../native-conformance/inventory.cjs)

| Fabric public tag | Default root | Literal render override | Callback className with render override |
| ----------------- | -----------: | ----------------------: | --------------------------------------: |
| `RN:View`         |          177 |                     231 |                                     231 |
| `RN:Paragraph`    |           27 |                       1 |                                       1 |
| `RN:TextInput`    |            8 |                       1 |                                       1 |
| `RN:Image`        |            1 |                       0 |                                       0 |
| `RN:ScrollView`   |            5 |                       0 |                                       0 |
| Total             |          218 |                     233 |                                     233 |

React Native Pressable delivers a View ref. The stock render cases use the pinned primary override and the 15 non-native-button registrations through their native element mappings. The simulator exercises stock Image and ScrollView as additional override probes. The raw iOS ScrollView ref matched directly without an unwrap. The probe found the class registration path intact for every stock root and override tested. No production changes were needed.

The generated Fabric pass uses the installed React Native renderer and its public element instances with a test implementation of the native DOM and geometry responses. The iPhone simulator replay independently uses the installed app's native Fabric implementation. The separate packed API run passed all 2,999 tests, including the React prop and custom style assertions. The inventory retains the browser `toHaveClass` and `classList.contains` residuals on all 684 rows. [Earlier React props and style evidence](../shared-class-membership-ios/README.md)

## Packed Fabric and browser comparison

On source `f7ece31b`, the 684 Fabric cases passed with React archive SHA-256 `60fb43bc3b35e888e5147590cea7bccfbbcaeee028f1aff4b70177890639a9f9` and Utils `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. On all 218 default roots, an exact attribute selector finds the committed ref after replacing the original class with two tokens separated by a tab. On all 684 registrations the ref stops matching `[class]` after the final class input is removed, including when the callback returns `undefined`. The ordinary renderer passed its 2,999 API cases. [Native fixture](../../native-conformance/api.jsx)

The original helpers ran in headless Camoufox against the web entries extracted from the same tarballs. All 681 active registrations passed on the first attempt, covering 1,145 literal browser class checks. Three upstream-skipped registrations for NavigationMenu.Content retain the adapted native results above. The audit matches files, complete titles, outcomes and the number of repeated registrations in each fixture. Literal class inspection on raw stock Fabric refs remains a platform difference. [Comparison audit](../../native-conformance/__audit-shared-class-membership.cjs)

| Change to one packed module                                          | Observed failures                                                                                                                                      |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Normalize whitespace in the registered native class attribute        | All 218 default roots lost the literal tab. The 466 merge cases passed.                                                                                |
| Register an empty native class attribute when both inputs are absent | All 684 mounted refs still matched `[class]` after removal.                                                                                            |
| Drop callback results in the web class-name resolver                 | All four callback cases in Accordion.Header, Toggle (both button arrangements) and ListboxSeparator failed. The seven string and default cases passed. |

To compare runs, pass the narrow Fabric Jest result, the generated web Vitest result, and its companion `vitest-outcome.json` to the audit. A full successful generated browser report also supplies the original assertions. Keep the run directory with the reports to identify its archive pair. [Generated browser harness](../../web/README.md)

```sh
node "$fixture/__audit-shared-class-membership.cjs" \
  "$run/jest.json" "$browser/results.json" "$browser/vitest-outcome.json"
```

## Finding the root without a consumer ref

On `e3b88342`, the three native helpers mounted the component with the original `data-testid` and located its committed Fabric host before attaching a consumer ref. Each of the 684 rows checked token membership on that host. Attaching the component and render refs on the same mount preserved its identity. The 466 ref cases and 2,999 ordinary API tests also passed. The Avatar.Image fixture now accepts the caller's test ID when it delivers the image-load event. [Native assertions](../../native-conformance/api.jsx) · [Avatar.Image setup](../../native-conformance/api-fixture.jsx)

A control removed only the `data-testid` fallback from the packed host's `testID` prop. All 684 previous class tests passed with that control. All 684 revised tests failed to locate their requested host. The React and Utils archive SHA-256 values were `b15c90c5ac4282ef45e9f01af4b8bf9caf3ef271632e48163ca5c0c5bd0ac793` and `dd13d67ab5a567d51174c87cdd9f6a238084fa0dc0976153c13276befa6467c3`. The React control SHA-256 was `a132dc24e24cf60cffd7ebb30a3dde49998ecd871fd0d72757394e079aa44294`. These results cover the packed Fabric test renderer. The installed iPhone and browser runs above used the archives identified in their own receipts.

## Nonbreaking spaces in native class names

A stock Fabric Separator with `className={"Left\u00a0Right end"}` carries two class tokens. On `4d1486f6`, the exact class attribute retained the nonbreaking space, but native `closest` matched `.Left` and `.Right` independently and missed the full token. A standards-mode browser matched the full token. The native selector now uses ASCII whitespace for class membership and preserves non-ASCII characters in literal and escaped selectors. The regression runs through each of the 218 default roots. [Native selector](../../../configs/patching/com/github/mui/base-ui/files/packages/utils/src/native/closest.native.ts/+.ts) · [Fabric assertions](../../native-conformance/api.jsx)

All 684 mounted class cases passed with the repaired pair. The parent failed the 218 default-root cases and passed the 466 merge cases. A separate comparison ran 186 selectors on a mounted Separator and a standards-mode Firefox element, including raw and escaped identifiers, ASCII case-insensitive matching, nested selectors, and the five ASCII whitespace delimiters. The parent differed on 97 results. The repaired pair agreed on all 186. The React archive SHA-256 was `23af0dba1af1c47df74d39adeec69d929b8f38b692981c9e88f712b4c6daef3a` and Utils was `dd13d67ab5a567d51174c87cdd9f6a238084fa0dc0976153c13276befa6467c3`. The installed iPhone measurements below apply to their recorded source.

## iPhone Fabric replay

An iPhone 17e simulator running RN 0.88.1 and Hermes loaded the compiled packages from branch base `66c4905c5b42172a51c03e1c92e8a592a1196d6a`, which contains `367f6767`. Metro matched 116 React and 25 utils native modules by byte content to each archive pair. The app exercised Separator, Button, Input, Progress.Label, Avatar.Image and ScrollArea.Viewport, with six default roots, six literal render overrides and six resolved render overrides. Two custom render paths supplied a component as JSX and as a callback. Each archive ran four phases on the same refs, totaling 80 observations per archive. [Compiled fixture](App.jsx.template) · [Saved device observations](observations.json)

- Default hosts self-match `.test-class`. The update to `not-test-class\tsecond-class` matches both new tokens and leaves the old token absent. Removing the prop clears both. The stock render cases preserve both refs and verify exact tokens, replacement, and each input's independent removal. The selected stock refs expose their actual Fabric tags.
- A plain sibling returns null for the host's class query. The adjacent-sibling combinator finds the sibling in the two phases with a matching predecessor. A bare React Native View with a `className` prop matches by native ID and has no class selector match.
- Both custom render paths run the supplied implementation, pass it the current resolved or merged className, and preserve the supplied ref. The custom implementation forwards to a bare View. Each measured stock and bare ref reports absent `className`, `classList.contains`, and the `class` attribute. The earlier native style measurements use an explicit token-to-style implementation.
- The stale control keeps the first selector entry for each ref. Initially all 30 original positive checks pass. Later lookups retain the original classes when React props change. The no-registration control fails all 30 original positive checks even on the initial phase. The native ID and both custom ref controls still pass. Each run restores the simulator to Shutdown and matches the original app and preferences hashes.

## Reproduce

Build the packages with `vp run pack:rn`. For the registration-wide Fabric pass, use the existing packed resolver with `RNBASE_API_FABRIC=1`. Set `RNBASE_CLASS_CENSUS` to a fresh output file to record each committed Fabric tag with its exact Jest title. Use the same command with the two filters removed and without `RNBASE_API_FABRIC` for the ordinary React prop, style and API pass.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_API_FABRIC=1 RNBASE_CLASS_CENSUS="$run/census.jsonl" \
  SELECT_PACKAGE_STAGE="$run/app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$run/resolution.jsonl" \
  node "$fixture/__run.cjs" --testPathPattern api-- --testNamePattern className \
    --resolver "$fixture/select-aligned-packed-resolver.cjs" --json --outputFile "$run/jest.json"
node "$fixture/__inventory.cjs" --results "$run/jest.json" > "$run/inventory.json"
```

Use `python3 verify.py` to check the three saved simulator captures. Use `python3 make-controls.py "$cohort/current/archives" "$cohort"` to create the two mutated archive pairs. Stage each pair using the same RN 0.88.1 consumer dependency tree, then run the capture with the retained app in Shutdown. The capture changes the Metro URL for the retained app, uses agent-device to advance the four phases, verifies archive identity, restores the preferences and stops its own Metro.

```sh
python3 ../select-ios-page-scroll/stage.py "$consumer_modules" "$run/archives" "$run/app" "$PWD/App.jsx.template"
(cd "$run/app" && STIM_METRO_CACHE="$run/metro-cache" stim start --json > "$run/metro.json")
python3 capture.py "$run" --udid "$udid"
```
