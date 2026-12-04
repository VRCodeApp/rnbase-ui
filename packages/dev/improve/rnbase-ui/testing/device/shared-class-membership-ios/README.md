# Shared className conformance on React Native

The follow-up Fabric replay checks the same tokens through the public selector on committed refs. [Class selector audit](../shared-class-selectors-ios/README.md)

Base UI `ecd391a1` registers these cases through `describeConformance`, which runs the render cases again with a `div` when the fixture enables a native `button` variant. Both merge cases render a stock element through the `render` prop and query `classList.contains` twice on that element. The standalone case uses `toHaveClass` on the default element. The three tests register no stylesheet and perform no computed-style, rerender, or custom wrapper assertions. [Registration](../../../../../../../repos/com/github/mui/base-ui/packages/react/test/describeConformance.tsx) · [Render assertions](../../../../../../../repos/com/github/mui/base-ui/packages/react/test/conformanceTests/renderProp.tsx#L127) · [Standalone assertion](../../../../../../../repos/com/github/mui/base-ui/packages/react/test/conformanceTests/className.tsx#L21)

| Original title                                                                              | Public primary | Public alternate | Private | Upstream skipped | Native tests |
| ------------------------------------------------------------------------------------------- | -------------: | ---------------: | ------: | ---------------: | -----------: |
| `should merge the rendering element className with the custom component className`          |            216 |               15 |       1 |                1 |          233 |
| `should merge the rendering element resolved className with the custom component className` |            216 |               15 |       1 |                1 |          233 |
| `should apply the className to the root element when passed as a string`                    |            216 |                0 |       1 |                1 |          218 |

The packed replay uses the pinned registration fixtures across 36 public component entries. It also imports the shipped private `ListboxSeparator` module. `FilterDropdown.Clear` runs through the public `Menu.Clear` entry. The three skipped rows are `NavigationMenu.Content` at `src/navigation-menu/content/NavigationMenuContent.test.tsx:9`. Selecting the item lets the native fixture mount its content. The private rows come from `src/utils/listbox-separator/ListboxSeparator.test.tsx:12`. The generated helpers preserve each registered title and test the following outcomes. [Generated renderer](../../native-conformance/api.jsx) · [Inventory](../../native-conformance/inventory.cjs)

- Stock render elements receive both original tokens in their React props. The default element receives the standalone token. Replacing and removing tokens updates membership on the same mounted fixture. A substring such as `not-test-class` leaves the original token absent.
- The callback sees the component state. A new callback result replaces the old token with the callback identity held stable.
- An explicit custom render component turns the two tokens into independent native width and height values. Removing either token restores its dimension to the base style. The stock render element preserves its supplied style in the renderer.

All 684 class cases retain their stock-host representation residual. The original DOM membership query requires a class attribute on the mounted stock host. There are zero promotions to complete coverage. The custom-render test exercises application-defined consumption of the tokens. The packed iPhone replay measures that behavior separately from React prop inspection. The exact retained rows can be listed from the inventory without matching unrelated className behavior.

```sh
fixture=packages/dev/improve/rnbase-ui/testing/native-conformance
node "$fixture/__inventory.cjs" | jq -r '
  .cases[] | select(.nativeFile | strings | startswith("api--"))
  | select((.helper == "test/conformanceTests/renderProp.tsx" and (.helperLine == 127 or .helperLine == 144))
      or (.helper == "test/conformanceTests/className.tsx" and .helperLine == 21))
  | [.file, .line, .title, .status, .remaining] | @tsv
'
```

## Packed controls

The generated API run passed 2,999 tests across 196 suites, including all 684 class cases. Four isolated changes to extracted copies of the React archive were run against the same generated class case population. The original archive was used for the positive run.

| Change to the staged package                             | Failed | Passed |
| -------------------------------------------------------- | -----: | -----: |
| Discard the component token when merging two names       |    466 |    218 |
| Discard the render token when merging two names          |    466 |    218 |
| Resolve the standalone `test-class` token to `undefined` |    218 |    466 |
| Cache each callback's first result by identity           |    233 |    451 |

The first and second controls fail both merge titles. The third fails only the standalone title. The fourth fails only the callback title on a mounted update. Use `--testPathPattern api--` with [the packed resolver](../../native-conformance/select-aligned-packed-resolver.cjs) to repeat the full API run. Add `--testNamePattern className` for the four controls. The merge mutations change the both-present return of `dist/native/merge-props/mergeProps.js`. The standalone and stale-result mutations change `dist/native/utils/resolveClassName.js`.

## iPhone Fabric measurements

The retained RN 0.88.1 app on an iPhone 17e simulator mounted public Separator, Button, Input, Progress.Label, Avatar.Image and ScrollArea.Viewport. For each part it mounted the default host, an explicit stock host, and a custom render host with a token-to-style mapping. All 72 measurements gave the following sizes in points. Every mounted ref reported an absent `className`, `classList.contains`, and `class` attribute. [Fixture](App.jsx.template) · [Measurements and package identity](observations.json)

| Phase                   | Default and explicit stock hosts | Custom host |
| ----------------------- | -------------------------------: | ----------: |
| Original tokens         |                           18 × 8 |     64 × 16 |
| Both tokens replaced    |                           18 × 8 |     32 × 12 |
| Component token removed |                           18 × 8 |     18 × 12 |
| Render token removed    |                           18 × 8 |      32 × 8 |

Metro resolved six public entries and matched 116 React and 24 utils modules against the `61530785` archives. The loaded source map matched the fixture. The installed product and preferences had the same hashes before and after the replay, and the simulator returned to Shutdown.

For a live replay, stage both archives with [the standalone staging script](../select-ios-page-scroll/stage.py) and pass this fixture as its fourth argument. Start Stim from the staged app. Point the retained Fabric app at the reported Metro port with agent-device. Tap `id=measure`, then tap `id=next` and `id=measure` for each of the next three phases. Use the `CLASS_MEMBERSHIP` records from the current launch for the measurements and the reported bundle URL for package identity.
