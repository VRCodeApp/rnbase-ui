# Radio groups in the native popup tab order

The pinned helper queries the tab order of a container. A named group contributes its checked radio, or its first eligible radio when none is checked. An unrelated button keeps its place after the group. The Android fixture reads the shipped popup registry under a public PortalHost and independently observes each focused Activity View as Android handles Tab and Shift+Tab. [Original assertions](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/tabbable.test.ts#L328-L363) · [Fixture](App.jsx.template) · [Archive hashes, registry results, and focused View tags](observations.json)

| Arrangement                                                 | Registry on 2e0bdf06 | Repaired registry | Android Tab from Before |
| ----------------------------------------------------------- | -------------------- | ----------------- | ----------------------- |
| b checked                                                   | a, b, After          | b, After          | b, After                |
| Neither checked                                             | a, b, After          | a, After          | a, After                |
| Neither checked, keyed order changed to b then a            | b, a, After          | b, After          | b, After                |
| b checked in the first group, neither checked in the second | a, b, c, d, After    | b, c, After       | b, c, After             |
| b checked and individually disabled                         | a, After             | a, After          | b, After                |

Both runs used the same installed Android API 36 debug app with Hermes and Fabric. Shift+Tab retraced every forward route to the original Before View. The disabled control exposes a separate behavior of RadioGroup. Android retains the selected disabled radio as its keyboard stop, while the popup focus registry makes its enabled peer eligible.

The packed renderer also switches the checked value in place, changes the order without replacing the radio ref, and disables a focused button immediately before the group. Focus recovery chooses the checked radio. Returning all registered peers from the packed tab-order query breaks both pinned originals. Recording only the old tab stops during focus recovery breaks each of the four disabled-anchor arrangements. Keeping the old order of eligible peers lets a newly eligible tab stop receive focus. [Renderer cases](../../native-conformance/tabbable-registry.native.test.tsx)

## Reproduce

Stage the public React and Utils tarballs, copy the fixture to the staged app as `App.jsx`, and start Metro with Stim. Open the linked Android debug app with agent-device and select an arrangement. After the `RADIO_ORDER` record appears in the ReactNativeJS log, confirm Before has native keyboard focus. Send Tab until After takes focus, then send Shift+Tab the same number of times. The two-group scene requires three presses in each direction. The other four scenes require two. Tapping Before returns to the chooser. [Staging and emulator setup](../upstream-e2e/menu-router-android.md)

Use `adb shell input keyboard keyevent KEYCODE_TAB` for Tab and `adb shell input keyboard keycombination KEYCODE_SHIFT_LEFT KEYCODE_TAB` for Shift+Tab. At each step, match the focused View in `adb shell dumpsys activity -a <application-id>` to the Fabric tag the fixture logged. The recorded module hashes compare the Metro source map against the native modules in each tarball.
