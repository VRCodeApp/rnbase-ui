# Slider thumb Enter

`<Slider.Thumb /> › prop: onKeyDown › forwards key events that the slider does not handle` starts at 50, focuses the sole thumb, calls `fireEvent.keyDown(slider, { key: 'Enter' })` and expects one call to the public handler immediately. The pinned Base UI revision is `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`, and the test blob is `36c8180a2f71332f169dfb2c58e68742fc0f3f46`. [SliderThumb.test.tsx line 135](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/slider/thumb/SliderThumb.test.tsx#L135)

`<NumberField /> › does not swallow non-printing keys it does not handle` at line 3039 checks that PageUp, PageDown, Insert and F5 all leave the browser event uncanceled. Slider’s original checks callback delivery. The mounted Slider replay checks Android’s native default separately by observing the stock View click on release. NumberField’s packed renderer replay supplies its existing public callback and default-prevention checks. [NumberFieldRoot.test.tsx line 3039](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/number-field/root/NumberFieldRoot.test.tsx#L3039)

## Boundaries

Gradle compiles the native sources from the React archive. A Robolectric API 35 Activity mounts the committed Fabric hierarchy, the shipped `RnbaseHardwareKeyScope`, and stock React Native 0.88.1 Views under `ReactSurfaceView`. The window dispatches each hardware phase separately through `ViewRootImpl`. The fixture records the focused host and the actual event names, tags, and payloads at the React Android event dispatcher. The second Fabric run loads the native public exports from the same React and Utils archives and uses those captured events for the Enter assertions.

The registered fallback emits the key phases on the focused thumb, preserving Android’s own press and release processing. Both modes forward a repeated Enter down. The linked fallback preserves its repeat flag and skips a canceled release. React Native 0.88.1’s generic dispatcher supplies its own payload, which omits repeat metadata and includes the canceled keyup. Android suppresses the canceled release click in both modes. The separate ArrowRight case still allows the public callback to prevent the value adjustment.

Installed Fabric event transport and physical keyboard delivery remain unverified. The replay used no APK build or installation.

## Packed results

| React archive          | SHA-256                                                            |
| ---------------------- | ------------------------------------------------------------------ |
| Baseline at `1bb52d4d` | `3206e2fb4d6f7d1e7f46cb5effe3ce991128d7ec312e7d8ec7bd385f50ea95f9` |
| Fix                    | `6e5d6eb6019a9f84d58c718bfcf52223c968c83e2077ff8c7e9232588a592c5a` |
| `consume`              | `030f2e931e30f7a3fbbfee74f9216d3eaf491f97d8aaece022161fc2778788ef` |
| `no-repeat`            | `709294aef90e080cb74539d427b8f2206aa4e8d1c1f71377d6fef6eebb231a11` |
| `no-public-handler`    | `708d995095ba788bd1810787e069c6d861b0941f4ee11fea6dbf1af8b48a35ba` |
| `pre-control-bridge`   | `a507bd96342bc01903bc8f81c2df0a12fb8cb4f96b12f7d75ecef07b74a93ad5` |
| `pre-thumb-bridge`     | `801cf0e8f6e74075c17e8de5a4704860d744cb608dee3e96b2976f8e4c1e5590` |

The Utils archive was `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` in every run.

| Enter on the focused thumb         | Key down                            | Repeated key down                  | Release                              |
| ---------------------------------- | ----------------------------------- | ---------------------------------- | ------------------------------------ |
| Baseline, generic capture disabled | No event                            | No event                           | Stock click                          |
| Fix, generic capture disabled      | One linked keydown, `repeat: false` | One linked keydown, `repeat: true` | One linked keyup and one stock click |
| Fix, generic capture enabled       | One RN keydown                      | One RN keydown                     | One RN keyup and one stock click     |

The baseline failed three of six focused cases with generic capture disabled and passed all six with generic capture enabled. The fix passed all 131 default-mode Slider window cases and all six focused generic-mode cases. Those six cover Enter, hold, canceled release, the outside View, ArrowRight adjustment and the public cancellation of ArrowRight. The packed NumberField keyboard suite passed all 32 cases.

The `consume` archive still delivers the public keydown. It loses the stock click, failing the original case's release control and the held-key case. The `no-repeat` archive drops the repeated down, failing only the held-key case. The `no-public-handler` archive removes the consumer handler from the thumb’s forwarded props while Android still emits the key phases. Five cases fail, including the original callback assertion, and the outside View case passes.

The older bridge with the thumb registration and before the control manager passed the six default-mode cases. The bridge predating thumb registration passed all four compatibility checks in each keyboard mode. With generic capture disabled it emitted no Enter key events and still emitted the stock release click. With generic capture enabled it forwarded each ordinary key phase through React Native.

## Stock Tab focus

With React Native's imperative focus feature disabled, Android Tab moved focus from the preceding View to the sole thumb at value 50. Enter down called the public handler once. Release left the callback count at one and the value at 50. This passed with generic key dispatch both off and on. Removing the public handler from the packed thumb made both Tab cases fail on the callback count.

The original direct focus step passed with imperative focus enabled. With it disabled, the stock View focus command left focus on the preceding View in both key modes, before the Enter assertion. Line 135 retains partial coverage for that setup. The React archive for this comparison at `df5e6a6b` was `e5ac248ae5b2ac4da8aed52e3f39531f9fd3db367a57a108f47925bd6ac89db9` and the Utils digest matches the table above.

For the stock Tab replay, use the Jest filter `forwards Enter once after Tab focuses the thumb` in both passes and add `-PsliderImperativeFocus=false` to Gradle. Repeat with generic capture enabled. To measure the direct focus setup under the same flags, select `forwards key events that the slider does not handle`.

## Reproduction

Use the packed resolver and Gradle arguments from the [Slider window exchange](README.md#slider-values-after-android-window-dispatch). For the focused six-case run, add the following Jest filter in both passes.

```sh
--testNamePattern='forwards key events that the slider|repeated Enter on the thumb|canceled Enter release|Enter on a separately focused View|forwards handled ArrowRight|allows preventing the internal key handling'
```

Use a fresh exchange with `RNBASE_SLIDER_GENERIC_KEYS=1` in both Jest commands and `-PsliderGenericKeys=true` in Gradle for generic capture. The full keyboard suite uses the default flags. Run `slider-enter-control.py CONTROL INPUT.tgz OUTPUT.tgz` to create a control from the candidate React archive, retaining the same Utils archive. For `no-public-handler`, copy the candidate's focused `*-tree.json` plans into a fresh exchange, then use the mutated package for Gradle and the verifying Jest run.

Set `RNBASE_SLIDER_KEY_MANAGER=stock` for `pre-control-bridge` and `RNBASE_SLIDER_KEY_MANAGER=legacy` for `pre-thumb-bridge`. The latter runs only the four Enter scenarios and the JVM compatibility test `SliderHardwareKeyTest.comparesTheSameStockThumbAndArrowWithTheInstalledManager` alongside `SliderKeyReplayTest`. Both controls recreate the older manager capabilities on the candidate archive.

## Public thumb ref and invalid-submit focus

The stock View command in the earlier direct-focus control left the thumb unfocused with imperative View focus disabled. The current public Slider registers its adjustable host with the Android keyboard manager. A caller’s `inputRef.focus()`, the forwarded ref, and invalid Form submission now request focus through that registration. The mounted Window checks read the native focus owner and compare its identity to the original adjustable View before the request.

| Upstream declaration | Stock Android API 35 result                                                                                                                                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SliderThumb 135      | Calling the public ref’s focus method focused the sole thumb at 50. Enter down called its handler once, release kept the count at one, and the value stayed at 50.                                                                   |
| SliderThumb 596      | Clicking the external Button called `inputRef.focus()`. The original adjustable View received the native focus event and kept focus after release. A range control independently targeted the second thumb and left the first at 20. |
| SliderRoot 3579      | Submitting the invalid Field displayed its error, blocked both submission callbacks and focused the registered thumb. A valid submission returned the value 50 and left the thumb unfocused.                                         |

The same six Slider scenarios and eight RadioGroup, NumberField and Form neighbors passed in each of the stock and opt-in profiles. The disabled thumb stayed unfocused in both. Removing only the ref installation from the packed hardware scope restored all four stock failures. With the opt-in flags, a direct call before any mouse gesture still worked, while the three requests after a click failed. The ordinary packed run passed 482 tests across 27 suites. The NavigationMenu overlap run passed 28 default-profile cases, and each strict fixture compiler checked 451 files.

The parent React archive at `a0d1c7ea` has SHA-256 `c388db0021e4976af38fed052013ee91937295ebe714f370bec887c7e9a968f9`. The repaired React archive has SHA-256 `db98b27dea52f0b847a030cf1ee64b1f80c011b85c2bc6a9c7735809d8f30e9c`. Both load Utils `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. This evidence covers mounted Android Window input and public Fabric refs. Installed Android input delivery and iOS first-responder behavior require separate measurements.

Use the invalid-submit exchange with `RNBASE_INVALID_SUBMIT_FILTER='^slider-'`. Run the default profile, then repeat with `RNBASE_INVALID_SUBMIT_GENERIC_KEYS=1` and `-PinvalidSubmitGenericKeys=true`. The original, repaired and single-member rollback traces are under `~/Library/Caches/rnbase-ui/slider-scripted-a0d1c7ea`. [Exchange commands](invalid-submit.md#reproduce)
