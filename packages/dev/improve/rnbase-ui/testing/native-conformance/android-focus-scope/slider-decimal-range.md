# Fractional Slider ranges on Android

The pinned Base UI revision is `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The `SliderRoot.test.tsx` blob is `1053d51b0ebdec737b87e7a50e0bc1cb0ed374ae`. [Line 2639](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/slider/root/SliderRoot.test.tsx#L2639) · [Line 3061](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/slider/root/SliderRoot.test.tsx#L3061)

Line 2639 checks that the step from 0.2 updates the value to 0.3 in all eight rows.

- `<Slider.Root /> › keyboard interactions › ltr, orientation: horizontal › key: ArrowRight › rounds fractional values to the configured step`
- `<Slider.Root /> › keyboard interactions › ltr, orientation: horizontal › key: ArrowUp › rounds fractional values to the configured step`
- `<Slider.Root /> › keyboard interactions › ltr, orientation: vertical › key: ArrowRight › rounds fractional values to the configured step`
- `<Slider.Root /> › keyboard interactions › ltr, orientation: vertical › key: ArrowUp › rounds fractional values to the configured step`
- `<Slider.Root /> › keyboard interactions › rtl, orientation: horizontal › key: ArrowLeft › rounds fractional values to the configured step`
- `<Slider.Root /> › keyboard interactions › rtl, orientation: horizontal › key: ArrowUp › rounds fractional values to the configured step`
- `<Slider.Root /> › keyboard interactions › rtl, orientation: vertical › key: ArrowLeft › rounds fractional values to the configured step`
- `<Slider.Root /> › keyboard interactions › rtl, orientation: vertical › key: ArrowUp › rounds fractional values to the configured step`

Line 3061 is **`<Slider.Root /> › keyboard interactions › keypresses should correct invalid values`**. It starts at the controlled off-step value 5.4698 and checks that ArrowRight corrects it to 6.

## Where precision was lost

`Slider.Thumb` and the native host resolve `min`, `max`, `now` and any value text into `accessibilityValue`. Fabric retains the JavaScript numbers. React Native 0.88.1's `BaseViewManager.setAccessibilityValue` stores that map on the Android View and includes any supplied value text in the content description. `ReactAccessibilityDelegate.onInitializeAccessibilityNodeInfo` reads the bounds and current value with `asInt()`. It emits `RANGE_TYPE_INT` only if the truncated bounds form a valid nonempty range. Thus `0.3` becomes `0` for a 0–1 range, and a 0.3–0.9 range can lose its range metadata entirely.

On API 29 and newer, the existing linked Android package can register the same stock thumb View for fractional range projection. It lets the stock React Native delegate initialize the node, then publishes a valid fractional tuple as `RANGE_TYPE_FLOAT`. Android stores these fields at float precision. The adapter reads the View's current map on each query, including caller overrides. Stock React Native continues to handle the node's role, names, hints, descriptions, state, accessibility actions and event fields. Integer tuples keep the stock integer range. An absent bridge prop, API 28 or earlier, a different native host class, or a caller-supplied native delegate keeps the existing Android behavior. The scope restores the original delegate when its registration or target is removed, provided it still owns the delegate.

## What the replay measures

Jest projects the public Slider's committed Fabric tree, props and stable tags. The API 35 Robolectric Activity mounts those props with the stock React Native 0.88.1 View manager and the linked package extracted from each archive. The Activity dispatches the hardware key phases through `ViewRootImpl` with both the linked Slider key fallback and React Native generic key events. The generic profile's fractional-step cases use the upstream sole-thumb layout. With an extra focusable View above the thumb, stock Android's ArrowUp can move input focus to that neighbor. The second Jest pass replays the captured events and verifies the public changes and mount updates. The Activity reads the stock View's `AccessibilityNodeInfo` and invokes increment and decrement through that same View's stock delegate. The stock React Native delegate returns no `AccessibilityNodeProvider` for these hosts.

The mounted observations below use `(type, min, max, current)` with floats shown to the configured precision. The baseline and independently repacked negative agreed on the stock ranges. The results for the pinned rows were the same with either key profile.

| Sample                                        | Stock React Native | Repaired Slider           | Android content description |
| --------------------------------------------- | ------------------ | ------------------------- | --------------------------- |
| Initial step value                            | `(INT, 0, 1, 0)`   | `(FLOAT, 0, 1, 0.2)`      | Empty                       |
| After fractional key step                     | `(INT, 0, 1, 0)`   | `(FLOAT, 0, 1, 0.3)`      | Empty                       |
| Initial off-step value                        | `(INT, 0, 10, 5)`  | `(FLOAT, 0, 10, 5.4698)`  | Empty                       |
| After correcting the value                    | `(INT, 0, 10, 6)`  | `(INT, 0, 10, 6)`         | Empty                       |
| Initial lower thumb                           | No range           | `(FLOAT, -0.2, 0.7, 0.3)` | `Start, 0.3 volts`          |
| Initial upper thumb                           | No range           | `(FLOAT, 0.3, 0.9, 0.7)`  | `End, 0.7 end range`        |
| Lower thumb after increment and bounds update | No range           | `(FLOAT, -0.1, 0.7, 0.4)` | `Start, 0.4 volts`          |
| Upper thumb after bounds update               | `(INT, 0, 1, 0)`   | `(FLOAT, 0.4, 1.1, 0.7)`  | `End, 0.7 end range`        |
| Disabled thumb                                | `(INT, 0, 1, 0)`   | `(FLOAT, 0, 1, 0.3)`      | `Fixed`                     |
| Integer control                               | `(INT, -2, 10, 3)` | `(INT, -2, 10, 3)`        | Empty                       |

The node's text field was null for these rows. For the lower thumb, the native increment and decrement actions each dispatched once on its tag and kept input focus on it. The caller's action labels, hint and selected state were preserved. Decrementing and pressing ArrowRight moved the lower thumb from 0.4 to 0.3 and back to 0.4. Tab and Shift+Tab continued to select the corresponding thumbs after the bounds changed.

The caller's explicit `accessibilityValue` produced `(FLOAT, 0, 1, 0.6)` and the description `Caller value`. A thumb with a caller-supplied button role remained an `android.widget.Button` with its stock integer range. An unrelated adjustable View retained its stock integer range as well. The cleanup tests restored the stock delegate after clearing or retargeting the registration and after detaching the registration or target View. They also preserved an app delegate installed before or after Slider registration.

The candidate passed all 135 Slider renderer cases after mounted fallback-profile dispatch, the 13 focused cases after mounted generic-profile dispatch, and nine Android bridge unit checks. The candidate with the older bridge capability passed its compatibility case and exposed the stock integer current value of 0 while Fabric kept 0.3. The original archive and the repacked negative each completed the mounted exchange and failed all 13 focused renderer checks in both profiles on the stock range. The negative archive's member contents differed from the candidate only in the Slider accessibility delegate.

A subsequent installed API 36 Fabric replay verified these nine key sequences against the running Android accessibility service, including refresh of its retained node after the value changed. [Installed Slider range observations](../../device/slider-range-android/README.md) Spoken output, TalkBack navigation and accessibility focus, and physical keyboard delivery remain unverified. Android accessibility events continue to carry the stock integer item count/index when React Native populates them. The test used no APK build or installation.

## Reproduction

Use the packed resolver and Gradle command in [Slider values after Android window dispatch](README.md#slider-values-after-android-window-dispatch). For the focused replay, pass the following Jest test-name filter in the capture and verifying passes.

```sh
--testNamePattern='rounds fractional values|keypresses should correct invalid values|Android Slider accessibility range'
```

Use a fresh exchange for each profile. For React Native generic keys, set `RNBASE_SLIDER_GENERIC_KEYS=1` in both Jest passes and add `-PsliderGenericKeys=true` to Gradle. Repack the negative with `python3 slider-decimal-range-control.py CANDIDATE.tgz NEGATIVE.tgz`. The mutation removes only the native range rewrite, leaving the same API, scope setup, key handling, bridge props and stock delegate. Keep the corresponding Utils archive. To exercise the older bridge capability against the candidate, set `RNBASE_SLIDER_STOCK_RANGE=1` in both Jest passes and filter for `preserves the stock behavior when the installed range bridge is unavailable`.

| Archive                      | SHA-256                                                            |
| ---------------------------- | ------------------------------------------------------------------ |
| Baseline React at `d8594fda` | `199e9b1f30de3782ef8d32e9d056ad3a45c59e013741cbc86e876d1d778c7865` |
| Candidate React              | `62e7e3fbad6e0a0c6597bbc3d5c55bc75c18521a74dce882e07aa56df74263f5` |
| Repacked negative React      | `71bf9676a77b4d3765ba6dba67c5dee60eed2f56f25f1aa8ef0a03861687e3d0` |
| Utils in every run           | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |
