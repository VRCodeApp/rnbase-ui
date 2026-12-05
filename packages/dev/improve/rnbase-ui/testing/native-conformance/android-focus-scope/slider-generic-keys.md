# Slider adjustment with Android generic keys

React Native 0.88.1 publishes generic key events from `ReactRootView` before dispatching to its focused child. The API 35 replay at `63995472` found 13 Slider rows where Android's DPAD focus search moved to a neighbor. The original thumb received the initial keydown and the neighbor received keyup. In 45 other rows, stock React Native reported Home, End, PageUp or PageDown as `Unidentified`. Those phases reached the focused View's React event path without driving the corresponding Slider adjustment.

The baseline renderer replayed the captured vertical arrow phases starting at value 20. ArrowDown changed and committed 19 once and moved focus to After. ArrowUp changed and committed 21 once and moved focus to Before. In both cases the thumb received one public keydown and the neighbor received one public keyup. The repaired replay kept both phases on the original thumb and produced the same value changes.

Two more failures came from the replay's expectation that unregistered controls receive no events. With generic keys enabled, the valueless thumb receives one public ArrowRight keydown and neither changes nor commits a value. An ordinary View outside the Slider receives one stock PageUp keydown with `key` and `code` set to `Unidentified`. The Slider stays unchanged. The fallback profile still emits no native phases for those unregistered hosts.

## Linked adjustment

The package uses the existing window capture for a focused, registered stock Slider thumb. With generic keys enabled, the capture publishes the same identified adjustment phases as the linked fallback. It consumes the handled press before React Native emits another copy or Android runs directional focus search. The public callback still has precedence over internal adjustment, so preventDefault vetoes the value change. Alt, Control and Meta combinations keep their stock delivery and leave the Slider value unchanged. Shift continues to select the large step.

Tab and Enter keep stock generic delivery, including Tab keyup on the newly focused View and the Enter click on release. React Native 0.88.1 can publish Enter repeats without a repeat field and publish a canceled Enter keyup. The stock View still suppresses the canceled click. A linked adjustment changes the value once per physical press, and a canceled adjustment release produces no linked keyup. An orphan repeat or canceled down on the registered thumb cannot fall through as a regular generic adjustment.

When a controlled range loses an entry, the thumb keeps its stock View and traversal-only registration while it has no value. Removing the entry clears its float accessibility range and skips it during Tab. Restoring the entry restores the range and the same native tag's adjustment ownership. The mounted replay verifies that the restored thumb receives PageDown and proposes the corresponding controlled value once.

## Compatibility

The window capture uses the Activity window containing the thumb's React root. The mounted fixtures use stock React Native View managers under a ReactSurfaceView. The generic child listener defers to stock dispatch when the capture is unavailable. The pre-thumb bridge control has no native Slider registration. With generic keys enabled it delivers ArrowRight and adjusts the value from 50 to 51, while PageUp reaches the consumer as `Unidentified` and leaves the value at 50. Generic capture disabled supplies neither phase on that older bridge. The linked default route and accessibility property handling remain covered by the same archives.

All 143 original cases and both new controls passed against the same public archive pair with each flag profile. The compatibility replay passed six cases per profile with the pre-thumb bridge and two per profile with the current traversal bridge and the older range capability.

Run both `slider-keyboard.native.test.tsx` and `slider-focus-window.native.test.tsx` through the packed window exchange. Run the complete exchange once with the default flags and once with `RNBASE_SLIDER_GENERIC_KEYS=1` and `-PsliderGenericKeys=true`. For the older bridge, use the pre-thumb archive control and select the Enter and handled ArrowRight and PageUp cases. This verifies the packed public renderer and stock API 35 window behavior. Installed Fabric transport and physical key delivery remain unverified. [Window exchange](README.md#slider-values-after-android-window-dispatch) · [Pre-thumb archive control](slider-enter.md)
