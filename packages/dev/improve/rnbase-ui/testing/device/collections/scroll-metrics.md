# Autocomplete list scrolling on Android and iPhone

Both installed apps reset the default Autocomplete list from 40 points to zero when typing `b` removed the first option. In inline completion mode, twenty Android Down presses scrolled the list to 380.19 points. On the retained iPhone, the packaged UIKit responder delivered the same twenty presses and scrolled the list to 380 points. [Pinned upstream sequences, lines 1736 and 1775](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/autocomplete/root/AutocompleteRoot.test.tsx#L1736-L1813)

| Public list measurement                            | Android API 36 | iPhone 17e, iOS 27.2 with the packaged responder |
| -------------------------------------------------- | -------------: | -----------------------------------------------: |
| Initial offset with 50 alpha and beta options      |             40 |                                               40 |
| Offset after typing `b`, with 25 beta options      |              0 |                                                0 |
| Inline offset after typing `item`, with 50 options |              0 |                                                0 |
| Inline offset after twenty Down presses            |         380.19 |                                              380 |
| Editor text after twenty Down presses              |      `item-19` |                                        `item-19` |

The fixture limits `Autocomplete.List` to 100 points and uses its default stock ScrollView. Each checkpoint reads the connected Fabric host's `scrollTop`, `scrollHeight`, and `clientHeight`. The list kept the same native tag through each sequence. Filtering reduced content height from 1,200 to 600 points, leaving 500 points available to scroll. The editor stayed focused and the outer ScrollView stayed at its original offset on both devices. [Android measurements](scroll-metrics/android-list-keys.json) · [iPhone measurements](scroll-metrics/ios-list-keys.json)

On Android, all twenty hardware key events advanced the highlight in order. Each isolated control changed only `dist/native/utils/popups/viewport/useNativeListHighlightScroll.native.js` among 7,613 React archive files. Removing its `viewport.scrollTo(0)` call kept the filtered list at 40 points. Bypassing its `revealNativeListItem` call kept the inline list at zero even as the editor reached `item-19`. Each control preserved the other sequence. [Reset control](scroll-metrics/android-no-reset.json) · [Reveal control](scroll-metrics/android-no-reveal.json)

On the baseline iPhone, simulator keyboard input typed `b` and `item` into the focused stock editor. Twenty HID Down presses produced zero keyboard highlights. Delivering twenty Down events through the mounted editor's handler then highlighted `item-19` and scrolled the same list to 380. The repaired responder binds unmodified Up and Down to the focused single-line editor while its popup owns dismissal. Twenty HID Down presses highlighted items 0 through 19 in order and moved the list to 380 points. Up selected item 18. The same JavaScript with the older Escape-only responder produced zero keyboard highlights. The stock editor accepted printable input in both trials. Each responder was compiled from its packaged source and loaded into the installed RN 0.88.1 Debug simulator app. Both platforms replayed the final public React archive `64f9c2e9` with Utils `dd13d67a` (SHA-256 prefixes). [Escape-only control](scroll-metrics/ios-escape-only.json) · [Baseline iPhone replay](scroll-metrics/ios.json) · [Earlier iPhone handler replay](README.md#ios-checks)

## Reproduce

Stage the public package pair in a compatible retained Fabric consumer with the upstream e2e staging script. Copy `../../native-conformance/collection-device-fixture.jsx` to the staged `App.jsx`. Start Metro with Stim. The driver checks the fixture and five native modules in the served source map against their staged bytes and records both package digests. The iPhone replay uses the retained simulator in Shutdown and its existing HID companion. [Staging script](../upstream-e2e/stage.sh) · [Replay driver](scroll-metrics.py)

```sh
python3 -B scroll-metrics.py --app "$app" --metro "$metro" --evidence "$out" \
  --serial "$serial" --bundle-id "$android_app_id" --session autocomplete-scroll-android
python3 -B scroll-metrics.py --app "$ios_app" --metro "$ios_metro" --evidence "$ios_out" \
  --udid "$udid" --bundle-id "$ios_app_id" --session autocomplete-scroll-ios
node --test ../../native-conformance/autocomplete-scroll-metrics.node-test.cjs
```

For each Android control, stage the separately modified archive, start its Metro server, and supply `--control no-reset` or `--control no-reveal` to the same driver. For the UIKit responder runs, copy the deferred Begin bootstrap to the staged app’s `index.js` and compile the archived iOS module against the matching RN headers and simulator frameworks. Pass the dylib path to the driver with `--ios-module` and add `--expect-list-keys` for the repaired module. The driver loads the library before mounting Autocomplete. Run `stim stop` in each staged app after the replay. [Compiler and bootstrap](../popup-editor-escape-ios/README.md#replay)
