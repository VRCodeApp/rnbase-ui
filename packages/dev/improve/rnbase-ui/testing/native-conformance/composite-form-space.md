# Composite Button and Form activation on Space

Base UI is pinned to `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The Git blob for `packages/react/src/internals/use-button/useButton.test.tsx` is `74ea4038f1319bc34aa01dd31b718b9d6cd83eef`.

- **Line 507, dedicated partial.** A stock `Button type="submit"` is registered as an item through `Toolbar.Button render` inside the built-in Form. The delivered Space keydown submits once, with the actual Form and submitter refs and the named field value. The Form callback can cancel that submit event. A repeat keydown and the separate keyup produce no additional submissions. An ordinary press submits once, and the adjacent stock Button with an omitted type only activates its own handler. HTML form default actions and focus on a real platform remain outside the replay. [Pinned upstream case](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/internals/use-button/useButton.test.tsx#L507)
- **Line 536, dedicated partial.** The pinned test focuses a composite reset button, prevents the Form reset event, and separately checks the count after Space keydown and keyup. The native replay requests focus on the stock Button rendered by Toolbar.Button and delivers focus and the two key phases to the mounted Pressable. Space keydown calls the owning Form's `onReset` once with the Form host as target and current target. The veto keeps the edited value. A repeat keydown and the separate keyup keep the same count, and an ordinary press initiates a separate reset event. [Pinned upstream case](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/internals/use-button/useButton.test.tsx#L536)

The pristine `39a66b9e` pack submitted the Button without a consumer click handler. With a consumer click handler, the pristine pack passed the key and click vetoes and submitted on an ordinary press. On Space keydown, Toolbar invoked the click handler and consumed the key before the rendered Button could submit. The fix gives the rendered Button ownership of activation so its callbacks and Form action run together. The fixture also checks that consumer click cancellation still stops the Form action. [Native fixture](composite-form-space.native.test.tsx)

## Native reset scope

The Button routes an accepted activation to its existing native Form owner. An explicit `form` ID uses the same resolver as submit, including reassociation and the unowned state for an empty or unresolved ID. The Form dispatches its cancellable reset event before restoring its owned controls. The reset uses each mounted uncontrolled `Field.Control` or public `Input`'s current default, including blank, multiline, disabled and externally associated text fields. It reconciles the mounted text host and keeps the existing active submission registration. Reset clears the active text field's computed validity and cancels old local validation work. Controlled values and caller-supplied Form errors remain owned by the app.

Raw React Native TextInput and the separate state owners in Checkbox and CheckboxGroup, RadioGroup, Switch, Select, Combobox, Autocomplete, NumberField, Slider, and OTPField have no default-restoration callback in this path. The Form can still deliver and cancel its reset event when these controls are present. Native Form's imperative actions continue to expose validation.

Renderer evidence covers the delivered key events and the composite focus marker after a requested focus. Real OS focus, physical key delivery, and HTML reset behavior remain outside this replay. A prior stock Android submit replay measured a native click at Space release and received zero JS key callbacks. [Android submit replay](../device/toolbar-form-space/README.md)

## Composite Space in the Android window exchange

With generic React Native key capture enabled, the parent called each Form handler twice for one Space press. Fabric synthesized a click on the generic keydown, then the stock Android View dispatched a separate click on release. The same sequence also called the consumer twice for a composite Button with no Form action.

The stock composite Button now registers only Space with the existing native keyboard scope. The scope consumes both phases while the focused View is registered. On keydown the Button requests one native activation, and the activation's click carries the Form's submit or reset action. The older bridge route uses the stock release click.

The API 35 window exchange projects the committed React Native 0.88.1 Views and links them to the packed Fabric renderer. It records focus, both Space phases, activation commands, RN clicks, and Form callback identity. The ordinary action and consumer click veto are controls for Form ownership. Installed Android Fabric delivery and iOS hardware input remain separate. [Window fixture](use-button-window.native.test.tsx) · [Replay setup](android-focus-scope/use-button.md#replay)

Both registered profiles deliver the click before the Form callback on keydown. The exact submit and reset cases yield one Form callback. The vetoed submit, vetoed reset and ordinary action controls yield zero. With the button activation capability hidden, the accepted Form cases each produce one callback after the stock release click. The same veto and ordinary controls still yield zero Form callbacks.

Set `RNBASE_USE_BUTTON_FILTER='^(507|536)-'` to run the five Form cases. Run with default and generic capture settings. With generic capture enabled, set `RNBASE_USE_BUTTON_LEGACY=1` to hide the activation capability and exercise the stock release.

## Fixture accounting

The previous fixture had three checks. The exact line 507 submit test and its separate consumer-cancellation control are retained. The third check, `activates a reset-typed Button without a native Form reset route`, passed on `a176bf9d`. It expected zero reset events on Space keydown, keyup and a separate press. It recorded an unchanged edit using only the renderer's `changeText` display state. The replacement maps to line 536 and delivers both the native `change` event and the renderer's text-state update. It retains the two accepted click counts, the keyup count, the unchanged vetoed value, the absence of a default submitter, and zero submit callbacks. The new expected reset counts are one after keydown, one after keyup and two after the separate press.

Four supplemental checks cover successful default restoration and later submission, canceled and disabled activation, explicit owner and field reassociation, and stale validation settling after reset. [Native fixture](composite-form-space.native.test.tsx)

## Reproduce with isolated package archives

Build `a176bf9d` and the candidate with `vp run build:rn` in their respective workspaces. Run this from the candidate workspace, which contains the updated fixture. Set `package_root` to the workspace of the revision being packed, or omit it to use the current workspace.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
package_root="${package_root:-$PWD}"
run="$(mktemp -d "${TMPDIR:-/tmp}/rnbase-composite-form-space.XXXXXX")"
for pkg in react utils; do
  dest="$run/app/node_modules/@rnbase-ui/$pkg"
  mkdir -p "$dest"
  pnpm -C "$package_root/npm/@rnbase-ui/$pkg" pack --ignore-scripts --pack-destination "$run"
  tar -xzf "$run/rnbase-ui-$pkg-0.1.0.tgz" --strip-components=1 -C "$dest"
done
shasum -a 256 "$run/"*.tgz

SELECT_PACKAGE_STAGE="$run/app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$run/resolution.jsonl" \
  node "$fixture/__run.cjs" --testPathPattern='composite-form-space\.native\.test\.tsx$' \
    --resolver "$fixture/select-aligned-packed-resolver.cjs" \
    --json --outputFile="$run/jest.json"

node "$fixture/__inventory.cjs" --results "$run/jest.json" > "$run/inventory.json"
```

