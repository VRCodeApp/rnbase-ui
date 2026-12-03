# Retained nested NavigationMenu sizing on iPhone 17e

The independently packed parent and repaired runtimes both grew the open popup from 250 × 220 to 250 × 300 points and returned to 250 × 220 on the retained iOS 27.2 simulator. Fabric delivered a matching positioner layout event after every switch in both builds. The renderer replay isolates the missing explicit remeasurement in the parent. The device replay found no additional native regression to repair.

## Source and packed renderer

This evidence covers one declaration at Base UI pin `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The declared test opens a portaled outer popup with an inline nested viewport, mocks resize observation and DOM size reads, primes 250 × 220, and writes `hidden` directly on the retained inner panel after changing the measured height to 300. It expects the positioner CSS variables to become `250px` and `300px`. The exact declaration passed when run alone with upstream Vitest 5.1.2 in jsdom. The web trigger observes subtree `hidden` attribute changes with a MutationObserver. [NavigationMenuRoot.test.tsx lines 3622–3670](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/navigation-menu/root/NavigationMenuRoot.test.tsx#L3622-L3670) · [NavigationMenuTrigger mutation observer](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/navigation-menu/trigger/NavigationMenuTrigger.tsx#L348-L391)

Native Content uses `display: "none"` for the inactive retained host. Before the repair the positioner accepted fresh nonempty `onLayout` for its current open owner. The repaired nested viewport also requests a measurement from the enclosing positioner when its displayed value changes. The positioner discards measurements superseded by another request, by an owner or host change, or by a newer native layout. The native Popup remains content-sized.

| Existing packed native renderer case                | Exact parent `d2fe949a`                                     | Repair `ebe1808f` |
| --------------------------------------------------- | ----------------------------------------------------------- | ----------------- |
| Retained visibility switch with no new layout event | Top stayed 230. Expected 150.                               | Top became 150.   |
| Positioner's own layout after a retained switch     | Passed                                                      | Passed            |
| Superseded measurement on a return switch           | Requested zero measurements. Expected one before returning. | Passed            |
| Inline empty measurement and newer layout           | Requested zero measurements. Expected one after the switch. | Passed            |

The same renderer source ran against both archive pairs. It checks retained host identity and visibility, absence of explicit popup width and height, and ownership of delayed measurements. The repaired archive also passed all 89 cases across eight focused NavigationMenu renderer suites. [Renderer suite](../../native-conformance/navigation-menu-retained-sizing.native.test.tsx)

## Device evidence

The retained app `dev.improve.rnbase.fabric21dff9` ran stock RN 0.88.1 with Fabric on iPhone 17e `4666C682-63EE-49D9-84ED-2CAF3C2BDFD0`. The fixture uses only the public NavigationMenu and PortalHost exports. A 44-point parent row, a 56-point nested list and intrinsic 120- and 200-point panels give the two requested heights. The outer Positioner is top-aligned and Popup and Positioner have no authored dimensions. Each placement started with a fresh menu. The nested viewport stayed inline in both placements. [Fixture](App.jsx.template)

Agent-device tapped the parent trigger, the second nested trigger, and the first nested trigger. Native `onTouchStart` at approximately (195, 604), (258, 432), and (133, 352) preceded the corresponding `trigger-press` value changes. A four-tap coordinate batch repeated second, first, second, first at measured trigger centers. The value changes in the batches were 383–417 ms apart and all eight round trips finished at the first panel. Native window measurements at the 40 ms timer matched the 160 ms sample for every accepted change. A 500 ms sample confirmed the final state. The 40 ms timer is a sampling delay and does not establish an animation duration or a bound on placement latency.

These measured frames were identical for both archives with a portaled outer positioner and with the outer positioner inline. Each tuple gives the left, top, right, and bottom edges in points.

| State             | Trigger              | Positioner          | Popup               |
| ----------------- | -------------------- | ------------------- | ------------------- |
| First open        | (155, 580, 235, 628) | (70, 360, 320, 580) | (70, 360, 320, 580) |
| Second panel      | (155, 580, 235, 628) | (70, 280, 320, 580) | (70, 280, 320, 580) |
| First panel again | (155, 580, 235, 628) | (70, 360, 320, 580) | (70, 360, 320, 580) |

After the outer popup opened, both panel host refs stayed attached and their JavaScript object identities and Fabric tags stayed constant through every switch. The recorded first and second tags were 186 and 196 with Portal and 330 and 340 inline in each run. The active panel measured 250 × 120 or 250 × 200 and its retained peer measured zero in both dimensions. Agent-device exposed only the active panel in the accessibility tree. The initial move of retained content into the outer viewport preceded these identity checks.

Both builds reported fresh 250 × 300 and 250 × 220 positioner layouts on the ordinary iOS path. Initial opening emitted a 390 × 220 layout before settling at 250 × 220. The inline positioner also emitted a zero layout while closed. The parent has no nested viewport measurement request, so the settled parent result is consistent with its existing `onLayout` handler. The device replay leaves delayed or out-of-order measurement completion to the packed renderer checks. The literal DOM attribute mutation, MutationObserver delivery, CSS variable writes and size animation timing remain web-specific. Android, physical iPhones, and other iOS runtimes were outside the device matrix.

## Package and session receipts

The two detached source worktrees were built independently using the pinned Base UI source, `vp install --frozen-lockfile`, `vp run build:rn`, and `pnpm pack --ignore-scripts` for each public package. The fixture logged the source commit, archive digests, its own digest, the bundle URL, the React Native version, and whether Fabric was active. The iOS Metro resolution selected the packed native host and navigation-menu entry points. Each served source map matched 115 React modules and 30 utility modules byte for byte against the corresponding archive, including the native Content, Viewport, Positioner, and anchored layout implementation.

| Archive                           | Source commit                              | SHA-256                                                            |
| --------------------------------- | ------------------------------------------ | ------------------------------------------------------------------ |
| React parent                      | `d2fe949a21d7cfb1065ee254383765ae5cd8a1bd` | `81a43b5127469bfebedacef1d2aa1ca7a16862b0e0b31312b5581d967f891f83` |
| React repair                      | `ebe1808ff81dc2de3b0a22d07df6da1ec6dad547` | `4fc6c00a08a0ab4b7d26b92a94c9e4d5b91f32b8e2383409faa80220fa0da897` |
| Utils in both builds              | Both exact commits                         | `5767dd91626874f135f96587dbc281306131311a87a313e388cc246a91f8cd07` |
| Identical fixture for both builds | This report's fixture                      | `b8eaa3515ddb399d52688907a6d0efdf3c2f33e26936540ec2fc51c8e2d04409` |

The replay used the existing standalone consumer seed at `/tmp/rnbase-select-device.FMPrNk/app`. The existing [consumer stager](../select-ios-page-scroll/stage.py) copied its dependency tree into each lane, unpacked the matching archives there, and required public imports to resolve inside those packages. The fourth stager argument is the fixture path. Use it as `App.jsx` and place an `identity.json` beside it containing `commit`, the filename-to-SHA-256 map `archives`, and `fixture` with the template SHA-256. Start each consumer with Stim and its own `STIM_METRO_CACHE`. Open the already installed app with the selected simulator UDID, the Stim-reported Metro port and `AGENT_DEVICE_STATE_DIR`, and an isolated agent-device session. Toggle placement after closing the Portal trial.

Raw agent-device receipts, screenshots, Stim traces, resolver logs, package archives, and checked observations are in `/tmp/rnbase-navigation-retained-ios.WboBdAzm`. The local `replay.py` opens the popup, performs two individual switches, and runs the four-tap batch in each placement. The local `verify.py` checks input, geometry, ref identities, and package resolution while Metro is live. Each lane's `checked-observations.json` records the verified frames and source hashes. Both Stim runtime error queries were empty.

The worker branch passed `vp check` with 119 warnings in existing files and passed both cases in `vp test run`.

The simulator started unclaimed and shut down, and returned to that state. The restored app preference plist matched its intake SHA-256 `6b746a4daba220a15d70c48120fc2f9b7a434c606b62baf3c02d9aae2ef40ea3`. The retained executable matched its intake SHA-256 `78da7e25f2f0cabc1dfcdfd922247da487d94cf9262f0330915b678a9ac1d322`. The agent-device claim and Metro listeners on 8085 and 8087 were released. The parent Stim startup receipt also records automatic idle-device reclamation for a separate Android workspace.
