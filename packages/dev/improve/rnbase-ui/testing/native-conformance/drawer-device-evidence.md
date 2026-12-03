# Drawer replay on the iPhone 17e simulator

[The capture](drawer-device-evidence.json) records iOS 27.2 Fabric measurements and gesture outcomes from the public native exports built at `81f56125479872f7eb3f78806dc05997a6c418ab`. It includes the digests of both staged tarballs and [the fixture](drawer-device-fixture.tsx). The regression suites replay the native responder API with the same dimensions and displacements in Jest.

## Observed outcomes

| Scenario                        | iOS observation                                                                                                                                                                                                                    | Renderer regression                                                                                                       |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Parent with open child          | A 260pt downward pan starting in the parent's exposed region moved neither sheet and made no close request. The parent header received no additional raw touch.                                                                    | [Nested ownership](drawer-nested-ownership.native.test.tsx)                                                               |
| Two-contact pinch               | A 1.5× pinch on the child reached its touch surface and moved neither sheet.                                                                                                                                                       | [Scroll and gesture ownership](drawer-scroll-gestures.native.test.tsx)                                                    |
| Child under dismissal threshold | A slow 75pt downward pan on the 300pt child moved it 74.3pt. The parent's nested progress peaked at 0.248 and returned to zero on release. Both sheets stayed open.                                                                | [Nested ownership](drawer-nested-ownership.native.test.tsx)                                                               |
| Child and parent dismissal      | A slow 180pt pan closed only the child, and the parent's nested state cleared. The same 260pt pan from the exposed parent coordinate then closed the measured 480pt parent.                                                        | [Nested ownership](drawer-nested-ownership.native.test.tsx) and [layout teardown](drawer-layout-teardown.native.test.tsx) |
| Measured vertical threshold     | The 200pt popup rejected a slow 70pt pan and committed a slow 120pt pan in the opening direction. It applied the same distance decisions to dismissal.                                                                             | [Measured swipe sizes](drawer-swipe-size.native.test.tsx)                                                                 |
| Focus and IME                   | The first field accepted native typing. The programmatically focused lower field also accepted typing, and the editing action cleared focus. Both software-keyboard reads reported hidden, and React Native had no keyboard frame. | [Keyboard alignment](drawer-keyboard.native.test.tsx) covers alignment commands under renderer-supplied keyboard frames.  |

The iPhone results establish OS gesture delivery for this retained popup and nested arrangement. The first pan did not reach the parent's raw touch handler, so the renderer regression separately exercises the parent viewport receiving a gesture while its child is open. Actual keyboard overlap, alignment scrolling and Android gesture arbitration remain open. The run used the existing hardware-keyboard preferences.

## Replay

Use the retained Fabric debug app with an exclusive iPhone 17e slot. Stage the tarballs identified in the capture in the consumer's `node_modules/@rnbase-ui` packages. Copy the fixture to the consumer's `App.tsx` and preserve the consumer's Metro check that both public imports resolve under each tarball's `dist/native` directory.

```sh
STIM_METRO_PORT=8085 stim start --json
export AGENT_DEVICE_STATE_DIR=PATH_PRINTED_BY_STIM
agent-device open dev.improve.rnbase.fabric21dff9 --udid "$DRAWER_SIMULATOR_UDID" \
  --session rnbase-drawer-physical --relaunch --metro-host 127.0.0.1 --metro-port 8085 \
  --foreground --timeout 120000
```

Use the `rnbase-drawer-physical` session for the following Device commands. After each gesture, press the frontmost sheet's **Read sheet** button and snapshot `id=trace`. With no sheet open, press **Read trace** in the app bar.

- In **Nested**, open the parent and child. Pan from `(355,399)` down 260pt over 950ms, then pinch at `(276,577)` to scale 1.5. Pan from `(355,575)` down 75pt and again down 180pt, both over 950ms. Finally repeat the 260pt parent pan.
- In **Threshold**, prime the measurement and close the popup. Pan upward from `(250,343)` by 70pt and then 120pt, each over 950ms. Pan downward from `(355,674)` by 70pt and then 120pt using the same timing.
- In **IME**, tap the first field and type `Drawer probe`. Press **Focus lower** and type `Lower probe`. After each focus change, run `agent-device keyboard status` and press **Read fields**. Press **End editing** and measure again.

```sh
stim logs --errors --json
agent-device close --shutdown --session rnbase-drawer-physical
stim stop --json
```