The resolution log identifies the archived native exports. In the candidate inventory, lines 507 and 536 each have one exact renderer result. The cancellation test for submit and the four additional reset cases are native contracts.

### Packed results

| Fixture               | React at `a176bf9d`                                                                                    | React with reset                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| Original three checks | Three pass                                                                                             | Both submit checks pass. The old reset control fails on the first `onReset` call it expected to be absent. |
| Updated seven checks  | Both submit checks pass. Three reset checks see zero reset calls and two see an unrestored text value. | Seven pass.                                                                                                |

| Archive                 | SHA-256                                                            |
| ----------------------- | ------------------------------------------------------------------ |
| Baseline React          | `b72800b0a4209928003ea40c03d69ee635e755130491ba76efa462c04518e1a4` |
| Candidate React         | `2a5e02510f9aee38ec4e1fa7c08415f09ad16c5b6a6a6a5d62cd79228d09abe4` |
| Utils at both revisions | `5767dd91626874f135f96587dbc281306131311a87a313e388cc246a91f8cd07` |

The runtime archive diff under `dist/native` covers the Button, FieldControl, useFieldValidation, Form, and useNativeFormSubmit modules. Both resolver traces point to their respective extracted archive. To replay the original three checks, also run the focused command from the `a176bf9d` workspace with each archive stage and its local peer dependencies.

Three isolated edits to copies of the extracted candidate exercised the checks independently. Use the same packed resolver for each copy and select the indicated cases with `--testNamePattern`.

| Extracted native module and edit                                                                 | Cases and outcome                                                                                                  |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| In `form/useNativeFormSubmit.native.js`, replace `if (!defaultPrevented) {` with `if (true) {`.  | `dispatches one cancellable` sees `Alice` in the input after the veto instead of `Edited`.                         |
| In the same module, replace `resetters.forEach((restore) => restore());` with `void resetters;`. | `dispatches one cancellable` passes. `restores the mounted` still sees `Edited` after reset.                       |
| In `field/root/useFieldValidation.native.js`, replace `change(value, true);` with `void value;`. | `discards validation still pending` sees the restored text and then fails when the stale validation error appears. |

The neighboring packed gate follows the generated public API and behavior suites for Button, Form, Field, Fieldset, Toolbar and Input, plus hand-written native registration and form integration suites. The candidate passed all 735 tests across 60 suites. The baseline passed the 730 shared checks in the same 60 suites with the five reset checks filtered out. To replay the gate, replace the test-path argument in the focused command with the following pattern.

```sh
--testPathPattern='(^|/)(?:(?:api|behavior)--(?:button|form|field|fieldset|toolbar|input)--[^/]+|(?:button|field|fieldset|form|toolbar|input|utility-button|use-button)(?:-[^/.]+)*|composite-form-space|default-form-submitter|shared-form|choice-field|collection-form|number-field-form|otp-form|checkbox-enter|checkbox-submit-event|radio-group-field|select-form-state|combobox-field-boundaries|autocomplete-form-ownership|autocomplete-server-form)\.native\.test\.[jt]sx$'
```

The generated `behavior--internals--use-button--useButton.native.test.jsx` suite and `use-button-server.native.test.tsx` passed 29 tests together. `vp run test:rn:ast` passed 18 tests, including the native Form and live Field.Control registration anchors. `vp run test:rn:native-react-types` passed with both NodeNext and Bundler resolution, preserving the three React Native baseline diagnostics per mode. Strict type checking of the mounted conformance fixtures also passed. The focused inventory has two exact upstream mappings, five supplemental results, and zero unmatched or duplicate results in the focused suite.

The earlier line 507 repair used React archive SHA-256 `416fba717bfed1a091a7b9a0e277e04b6f73526cf17f34245dc999afaf3f0d6c` for `39a66b9e` and `e28c85d6a8488d26d1f0e2b609a06745a4b34a12fc11c7c913aae00d6be1ad14` for the submit fix. The earlier baseline passed two fixture cases and failed the uncanceled submit assertion after Space keydown. The submit fix passed all three fixture cases and the 331-test neighboring run.
