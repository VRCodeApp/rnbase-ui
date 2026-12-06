# Explicit tab stops with disabled accessibility state

The upstream case at line 112 gives a generic div a tab index of zero and marks it aria-disabled. It checks the element's eligibility and its membership in the tab order. On the Android API 36 emulator, Tab and Shift+Tab reached the package's equivalent div through both the public host and useRender. The repaired popup registry includes both refs and the public Button in the same order Android visits them. [Pinned case](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/tabbable.test.ts#L112) · [Recorded registry, View tags and key sequence](observations.json)

At the parent commit, applying aria-disabled left only the trailing Button in the registry. Android still reached all three adapted controls. Setting accessibilityState.disabled produced the same result. A bare React Native View with an explicit tab stop joined the keyboard order when enabled. Android skipped that View when marked accessibility-disabled, even though Fabric reported it as focusable. A genuinely disabled public Button, an explicit negative tab index and a hidden parent each excluded the corresponding controls. Restoring the original props restored the original focus order and preserved the Fabric tags.

Reverting the packed focus module restored the parent's omissions. Removing only the stock View disability check added an unreachable View to the registry in the two accessibility-disabled scenes. Both fault archives used the same installed application, Utils package and input sequence. [Fault digests and observed orders](observations.json)

## Reproduce

Stage the public React and Utils archives with the fixture as App.jsx. Start Metro with Stim and open the linked debug application in an isolated agent-device session on the emulator. Match the fixture and module bytes in Metro's source map to the staged source and tarball members. [Fixture](App.jsx.template) · [Android setup](../upstream-e2e/menu-router-android.md)

In each of the seven scenes, record the TAB_DISABLED registry and Fabric tags. Send five Tab keys with `adb shell input keyboard keyevent KEYCODE_TAB`, then five reverse keys with `adb shell input keyboard keycombination KEYCODE_SHIFT_LEFT KEYCODE_TAB`. After each key, identify the focused native View with `adb shell dumpsys activity -a com.rnbaseui.hoveraudit` and compare its tag with the registry. Tap Next state between scenes.
