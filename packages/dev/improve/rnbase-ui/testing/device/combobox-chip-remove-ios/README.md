# Combobox ChipRemove on the retained iPhone

The public Combobox uses Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601` and the matched archives from clean source `1b608a0c75914d54ec8e171d3534fb6064fec097`. The pinned test blob is `6998c35de2b41d400dc0fe2bbbd0c568efd4599f`. This replay uses stock public chip, remove, trigger and input hosts and ordinary agent-device coordinate taps. A passive UIKit observer checks touch delivery and geometric hit paths, popup ancestry, first responder, selected accessibility traits and tag and object identity. [Pinned assertions](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/chip-remove/ComboboxChipRemove.test.tsx#L181-L281) · [Fixture](App.jsx.template)

Line 181 starts with an unfocused editor and a static Apple chip, with no portal. Line 202 opens the portal from its trigger and keeps the editor and static Apple chip outside it. Line 235 opens with the editor inside the portal and places the Apple chip outside it, deriving the chip from the public Value part. A subsequent Apple option tap checks reselection as a separate control. The veto and outside press controls use the same popup arrangement. The read-only and disabled controls keep the original Apple and Banana selection. [Prior API 35 Window evidence](../../native-conformance/android-focus-scope/combobox-chip-remove.md)

## Retained results

The iPhone 17e runs iOS 27.2 with RN 0.88.1 Fabric and Hermes. The enabled removal touches hit and are delivered to the stock remove host. In the popup cases that host is outside the popup subtree. The probe measures UIKit's field editor under the backing `RCTUITextField`; React Native callbacks separately report focus, value and popup changes.

| Pinned declaration                                                                 | Retained result                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 181, “should focus input after removing chip”                                      | A tap at (81, 216) sends one uncanceled `chip-remove-press` for an empty selection, takes UIKit focus on the original editor, and leaves the popup closed. The source's static chip stays mounted.                                                                                                                                                                                              |
| 202, “should keep the popup open while removing a chip”                            | The native Open tap focuses the external editor. Remove at (81, 254) preserves that exact responder, popup and list. The same Apple option becomes deselected, and the static chip stays mounted.                                                                                                                                                                                               |
| 235, “keeps a popup input focused when removing a chip rendered outside the popup” | The stock trigger tap opens the popup with no text first responder. A separate real tap inside its editor establishes the original focus precondition. External Remove at (81, 172) keeps that responder and the same popup, list and Apple option. Apple becomes deselected and the value-derived chip detaches. A later option tap changes the selection back to Apple and mounts a new chip. |

The untouched touch-opening trial for 235 also removes and deselects Apple while preserving the popup. In that trial, removal acquires editor focus. The popup's source policy chooses the popup over the editor as the initial touch destination. The original's mouse-open path and literal DOM focus, listbox and `aria-selected` assertions retain their browser scope. UIKit's Apple selected trait and the reported accessibility snapshot both track native deselection and reselection. The test measures simulator input and focus without assistive speech. [Pinned touch policy](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/popup/ComboboxPopup.tsx#L102-L110)

A caller veto records one canceled removal with the Apple chip and selected option intact. A separate outside button press closes the popup with `outside-press` and preserves Apple. The read-only and disabled presses leave both values and chip hosts intact.

The one-member control removes only the compiled ChipRemove editor focus call. The 181 and initially unfocused 235 trials still change selection but leave the editor unfocused. The already-focused 202 and independently focused 235 trials retain the same UIKit responder. No product repair was needed.

| Packed archive                  | SHA-256                                                            |
| ------------------------------- | ------------------------------------------------------------------ |
| Matched React                   | `642098dd8ad7ec337490986bd84d9b4d15e120a6688639a0c1884dcdd5969788` |
| React without remove focus call | `8fa07941d9081d91153049a79c08b77bfe3dd7e3048815bf00d726c86b914116` |
| Both Utils                      | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

## Replay

Use the installed retained development app. Set `evidence` to this directory, `testing` to the project's testing root, `run` to a new output directory, `seed_modules` to the existing standalone consumer dependency tree, and `udid` to the exclusively allocated simulator. Stage the matched archives at `$run/matched/archives`. The comparison uses a third lane, `matched-focused`, with a separate Stim port and the same matched archives.

```sh
mkdir -p "$run/fault/archives"
python3 -B "$testing/native-conformance/android-focus-scope/mutate-combobox-chip-remove.py" focus \
  "$run/matched/archives/rnbase-ui-react-0.1.0.tgz" "$run/fault/archives/rnbase-ui-react-0.1.0.tgz"
cp "$run/matched/archives/rnbase-ui-utils-0.1.0.tgz" "$run/fault/archives/"
sdk=$(xcrun --sdk iphonesimulator --show-sdk-path)
xcrun --sdk iphonesimulator clang -arch arm64 -mios-simulator-version-min=15.0 \
  -isysroot "$sdk" -fobjc-arc -fblocks -dynamiclib -framework UIKit \
  -framework Foundation -framework CoreGraphics "$evidence/probe.m" -o "$run/matched/chip-remove-probe.dylib"
cp "$run/matched/chip-remove-probe.dylib" "$run/fault/"
mkdir -p "$run/matched-focused"
ln -s "$run/matched/archives" "$run/matched-focused/archives"
cp "$run/matched/chip-remove-probe.dylib" "$run/matched-focused/"
for lane in "$run/matched" "$run/fault" "$run/matched-focused"; do
  python3 -B "$testing/device/select-ios-page-scroll/stage.py" \
    "$seed_modules" "$lane/archives" "$lane/app" "$evidence/App.jsx.template"
done
(cd "$run/matched/app" && STIM_METRO_PORT="$matched_port" STIM_METRO_CACHE="$run/matched/metro-cache" \
  stim start --wait 40 --json) > "$run/matched/metro.json"
python3 -B "$evidence/capture.py" "$run/matched" --udid "$udid"
(cd "$run/fault/app" && STIM_METRO_PORT="$fault_port" STIM_METRO_CACHE="$run/fault/metro-cache" \
  stim start --wait 40 --json) > "$run/fault/metro.json"
RNBASE_CHIP_REMOVE_FAULT=1 python3 -B "$evidence/capture.py" "$run/fault" --udid "$udid"
(cd "$run/matched-focused/app" && STIM_METRO_PORT="$focused_port" STIM_METRO_CACHE="$run/matched-focused/metro-cache" \
  stim start --wait 40 --json) > "$run/matched-focused/metro.json"
RNBASE_CHIP_REMOVE_FOCUSED=1 python3 -B "$evidence/capture.py" "$run/matched-focused" --udid "$udid"
python3 -B "$evidence/verify.py" --raw-run "$run"
```

The verifier checks the committed normalized receipt without arguments and verifies archive and event identity with `--raw-run`. Use `--record` to replace the receipt with a new normalized capture.
