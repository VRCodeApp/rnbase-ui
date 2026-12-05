# OTP auto-submit focuses the first invalid Form control

OTPFieldRoot line 1579, “keeps focus on the first invalid field when auto-submit is blocked,” completes six slots through the first input. The browser original checks that the invalid Email input gains focus and has `aria-invalid="true"`. The retained iPhone fixture uses the corresponding public Form, Field and OTPField components on React Native 0.88.1 Fabric. Agent-device taps the first slot, then a UIKit observer calls that stock first responder's public `insertText:` once with `123456`. The fixture makes no focus requests. [Pinned original](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/otp-field/root/OTPFieldRoot.test.tsx#L1579-L1602) · [UIKit observations](observations.json)

The same six `RCTUITextField` identities displayed `123456`. Completion fired once and Email validation returned `Required`. Neither Form submit callback fired. Email was the UIKit first responder at both 544 ms and 1,456 ms after the edit. The Email control's measured background reflected its public `valid === false` state, the original native editor's accessibility hint became `Required`, and the accessibility snapshot contained the separate Field.Error. The stock editor retained the label `Email`. Literal browser `aria-invalid` and assistive speech remain outside the iOS evidence.

| Fresh trial                           | UIKit first responder after the edit | Completion and Form callbacks                                                                                    |
| ------------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Invalid Email, complete OTP           | Email, retained at both checkpoints  | One completion, one validation, no submission                                                                    |
| Valid Email, complete OTP             | Slot six                             | One completion and one Form submission of the named Email and OTP values                                         |
| Incomplete OTP with auto-submit       | Slot six, the next empty editor      | Five digits, no completion, validation or submission                                                             |
| Complete OTP with default auto-submit | Slot six                             | One completion, no validation or submission                                                                      |
| Canceled value change                 | Slot one                             | The attempted edit reached slot one and the six editors remained empty. No completion, validation or submission. |

The controls cover the neighboring no-auto-submit, valid-submit and incomplete-input behavior at lines 1393, 1478 and 1604. The canceled input demonstrates the value-change veto on the same delivery route. Line 490 uses literal browser paste.

The fault archive removes only the focus request in `form/useNativeFormSubmit.native.js`. The six digits, invalid styling, native `Required` hint, discoverable Field.Error and rejected submission all remain. Slot six retains first responder at 544 ms and 2,032 ms after the edit. The corresponding focused renderer test fails only its Email focus-call assertion while three neighboring tests pass. The matched archive passed all 117 focused renderer tests across six suites and strict native TypeScript checking.

| Archive           | SHA-256                                                            |
| ----------------- | ------------------------------------------------------------------ |
| Matched React     | `96be71445e51cc85b2c1fb96b8f81e51f7bf827af05d29e7f4b2602eda63f974` |
| Focus-fault React | `5d87f997ad6f3ec99a3e7324f84e1d48d1b966ee5c614a00c3fda03cd4ebfa3f` |
| Both Utils        | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

Both active Metro source maps matched the staged fixture and 94 React and 28 Utils native modules against the respective archive pair. The iPhone 17e simulator ran iOS 27.2 and the observer loaded only into its retained development process. The executable, debug library, information property list and app preferences matched their original hashes. The pasteboard and eight system preference domains matched, both Metro ports were released, and the simulator returned to `Shutdown`.

## Reproduce

Use private source `10a69c25198ec3959aa714d99d1645c572d836f9`, the pinned Base UI revision and the currently allocated retained simulator. Use Python 3.12 or later for archive staging. Set `evidence` to this directory, `testing` to the testing root, `seed_modules` to the retained fixture's existing dependencies and `run` to an empty capture root.

```sh
mkdir -p "$run/archives" "$run/final"
vp run build:rn
pnpm -C npm/@rnbase-ui/utils pack --ignore-scripts --pack-destination "$run/archives"
pnpm -C npm/@rnbase-ui/react pack --ignore-scripts --pack-destination "$run/archives"
ln -s "$run/archives" "$run/final/archives"
python3 "$evidence/fault.py" "$run/archives" "$run/fault/archives"
sdk=$(xcrun --sdk iphonesimulator --show-sdk-path)
xcrun --sdk iphonesimulator clang -arch arm64 -mios-simulator-version-min=15.0 \
  -isysroot "$sdk" -fobjc-arc -fblocks -dynamiclib -framework UIKit \
  -framework Foundation -framework CoreGraphics "$evidence/probe.m" -o "$run/final/otp-form-probe.dylib"
cp "$run/final/otp-form-probe.dylib" "$run/fault/otp-form-probe.dylib"
for lane in "$run/final" "$run/fault"; do
  python3 "$testing/device/select-ios-page-scroll/stage.py" \
    "$seed_modules" "$lane/archives" "$lane/app" "$evidence/App.jsx.template"
done
(cd "$run/final/app" && STIM_METRO_PORT="$matched_port" STIM_METRO_CACHE="$run/final/metro-cache" \
  stim start --wait 40 --json) > "$run/final/metro.json"
python3 "$evidence/capture.py" "$run/final" --udid "$udid"
(cd "$run/fault/app" && STIM_METRO_PORT="$fault_port" STIM_METRO_CACHE="$run/fault/metro-cache" \
  stim start --wait 40 --json) > "$run/fault/metro.json"
RNBASE_OTP_FORM_FAULT=1 python3 "$evidence/capture.py" "$run/fault" --udid "$udid"

python3 "$evidence/verify.py" --record "$run"
python3 "$evidence/verify.py" --raw-run "$run"
```

The verifier runs offline without arguments against the checked-in receipt. [Fixture](App.jsx.template) · [Capture](capture.py) · [Probe](probe.m) · [Verifier](verify.py)
