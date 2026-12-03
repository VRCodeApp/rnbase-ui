# Collapsible panel measurement on iPhone

The public native package built from `a3492d66` passed both renderer adaptations and the simulator replay. The replay used the retained iPhone 17e RN 0.88.1 Fabric app on iOS 27.2. Metro's source map matched the checked-in fixture and the packed native Collapsible entry, panel and transition modules. The archive and module hashes are in [identity.json](identity.json).

| Pinned assertion                                                                                           | Native renderer                                                                                                                                                                                | iPhone measurement                                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CollapsiblePanel.test.tsx:363`, preserves inline alignment while measuring an opening panel               | The same kept-mounted host keeps `justifyContent: 'center'` in the starting state, after onLayout delivery, and after the frame ends.                                                          | A public trigger press opens the 120 × 80 panel. Its first nonzero child onLayout and subsequent window measurement both place the 24 × 20 child 30 points below the panel top. The `flex-start` control yields zero for both observations.                           |
| `CollapsiblePanel.test.tsx:481`, keeps measured size when opening animation finishes during a close commit | The running Animated entrance finishes inside the child's close layout effect. The same host stays mounted at the 120 × 48 size supplied by onLayout, then its Animated exit proceeds to zero. | The entrance succeeds after the close commit while the public `onExit` hold is active. The panel measures 120 × 48 at exit start and when the entrance finishes, then 0 × 0 after the hold is released. The visible control without `onExit` loses its host on close. |

The simulator observes entrance completion during the retained exit. The renderer controls the timer to place completion inside the close commit. Browser `justify-content: initial !important`, the mixed CSS motion warning, CSS custom property serialization and the identity of a document-timeline animation remain browser-specific. See [traces.json](traces.json).

## Reproduce

Use both archives built from the source under test and a clean staging copy of the compatible retained app. The commands launch the installed binary without a native build. Use an exclusively available iPhone simulator. The replay restores app preferences, releases its agent-device session and returns the simulator to its starting boot state.

```sh
fixtures=packages/dev/improve/rnbase-ui/testing/device
bash "$fixtures/range-indicators/stage.sh" "$out/app" "$seed" "$archives" "$source_commit"
cp "$fixtures/collapsible-panel/App.jsx.template" "$out/app/App.jsx"
(cd "$out/app" && STIM_METRO_CACHE="$out/cache" stim start --reset-cache --wait 45 --json > "$out/metro.json")
python3 -B "$fixtures/collapsible-panel/replay.py" "$out" --udid "$simulator_udid"
(cd "$out/app" && stim stop)
```

Verify the checked-in measurements without a device.

```sh
python3 -B packages/dev/improve/rnbase-ui/testing/device/collapsible-panel/replay.py \
  packages/dev/improve/rnbase-ui/testing/device/collapsible-panel --verify
```
