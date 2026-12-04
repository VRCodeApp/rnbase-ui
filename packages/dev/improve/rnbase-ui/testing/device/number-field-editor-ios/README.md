# NumberField editor on iPhone

The public packed `NumberField.Input` ran on the retained iPhone 17e with iOS 27.2 (24B8117), React Native 0.88.1 Fabric, React 19.3.1 and Hermes. Its two single-line editors were stock `RCTUITextField` instances. The probe read the first responder, text, selected range and marked range from UIKit. A separate stock TextInput exercised the same delivery paths outside NumberField. [Fixture](App.jsx.template) · [Probe](state.lldb) · [Exact source mapping](cases.json)

Simulator HID delivered ASCII characters, selection shortcuts and movement keys. `UITextInput.insertText:` supplied the Unicode strings, while `setMarkedText:selectedRange:` and `unmarkText` exercised the stock composition state. The capture records the editor immediately after each UIKit call and again after React Native handled it. In the callback trace, matching IDs come from object identity in a WeakMap shared by the input handlers and the public change and commit handlers. [Replay driver](capture.py)

## Pinned cases

The source is Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The packed renderer passed all 13 parameter rows across the ten declarations. The retained replay checks the native effect of those inputs. The browser tests separately assert the return value of cancelable DOM key events, the React DOM NaN attribute diagnostic and browser-established focus selection. [Pinned source](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/number-field/input/NumberFieldInput.test.tsx#L408)

| Line and case                              | Native observation                                                                                                                                                                                            |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 408 · Unicode input in percent format      | UIKit accepted `−`, its replacement with `＋`, and `１‰`. The digit reported 0.01 and permille reported 0.001. Blur committed 0.001. Simulator HID separately entered `1%`.                                   |
| 429 · Scale symbols in decimal format      | HID percent and direct UIKit permille edits each reached the TextInput. It restored `12` and the caret at 1, with zero numeric callbacks. A HID `9` then produced `192`.                                      |
| 448 · Accounting with negatives            | HID `(5)` displayed as typed and committed −5. Blur displayed `($5.00)`.                                                                                                                                      |
| 448 · Accounting with out-of-range entry   | Minimum zero with out-of-range editing accepted the same sequence and committed −5.                                                                                                                           |
| 448 · Accounting without negatives         | Both parentheses were rejected. The digit remained and committed as 5, displayed as `$5.00`.                                                                                                                  |
| 448 · Standard currency sign               | Both parentheses were rejected even though the numeric range accepted negatives. The digit remained and committed as 5.                                                                                       |
| 533 · German decimal and grouping          | HID entered `1,`. The second comma was rejected with the caret still at 2. Both grouping periods were accepted before the comma. Entering a fraction produced `1..,2` and committed 1.2.                      |
| 564 · Polish plain-space grouping          | HID entered `1 234`, with its plain space visible while editing. Blur committed 1234 and displayed `1234`.                                                                                                    |
| 1829 · Controlled NaN                      | UIKit displayed `NaN` before and after a focus and blur cycle. The NumberField emitted neither a change nor a commit.                                                                                         |
| 2053 · Second minus with a collapsed caret | The trailing minus left `-5` and the caret at 2. With the caret at 1, the repaired pack reverted UIKit’s smart dash and preserved `-5` without a value callback. HID `8` then gave `-85` with the caret at 2. |
| 2059 · Existing minus selected             | A HID minus replaced the selected sign at offsets 0–1. The text stayed `-5` and the selection collapsed to offset 1.                                                                                          |
| 2065 · Entire value selected               | HID minus replaced `-5` with `-` at caret 1. HID `7` then produced `-7`.                                                                                                                                      |
| 2073 · Stock focus selection               | Typing in the separate editor kept NumberField at `100`. A public ref focus request with `selectTextOnFocus` selected 0–3 in UIKit. HID `7` replaced the full selection and blur committed 7.                 |

The renderer checks the native key cancellation flag. Together with the iPhone keyboard and caret observations, this covers six original declarations and nine parameter cases for parentheses, German separators, Polish space grouping and single-sign edits. The Unicode key delivery, NaN diagnostic and focus-selection differences above keep the other four declarations partial.

## UIKit smart dashes

From `-5` with the caret immediately after the hyphen, the pinned build at `59bd814b` received a HID minus. UIKit replaced the adjacent hyphens with an em dash while retaining the caret at 1. Fabric delivered `—5`, and NumberField reported −5 from that payload. The repair pairs the rewrite with the rejected key using the same Fabric target, the next edit count, and the unchanged collapsed selection. The repaired editor kept the original `-5` at caret 1 without a numeric callback. Typing `8` there then produced `-85` and reported the clamped value −10. A direct UIKit insertion of `—5` over a selection still reported −5. The plain-string rejection path works with legacy payloads. [Baseline capture](baseline.json) · [Repaired capture](repaired.json)

The React pack changed only the two native NumberField input modules, their generated sources, and one internal declaration. The Utils archive and the public NumberField declarations stayed byte-for-byte identical. Both strict consumer probes resolved the native public export from the staged tarballs. The matching renderer test failed on baseline with `—5` and passed on repair. Its four controls preserved later, differently targeted, and sparse edit payloads. All 213 packed NumberField renderer tests passed on the repair.

## Marked text

UIKit preserved the marked ranges for `１` and `１２`. NumberField reported 1 and 12 while those digits were still marked. Unmark cleared the range and delivered another change with 12. Marking an invalid `a` after `１２` produced no numeric callback, and the controlled editor restored `１２` and lost the mark. The next HID Backspace removed the previously unmarked `２` and reported 1. The retained stock Fabric change payload has text, selection, target and edit count. It carries no marked-state bit that would let NumberField distinguish the invalid draft from an ordinary invalid insertion. These trials used UIKit text-input methods and simulator HID Backspace.

The separate stock TextInput retained the invalid mark until HID Backspace deleted it. Its hardware and direct UIKit edits left the NumberField text and callbacks untouched.

## Verification and restoration

The baseline recorded the early locale and format cases and the smart-dash failure before a debugger timeout. The repaired replay resumed at the sign cases and recorded both sign replacements, focus selection, and the marked-text and transport controls. Direct UIKit replacement with `25%` in a decimal field reported and committed 0.25. A plain hardware space was rejected in the English decimal control, while the remaining hardware digits committed 1234.

Metro resolved the public native entry and matched 71 React modules and 25 Utils modules to each staged archive. The installed executable, debug library, bundle metadata, and original app preferences matched their pre-run hashes. The simulator returned to Shutdown, with its agent-device claim and the isolated Metro listener released. [Baseline receipt](baseline.json) · [Repaired receipt](repaired.json)

## Replay

Build and pack React and Utils at the revision under test. Stage the two archives against the same standalone consumer dependency tree and run the capture with the retained app shut down. The IDB client interpreter must have `fb-idb` installed.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/device/number-field-editor-ios"
vp run build:rn
mkdir -p "$run/archives"
pnpm -C npm/@rnbase-ui/react pack --ignore-scripts --pack-destination "$run/archives"
pnpm -C npm/@rnbase-ui/utils pack --ignore-scripts --pack-destination "$run/archives"
python3 "$fixture/../select-ios-page-scroll/stage.py" "$consumer_modules" "$run/archives" "$run/app" "$fixture/App.jsx.template"
(cd "$run/app" && STIM_METRO_CACHE="$run/metro-cache" stim start --json --reset-cache > "$run/metro.json")
python3 "$fixture/capture.py" "$run" --udid "$udid" --idb-python "$idb_python"
python3 "$fixture/verify.py" "$baseline/capture.json" "$repaired/capture.json" "$repaired/inventory.json"
```

Use `--from-sign` to skip earlier fixture cases on the repaired archive after capturing them on the baseline. The verifier accepts the output of the packed renderer inventory as its optional third argument. Use the NumberField test path pattern `number-field-.*\.native\.test\.tsx$` with the [packed resolver recipe](../../native-conformance/README.md). TypeScript resolves the public declaration from the staged app with `moduleResolution: "Bundler"` and `customConditions: ["react-native"]`.
