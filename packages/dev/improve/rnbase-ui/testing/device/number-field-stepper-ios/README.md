# NumberField editing and touch steps on iPhone

On the retained iPhone 17e simulator running iOS 27.2, an edit in the stock NumberField threw while deriving allowed characters. Hermes provided `Intl.NumberFormat.format` and omitted `formatToParts`. The source map located the exception in the packed NumberField parser. After the repair the same editor accepted an incomplete minus sign, then accepted the digits in `23`. The automation cleared the previous value before entering the minus sign, producing one public change to `null`. Entering the sign produced no further value change. [Observations and package identities](stepper.json)

A tap advanced once. Holding Increment and Decrement advanced repeatedly in opposite directions. Each touch produced a single commit of its last accepted value. A vetoed touch produced one attempted change, and the next tap committed normally. The Android mouse-release contract has a separate replay. [Mounted mouse tests](../../native-conformance/number-field-pointer-hold.native.test.tsx)

## Replay

Stage each pair of extracted-package archives with the existing iOS staging script. Pass the standalone consumer's node_modules, the directory containing the two tarballs, a fresh app directory, and App.jsx.template. Start Stim from the staged app with a workspace-specific Metro cache. Open the retained Fabric app on that Metro using agent-device. [Staging script](../select-ios-page-scroll/stage.py)

On baseline `83f85129`, press **Set to ten and veto the next step**, then fill the editor with a minus sign. On the repair, tap Increase, hold Increase and Decrease for roughly one second each, reset to ten, fill the minus sign, hold Increase once, tap Increase and fill the editor with 23. The fixture logs the raw touch, editor and public value callbacks. Match the mounted fixture and source-map content against the archives. The two captures used the same installed product and restored the original preferences and shutdown state. Run `python3 verify.py` from this directory to check the saved observations. [Package identity verifier](../select-ios-page-scroll/verify-identity.py)

The packed renderer also exercises editing with the method absent across nine localized formats, including percentages, currency, plural units, Han numerals and Persian scientific notation. The upstream formatter round-trip replay covered 40 locales against the packed parser with the method disabled during parsing. The simulator stepper recording uses the default locale. [Localized input tests](../../native-conformance/number-field-input.native.test.tsx)
