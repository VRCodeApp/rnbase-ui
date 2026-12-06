# Accordion and Collapsible keyboard activation on installed Android

The Android API 36 emulator ran the same public Accordion, Collapsible and stock Pressable fixture as the iPhone replay. The four upstream declarations have ten parameter cases. [Pinned Accordion interactions and timing](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/accordion/root/AccordionRoot.test.tsx#L492-L588) · [Pinned Collapsible interactions](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/collapsible/root/CollapsibleRoot.test.tsx#L347-L411)

| Trial                                 | After Tab       | Held Space                                                | After releasing Space and after Enter                             |
| ------------------------------------- | --------------- | --------------------------------------------------------- | ----------------------------------------------------------------- |
| Accordion with its default trigger    | Trigger focused | Panel and callback history stayed at their previous state | First activation opened the panel and second activation closed it |
| Accordion with a caller-supplied View | Trigger focused | Same behavior as the default trigger                      | Opened then closed with the same focused View                     |
| Enabled Collapsible                   | Trigger focused | Panel and callback history stayed at their previous state | Opened then closed with the same focused View                     |
| Disabled Collapsible                  | Trigger skipped | Paired keys only                                          | Panel stayed absent with zero callbacks across both keys          |
| Stock Pressable                       | Button focused  | Press count stayed at its previous value                  | Each release recorded one press                                   |

The driver sent Tab, Space and Enter through the Android input dispatcher. With Space held for four seconds, the Activity reported the focused trigger's pressed flag. A fresh Fabric sample and a second Activity observation checked the state before release. After release, the accessibility tree exposed the panel's text when open and removed it when closed. The public callbacks and mounted panel ref agreed with that observation. The driver checked the focused View's identity throughout each enabled trial. [Device observations and bundle digests](observations.json)

The retained iPhone tests still show zero activations from these two keys after Tab focuses an enabled trigger. The Android results measure the emulator's keyboard input path. Physical keyboard delivery and the literal browser attributes remain separate checks. [iPhone results](../disclosure-keyboard-ios/README.md) · [Android Window comparison](../../native-conformance/android-focus-scope/README.md#accordion-and-collapsible-activation)

## Reproduce

Use the existing staged emulator host with the matched React and Utils archives and its recorded Metro resolver. Copy the shared iPhone fixture to the staged app as `App.jsx`. Start Metro with Stim and open the installed app with agent-device using the assigned port. Run the driver from a fresh app launch with the Start button visible. It compares the fixture and bundled module sources with the staged file and tarballs. [Shared fixture](../disclosure-keyboard-ios/App.jsx.template) · [Emulator host](../upstream-e2e/menu-router-android.md)

```sh
python3 replay.py --app "$staged_app" --metro "$metro_json" \
  --evidence "$new_output_directory" --serial "$emulator_serial" \
  --session "$device_session" --bundle-id "$app_id"
```
