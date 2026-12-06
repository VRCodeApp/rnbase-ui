# Clipboard provenance in the stock Android OTP editor

The pinned Base UI revision is `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. This replay uses the packed public OTP slots mounted into an Android API 35 Activity with the stock React Native 0.88.1 ReactEditText. A test-owned ClipboardManager supplies the text. The Activity invokes the editor's `android.R.id.paste` edit-menu action, and the packed ReactFabric renderer receives the emitted events. [Android fixture](src/test/java/com/rnbaseui/keyboard/OtpEditorWindowTest.java) · [Packed replay](../otp-editor-window.native.test.tsx) · [Exact inventory](../selection-controls.cjs)

## Pinned originals

| Original                                                                                                               | Observed packed behavior                                                                                                                                   |
| ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `OTPFieldRoot.test.tsx:231` composes built-in validation and custom normalization for pasted values                    | `ab-12 cd!` becomes `AB12CD`.                                                                                                                              |
| `OTPFieldRoot.test.tsx:391` fires `input-paste` when pasted text is normalized before the OTP value updates            | `12a34` produces one invalid callback before the value changes to `1234`. Both callbacks carry `input-paste`.                                              |
| `OTPFieldRoot.test.tsx:405` fires `input-paste` when custom normalization removes characters after built-in validation | `1209` produces one invalid callback before the custom normalizer commits `120`. Both callbacks carry `input-paste`.                                       |
| `OTPFieldRoot.test.tsx:440` fires `input-paste` when pasting completes the OTP                                         | `123456` completes once with `input-paste`, fills all slots, and selects the last digit.                                                                   |
| `OTPFieldRoot.test.tsx:453` fires `input-paste` when a complete paste replaces a complete OTP                          | Three distinct clipboard actions complete `123456`, `654321`, and `654321` with `input-paste`. The identical third paste emits no additional value change. |
| `OTPFieldRoot.test.tsx:472` fires `input-paste` when pasting into a middle slot completes the OTP                      | Pasting `3456` in slot three completes `123456` once with `input-paste`.                                                                                   |
| `OTPFieldRoot.test.tsx:490` does not fire when a completion-making paste is canceled                                   | Canceling the request leaves the slots empty and emits no completion.                                                                                      |
| `OTPFieldRoot.test.tsx:829` fills consecutive slots when pasting a code                                                | `123456` fills consecutive slots and sends one `onValueChange` with `input-paste`.                                                                         |
| `OTPFieldInput.test.tsx:794` keeps focus in place when paste is canceled                                               | Canceling `1234` leaves the first editor focused and the code empty.                                                                                       |
| `OTPFieldInput.test.tsx:815` replaces values from the middle when pasting into a later slot                            | Pasting `99` with the caret after slot three's existing digit yields `129956` and selects slot five.                                                       |

## Transport and compatibility

Stock ReactEditText converts the Paste context-menu identifier to Paste as plain text. Android TextView sends the content with `ContentInfo.SOURCE_CLIPBOARD` through `performReceiveContent` before the default editor mutation. A test-only listener observed that source and returned the payload unchanged on pristine `28b7254e`. Stock RN then emitted a normal `topChange` carrying text, target, event count, and selection. An IME `commitText`, accessibility `ACTION_SET_TEXT`, and native `setText` emitted the same change shape with the same string while the clipboard held that string. Hardware typing emitted the ordinary change for one digit. A controlled public value update sent no public change callback. A direct framework content insertion marked `SOURCE_APP` remained an ordinary change.

The linked Android scope opts in only editable OTP hosts on API 31 or newer. Its receiver uses the framework source and plain-text payload and emits a discrete, editor-tagged event. The existing OTP commit path owns normalization, cancellation, completion and focus. That path accepts a single clipboard item before the stock editable changes, so the operation yields one paste event in place of the raw TextInput change. A canceled paste leaves its prior selection intact, including a caret after a filled digit. The adapter leaves an application-registered content listener in control and requires an attached scope with an active React instance. Cold, older linked, read-only, marked and unsupported content paths retain their existing Android handling.

The mounted window's `dispatchKeyShortcutEvent` routed Ctrl+V into the same stock clipboard action. A separate full input-pipeline probe down and up delivered an ordinary `v` in the Robolectric keymap and never reached the shortcut callback. Physical keyboard routing, installed Fabric scheduling, OEM clipboard implementations, pre-31 and iOS attribution, and DOM event behavior were outside this replay. A separate iPhone Fabric run now covers UIKit Paste for these ten originals. [iPhone clipboard receipts](../../device/otp-clipboard-ios/README.md)

## Archive and controls

All recordings resolve native public package exports. The Gradle fixture compiles the Java bridge from the React archive. [Compact receipts](otp-clipboard.ndjson) · [Replay instructions](otp-editor-window.md#replay)

The repaired archive passed 52 mounted OTP cases in each key profile, including the adjacent OTP composition cases. It passed 20 old-capability and cold-path controls, six mounted Menu Filter composition cases, and 94 neighboring packed OTP tests. The pristine archive passed 17 baseline checks with the historical `input-change` expectations. In its complete replacement sequence only the first paste invoked completion.

The reason mutation kept the native clipboard event and failed all eight root paste assertions while the four typing, application content and composition controls passed. The source mutation mislabeled application content and failed that control alone. The real clipboard, IME, accessibility and marked-deletion controls continued to pass.

| React archive                                         | SHA-256                                                            |
| ----------------------------------------------------- | ------------------------------------------------------------------ |
| Pristine `28b7254e`                                   | `28ef0096aa83616608d0d73085258b6cce3440f4850ad6eb6f829c5d2dbf38e6` |
| Repaired                                              | `191b5c0d82031788231b623ffeeda31d0fbef17690be443fc5f6fc202d9fb33b` |
| Repaired with only the public reason reverted         | `4997a673edb859711a1621936c7a72661c1cf3458d829ff9833f13a8447d8a58` |
| Repaired with only `SOURCE_APP` accepted as clipboard | `957b3d14f72fc0b5b4e4ff5db05df267892e8f33f20e03d22a34bd3c9ebefb5b` |

All archives use Utils SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. Set `RNBASE_OTP_EDITOR_FILTER='^paste-'` for the clipboard scenarios and run both key profiles. Set `RNBASE_OTP_PASTE_FALLBACK=1` to omit the app-side capability and verify the existing stock behavior. Per-action native focus, span, event and callback summaries and resolver logs are under `~/Library/Caches/rnbase-ui/otp-paste-28b7254e`.
