# NumberField wheel reason and child click

The public native packages were built from `7967321b` against Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The package receipts record the exact source titles, pins and SHA-256s. Both requested native assertions passed on this source. [Measured events and archive checksums](number-field-wheel-child-click-observations.json)

## NumberFieldRoot line 307

The pinned test opts in to wheel scrubbing at value `4`, focuses the input, and sends `deltaY: -100`. It expects one change with reason `wheel`. The existing Android fixture dispatches this notch through a mounted stock React Native 0.88.1 `ReactEditText` and its native scroll ancestor. The emitted event keeps the focus and selection, consumes the motion before the parent scrolls, and carries `deltaY: -100`, `direction: 1` and `defaultPrevented: true`. The packed public test starts at `4`, consumes that exact captured event through the public input registration, and checks one `wheel` change to `5` and one `wheel` commit to `5`. [Pinned declaration](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/number-field/root/NumberFieldRoot.test.tsx#L307) · [Existing wheel proof](../android-number-field-wheel/README.md#jvm-and-packed-replay) · [Packed test](../number-field-wheel.native.test.tsx)

All five Android wheel tests passed again. Both newly captured JSON files matched their committed payloads. One fault archive changed only the JS wheel change reason to `keyboard`. Line 307 failed on the reason, while the disabled editor and ordinary directional notch controls passed. [Wheel payloads](../android-number-field-wheel/wheel-events.json) · [Parent routing](../android-number-field-wheel/wheel-parent-events.json)

## NumberFieldScrubArea line 667

The pinned test renders `Amount` inside the scrub area with a click handler on each, omits `NumberField.Input`, and expects both handlers once after one click on `Amount`. The mounted Android equivalent uses a plain stock View with text as the label and dispatches a primary mouse down and up at the same coordinates. The stock touch and pointer streams both target `Amount`. On release, the public scrub area calls its own handler from the pointer-up, and the stock `topClick` calls the child handler. Each fires once and both report the original child target. The ordinary contact produces zero value changes and one unchanged `scrub` commit of `0`. [Pinned declaration](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/number-field/scrub-area/NumberFieldScrubArea.test.tsx#L667) · [Mounted replay](../number-field-scrub-window.native.test.tsx)

| Mounted control                                                                     | Result                                                                                                                                                                                                |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A 20-point drag starting on `Amount` and ending in the scrub area outside the label | The touch remains targeted at the child. Pointer-up and the stock common-ancestor click target the scrub area. Both public click counts stay at zero, with one `scrub` change and one commit at `20`. |
| A touch on a nested native Pressable                                                | The stock responder stream calls the child press handler once. The scrub area's click count, value changes and commits stay at zero.                                                                  |
| Ordinary parent contact, drag, and cancel followed by a late release                | The three existing mounted scenarios pass. The cancel and late release leave zero clicks and commits, and a fresh scrub area takes the next gesture.                                                  |

The child-click fault archive restricts the scrub area's release callback to events whose `target` equals `currentTarget`. The ordinary mouse contact still delivers the child's click once, and the same gesture loses the scrub area's callback. The direct parent click and the other mounted controls retain their expected counts. Each fault changes one member in the matching React archive and uses the same Utils archive. [Earlier scrub controls](number-field-scrub-window.md)

## Reproduce

Use the existing [wheel replay](../android-number-field-wheel/README.md#jvm-and-packed-replay) and [scrub exchange](number-field-scrub-window.md#reproduce) with the staged package pair. Target `NumberFieldWheelTest` for the wheel receipts and `ReactTouchStreamTest` for the mounted click stream. The packed `number-field-(scrub|wheel)` neighbor run passed 55 tests in four suites. All six mounted scrub scenarios passed with the unmodified archive.

The exchange measures the stock API 35 Activity, input hit testing and dispatched RN events with a projected Fabric tree. Browser wheel dispatch, DOM click bubbling and Pointer Lock click synthesis, and installed native input and capture delivery remain outside this verification.
