# Menu radio accessibility on iPhone

The pinned indicator test at Base UI `ecd391a1` renders two `Menu.Popup` elements under one open, nonmodal `Menu.Root`. The inner popup is a descendant of the outer popup in the same portal and positioner. The external button changes a controlled group from `a` to `b` after the test drains its intercepted animation-frame queue. The only post-click assertion is that the first indicator is absent from the DOM. [MenuRadioItemIndicator line 41](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/radio-item-indicator/MenuRadioItemIndicator.test.tsx#L41)

The same pin has separate single-popup registration cases for querying `menuitemradio` and clicking it to observe `aria-checked` and `data-checked`, delivering `onValueChange`, and leaving the menu open by default. The group declaration checks the browser `group` role. The true-submenu declaration opens a separate submenu through `Menu.SubmenuTrigger` and checks that the original menu and the submenu item remain in the DOM. Its neighboring portal-ownership case checks the HTML `aria-owns` relationship. These links retain the existing registrations. The combined-label and modal coverage are native controls. [MenuRadioItem lines 151, 248 and 370](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/radio-item/MenuRadioItem.test.tsx#L150) · [MenuRadioGroup line 14](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/radio-group/MenuRadioGroup.test.tsx#L14) · [MenuRoot lines 1227 and 1259](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/root/MenuRoot.test.tsx#L1227)

The new fixture compares one popup, two popups sharing a root, a real submenu with its own portal, two open nonmodal roots, and standalone public Radio and stock React Native controls. One fixture opts into grouping. The modal control presents front-menu rows inside a dialog over the open main menu and an outside button. It checks the covered rows while the dialog is open and activates both rows after closing it.

The runner preserves raw simulator and alternate accessibility snapshots, records resolved selector presses, and reports React selection callbacks independently. For a visually present row with an unavailable selector, its measured Fabric rectangle permits a separate coordinate touch. A selected button calibrates the exposed selection marker. A selector press sends a touch at the resolved element, so this replay leaves VoiceOver traversal, speech and a VoiceOver double-tap open.

## Original recording and controls

The original indicator fixture reproduced the combined outer label `Menu checkbox, Radio A, Radio B` on iOS 27.2 with both `d47a0424` and `3986bcbc` archives. Neither radio identifier appeared in the raw bridge tree, the alternate snapshot, or the same depth-20 snapshot used earlier. Both identifier presses were rejected before touch dispatch. The flat fixture exposed both rows with distinct labels, checked values, and working selectors. Both fixtures removed the two original indicator hosts after the external selection change.

In the instrumented two-popup fixture, coordinate touches at the visible row centers delivered `b` and then `a` even though neither identifier resolved. This distinguishes the active inner popup from a covered one. Setting `accessible={false}` on either popup alone restored both radio identifiers and their checked values. Only changing the inner popup's identifier also restored the rows, while keeping its combined label. That control shows that snapshot presentation depends on how the ancestor is exposed. The fix changes the stock accessible flag instead of introducing an identifier.

## Packed comparison

The patch at `87fd1434` defaults the iOS popup host to `accessible={false}` and honors an explicit `accessible` prop. In the exact two-popup fixture, both rows appeared separately in both snapshot paths and the combined outer label cleared. Radio A started checked and the controlled update moved the checked value to Radio B. The only regular archive files that changed from `3986bcbc` were the source and compiled native `MenuPopup` modules. The fixtures check the active Metro source map against both installed public packages.

The observed radio controls expose an iOS value of `radio button, checked` or `radio button, unchecked`. Agent-device reports them as `Other`. The stock selected button reports type `Button` and a separate selected marker. The standalone public Radio and the stock React Native radio match the Menu radio values. That comparison separates checked state from the selected marker in this capture.

Both packs exposed the front menu's radio rows while the dialog hid the underlying rows and outside button. The covered selectors never dispatched a touch. The enabled front row delivered its selection callback, and touching the disabled row delivered none. Closing the dialog restored the underlying rows and their activation paths. The explicit `accessible={true}` control kept its aggregate popup label on the repaired pack. [Device observations](observations.json)

The true submenu and the separately rooted nonmodal sibling each exposed both radio rows alongside the parent rows. Each group accepted a `b` selection followed by `a`. Closing the submenu removed its rows and kept the parent rows. In the sibling trial, pressing a parent row dismissed the other popup and still selected the pressed row.

Metro logged one `animate` property error when the baseline app refreshed from the comparison fixture to the indicator fixture. The exact replay began after a fresh launch. The candidate Metro recorded zero client errors. The simulator returned to Shutdown, both Metro ports were released, and the retained preferences and app binaries matched their original bytes.

## Replay

Build each revision with `vp install` and `vp run pack:rn`. Stage its two archives with the retained React Native 0.88.1 Fabric consumer dependencies. Back up the retained app's debug preferences before connecting it to the isolated Metro port. Use a free simulator claim and Stim's reported `agentDevice.stateDir` for the named agent-device session.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/device/menu-radio-ios"
bash "$fixture/../upstream-e2e/stage.sh" "$run/app" "$seed" "$archives" "$source_commit"
cp "$fixture/App.jsx.template" "$run/app/App.jsx"
(cd "$run/app" && STIM_METRO_PORT="$metro_port" STIM_METRO_CACHE="$run/cache" \
  stim start --reset-cache --wait 45 --json > "$run/metro.json")
export AGENT_DEVICE_STATE_DIR=$(node -p 'require(process.argv[1]).agentDevice.stateDir' "$run/metro.json")
agent-device open dev.improve.rnbase.fabric21dff9 --platform ios --udid "$simulator_udid" \
  --session menu-radio-ios --metro-host 127.0.0.1 --metro-port "$metro_port" \
  --launch-args=-RCT_jsLocation --launch-args="127.0.0.1:$metro_port" --relaunch --foreground --json > "$run/open.json"
python3 "$fixture/capture.py" --app "$run/app" --metro "$run/metro.json" \
  --open "$run/open.json" --udid "$simulator_udid" --evidence "$run/evidence" \
  --mode flat two-popups submenu siblings modal standalone grouped
```

For the exact replay, copy the existing `../choice-indicator-exits/App.jsx.template` into the staged app and use `--original` in place of `--mode`. For the one-prop controls, run `python3 "$fixture/stage-control.py" "$run/app"` before launching and use `--control`. Close the named agent-device session, restore the app preferences, and stop Stim. Run `python3 "$fixture/verify.py"` to check the saved evidence.
