const {
  checkboxParentEdits,
  choiceRootEdits,
  controlFormEdits,
  fieldControlEdits,
  fieldRootFormEdits,
  fieldValidityEdits,
  formButtonEdits,
  formSubmitEdits,
  numberFieldInputEdits,
  numberFieldTextEdits,
  numberIOSKeyboardEdits,
  numberParseEdits,
  numberRootFormEdits,
  numberValidationEdits,
  otpFieldEdits,
  otpVectorEdits,
  privateControlTitles,
  radioGroupEdits,
  renderedLabelEdits,
  scrollCornerEdits,
  sliderEdits,
  sliderFormEdits,
  sliderThumbEdits,
  sliderVectorEdits,
} = require("#controls-source");
const { behaviorGaps: controlGaps } = require("#controls-gaps");
const choiceControls = require("#choice-controls-selection");
const choiceIndicator = require("#choice-indicator-catalog");
const behaviorGaps = [...controlGaps, ...choiceControls.behaviorGaps];

// Generated suites run one level below this configuration, just like popup utility suites.
const nativeControlModule = (path) =>
  `../../../../../../../npm/@rnbase-ui/react/dist/native/${path}`;

const numberFieldHorizontalWheel =
  "<NumberField /> › prop: allowWheelScrub › does not scrub on a horizontal wheel event, and lets it scroll the page";

const numberFieldWheelCases = [
  "<NumberField /> › prop: allowWheelScrub › scrubs on a vertical wheel event that carries horizontal noise",
  "<NumberField /> › prop: allowWheelScrub › uses largeStep when shift is held and the browser swaps the wheel axis",
];

// The mounted editor supplies the wheel, clipboard and blur events for these callback
// and visible-value assertions. See android-focus-scope/number-field-paste.md.
const numberFieldEditorWheelCases = [
  "<NumberField /> › prop: onValueChange › includes the reason for wheel scrubbing",
  "<NumberField /> › prop: allowWheelScrub › does not scrub on wheel when disabled",
  "<NumberField /> › prop: allowWheelScrub › does not scrub on wheel when readOnly",
  "<NumberField /> › prop: allowWheelScrub › should allow the user to scrub the input value with the mouse wheel",
  "<NumberField /> › prop: allowWheelScrub › should not allow the user to scrub the input value with the mouse wheel if `allowWheelScrub` is `false`",
  "<NumberField /> › prop: allowWheelScrub › does not scrub on wheel while pinch-zooming (ctrlKey)",
  "<NumberField /> › prop: allowWheelScrub › does not scrub on wheel when the input is not focused",
  "<NumberField /> › prop: allowWheelScrub › uses largeStep when shift is held during wheel",
  "<NumberField /> › prop: allowWheelScrub › calls onValueChange and onValueCommitted on wheel",
  "<NumberField /> › prop: allowWheelScrub › does not commit when a wheel step is a no-op at the boundary",
  "<NumberField /> › prop: allowWheelScrub › syncs the visible input value when using the mouse wheel after pasting",
];

const scrollbarWheelOriginals = {
  "allows horizontal scrolling away from the RTL start edge":
    "The Android viewport moves 50 points toward the RTL end. Negative DOM scrollLeft remains a browser convention.",
  "clamps horizontal LTR wheel scrolling at both edges":
    "The Android viewport clamps at 0 and 800. The horizontal ancestor moves in the requested direction for each outward tick.",
  "clamps horizontal RTL wheel scrolling at both edges":
    "The mounted Android viewport covers all five moves and limits using physical offsets. The negative DOM scrollLeft range remains browser coverage.",
  "clamps vertical wheel scrolling at both edges":
    "The Android viewport clamps at 0 and 800 and hands both outward ticks to a vertical ancestor.",
  "preventDefaults only when it consumes the scroll, allowing chaining at edges":
    "Android returns a handled result only for the moving track tick and reaches the parent at both edges. DOM preventDefault, dispatchEvent and page chaining remain browser assertions.",
  "ignores zero-delta wheel events":
    "A zero-axis mouse MotionEvent leaves both stock hosts stationary, reaches the ancestor, and emits no scrolling state.",
  "does not intercept browser zoom gestures":
    "Ctrl mouse wheel reaches the Android parent without moving the viewport or marking it as scrolling. Browser pinch zoom and CSS visual viewport behavior remain browser coverage.",
  "marks the scroll area as scrolling when wheeling over the scrollbar":
    "A vertical track tick moves the stock viewport and its direct event activates and clears packed React scrolling state. DOM data attribute and CSS styling remain browser coverage.",
  "marks the scroll area as scrolling when wheeling over the horizontal scrollbar":
    "A horizontal track tick activates the horizontal packed React scrolling state and clears it after the scroll timeout. DOM data attribute and CSS styling remain browser coverage.",
  "does not mark the scroll area as scrolling when chaining at an edge":
    "The vertical ancestor scrolls after the child hits 800. Packed React scrolling state remains inactive. DOM data attribute and CSS styling remain browser coverage.",
  "registers after the horizontal scrollbar becomes visible":
    "The packed track registers once measured overflow makes it visible, and the Android track delivers an RTL tick. DOM layout, CSS visibility and negative scrollLeft remain browser coverage.",
};

function scrollbarWheelTitle(title) {
  return `<ScrollArea.Scrollbar /> › wheel › ${title}`;
}

const behaviorCases = {
  "number-field/root/NumberFieldRoot.iOS.test.tsx": {
    sourceEdits: numberIOSKeyboardEdits,
    only: [
      "<NumberField.Root /> iOS › uses the decimal keyboard when negative values are impossible",
      "<NumberField.Root /> iOS › uses the text keyboard when negative values are allowed",
      "<NumberField.Root /> iOS › uses the text keyboard when no minimum is set",
    ],
  },
  "slider/thumb/SliderThumb.test.tsx": {
    omitDeclarations: ["isWebKit"],
    sourceEdits: sliderThumbEdits,
    only: [
      "<Slider.Thumb /> › events › change › handles change events",

      "<Slider.Thumb /> › adds data-disabled when only the thumb is disabled",
      "<Slider.Thumb /> › sets the thumb index data attribute",
      "<Slider.Thumb /> › settles when the rendered component recreates its merged ref",
      "<Slider.Thumb /> › ARIA attributes › forwards $attr to the input",
      "<Slider.Thumb /> › ARIA attributes › prefers getAriaValueText over a direct aria-valuetext prop",
      "<Slider.Thumb /> › preserves the grab offset when dragging a vertical thumb",
      "<Slider.Thumb /> › stacking order › relies on DOM order before any thumb is used",
    ],
  },
  "scroll-area/corner/ScrollAreaCorner.test.tsx": {
    sourceEdits: scrollCornerEdits,
    only: [
      "<ScrollArea.Corner /> › is hidden from the accessibility tree by default",
      "<ScrollArea.Corner /> › allows overriding aria-hidden",
    ],
  },
  "slider/utils/roundValueToStep.test.ts": {
    sourceEdits: sliderVectorEdits,
    only: [
      "roundValueToStep › preserves precision from the step origin",
      "roundValueToStep › preserves decimal precision for steps greater than one",
    ],
  },
  "slider/utils/resolveThumbCollision.test.ts": {
    nativeInternalTitles: privateControlTitles["slider/utils/resolveThumbCollision.test.ts"],
    sourceEdits: sliderVectorEdits,
    importReplacements: {
      "./resolveThumbCollision": nativeControlModule("slider/utils/resolveThumbCollision.js"),
    },
    only: [
      ...privateControlTitles["slider/utils/resolveThumbCollision.test.ts"],
      'resolveThumbCollision › prevents thumbs from passing each other when behavior is "none"',
      'resolveThumbCollision › pushes thumbs forward without cling when behavior is "push"',
      'resolveThumbCollision › swaps thumbs when behavior is "swap"',
    ],
  },
  "slider/utils/getSliderValue.test.ts": {
    sourceEdits: sliderVectorEdits,
    only: [
      "getSliderValue › clamps a single value to the min/max range",
      "getSliderValue › range neighbours › does not let a thumb cross a neighbour whose value is 0",
      "getSliderValue › range neighbours › bounds a thumb between its real neighbours",
      "getSliderValue › range neighbours › leaves the outer edges unbounded by missing neighbours",
    ],
  },
  "slider/utils/getPushedThumbValues.test.ts": {
    nativeInternalTitles: privateControlTitles["slider/utils/getPushedThumbValues.test.ts"],
    sourceEdits: sliderVectorEdits,
    importReplacements: {
      "./getPushedThumbValues": nativeControlModule("slider/utils/getPushedThumbValues.js"),
    },
    only: [
      ...privateControlTitles["slider/utils/getPushedThumbValues.test.ts"],
      "getPushedThumbValues › pushes the next thumb forward when moving past it",
      "getPushedThumbValues › ensures minimum distance between thumbs while pushing forward",
      "getPushedThumbValues › pushes previous thumbs backward when moving before them",
      "getPushedThumbValues › pushes multiple thumbs in sequence",
    ],
  },
  "otp-field/utils/otp.test.ts": {
    sourceEdits: otpVectorEdits,
    only: [
      "otp utils › removes whitespace from pasted values",
      "otp utils › returns an empty string when stripping nullish values",
      "otp utils › normalizes, filters, and clamps numeric values",
      "otp utils › normalizes alphabetic values",
      "otp utils › normalizes alphanumeric values",
      "otp utils › returns an empty string for nullish input values",
      "otp utils › uses custom normalization when validationType is none",
      "otp utils › filters custom normalization output through built-in validation",
      "otp utils › clamps values after custom normalization",
      "otp utils › replaces values from the middle of the OTP",
      "otp utils › replaces values from the first slot",
      "otp utils › replaces values at the last slot",
      "otp utils › applies custom normalization when replacing OTP values",
      "otp utils › preserves suffix characters when custom normalization removes part of a middle replacement",
      "otp utils › removes a character from the first slot",
      "otp utils › removes a character from the last slot",
    ],
  },
  "number-field/utils/validate.test.ts": {
    sourceEdits: numberValidationEdits,
    only: [
      "NumberField validate › clamps the final value after percent rounding crosses max",
      "NumberField validate › removeFloatingPointErrors › returns 0.3 for 0.2 + 0.1",
      "NumberField validate › removeFloatingPointErrors › cleans negative floating point noise without a format",
      "NumberField validate › removeFloatingPointErrors › preserves precision finer than 3 fraction digits without a format",
      "NumberField validate › removeFloatingPointErrors › preserves safe integers exactly without a format",
      "NumberField validate › removeFloatingPointErrors › cleans 16-digit noise patterns from arithmetic",
      "NumberField validate › removeFloatingPointErrors › leaves large-magnitude noise uncleaned once one ULP exceeds the absolute cap",
      "NumberField validate › removeFloatingPointErrors › returns non-finite values untouched",
      "NumberField validate › removeFloatingPointErrors › rounds compact notation against its standard equivalent",
      "NumberField validate › removeFloatingPointErrors › returns 0.3 for 0.2 + 0.1 with maximumFractionDigits",
      "NumberField validate › removeFloatingPointErrors › respects roundingMode when maximumFractionDigits is provided",
      "NumberField validate › removeFloatingPointErrors › respects half-even rounding at ties",
      "NumberField validate › removeFloatingPointErrors › respects rounding mode differences for negative values",
      "NumberField validate › removeFloatingPointErrors › rounds percent values at display scale when maximumFractionDigits is provided",
      "NumberField validate › removeFloatingPointErrors › preserves exact percent precision boundaries with roundingMode: %s",
      "NumberField validate › removeFloatingPointErrors › rounds percent values at display scale when only minimumFractionDigits is provided",
      "NumberField validate › removeFloatingPointErrors › rounds values with significant digit precision",
      "NumberField validate › removeFloatingPointErrors › rounds percent values at display scale when significant digits are provided",
      "NumberField validate › removeFloatingPointErrors › rounds percent significant digit values without reintroducing binary noise",
      "NumberField validate › removeFloatingPointErrors › preserves tiny percent significant digit values after scaling back",
      "NumberField validate › removeFloatingPointErrors › preserves meaningful percent precision above directional rounding boundaries",
      "NumberField validate › removeFloatingPointErrors › preserves high-precision percent fraction digits",
      "NumberField validate › removeFloatingPointErrors › preserves high-precision percent boundaries with directional rounding",
      "NumberField validate › removeFloatingPointErrors › preserves tiny values when Intl supports more than 20 fraction digits",
      "NumberField validate › removeFloatingPointErrors › uses percent fraction defaults when significant digits use roundingPriority",
      "NumberField validate › removeFloatingPointErrors › respects roundingPriority when fraction and significant digits are provided",
      "NumberField validate › removeFloatingPointErrors › does not scale unit percent values when maximumFractionDigits is provided",
      "NumberField validate › removeFloatingPointErrors › rounds currency values without percent scaling",
      "NumberField validate › removeFloatingPointErrors › rounds scientific currency code values",
      "NumberField validate › removeFloatingPointErrors › preserves negative values when signDisplay hides the sign",
      "NumberField validate › removeFloatingPointErrors › rounds negative accounting currency values",
      "NumberField validate › removeFloatingPointErrors › respects roundingMode when no precision is provided",
      "NumberField validate › removeFloatingPointErrors › respects roundingIncrement when maximumFractionDigits is provided",
      "NumberField validate › removeFloatingPointErrors › keeps the original finite value when percent scaling overflows before Intl rounding",
      "NumberField validate › removeFloatingPointErrors › rounds scientific notation values at their formatted scale",
      "NumberField validate › removeFloatingPointErrors › preserves non-invertible scientific rounded zero buckets",
      "NumberField validate › removeFloatingPointErrors › rounds invertible scientific zero buckets",
      "NumberField validate › removeFloatingPointErrors › returns 1000 for 1000, ignoring grouping",
      "NumberField validate › removeFloatingPointErrors › ignores formatting style",
      "NumberField validate › removeFloatingPointErrors › uses resolved maximumFractionDigits when only minimum is provided",
      "NumberField validate › toValidatedNumber › returns null when value is null",
      "NumberField validate › toValidatedNumber › skips clamping when clamp is false",
      "NumberField validate › toValidatedNumber › preserves parsed input beyond 15 significant digits when step is undefined",
      "NumberField validate › toValidatedNumber › cleans arithmetic noise when stepping",
      "NumberField validate › toValidatedNumber › preserves large fractional values when stepping cleanup would be too coarse",
      "NumberField validate › toValidatedNumber › preserves high-significance step values",
      "NumberField validate › toValidatedNumber › incrementing › snaps 5 to 5 when step is 1",
      "NumberField validate › toValidatedNumber › incrementing › snaps 5.5 to 5 when step is 1",
      "NumberField validate › toValidatedNumber › incrementing › snaps -0.3 to -1 when step is 1",
      "NumberField validate › toValidatedNumber › incrementing › be same value when step is undefined and within bounds",
      "NumberField validate › toValidatedNumber › incrementing › snaps 9 to 5 when step is 5 and within bounds",
      "NumberField validate › toValidatedNumber › incrementing › snaps 12 to 10 when step is 5 and within bounds",
      "NumberField validate › toValidatedNumber › incrementing › preserves exact value when snapOnStep is false",
      "NumberField validate › toValidatedNumber › decrementing › snaps 5 to 5 when step is -1",
      "NumberField validate › toValidatedNumber › decrementing › snaps 5.5 to 6 when step is -1",
      "NumberField validate › toValidatedNumber › decrementing › snaps -0.3 to 0 when step is -1",
      "NumberField validate › toValidatedNumber › decrementing › be same value when step is undefined and within bounds",
      "NumberField validate › toValidatedNumber › decrementing › snaps 9 to 10 when step is -5",
      "NumberField validate › toValidatedNumber › decrementing › snaps 12 to 15 when step is -5",
      "NumberField validate › toValidatedNumber › decrementing › preserves exact value when snapOnStep is false",
      "NumberField validate › applies roundingMode after step validation",
      "NumberField validate › clamps the final value after directional percent rounding crosses min",
      "NumberField validate › removes floating point errors when stepping",
      "NumberField validate › clamps before rounding for non-integer bounds",
      "NumberField validate › fractional step with snapOnStep › handles increment with step 0.1 without getting stuck",
      "NumberField validate › fractional step with snapOnStep › handles decrement with step -0.1 without getting stuck",
      "NumberField validate › fractional step with snapOnStep › handles multiple increments with step 0.01",
      "NumberField validate › fractional step with snapOnStep › handles fractional step when a minimum is set",
      "NumberField validate › fractional step with snapOnStep › rounds to the nearest value when using small step",
      "NumberField validate › fractional step with snapOnStep › rounds negative small steps to the nearest value",
      "NumberField validate › keeps rounded out-of-range values when clamping is disabled",
      "NumberField validate › clamps to a non-step-aligned max after snapping so the boundary is reachable",
      "NumberField validate › clamps to a non-step-aligned min after snapping so the boundary is reachable",
    ],
  },
  "number-field/root/useNumberFieldStepperButton.test.tsx": {
    sourceEdits: numberFieldTextEdits,
    importReplacements: { "../utils/constants": "@rnbase-ui/react/number-field/utils/constants" },
    preserveTypingFocus: true,
    nativeTextFocus: true,
    only: [
      "useNumberFieldStepperButton › <$name /> › click › steps from numeric state after typed precision is formatted on blur",
      "useNumberFieldStepperButton › <$name /> › dirty input › steps when input is dirty but not blurred (click)",
      "useNumberFieldStepperButton › <$name /> › dirty input › does not step or commit when the dirty-input sync is canceled",
      "useNumberFieldStepperButton › <$name /> › dirty input › does not emit a snapped intermediate when committing dirty text before a step",
      "useNumberFieldStepperButton › <$name /> › ARIA attributes › exposes aria-controls on the stepper",
      "useNumberFieldStepperButton › <$name /> › click › seeds an empty field with 0",
      "useNumberFieldStepperButton › <$name /> › click › steps once from defaultValue=0",
      "useNumberFieldStepperButton › <$name /> › click › seeds an empty fully-negative range in range on the first step",
      "useNumberFieldStepperButton › <$name /> › click › seeds an empty field in range without directional snapping",
      "useNumberFieldStepperButton › <$name /> › click › only calls onValueChange once per step",
      "useNumberFieldStepperButton › <$name /> › click › steps from the value set by an external controlled update",
      "useNumberFieldStepperButton › <$name /> › click › steps uncontrolled defaultValue from numeric state, not rounded display text",
      "useNumberFieldStepperButton › <$name /> › click › does not commit a stale value when a synced step is canceled after an external change",
      "useNumberFieldStepperButton › <$name /> › disabled and read-only states › does not step when readOnly",
      "useNumberFieldStepperButton › <$name /> › disabled and read-only states › does not step when root is disabled",
      "useNumberFieldStepperButton › <$name /> › disabled and read-only states › passes disabled state to className when $scenario",
      "useNumberFieldStepperButton › <$name /> › ARIA attributes › has the $label label",
    ],
  },
  "checkbox-group/CheckboxGroup.test.tsx": {
    sourceEdits: controlFormEdits,
    lowerBrowserGuards: true,
    nativeTextFocus: true,
    preserveTypingFocus: true,
    textInputValueNames: ["input"],
    only: [
      "<CheckboxGroup /> › Field.Description › links the group and individual checkboxes",
      "<CheckboxGroup /> › Form values › updates duplicate-value registrations before a parent layout effect submits",
      "<CheckboxGroup /> › Form values › omits selected checkboxes associated with another form",
      "<CheckboxGroup /> › Form values › includes a context-portaled checkbox without native form association",
      "<CheckboxGroup /> › Form values › includes a group fully portaled outside the form element",
      "<CheckboxGroup /> › Form values › includes a portaled checkbox explicitly associated with the Form",
      "<CheckboxGroup /> › Form values › omits checkboxes disabled by a fieldset",
      "<CheckboxGroup /> › Form › includes the checkbox group value in form submission",
      "<CheckboxGroup /> › Form › focuses the first checkbox when the field receives an error from Form",
      "<CheckboxGroup /> › Form › focuses the invalid checkbox when a later checkbox in the group fails validation",
      "<CheckboxGroup /> › Form › ignores required checkboxes associated with a different form",
      "<CheckboxGroup /> › Form › stops validating a checkbox after it changes form owner",
      "<CheckboxGroup /> › Form › validates and focuses required portaled checkboxes within the form",
      "<CheckboxGroup /> › Form › skips a checkbox disabled by a fieldset when focusing Form errors",
      "<CheckboxGroup /> › Form › focuses a remaining checkbox when Form errors unmount the first checkbox",
      "<CheckboxGroup /> › Form › validates an inputless controlled group on change with validationMode=onChange",
      "<CheckboxGroup /> › Form › validates an initially empty group through the imperative action",
      "<CheckboxGroup /> › Form › skips a disabled representative checkbox on a later focus attempt",
      "<CheckboxGroup /> › Form › focuses the first child checkbox instead of a parent checkbox for Form errors",
      "<CheckboxGroup /> › Form › focuses a later invalid field when an inputless group is invalid without a control",
      "<CheckboxGroup /> › Form › focuses a later invalid field when every checkbox in an invalid group is disabled",
      "<CheckboxGroup /> › Form › excludes parent checkboxes from form submission",
      "<CheckboxGroup /> › Form › appends the id attribute of the error to aria-describedby of individual checkboxes",
      "<CheckboxGroup /> › Field › keeps a required error while another required checkbox in the group is unchecked",
      "<CheckboxGroup /> › Field › ignores a disabled required checkbox when validating the group",
      "<CheckboxGroup /> › Field › keeps validating the remaining required checkbox after a checked sibling unmounts",
      "<CheckboxGroup /> › Field › prop: validationMode=onSubmit",
      "<CheckboxGroup /> › Form values › projects selected enabled checkboxes while preserving the logical validation value",
      "<CheckboxGroup /> › Form values › omits selected unmounted checkboxes while retaining group state across remounts",
      "<CheckboxGroup /> › Form values › preserves the logical field-name value when Checkbox.Root has no value prop",
      "<CheckboxGroup /> › Form › is validated as a group upon form submission",
      "<CheckboxGroup /> › Form › unblocks submission after every checkbox in the group unmounts",
      "<CheckboxGroup /> › Form › still runs custom validation after every checkbox in the group unmounts",
      "<CheckboxGroup /> › Form › clears a custom error when an inputless group becomes valid after submission",
      "<CheckboxGroup /> › Form › does not validate on change with validationMode=%s after the final checkbox unmounts",
      "<CheckboxGroup /> › Form › respects validationMode=%s when a controlled group starts without inputs",
      "<CheckboxGroup /> › prop: id › is forwarded to the root element",
      "<CheckboxGroup /> › prop: value › should control the value",
      "<CheckboxGroup /> › prop: value › supports an empty string item value",
      "<CheckboxGroup /> › prop: value › treats a controlled value that becomes undefined as an empty array",
      "<CheckboxGroup /> › prop: onValueChange › should be called when the value changes",
      "<CheckboxGroup /> › prop: onValueChange › should treat an omitted defaultValue as an empty array",
      "<CheckboxGroup /> › prop: onValueChange › does not update the group when onValueChange cancels the event",
      "<CheckboxGroup /> › prop: defaultValue › treats null as an empty array",
      "<CheckboxGroup /> › prop: defaultValue › should set the initial value",
      "<CheckboxGroup /> › prop: defaultValue › keeps omitted defaults isolated between groups in Strict Mode",
      "<CheckboxGroup /> › prop: disabled › disables all checkboxes when `true`",
      "<CheckboxGroup /> › prop: disabled › does not disable all checkboxes when `false`",
      "<CheckboxGroup /> › prop: disabled › takes precedence over individual checkboxes",
      "<CheckboxGroup /> › Field › [data-dirty]",
      "<CheckboxGroup /> › Field › [data-filled] follows the group value even without a matching rendered checkbox",
      "<CheckboxGroup /> › Field › validationMode=onChange keeps the error until every required checkbox is ticked",
      "<CheckboxGroup /> › Field › validationMode=onBlur keeps the error until every required checkbox is ticked",
      "<CheckboxGroup /> › Field › does not leave a stale custom error when toggling checkboxes in a group",
      "<CheckboxGroup /> › Field › prop: validationMode=onChange",
      "<CheckboxGroup /> › Field › validates with the group value when toggling the parent checkbox",
      "<CheckboxGroup /> › Field › revalidates when the controlled value changes externally",
      "<CheckboxGroup /> › Field › prop: validationMode=onBlur",
    ],
  },
  "checkbox-group/useCheckboxGroupParent.test.tsx": {
    sourceEdits: checkboxParentEdits,
    only: [
      "useCheckboxGroupParent › should update the values array when a child checkbox is clicked",
      "useCheckboxGroupParent › does not select a child without an identifying value",
      "useCheckboxGroupParent › should control child checkboxes",
      "useCheckboxGroupParent › parent should be marked as mixed if some children are checked",
      "useCheckboxGroupParent › updates uncontrolled parent-enabled groups from child clicks without duplicate callbacks",
      "useCheckboxGroupParent › should correctly initialize the values array",
      "useCheckboxGroupParent › should apply space-separated aria-controls attribute with child names",
      "useCheckboxGroupParent › keeps a custom child id in aria-controls",
      "useCheckboxGroupParent › does not read aria-controls ids off Object.prototype",
      "useCheckboxGroupParent › drops an unmounted child from aria-controls",
      "useCheckboxGroupParent › keeps both ids for checkboxes sharing a value and retains the survivor",
      "useCheckboxGroupParent › preserves initial state if mixed when parent is clicked",
      "useCheckboxGroupParent › lets a parent checkbox cancel a parent-enabled group change",
      "useCheckboxGroupParent › lets a child checkbox cancel a parent-enabled group change",
      "useCheckboxGroupParent › does not advance the parent toggle cycle when the group cancels a parent change",
      "useCheckboxGroupParent › does not pollute the parent snapshot when the group cancels a child change",
      "useCheckboxGroupParent › handles unchecked disabled checkboxes",
      "useCheckboxGroupParent › handles checked disabled checkboxes",
    ],
  },
  "checkbox/indicator/CheckboxIndicator.test.tsx": {
    portable: true,
  },
  "checkbox/root/CheckboxRoot.test.tsx": {
    nativeClicks: true,
    nativeTextFocus: true,
    sourceEdits: choiceRootEdits,
    lowerBrowserGuards: true,
    omitSetup: ["beforeEach", "afterEach"],
    only: [
      "<Checkbox.Root /> › Form › should include the checkbox value in form submission, matching native checkbox behavior",
      "<Checkbox.Root /> › Form › submits to an external form when `form` is provided",
      "<Checkbox.Root /> › Form › submits uncheckedValue to an external form when unchecked",
      "<Checkbox.Root /> › Form › should include the custom checkbox value in form submission, matching native checkbox behavior",
      "<Checkbox.Root /> › Field › [data-focused]",
      "<Checkbox.Root /> › Field › does not set [data-focused] when disabled",
      "<Checkbox.Root /> › Field › [data-focused] without a blur event › is removed when the focused checkbox becomes disabled",
      "<Checkbox.Root /> › Field › [data-focused] without a blur event › is removed when the focused checkbox unmounts",
      "<Checkbox.Root /> › Form › triggers native HTML validation on submit",
      "<Checkbox.Root /> › Field › prop: validationMode=onSubmit",
      "<Checkbox.Root /> › extra props › can override the built-in attributes",
      '<Checkbox.Root /> › prop: indeterminate › should set the `aria-checked` attribute as "mixed"',
      "<Checkbox.Root /> › prop: indeterminate › should not have the aria attribute when `indeterminate` is not set",
      "<Checkbox.Root /> › prop: indeterminate › should not be overridden by `checked` prop",
      "<Checkbox.Root /> › prop: indeterminate › sets indeterminate style hooks on the root and indicator",
      "<Checkbox.Root /> › prop: indeterminate › sets grouped parent aria when manually indeterminate",
      "<Checkbox.Root /> › with native <label> › assigns a root id to a valueless native button in a parent checkbox group",
      "<Checkbox.Root /> › Form › clears external errors on change",
      "<Checkbox.Root /> › Field › should receive disabled prop from Field.Root",
      "<Checkbox.Root /> › Field › [data-dirty]",
      "<Checkbox.Root /> › Field › [data-filled] › adds [data-filled] attribute when checked after being initially unchecked",
      "<Checkbox.Root /> › Field › [data-filled] › removes [data-filled] attribute when unchecked after being initially checked",
      "<Checkbox.Root /> › Field › [data-filled] › clears [data-filled] when a controlled checkbox remounts unchecked",
      "<Checkbox.Root /> › Field › [data-filled] › adds [data-filled] attribute when any checkbox is filled when inside a group",
      "<Checkbox.Root /> › Field › [data-invalid]",
      "<Checkbox.Root /> › Field › props: validationMode=onChange",
      "<Checkbox.Root /> › Field › validates once when changed by the user",
      "<Checkbox.Root /> › Field › revalidates when a controlled value changes externally",
    ],
  },
  "field/control/FieldControl.test.tsx": {
    sourceEdits: fieldControlEdits,
    nativeTextFocus: true,
    preserveTypingFocus: true,
    textInputValueNames: ["input"],
    only: [
      "<Field.Control /> › avoids rerendering for uncontrolled input changes",
      "<Field.Control /> › renders once per keystroke for controlled input changes",
      "<Field.Control /> › validates when Enter is pressed outside a form",

      "<Field.Control /> › validates once when changed by the user",
      "<Field.Control /> › validates once when a controlled value is changed by the user",
      "<Field.Control /> › clears dirty state when a numeric controlled value returns to its initial value",
      "<Field.Control /> › syncs state and validates when the controlled value changes programmatically",
      "<Field.Control /> › validates the final controlled value when it is normalized on blur",
      "<Field.Control /> › keeps the final async validation when a controlled value is normalized on blur",
      "<Field.Control /> › does not validate when a controlled value is reset to the initial value on blur",
      "<Field.Control /> › sets filled state on mount when the control is prefilled",
      "<Field.Control /> › does not set filled state on mount for an empty controlled value",
      "<Field.Control /> › clears filled state when a controlled control remounts empty",
      "<Field.Control /> › clears filled state when an uncontrolled control remounts empty",
      "<Field.Control /> › forwards a changing defaultValue without warning",
      "<Field.Control /> › keeps filled state from the edited value when defaultValue changes",
      "<Field.Control /> › sets filled state from a controlled value on a custom element",
      "<Field.Control /> › does not validate when the change is canceled",
      "<Field.Control /> › shows a required error when a prefilled value is cleared",
      "<Field.Control /> › [data-focused] › is removed when the focused control becomes disabled",
      "<Field.Control /> › [data-focused] › is removed when the field root becomes disabled",
      "<Field.Control /> › [data-focused] › can be re-acquired after the control is re-enabled",
      "<Field.Control /> › [data-focused] › is removed when the focused control unmounts",
    ],
  },
  "field/description/FieldDescription.test.tsx": {
    sourceEdits: renderedLabelEdits,
    only: [
      "<Field.Description /> › should set aria-describedby on the control automatically",
      "<Field.Description /> › should preserve user aria-describedby values on the control",
      "<Field.Description /> › does not register an empty description id",
      "<Field.Description /> › reflects the disabled state from Field.Item",
      "<Field.Description /> › prop: render › describes the control with the id of the render element",
      "<Field.Description /> › prop: render › does not reference a missing id when the render element removes it",
    ],
  },
  "field/error/FieldError.test.tsx": {
    sourceEdits: formButtonEdits,
    lowerBrowserGuards: true,
    nativeTextFocus: true,
    preserveTypingFocus: true,
    textInputValueNames: ["input"],
    omitSetup: ["afterEach"],
    only: [
      "<Field.Error /> › should set aria-describedby on the control automatically",
      "<Field.Error /> › prop: match › does not register an empty error id",
      "<Field.Error /> › prop: render › does not reference a missing id when the render element removes it",

      "<Field.Error /> › should show error messages by default",
      "<Field.Error /> › prop: match › should only render when `match` matches constraint validation",
      "<Field.Error /> › prop: match › should show custom errors",
      "<Field.Error /> › prop: match › uses `match={false}` as the default slot for client validation errors",
      "<Field.Error /> › prop: match › uses the client validation path for specific matches when Form errors are present",
      "<Field.Error /> › prop: match › uses `match={false}` as the default slot for Form errors",
      "<Field.Error /> › prop: match › uses an omitted `match` as the default slot for Form errors",
      "<Field.Error /> › prop: match › uses the Field.Control name fallback for Form errors",
      "<Field.Error /> › prop: match › ignores inherited Form error properties",
      "<Field.Error /> › prop: match › ignores empty Form error arrays",
      "<Field.Error /> › prop: match › always renders the error message when `match` is true",
    ],
  },
  "field/item/FieldItem.test.tsx": {
    only: [
      "<Field.Item /> › prop: disabled › reflects disabled state on the item",
      "<Field.Item /> › prop: disabled › disables a wrapped checkbox",
      "<Field.Item /> › prop: disabled › disables a wrapped radio",
    ],
  },
  "field/label/FieldLabel.test.tsx": {
    sourceEdits: renderedLabelEdits,
    only: [
      "<Field.Label /> › reflects the disabled state from Field.Item",
      "<Field.Label /> › prop: id › labels the control with the new id when the id changes",
      "<Field.Label /> › prop: render › labels the control with the id of the render element",
      "<Field.Label /> › prop: render › does not reference a missing id when the render element removes it",
    ],
  },
  "field/root/FieldRoot.test.tsx": {
    lowerBrowserGuards: true,
    nativeTextFocus: true,
    preserveTypingFocus: true,
    textInputValueNames: ["input"],
    sourceEdits: fieldRootFormEdits,
    only: [
      "<Field.Root /> › prop: validate › treats $label result as valid",
      "<Field.Root /> › prop: validate › unmounted fields are excluded from the validate fn",
      "<Field.Root /> › prop: validationMode › onBlur › should apply [data-field] style hooks to field components",
      "<Field.Root /> › prop: validate › runs after native validations",
      "<Field.Root /> › prop: validate › async validation pending state › publishes neutral validity while a validator is in flight in %s mode",
      "<Field.Root /> › prop: validate › async validation pending state › keeps a previously resolved error while revalidating in %s mode",
      "<Field.Root /> › prop: validate › async validation pending state › keeps a native constraint failure published while the validator is in flight in %s mode",
      "<Field.Root /> › prop: validate › async validation pending state › retires a resolved async error to neutral while revalidating in onSubmit mode",
      "<Field.Root /> › prop: validate › should apply aria-invalid prop to control once validation finishes",
      "<Field.Root /> › prop: validate › receives all form values as the 2nd argument",
      "<Field.Root /> › prop: validate › submits the replacement control value when swapping field-aware controls",
      "<Field.Root /> › prop: validate › excludes registration-gated controls from onFormSubmit when their field name is removed",
      "<Field.Root /> › prop: validate › uses the Field.Control name for form submission and form validation values",
      "<Field.Root /> › prop: validate › updates the Field.Control name fallback when the name changes",
      "<Field.Root /> › prop: validate › updates field-aware control name fallbacks when the name changes",
      "<Field.Root /> › prop: validationMode › onSubmit › should validate the field on submit",
      "<Field.Root /> › prop: validationMode › onSubmit › revalidates on change",
      "<Field.Root /> › prop: disabled › should add data-disabled style hook to all components",
      "<Field.Root /> › prop: disabled › keeps an explicitly invalid field marked invalid while disabled",
      "<Field.Root /> › prop: disabled › keeps a disabled field with form errors marked invalid",
      "<Field.Root /> › prop: validate › when not in <Form> the function does not run by default",
      "<Field.Root /> › prop: validate › async validation pending state › retires a previously valid result to neutral while revalidating in %s mode",
      "<Field.Root /> › prop: validate › accepts synchronous and async validators with no return value",
      "<Field.Root /> › prop: validate › uses the Field.Control name fallback when the Field.Root name is removed",
      "<Field.Root /> › prop: validationMode › onChange › validates the field on change",
      "<Field.Root /> › prop: validationMode › onBlur › validates the field on blur",
      "<Field.Root /> › prop: validationMode › onBlur › should not mark invalid if `valueMissing` is the only error and not yet dirtied",
      "<Field.Root /> › prop: validationMode › onBlur › should mark invalid if `valueMissing` is the only error and dirtied",
      "<Field.Root /> › prop: validationMode › onBlur › supports async validation",
      "<Field.Root /> › prop: validationMode › onBlur › ignores stale async validation results",
      "<Field.Root /> › prop: validationMode › onBlur › revalidation › revalidates on change for `valueMissing`",
      "<Field.Root /> › prop: validationMode › onBlur › revalidation › handles both `required` and `typeMismatch`",
      "<Field.Root /> › prop: validationMode › onBlur › revalidation › revalidates on change when clearing a type mismatch leaves only `valueMissing`",
      "<Field.Root /> › prop: validationMode › onBlur › revalidation › clears valueMissing on change but defers other native errors like typeMismatch until blur when both are active",
      "<Field.Root /> › prop: validationMode › onBlur › computed validity state › should mark field as invalid for other errors (e.g., typeMismatch) even if not dirty",
      "<Field.Root /> › prop: validationMode › onBlur › computed validity state › should not mark field as invalid for valueMissing if not dirty",
      "<Field.Root /> › prop: validationMode › onBlur › computed validity state › should mark field as invalid for valueMissing if dirty",
      "<Field.Root /> › prop: validateDebounceTime › should debounce validation",
      "<Field.Root /> › prop: validateDebounceTime › should debounce validation for field-aware controls",
      "<Field.Root /> › prop: validateDebounceTime › should debounce validation for radio groups",
      "<Field.Root /> › prop: validateDebounceTime › drops a pending debounced validation when the control unmounts",
      "<Field.Root /> › prop: validateDebounceTime › ignores async validation results superseded during debounce",
      "<Field.Root /> › prop: validateDebounceTime › drops an in-flight async validation when the control unmounts",
      "<Field.Root /> › prop: validateDebounceTime › drops a pending validation when another field-aware control takes ownership",
      "<Field.Root /> › prop: validateDebounceTime › keeps a pending debounce armed across the first registration",
      "<Field.Root /> › style hooks › touched › should apply [data-touched] style hook to all components when touched",
      "<Field.Root /> › style hooks › dirty › should apply [data-dirty] style hook to all components when dirty",
      "<Field.Root /> › style hooks › dirty › should clear [data-dirty] when a null-valued control returns to its empty initial value",
      "<Field.Root /> › style hooks › dirty › should clear [data-dirty] when a Select returns to its null initial value",
      "<Field.Root /> › style hooks › dirty › keeps [data-dirty] on a RadioGroup when returning to the first picked value",
      "<Field.Root /> › style hooks › control remount › clears dirty after an empty text control returns to empty following a null-valued control",
      "<Field.Root /> › style hooks › control remount › keeps the original baseline when a controlled control remounts",
      "<Field.Root /> › style hooks › control remount › keeps the field baseline when the control is swapped",
      "<Field.Root /> › style hooks › control remount › captures the baseline only once in StrictMode",
      "<Field.Root /> › style hooks › filled › should apply [data-filled] style hook to all components when filled",
      "<Field.Root /> › style hooks › filled › changes [data-filled] when the value is changed externally",
      "<Field.Root /> › style hooks › focused › should apply [data-focused] style hook to all components when focused",
      "<Field.Root /> › prop: dirty › controls the dirty state",
      "<Field.Root /> › prop: dirty › uses the controlled dirty state for required validation",
      "<Field.Root /> › prop: dirty › does not update controlled dirty state from user input",
      "<Field.Root /> › prop: touched › controls the touched state",
      "<Field.Root /> › prop: touched › does not update controlled touched state on blur",
      "<Field.Root /> › prop: actionsRef › validates the field when the `validate` method is called",
      "<Field.Root /> › prop: actionsRef › validates a logical field without a mounted control",
      "<Field.Root /> › prop: actionsRef › validates the current control value when the `validate` method is called",
    ],
  },
  "field/validity/FieldValidity.test.tsx": {
    sourceEdits: fieldValidityEdits,
    nativeTextFocus: true,
    preserveTypingFocus: true,
    textInputValueNames: ["input"],
    only: [
      "<Field.Validity /> › validationMode=onSubmit › should pass validity data",
      "<Field.Validity /> › validationMode=onBlur › should pass validity data",

      "<Field.Validity /> › validationMode=onBlur › should correctly pass errors when validate function returns a string",
      "<Field.Validity /> › validationMode=onBlur › should correctly pass errors when validate function returns an array of strings",
    ],
  },
  "fieldset/legend/FieldsetLegend.test.tsx": {
    sourceEdits: renderedLabelEdits,
    only: [
      "<Fieldset.Legend /> › prop: render › labels the fieldset with the id of the render element",
      "<Fieldset.Legend /> › should set aria-labelledby on the fieldset automatically",
      "<Fieldset.Legend /> › should set aria-labelledby on the fieldset with custom id",
      "<Fieldset.Legend /> › reflects the disabled state",
      "<Fieldset.Legend /> › updates and clears the legend association",
      "<Fieldset.Legend /> › throws a descriptive error when rendered outside <Fieldset.Root>",
      "<Fieldset.Legend /> › prop: render › does not reference a missing id when the render element removes it",
    ],
  },
  "fieldset/root/FieldsetRoot.test.tsx": {
    only: [
      "<Fieldset.Root /> › keeps nested fieldsets disabled when an ancestor fieldset is disabled",
      "<Fieldset.Root /> › updates nested disabled precedence in both directions",
      "<Fieldset.Root /> › passes disabled to rendered Base UI roots",
    ],
  },
  "form/Form.test.tsx": {
    lowerBrowserGuards: true,
    nativeTextFocus: true,
    preserveTypingFocus: true,
    textInputValueNames: ["input"],
    sourceEdits: formSubmitEdits,
    only: [
      "<Form /> › keeps focusing the first invalid field after a control value changes",
      "<Form /> › focuses the first invalid field in document order when keyed fields are reordered",
      "<Form /> › prop: errors › focuses asynchronously replaced external errors and clears only the changed own property",
      "<Form /> › prop: errors › focuses the first invalid field only on submit",
      "<Form /> › prop: errors › does not swap focus immediately on change after two submissions",
      "<Form /> › prop: errors › removes errors upon change",
      "<Form /> › prop: errors › runs field validation on first change after Form error is set",
      "<Form /> › prop: errors › runs field validation on change when invalid prop is true and validationMode is onChange",
      "<Form /> › prop: errors › does not run field validation on change for onBlur mode when invalid prop is true",
      "<Form /> › does not submit when invalid prop remains true even if validate returns null",
      "<Form /> › prop: onFormSubmit › runs when the form is submitted",
      "<Form /> › does not submit if there are errors",
      "<Form /> › submits when a valid async validator is pending",
      "<Form /> › re-runs an onBlur cross-field validator on submit",
      "<Form /> › retires a stale async validation result on the next submit",
      "<Form /> › blocks submission on a resolved async error in $validationMode mode",
      "<Form /> › does not submit if an unnamed registered field control is invalid",
      "<Form /> › clears invalid state for an unnamed registered field control on change",
      "<Form /> › keeps same-name field validity scoped on submit",
      "<Form /> › removes the previous registered field id when another control takes over",
      "<Form /> › clears invalid UI when a fieldset field becomes disabled",
      "<Form /> › clears invalid attributes when a field control becomes disabled",
      "<Form /> › re-registers field controls when they become enabled again",
      "<Form /> › prop: errors › should mark <Field.Control> as invalid and populate <Field.Error>",
      "<Form /> › prop: errors › should not mark <Field.Control> as invalid if no error is provided",
      "<Form /> › prop: errors › removes errors for every field that changes within a single commit",
      "<Form /> › prop: onFormSubmit › does not run when the form is invalid",
      "<Form /> › prop: actionsRef › validates the form when the `validate` method is called",
      "<Form /> › prop: actionsRef › validates a field when the `validate` method is called with the field name",
      "<Form /> › prop: actionsRef › targets only the current Strict Mode registration after name, id, and control replacement",
    ],
  },
  "number-field/decrement/NumberFieldDecrement.test.tsx": {
    only: [
      "<NumberField.Decrement /> › prop: snapOnStep › should decrement by exact step without rounding when snapOnStep is false",
      "<NumberField.Decrement /> › prop: snapOnStep › should snap on decrement when snapOnStep is true",
      "<NumberField.Decrement /> › prop: snapOnStep › should decrement with respect to the min value",
    ],
  },
  "number-field/group/NumberFieldGroup.test.tsx": {
    only: ["<NumberField.Group /> › has role prop"],
  },
  "number-field/increment/NumberFieldIncrement.test.tsx": {
    importReplacements: {
      "../utils/constants": "@rnbase-ui/react/number-field/utils/constants",
    },
    only: [
      "<NumberField.Increment /> › prop: snapOnStep › should increment by exact step without rounding when snapOnStep is false",
      "<NumberField.Increment /> › prop: snapOnStep › should snap on increment when snapOnStep is true",
      "<NumberField.Increment /> › prop: snapOnStep › should increment with respect to the min value",
    ],
  },
  "number-field/input/NumberFieldInput.test.tsx": {
    nativeTextFocus: true,
    preserveTypingFocus: true,
    textInputValueNames: ["input"],
    nativeKeyPress: true,
    sourceEdits: numberFieldInputEdits,
    only: [
      "<NumberField.Input /> › increments with keyboard from numeric state after a no-edit blur cycle",
      "<NumberField.Input /> › should preserve default formatting on first blur after external value change",
      "<NumberField.Input /> › should allow typing after default formatting on blur",
      "<NumberField.Input /> › should format to default canonical representation on blur",
      "<NumberField.Input /> › should handle multiple blur cycles with default formatting",
      "<NumberField.Input /> › should handle edge case where parsed value equals current value but input differs",
      "<NumberField.Input /> › should apply default formatting after external change during typing",
      "<NumberField.Input /> › should round to explicit maximumFractionDigits on blur",
      "<NumberField.Input /> › should respect roundingMode when rounding to explicit maximumFractionDigits on blur in %s",
      "<NumberField.Input /> › should not throw on blur when format uses roundingIncrement with fixed fraction digits",
      "<NumberField.Input /> › should commit roundingIncrement values on blur",
      "<NumberField.Input /> › should commit significant digit rounded values on blur",
      "<NumberField.Input /> › should preserve tiny percent significant digit rounded values on blur",
      "<NumberField.Input /> › should commit roundingMode values on blur without explicit precision",
      "<NumberField.Input /> › should round %s values on blur",
      "<NumberField.Input /> › should preserve exact percent precision boundaries with directional roundingMode on blur",
      "<NumberField.Input /> › should preserve high-precision percent boundaries with directional roundingMode on blur",
      "<NumberField.Input /> › should commit the clamped value when blur rounding crosses a boundary",
      "<NumberField.Input /> › should round currency values on blur without percent scaling",
      "<NumberField.Input /> › should preserve default numeric precision while formatting display on blur",
      "<NumberField.Input /> › should preserve values typed with more than 15 significant digits",
      "<NumberField.Input /> › keeps full numeric precision across no-edit focus/blur cycles and subsequent stepping",
      "<NumberField.Input /> › throws a descriptive error when rendered outside <NumberField.Root>",
      "<NumberField.Input /> › has textbox role",
      "<NumberField.Input /> › should not allow non-numeric characters on change",
      "<NumberField.Input /> › should not allow non-numeric characters on keydown",
      "<NumberField.Input /> › should allow numeric characters on change",
      "<NumberField.Input /> › should increment on keydown ArrowUp",
      "<NumberField.Input /> › should decrement on keydown ArrowDown",
      "<NumberField.Input /> › should set the value to min on keydown Home",
      "<NumberField.Input /> › should set the value to max on keydown End",
      "<NumberField.Input /> › uses smallStep and snapOnStep when holding Alt with ArrowUp/ArrowDown",
      "<NumberField.Input /> › advances by a smallStep finer than 3 fraction digits",
      "<NumberField.Input /> › increments with keyboard from numeric state, not rounded display text",
      "<NumberField.Input /> › decrements with keyboard from numeric state, not rounded display text",
      "<NumberField.Input /> › steps keyboard from dirty input text when the controlled value lags onValueChange",
      "<NumberField.Input /> › does not commit a stale value when a synced keyboard step is canceled after an external change",
      "<NumberField.Input /> › keeps dirty-input authority after a non-mutating key so the next keyboard step uses dirty text",
      "<NumberField.Input /> › keeps dirty-input authority after a non-mutating key so a button step uses dirty text",
      "<NumberField.Input /> › commits dirty text on blur after a cursor key when the controlled value does not mirror it",
      "<NumberField.Input /> › commits formatted value only on blur",
      "<NumberField.Input /> › should commit validated number on blur (min)",
      "<NumberField.Input /> › should commit validated number on blur (max)",
      "<NumberField.Input /> › should not snap number to step on blur",
      "<NumberField.Input /> › should commit validated number on blur (step and min)",
      "<NumberField.Input /> › should update input value after increment/decrement followed by external value change",
      "<NumberField.Input /> › should update input value after decrement followed by external value change",
      "<NumberField.Input /> › should format controlled values with rounding options after external value changes",
      "<NumberField.Input /> › should parse locale prefix percent values on blur",
      "<NumberField.Input /> › should not commit values that overflow while parsing on blur",
      "<NumberField.Input /> › should not commit a canceled blur change",
      "<NumberField.Input /> › commits parsed value on blur and normalizes display for fr-FR",
      "<NumberField.Input /> › commits an edited negative pt-BR currency value on blur",
      "<NumberField.Input /> › commits an edited value whose unit label contains a period (pl-PL)",
      "<NumberField.Input /> › accepts typed digits of the numbering system ($name)",
      "<NumberField.Input /> › accepts a typed negative exponent when negatives are not allowed",
      "<NumberField.Input /> › rounds the stored value, not the compact text, on blur ($name)",
      "<NumberField.Input /> › commits an edited grouped compact value (de-DE)",
      "<NumberField.Input /> › keeps the stored value on blur after a rejected edit to compact text",
      "<NumberField.Input /> › accepts edits to a label that changes with the plural form ($name)",
      "<NumberField.Input /> › reformats text left unparsed by an earlier blur on the next blur ($name)",
      "<NumberField.Input /> › commits an edited accounting negative on blur",
      "<NumberField.Input /> › reads an accounting negative as negative after its closing parenthesis is deleted",
      "<NumberField.Input /> › consumer-prevented defaults › does not mark the field focused when the focus default is prevented",
      "<NumberField.Input /> › consumer-prevented defaults › does not reformat, touch, or commit on blur when the blur default is prevented",
      "<NumberField.Input /> › consumer-prevented defaults › does not step when the keydown default is prevented",
    ],
  },
  "number-field/root/NumberFieldRoot.test.tsx": {
    nativeKeyPress: true,
    sourceEdits: numberRootFormEdits,
    lowerBrowserGuards: true,
    nativeTextFocus: true,
    preserveTypingFocus: true,
    textInputValueNames: ["input"],
    only: [
      "<NumberField /> › Form › should include the input value in the form submission",
      "<NumberField /> › Form › should not include formatting in the submitted value",
      "<NumberField /> › Form › submits to an external form when `form` is provided",
      "<NumberField /> › Form › only validates the form specified by `form`",
      "<NumberField /> › Field › Field.Description",
      "<NumberField /> › prop: onValueChange › includes the reason for keyboard increments",
      "<NumberField /> › prop: onValueCommitted › fires on keyboard interactions (ArrowUp/Down/Home/End)",
      "<NumberField /> › prop: onValueCommitted › does not fire on keyboard steps that do not change the value",
      "<NumberField /> › prop: onValueCommitted › does not commit a canceled keyboard change",
      "<NumberField /> › prop: readOnly › should mark the input as readOnly",
      "<NumberField /> › integration: exotic inputs and IME › rejects invalid pasted characters without changing the value contract",

      "<NumberField /> › Form › triggers native HTML validation on submit",
      "<NumberField /> › Form › revalidates immediately after form submission errors using increment button",
      "<NumberField /> › Field › prop: validationMode › onSubmit",
      "<NumberField /> › Field › prevents Form/Field submission when the value does not match the step",
      "<NumberField /> › Field › disables the input when disabled=true",
      "<NumberField /> › Field › does not disable the input when disabled=false",
      "<NumberField /> › prop: defaultValue › should accept an `undefined` value",
      "<NumberField /> › prop: value › should accept an `undefined` value",
      "<NumberField /> › prop: value › should be `null` when the input is empty but not trimmed",
      "<NumberField /> › prop: onValueChange › should be called when the value changes",
      "<NumberField /> › prop: onValueChange › should be called with a number when transitioning from `null`",
      "<NumberField /> › prop: onValueChange › should be called with `null` when empty and transitioning from a number",
      "<NumberField /> › prop: onValueChange › includes the reason for parseable typing",
      "<NumberField /> › prop: onValueChange › includes the reason when clearing the value",
      "<NumberField /> › prop: onValueChange › includes the reason for increment button presses",
      "<NumberField /> › prop: onValueChange › includes the reason for decrement button presses",
      "<NumberField /> › typing behavior (parseable changes) › fires onValueChange for each parseable change while typing",
      "<NumberField /> › typing behavior (parseable changes) › handles sign and decimal partials vs. parseable numbers",
      "<NumberField /> › typing behavior (parseable changes) › accepts grouping while typing and parses progressively",
      "<NumberField /> › typing behavior (parseable changes) › respects locale decimal separator while typing (de-DE)",
      "<NumberField /> › typing behavior (parseable changes) › parses percent while typing and commits canonical percent value",
      "<NumberField /> › typing behavior (parseable changes) › parses an interleaved percent sign while typing (1%2 -> 12%)",
      "<NumberField /> › typing behavior (parseable changes) › accepts currency symbol while typing and parses numeric value",
      "<NumberField /> › typing behavior (parseable changes) › accepts multi-character currency symbols while typing (e.g. pt-BR BRL)",
      "<NumberField /> › typing behavior (parseable changes) › accepts multi-character unit symbols while typing (e.g. km/h)",
      "<NumberField /> › typing behavior (parseable changes) › accepts exponent separators while typing (scientific notation)",
      "<NumberField /> › typing behavior (parseable changes) › ignores bidi/format control characters in the value (e.g. RTL exponent signs)",
      "<NumberField /> › typing behavior (parseable changes) › allows deleting trailing currency symbols with locale literals",
      "<NumberField /> › typing behavior (parseable changes) › does not commit on blur for invalid input",
      "<NumberField /> › prop: onValueCommitted › fires on blur with committed numeric value",
      "<NumberField /> › prop: onValueCommitted › fires null on blur when input is cleared",
      "<NumberField /> › prop: onValueCommitted › reports and displays the clamped value on blur, not the raw input",
      "<NumberField /> › prop: onValueCommitted › reports and displays the min-clamped value on blur, not the raw input",
      "<NumberField /> › prop: onValueCommitted › fires when using increment/decrement buttons",
      "<NumberField /> › prop: onValueCommitted › includes the correct reason for increment and decrement button presses",
      "<NumberField /> › prop: onValueCommitted › does not fire when blurring an untouched empty field",
      "<NumberField /> › prop: onValueCommitted › does not commit a canceled clear on blur",
      "<NumberField /> › prop: disabled › should disable the input",
      "<NumberField /> › prop: min › prevents the raw value from going below the `min` prop",
      "<NumberField /> › prop: min › allows the value to go above the `min` prop",
      "<NumberField /> › prop: max › prevents the value from going above the `max` prop",
      "<NumberField /> › prop: max › allows the value to go below the `max` prop",
      "<NumberField /> › prop: step › defaults to 1",
      "<NumberField /> › prop: step › should increment the value by the `step` prop",
      "<NumberField /> › prop: step › should snap when incrementing to the nearest multiple of the `step` prop",
      "<NumberField /> › prop: step › should decrement the value by the `step` prop",
      "<NumberField /> › prop: step › should snap when decrementing to the nearest multiple of the `step` prop",
      "<NumberField /> › prop: step › advances by a step finer than 3 fraction digits",
      "<NumberField /> › prop: step › cleans binary floating point noise introduced by stepping",
      "<NumberField /> › prop: step › preserves large fractional values when stepping cleanup would be too coarse",
      "<NumberField /> › prop: format › reformats the visible text when the format prop changes at the same value",
      "<NumberField /> › prop: format › should format the value using the provided options",
      "<NumberField /> › prop: format › reflects controlled value changes in the textbox",
      "<NumberField /> › Form › clears external errors on change",
      "<NumberField /> › Field › [data-touched]",
      "<NumberField /> › Field › [data-dirty]",
      "<NumberField /> › Field › [data-filled] › adds [data-filled] attribute when filled",
      "<NumberField /> › Field › [data-filled] › has [data-filled] attribute when already filled",
      "<NumberField /> › Field › [data-filled]",
      "<NumberField /> › Field › adds [data-focused] attribute on every focus",
      "<NumberField /> › Field › [data-focused] without a blur event › is removed when the focused input becomes disabled",
      "<NumberField /> › Field › [data-focused] without a blur event › is removed when the focused input unmounts",
      "<NumberField /> › Field › prop: validate",
      "<NumberField /> › Field › prop: validationMode › onChange",
      "<NumberField /> › Field › prop: validationMode › revalidates when the controlled value changes externally",
      "<NumberField /> › Field › prop: validationMode › onBlur",
      "<NumberField /> › Field › is validated with latest value when validationMode=onBlur",
      "<NumberField /> › Field › is validated with clamped value when validationMode=onBlur",
      "<NumberField /> › Field › revalidates an external change after a blur that normalizes back to the current value",
      "<NumberField /> › integration: exotic inputs and IME › accepts Persian digit keyboard input",
      "<NumberField /> › integration: exotic inputs and IME › parses Persian digits and separators via change events",
      "<NumberField /> › integration: exotic inputs and IME › parses Persian digits with Arabic group/decimal separators",
      "<NumberField /> › integration: exotic inputs and IME › parses fullwidth digits and punctuation",
      "<NumberField /> › integration: exotic inputs and IME › parses percent and permille signs in exotic forms when formatted as percent",
      "<NumberField /> › integration: exotic inputs and IME › ignores percent and permille symbols when not formatted as percent",
      "<NumberField /> › integration: exotic inputs and IME › parses trailing unicode minus",
      "<NumberField /> › integration: exotic inputs and IME › treats parentheses negatives as invalid input",
      "<NumberField /> › integration: exotic inputs and IME › collapses extra dots from mixed-locale inputs",
      "<NumberField /> › prop: locale › should set the locale of the input",
      "<NumberField /> › prop: locale › should use the default locale if no locale is provided",
      "<NumberField /> › prop: locale › should handle locales using space as the thousands separator",
    ],
  },
  "number-field/utils/parse.test.ts": {
    nativeInternalTitles: privateControlTitles["number-field/utils/parse.test.ts"],
    sourceEdits: numberParseEdits,
    importReplacements: { "./parse": nativeControlModule("number-field/utils/parse.native.js") },
    lowerBrowserGuards: true,
    only: [
      ...privateControlTitles["number-field/utils/parse.test.ts"],
      "NumberField parse › parseNumber › parses a number",
      "NumberField parse › parseNumber › parses a number with Arabic numerals",
      "NumberField parse › parseNumber › parses percentages by default",
      "NumberField parse › parseNumber › parses percentages with Arabic numerals",
      "NumberField parse › parseNumber › parses percentages with Han numerals",
      "NumberField parse › parseNumber › parses scientific notation percentages",
      "NumberField parse › parseNumber › parses fullwidth digits and punctuation",
      "NumberField parse › parseNumber › parses Persian digits",
      "NumberField parse › parseNumber › parses permille values",
      "NumberField parse › parseNumber › strips bidi/control characters",
      "NumberField parse › parseNumber › parses scientific notation permille values",
      "NumberField parse › parseNumber › handles additional percent symbol variants",
      "NumberField parse › parseNumber › does not rescale a unit whose label contains a percent sign",
      "NumberField parse › parseNumber › treats bidi/format controls as ignorable in the middle of input",
      "NumberField parse › formatter round trip › reads back formatted values with and without a typed minus sign ($name)",
      "NumberField parse › parseNumber › does not read a hyphen inside a unit label as a minus sign",
      "NumberField parse › parseNumber › strips a label that contains a shorter label of the same format",
      "NumberField parse › parseNumber › strips a label that contains a format control character",
      "NumberField parse › parseNumber › returns null for an invalid number",
      "NumberField parse › parseNumber › returns null for Infinity-like inputs",
      "NumberField parse › parseNumber › returns null when parsing overflows to Infinity",
      "NumberField parse › parseNumber › returns null for empty and whitespace-only input",
      "NumberField parse › parseNumber › returns null for just a sign",
      "NumberField parse › parseNumber › parses an abbreviated unit label ($name)",
      "NumberField parse › parseNumber › parses the digits of the locale numbering system ($name)",
      "NumberField parse › parseNumber › reads an accounting negative without its closing parenthesis as negative",
      "NumberField parse › parseNumber › does not read parentheses as a negative without the accounting format",
      "NumberField parse › parseNumber › returns null for Infinity with explicit sign and surrounding spaces",
      "NumberField parse › parseNumber › parses a number with Han numerals",
      'NumberField parse › parseNumber › handles percentages with style: "percent"',
      "NumberField parse › parseNumber › parses prefix percentages",
      'NumberField parse › parseNumber › handles percentages with style: "unit" and unit: "percent"',
      "NumberField parse › parseNumber › strips an interleaved percent sign (1%2)",
      "NumberField parse › parseNumber › parses Persian digits with Arabic thousands and decimal characters",
      "NumberField parse › parseNumber › handles unicode minus and plus signs",
      "NumberField parse › parseNumber › parses french formatted numbers with narrow no-break space grouping",
      "NumberField parse › parseNumber › removes various Unicode space groupings (fr-FR)",
      "NumberField parse › parseNumber › handles Swiss grouping apostrophe",
      "NumberField parse › parseNumber › parses currency when options specify currency style",
      "NumberField parse › parseNumber › parses scientific notation with currency codes",
      "NumberField parse › parseNumber › parses localized scientific notation for %s",
      "NumberField parse › parseNumber › parses localized percent scientific notation with a negative exponent for %s",
      "NumberField parse › parseNumber › parses localized tiny percent scientific notation for %s",
      "NumberField parse › parseNumber › parses a localized exponent separator typed with ASCII digits",
      "NumberField parse › parseNumber › parses units when options specify unit style",
      "NumberField parse › parseNumber › collapses extra dots from mixed-locale inputs",
      "NumberField parse › parseNumber › parses number with mixed separators (FR)",
      "NumberField parse › parseNumber › parses number with mixed separators (US)",
      "NumberField parse › parseNumber › handles ASCII leading and trailing signs",
      "NumberField parse › parseNumber › supports multiple unicode minus variants",
      "NumberField parse › parseNumber › supports additional unicode plus variants",
      "NumberField parse › parseNumber › parses Arabic punctuation with ASCII digits",
      "NumberField parse › parseNumber › parses de-DE formatted numbers",
      "NumberField parse › parseNumber › parses currency prefix/suffix across locales",
      "NumberField parse › parseNumber › parses a prefix symbol followed by a space ($name)",
      "NumberField parse › parseNumber › parses typed negatives with a spaced prefix symbol",
      "NumberField parse › parseNumber › parses typed values with a period in the unit label",
      "NumberField parse › parseNumber › parses ASCII digits in a locale with non-Latin digits",
      "NumberField parse › parseNumber › parses digits from the numberingSystem option",
      "NumberField parse › parseNumber › parses accounting negatives ($name)",
      "NumberField parse › parseNumber › parses typed accounting negatives",
      "NumberField parse › parseNumber › reads the group separator of locales that only group from six digits",
      "NumberField parse › parseNumber › reads the decimal separator of the numberingSystem option",
      "NumberField parse › parseNumber › reads group separators of compact values below the abbreviation ($name)",
      "NumberField parse › parseNumber › reads a trailing minus after a complete label or Han numerals",
      "NumberField parse › parseNumber › does not read the hyphen of an unfinished exponent as a minus sign",
      "NumberField parse › parseNumber › does not read a hyphen left by a partly deleted label as a minus sign",
      "NumberField parse › parseNumber › keeps a dot typed before a separator or percent sign as the decimal",
      "NumberField parse › parseNumber › scales percent style even when a unit option is also set",
      "NumberField parse › parseNumber › keeps only the last of many dots",
      "NumberField parse › parseNumber › parses units with different formats",
      "NumberField parse › parseNumber › collapses multiple consecutive dots keeping only the last as decimal",
      "NumberField parse › parseNumber › maps the full Persian digit range",
      "NumberField parse › parseNumber › maps the full fullwidth digit range",
      "NumberField parse › parseNumber › maps the full Arabic-Indic digit range",
      "NumberField parse › parseNumber › maps the full Han digit range",
      "NumberField parse › parseNumber › maps both Han zero forms to 0",
      "NumberField parse › isNumeralChar › accepts a digit from every supported numeral system",
      "NumberField parse › isNumeralChar › rejects non-digit characters",
    ],
  },
  "otp-field/input/OTPFieldInput.test.tsx": {
    nativeTextFocus: true,
    preserveTypingFocus: true,
    textInputValueNames: ["input"],
    only: [
      "<OTPField.Input /> › renders one textbox per slot",
      "<OTPField.Input /> › marks each input as complete when all slots are filled",
      "<OTPField.Input /> › adds disabled and readonly state attributes to each slot",
      "<OTPField.Input /> › warns when aria-label is provided on the first slot without an associated label",
      "<OTPField.Input /> › does not warn for a first-slot aria-label when Field.Label is associated",
      "<OTPField.Input /> › throws a descriptive error when rendered outside <OTPField.Root>",
    ],
  },
  "otp-field/root/OTPFieldRoot.test.tsx": {
    sourceEdits: otpFieldEdits,
    nativeTextFocus: true,
    preserveTypingFocus: true,
    textInputValueNames: ["input"],
    only: [
      "<OTPField.Root /> › value handling › prop: normalizeValue › composes built-in validation and custom normalization for pasted values",
      "<OTPField.Root /> › accessibility › prop: autoComplete › applies the default autocomplete to the first slot only",
      "<OTPField.Root /> › prop: readOnly › marks every slot as readonly and prevents value changes",
      "<OTPField.Root /> › value handling › supports grouped layouts without affecting slot counting",
      "<OTPField.Root /> › value handling › prop: validationType › built-in filtering › supports alphabetic values when set to `alpha`",
      "<OTPField.Root /> › value handling › prop: validationType › built-in filtering › supports typing alphabetic values when set to `alpha`",
      "<OTPField.Root /> › value handling › prop: validationType › built-in filtering › supports alphanumeric values when set to `alphanumeric`",
      "<OTPField.Root /> › value handling › prop: normalizeValue › supports custom normalization when `validationType` is `none`",
      "<OTPField.Root /> › value handling › prop: onValueChange › fires `input-change` when typing",
      "<OTPField.Root /> › value handling › prop: onValueChange › fires `input-clear` when clearing a slot by input",
      "<OTPField.Root /> › value handling › prop: onValueInvalid › fires when typing is normalized before the OTP value updates",
      "<OTPField.Root /> › value handling › prop: onValueInvalid › fires when custom normalization removes characters",
      "<OTPField.Root /> › value handling › prop: onValueInvalid › fires when custom normalization removes characters after built-in validation",
      "<OTPField.Root /> › value handling › prop: onValueInvalid › fires when built-in validation removes characters before custom normalization expands the value",
      "<OTPField.Root /> › value handling › prop: onValueInvalid › fires when custom normalization removes all characters after built-in validation",
      "<OTPField.Root /> › value handling › prop: onValueComplete › fires when typing completes the OTP",
      "<OTPField.Root /> › value handling › prop: onValueComplete › does not fire before the OTP becomes complete",
      "<OTPField.Root /> › value handling › prop: onValueComplete › does not fire later for a stale controlled completion attempt",
      "<OTPField.Root /> › value handling › prop: onValueComplete › fires after an asynchronously accepted controlled completion",
      "<OTPField.Root /> › value handling › prop: onValueComplete › does not fire again when a controlled value changes from one complete value to another",
      "<OTPField.Root /> › accessibility › forwards root `aria-labelledby` to the group only",
      "<OTPField.Root /> › prop: disabled › disables every slot and prevents value changes",
      "<OTPField.Root /> › interactions › typing › fills consecutive slots when typing multiple characters into the first input",
      "<OTPField.Root /> › interactions › typing › replaces consecutive slots when typing multiple characters into a later input",
      "<OTPField.Root /> › Form › prop: autoSubmit › does not call flushSync inside a layout effect when auto-submitting a Base UI Form",
      "<OTPField.Root /> › Form › prop: autoSubmit › blocks invalid Base UI Form auto-submit without calling flushSync inside a layout effect",
      "<OTPField.Root /> › [data-focused] without a blur event › is removed when the focused field becomes disabled",
      "<OTPField.Root /> › [data-focused] without a blur event › is removed when the focused field unmounts",
      "<OTPField.Root /> › [data-focused] without a blur event › is removed when the focused slot unmounts but its field remains",
      "<OTPField.Root /> › updates standalone filled and focused state on the root",
      "<OTPField.Root /> › sets `data-complete` when all slots are filled",
      "<OTPField.Root /> › warns when length does not match the rendered input count",
      "<OTPField.Root /> › warns with singular input wording when one input is rendered",
      "<OTPField.Root /> › warns when length is not a positive integer (%p)",
    ],
  },
  "radio-group/RadioGroup.test.tsx": {
    lowerBrowserGuards: true,
    nativeTextFocus: true,
    preserveTypingFocus: true,
    textInputValueNames: ["input"],
    nativeClicks: true,
    sourceEdits: radioGroupEdits,
    only: [
      "<RadioGroup /> › Form › excludes a disabled selected radio from onFormSubmit to match native form data",
      "<RadioGroup /> › Form › includes a selected radio again when it is re-enabled before form submission",
      "<RadioGroup /> › Form › excludes an initially disabled selected radio from onFormSubmit to match native form data",
      "<RadioGroup /> › Form › projects an enabled selected radio, matching native form data",
      "<RadioGroup /> › Form › excludes a radio disabled through an ancestor <fieldset disabled> to match native form data",
      "<RadioGroup /> › Form › includes a selected radio after its ancestor fieldset is enabled",
      "<RadioGroup /> › Form › submits null when the selected radio in a required group is disabled, matching native validity",
      "<RadioGroup /> › Form › includes a context-portaled radio without native form association in onFormSubmit",
      "<RadioGroup /> › Form › includes a group fully portaled outside the form element in onFormSubmit",
      "<RadioGroup /> › Form › clears external errors on change",
      "<RadioGroup /> › Form › appends the id attribute of the error to aria-describedby of individual radios",
      "<RadioGroup /> › points inputRef to the checked radio input when present",
      "<RadioGroup /> › supports inputRef as a function",
      "<RadioGroup /> › does not detach a stable inputRef callback on unrelated re-renders",
      "<RadioGroup /> › transfers the current input when the object inputRef changes",
      "<RadioGroup /> › detaches the previous callback inputRef when it changes (cleanup: %s)",
      "<RadioGroup /> › cleans up inputRef bindings when selecting, clearing, and unmounting",
      "<RadioGroup /> › detaches inputRef when an initially disabled radio is enabled and then unmounted",
      "<RadioGroup /> › skips disabled radios when assigning inputRef",
      "<RadioGroup /> › Field › prop: validationMode › onSubmit",
      "<RadioGroup /> › Form › triggers native HTML validation on submit",
      "<RadioGroup /> › Form › submits null to onFormSubmit when no radio is selected",
      "<RadioGroup /> › Form › unblocks submission after every radio in the group unmounts",
      "<RadioGroup /> › Form › runs the custom validator after every radio in the group unmounts",
      "<RadioGroup /> › Form › clears required validation when a value is selected",
      "<RadioGroup /> › Form › validates when inputRef is a function",
      "<RadioGroup /> › extra props › can override the built-in attributes",
      "<RadioGroup /> › prop: id › is forwarded to the root element",
      "<RadioGroup /> › prop: onValueChange › should call onValueChange when an item is clicked",
      "<RadioGroup /> › prop: disabled › should not have the aria attribute when `disabled` is not set",
      "<RadioGroup /> › prop: disabled › should not change its state when clicked",
      "<RadioGroup /> › prop: readOnly › should not change its state when clicked",
      "<RadioGroup /> › should place the style hooks on the root and subcomponents",
      "<RadioGroup /> › style hooks › should apply data-checked and data-unchecked to radio root and indicator",
      "<RadioGroup /> › Field › [data-focused] without a blur event › is removed when the focused group becomes disabled",
      "<RadioGroup /> › Field › [data-focused] without a blur event › is removed when the focused group unmounts",
      "<RadioGroup /> › Field › [data-focused] without a blur event › is removed when the focused radio unmounts but its group remains",
      "<RadioGroup /> › Field › [data-focused] without a blur event › is not acquired when a radio inherits disabled from Field.Item",
      "<RadioGroup /> › Field › Field.Root › should receive disabled prop from Field.Root",
      "<RadioGroup /> › Field › Field.Root › revalidates when the controlled value changes externally",
    ],
  },
  "radio/root/RadioRoot.test.tsx": {
    sourceEdits: choiceRootEdits,
    nativeTextFocus: true,
    preserveTypingFocus: true,
    textInputValueNames: ["input"],
    only: [
      "<Radio.Root /> › does not forward `value` prop",
      "<Radio.Root /> › prop: disabled › does not acquire the field focused state when focused programmatically",
      "<Radio.Root /> › sets checked and unchecked data attributes",
      "<Radio.Root /> › allows `null` value",
      "<Radio.Root /> › prop: readOnly › acquires the field focused state on focus",
    ],
  },
  "scroll-area/content/ScrollAreaContent.test.tsx": [
    "<ScrollArea.Content /> › throws a descriptive error when rendered outside <ScrollArea.Viewport>",
  ],
  "scroll-area/scrollbar/ScrollAreaScrollbar.test.tsx": {
    only: [
      "<ScrollArea.Scrollbar /> › is hidden from the accessibility tree by default",
      "<ScrollArea.Scrollbar /> › allows overriding aria-hidden",
      "<ScrollArea.Scrollbar /> › sets the orientation data attribute",
      "<ScrollArea.Scrollbar /> › supports a custom scrollbar renderer that does not forward its ref",
    ],
  },
  "scroll-area/thumb/ScrollAreaThumb.test.tsx": {
    only: [
      "<ScrollArea.Thumb /> › throws a descriptive error when rendered outside <ScrollArea.Scrollbar>",
    ],
  },
  "scroll-area/viewport/ScrollAreaViewport.test.tsx": [
    "<ScrollArea.Viewport /> › throws a descriptive error when rendered outside <ScrollArea.Root>",
  ],
  "slider/control/SliderControl.test.tsx": {
    sourceEdits: sliderEdits,
    lowerBrowserGuards: true,
    only: [
      "<Slider.Control /> › does not apply a tabIndex by default",
      "<Slider.Control /> › does not resurrect a removed thumb value when the range shrinks mid-drag",
      "<Slider.Control /> › clears cached interaction state when the controlled range grows mid-drag",

      "<Slider.Control /> › moves the first of several thumbs stacked at the maximum",
      "<Slider.Control /> › clears the grabbed offset when swapping to a thumb that is not rendered",
      "<Slider.Control /> › ignores a drag when collision behavior cannot satisfy the minimum distance",
      "<Slider.Control /> › accounts for the thumb size when pressing an inset $name control",
      "<Slider.Control /> › preserves single-element array values on track press",
      "<Slider.Control /> › does not commit a stale value when the range shrinks mid-drag and the pressed thumb stays valid",
      "<Slider.Control /> › throws a descriptive error when rendered outside <Slider.Root>",
    ],
  },
  "slider/label/SliderLabel.test.tsx": {
    sourceEdits: sliderEdits,
    only: [
      "<Slider.Label /> › prop: render › labels the thumb with the id of the render element",
      "<Slider.Label /> › prop: render › does not reference a missing id when the render element removes it",
    ],
  },
  "slider/root/SliderRoot.test.tsx": {
    lowerBrowserGuards: true,
    nativeTextFocus: true,
    preserveTypingFocus: true,
    textInputValueNames: ["input"],
    sourceEdits: sliderFormEdits,
    omitSetup: ["beforeAll", "afterAll"],
    omitDeclarations: ["pointerCaptureDescriptors", "isWebKit", "isBlink"],
    only: [
      "<Slider.Root /> › ARIA attributes › should update aria-valuenow",
      "<Slider.Root /> › ARIA attributes › should set default aria-valuetext on range slider thumbs",
      "<Slider.Root /> › prop: max › sets the max attribute on the input",
      "<Slider.Root /> › prop: min › sets the min attribute on the input",
      "<Slider.Root /> › prop: min › clamps range values that fall outside the min and max bounds",
      "<Slider.Root /> › prop: onValueCommitted › array value",
      "<Slider.Root /> › prop: onValueChange › provides the change reason for input events",

      "<Slider.Root /> › prop: disabled › does not change a single disabled thumb when pressing the track",
      "<Slider.Root /> › prop: disabled › does not select a disabled thumb when pressing the track",
      "<Slider.Root /> › prop: onValueCommitted › does not commit when thumb press leaves the value unchanged",
      "<Slider.Root /> › prop: onValueChange › is called when clicking on the control",
      "<Slider.Root /> › prop: onValueChange › provides the change reason for track presses",
      "<Slider.Root /> › prop: onValueChange › drags the intended thumb when 3 thumbs are present",
      "<Slider.Root /> › prop: onValueChange › should fire only when the value changes",
      "<Slider.Root /> › prop: onValueChange › onValueCommitted is called with the same value as the latest onValueChange when pointerUp occurs at a different location than onValueChange",
      "<Slider.Root /> › Form › form submission › submits clamped range slider values to onFormSubmit",
      "<Slider.Root /> › Form › form submission › submits a clamped single-thumb slider value to onFormSubmit",
      "<Slider.Root /> › Field › prop: validate › receives an array value for range sliders",
      "<Slider.Root /> › prop: disabled › should render data-disabled on all subcomponents",
      "<Slider.Root /> › prop: orientation › sets the data-orientation attribute",
      "<Slider.Root /> › prop: step › supports non-integer values",
      "<Slider.Root /> › prop: min › should use min as the step origin",
      "<Slider.Root /> › prop: onValueCommitted › does not commit a canceled change",
      "<Slider.Root /> › prop: format › formats the value",
      "<Slider.Root /> › prop: format › recomputes the thumb aria text when the format option changes",
      "<Slider.Root /> › prop: format › formats range values",
      "<Slider.Root /> › prop: locale › sets the locale when formatting a single value",
      "<Slider.Root /> › prop: locale › sets the locale when formatting a range value",
      "<Slider.Root /> › Field › should receive disabled prop from Field.Root",
      "<Slider.Root /> › Field › [data-touched]",
      "<Slider.Root /> › Field › [data-focused]",
      "<Slider.Root /> › Field › [data-focused] without a blur event › is removed when the focused thumb becomes disabled",
      "<Slider.Root /> › Field › [data-focused] without a blur event › is removed when the focused thumb unmounts",
      "<Slider.Root /> › Field › [data-focused] without a blur event › is kept when focus moved to a sibling before the first thumb is disabled",
      "<Slider.Root /> › Field › [data-focused] without a blur event › is kept when a sibling thumb is disabled or unmounted",
      "<Slider.Root /> › Field › prop: validate › validationMode=onBlur preserves single-element array values",
      "<Slider.Root /> › Field › Field.Label",
      "<Slider.Root /> › Field › Slider.Label",
      "<Slider.Root /> › Field › does not set aria-labelledby when getAriaLabel is provided",
      "<Slider.Root /> › Field › does not set fallback aria-labelledby when no label is rendered",
      "<Slider.Root /> › Field › updates Slider.Label linkage when root id changes",
    ],
  },
  "slider/value/SliderValue.test.tsx": {
    only: [
      "<Slider.Value /> › renders a single value",
      "<Slider.Value /> › renders a range",
      "<Slider.Value /> › renders all thumb values",
      "<Slider.Value /> › recomputes the formatted output when the format option changes",
      "<Slider.Value /> › prop: children › accepts a render function",
    ],
  },
  "switch/root/SwitchRoot.test.tsx": {
    sourceEdits: choiceRootEdits,
    lowerBrowserGuards: true,
    nativeTextFocus: true,
    preserveTypingFocus: true,
    textInputValueNames: ["input"],
    nativeClicks: true,
    only: [
      "<Switch.Root /> › Form › should include the switch value in form submission, matching native checkbox behavior",
      "<Switch.Root /> › Form › submits to an external form when `form` is provided",
      "<Switch.Root /> › Form › submits uncheckedValue to an external form when off",
      "<Switch.Root /> › Form › does not submit uncheckedValue when disabled",
      "<Switch.Root /> › Form › should submit uncheckedValue when switch is off and uncheckedValue is specified",
      "<Switch.Root /> › Form › should submit custom uncheckedValue when switch is off",
      "<Switch.Root /> › Form › submits custom value and uncheckedValue across an off/on/off cycle",
      "<Switch.Root /> › Form › preserves Field validation props through canceled changes, submit, and reset",
      "<Switch.Root /> › prop: disabled › should not have the `disabled` attribute when `disabled` is not set",
      "<Switch.Root /> › Field › Field.Description",
      "<Switch.Root /> › Form › triggers native HTML validation on submit",
      "<Switch.Root /> › Field › prop: validationMode=onSubmit",
      "<Switch.Root /> › interactions › should change its state when clicked",
      "<Switch.Root /> › interactions › should update its state when changed from outside",
      "<Switch.Root /> › extra props › should override the built-in attributes",
      "<Switch.Root /> › prop: onCheckedChange › should call onCheckedChange when clicked",
      "<Switch.Root /> › prop: onClick › should call onClick when clicked",
      "<Switch.Root /> › prop: disabled › should not change its state when clicked",
      "<Switch.Root /> › prop: readOnly › should not change its state when clicked",
      "<Switch.Root /> › should place the style hooks on the root and the thumb",
      "<Switch.Root /> › Form › clears external errors on change",
      "<Switch.Root /> › Field › should receive disabled prop from Field.Root",
      "<Switch.Root /> › Field › [data-touched]",
      "<Switch.Root /> › Field › [data-dirty]",
      "<Switch.Root /> › Field › [data-filled] › adds [data-filled] attribute when checked after being initially unchecked",
      "<Switch.Root /> › Field › [data-filled] › clears [data-filled] when a controlled switch remounts unchecked",
      "<Switch.Root /> › Field › [data-filled] › removes [data-filled] attribute when unchecked after being initially checked",
      "<Switch.Root /> › Field › [data-focused]",
      "<Switch.Root /> › Field › does not set [data-focused] when disabled",
      "<Switch.Root /> › Field › [data-focused] without a blur event › is removed when the focused switch becomes disabled",
      "<Switch.Root /> › Field › [data-focused] without a blur event › is removed when the focused switch unmounts",
      "<Switch.Root /> › Field › prop: validationMode=onChange",
      "<Switch.Root /> › Field › validates once when changed by the user",
      "<Switch.Root /> › Field › revalidates when a controlled value changes externally",
      "<Switch.Root /> › Field › prop: validationMode=onBlur",
    ],
  },
  "switch/thumb/SwitchThumb.test.tsx": {
    only: ["<Switch.Thumb /> › throws a descriptive error when rendered outside <Switch.Root>"],
  },
};

const fieldsetLegendHydration =
  "<Fieldset.Legend /> › sets `aria-labelledby` after hydration without a custom legend id";

const subtreeOverflow =
  "<ScrollArea.Viewport /> › subtree animations › recomputes overflow after a subtree animation finishes with %s";
const detachedViewportAnimation =
  "<ScrollArea.Viewport /> › subtree animations › ignores an animation finishing after its viewport unmounts";

const scrollAreaSizingAudit = [
  {
    line: 106,
    title: "sizing › recomputes thumb size when becoming visible without requiring scroll",
    browserBoundary:
      "The web assertion reads a CSS custom property. UIKit measures the visible thumb directly.",
  },
  {
    line: 147,
    title:
      "sizing › shows scrollbars after mount compute before the first ResizeObserver measurement",
    browserBoundary:
      "The stock native track mounts before its layout event is delivered. The original pauses ResizeObserver and reads CSS visibility.",
  },
  {
    line: 176,
    title: "sizing › shows keepMounted scrollbar track and thumb after mount compute",
    browserBoundary:
      "The stock kept-mounted track and sized thumb are measured before and after delivery of track layout. CSS visibility and ResizeObserver scheduling are browser checks.",
  },
  {
    line: 264,
    title:
      "sizing › clears corner, overflow attributes, and metrics when content stops overflowing",
    browserBoundary:
      "Physical offsets, extents and public native flags verify the reset and regrowth. The browser serializes edge distances into CSS custom properties.",
  },
  {
    line: 361,
    title: "sizing › should not add padding for overlay scrollbars",
    retained: true,
    browserBoundary:
      "Both stock scroll hosts preserve the measured viewport and content size. Literal CSS padding on the DOM wrapper was measured separately in the retained browser run.",
  },
  {
    line: 386,
    title: "sizing › accounts for scrollbar padding",
    retained: true,
    remaining:
      "Native tracks reserve an eight-point corner. Their measured thumbs are 35⅓ points with eight-point clearance at both ends. The browser's CSS length is 36.8px.",
  },
  {
    line: 428,
    title: "sizing › accounts for scrollbar margin",
    retained: true,
    remaining:
      "Yoga reserves 11 points at the leading edge and 19 at the trailing edge, including the native corner. The 140⅓-point thumb follows the resulting 360-point track. The browser's CSS length is 143.52px.",
  },
  {
    line: 470,
    title: "sizing › accounts for thumb margin",
    retained: true,
    remaining:
      "The mounted thumb has eight points of clearance at both ends and measures 35⅓ points on the corner-adjusted track. The browser's CSS length is 36.8px.",
  },
  {
    line: 561,
    title:
      "overflow data attributes › measures content mounted after the viewport initial measurement",
    remaining:
      "The mounted native viewport gains both overflow flags after late content appears and clears them again when it shrinks. The browser's automatic tabIndex change from -1 to 0 has no stock ScrollView equivalent.",
  },
  {
    line: 773,
    title: "overflow data attributes › respects overflowEdgeThreshold and exposes scroll metrics",
    browserBoundary:
      "Stock callbacks and content frames give the exact 35-point start distance and the 765-point remaining extent. The browser serializes those distances into CSS custom properties.",
  },
];
const scrollAreaSizingTitle = (title) => `<ScrollArea.Root /> › ${title}`;

const dedicatedCases = {
  "fieldset/root/FieldsetRoot.test.tsx": {
    "fieldset-server.native.test.tsx": ["<Fieldset.Root /> › sets the native disabled attribute"],
  },
  "number-field/utils/getViewportRect.test.ts": {
    "number-field-viewport-rect.native.test.tsx": [
      "pads the element rect by half the teleport distance",
      "collapses to the element rect for a zero teleport distance",
      "falls back to the document element without a visual viewport",
    ].map((name) => ({
      title: `getViewportRect › ${name}`,
      coverageScope: "native-internal",
    })),
  },
  "fieldset/legend/FieldsetLegend.test.tsx": {
    "fieldset-server.native.test.tsx": [
      "<Fieldset.Legend /> › does not set `aria-labelledby` during SSR when legend is absent",
      fieldsetLegendHydration,
    ],
  },
  ...choiceControls.dedicatedCases,
  "number-field/input/NumberFieldInput.test.tsx": {
    "number-field-form.native.test.tsx": [
      "<NumberField.Input /> › allows overriding the form provided by the root",
    ],
    "number-field-keys.native.test.tsx": [
      "<NumberField.Input /> › allows unicode plus/minus, permille and fullwidth digits on keydown when formatted as percent",
      "<NumberField.Input /> › blocks percent and permille symbols on keydown when not formatted as percent",
      "<NumberField.Input /> › allows parentheses on keydown only for accounting formats that accept negatives ($name)",
      "<NumberField.Input /> › applies locale-aware decimal/group gating (de-DE)",
      "<NumberField.Input /> › allows space key when locale uses space-like grouping (pl-PL)",
      "<NumberField.Input /> › single sign character › blocks a second minus sign when the existing one is not selected",
      "<NumberField.Input /> › single sign character › allows a minus sign that replaces the selected existing sign",
      "<NumberField.Input /> › single sign character › allows a minus sign when the whole value is selected",
      "<NumberField.Input /> › focus selection › keeps the selection the browser set when focus moves into the input",
    ],
    "number-field-input.native.test.tsx": [
      "<NumberField.Input /> › does not report a change when blurring a NaN value",
      "<NumberField.Input /> › consumer-prevented defaults › ignores a change whose native default was already prevented",
    ],
  },
  "number-field/root/useNumberFieldStepperButton.test.tsx": {
    "number-field-pointer-hold.native.test.tsx": [
      "useNumberFieldStepperButton › <$name /> › dirty input › steps when input is dirty but not blurred (pointerdown)",
      "useNumberFieldStepperButton › <$name /> › press and hold › steps continuously when holding pointerdown",
      "useNumberFieldStepperButton › <$name /> › press and hold › does not step twice with pointerdown and click",
      "useNumberFieldStepperButton › <$name /> › press and hold › does not commit a stale value when the first hold tick is canceled after dirty input",
    ],
    "number-field-hold.native.test.tsx": [
      "useNumberFieldStepperButton › <$name /> › dirty input › ignores non-primary pointer buttons",
      "useNumberFieldStepperButton › <$name /> › touch › treats pen pointer as touch-like",
      "useNumberFieldStepperButton › <$name /> › press and hold › stops stepping after mouseleave",
      "useNumberFieldStepperButton › <$name /> › press and hold › starts stepping again after mouseleave then mouseenter",
      "useNumberFieldStepperButton › <$name /> › press and hold › does not start stepping again after mouseleave then mouseenter after pointerup",
      "useNumberFieldStepperButton › <$name /> › press and hold › cancels an active mouse press-and-hold interaction when disabled",
      "useNumberFieldStepperButton › <$name /> › press and hold › removes the global release listener when unmounted during a hold",
      "useNumberFieldStepperButton › <$name /> › touch › always steps on quick touch ($order, before TOUCH_TIMEOUT)",
      "useNumberFieldStepperButton › <$name /> › touch › fires onValueCommitted once on first soft tap (touch)",
      "useNumberFieldStepperButton › <$name /> › press and hold › cancels the compatibility click from a touch press when disabled",
      "useNumberFieldStepperButton › <$name /> › disabled and read-only states › does not step when the button is disabled",
      "useNumberFieldStepperButton › <$name /> › press and hold › stops calling onValueChange once the boundary is reached",
      "useNumberFieldStepperButton › <$name /> › press and hold › commits on release after a hold reaches the boundary",
    ],
  },
  "field/control/FieldControl.test.tsx": {
    "field-validation.native.test.tsx": [
      "<Field.Control /> › does not clear errors or validate when change is prevented",
      "<Field.Control /> › validates when Enter does not implicitly submit the form",
      "<Field.Control /> › validates the latest value when Enter does not submit the form",
      "<Field.Control /> › validates when a disabled submit button blocks implicit submission",
      "<Field.Control /> › validates once when Enter implicitly submits a form",
      "<Field.Control /> › id › updates the label association when the control is swapped",
    ],
  },
  "field/error/FieldError.test.tsx": {
    "component-presence-animation.native.test.tsx": [
      "<Field.Error /> › animations › triggers enter animation via data-starting-style when mounting",
      "<Field.Error /> › animations › applies data-ending-style before unmount",
    ],
    "field-validation.native.test.tsx": [
      "<Field.Error /> › prop: match › renders Form error arrays as a list",
      "<Field.Error /> › prop: match › renders single-item Form error arrays as text",
      "<Field.Error /> › prop: match › renders client validation error arrays as a list",
      "<Field.Error /> › prop: render › describes the control with the id of the render element",
      "<Field.Error /> › prop: render › does not unwrap a pending lazy render element while hidden",
    ],
  },
  "field/root/FieldRoot.test.tsx": {
    "field-programmatic-focus.native.test.tsx": [
      "<Field.Root /> › defaultValue behavior › should not reset to defaultValue when input value is programmatically changed and then focused",
      "<Field.Root /> › defaultValue behavior › should not reset to defaultValue when input value is programmatically changed to non-empty value and then focused",
    ],
    "field-validation.native.test.tsx": [
      "<Field.Root /> › updates label association when replacing one control with another",
      "<Field.Root /> › drops a stale explicit id when an id-less control replaces the control that owned it",
      "<Field.Root /> › re-associates the label when a CheckboxGroup is replaced by another control",
      "<Field.Root /> › updates label associations when the control id changes",
      "<Field.Root /> › falls back to a generated id when the control id is removed",
      "<Field.Root /> › preserves label association without looping when a control is unmounted and remounted",
      "<Field.Root /> › preserves a non-native label association when a control is unmounted and remounted",
      "<Field.Root /> › keeps an explicit control id while the subtree is hidden",
      "<Field.Root /> › keeps the group label suppressed while its subtree is hidden",
      "<Field.Root /> › prop: validate › async validation pending state › retires a stale native error to neutral once the constraint passes again",
      "<Field.Root /> › prop: validationMode › onBlur › does not publish errors while `valueMissing` is suppressed",
      "<Field.Root /> › prop: validateDebounceTime › keeps the published error when async validation rejects",
      "<Field.Root /> › custom validity ownership › clears the message it set itself",
      "<Field.Root /> › custom validity ownership › clears its own message on an input that became disabled",
      "<Field.Root /> › custom validity ownership › does not adopt a native message as the message it displaced",
    ],
  },
  "scroll-area/thumb/ScrollAreaThumb.test.tsx": {
    "scroll-area-thumb-contacts.native.test.tsx": [
      "<ScrollArea.Thumb /> › clears scrolling state on pointer cancel without releasing stale capture",
      "<ScrollArea.Thumb /> › scroll snap › lets a new pointer take over when capture was silently dropped",
      "<ScrollArea.Thumb /> › scroll snap › ignores non-primary pointer presses",
    ],
    "scroll-area.native.test.tsx": [
      "<ScrollArea.Thumb /> › data-scrolling attribute › adds [data-scrolling] attribute when viewport is scrolled in the correct direction",
    ],
    "scroll-area-gestures.native.test.tsx": [
      "<ScrollArea.Thumb /> › handles a thumb gesture when no viewport is mounted",
      "<ScrollArea.Thumb /> › handles the scrollbar unmounting from a user pointer-move callback",
      "<ScrollArea.Thumb /> › handles the viewport unmounting from a user pointer-up callback",
      "<ScrollArea.Thumb /> › horizontal dragging › updates LTR scroll position and pointer capture state",
      "<ScrollArea.Thumb /> › horizontal dragging › uses the negative RTL range and clears scrolling on pointer cancel",
      "<ScrollArea.Thumb /> › ends a drag whose release was missed instead of scrolling on hover",
      "<ScrollArea.Thumb /> › clears horizontal scrolling state on pointer cancel",
      "<ScrollArea.Thumb /> › scroll snap › disables viewport scroll snap while dragging and restores it on release",
      "<ScrollArea.Thumb /> › scroll snap › restores viewport scroll snap on pointer cancel",
      "<ScrollArea.Thumb /> › scroll snap › ignores a second pointer while a drag is active",
    ],
  },
  "scroll-area/scrollbar/ScrollAreaScrollbar.test.tsx": {
    "scroll-area-wheel.native.test.tsx":
      Object.keys(scrollbarWheelOriginals).map(scrollbarWheelTitle),
    "scroll-area-thumb-contacts.native.test.tsx": [
      "<ScrollArea.Scrollbar /> › data-hovering attribute › adds [data-hovering] when the synthetic pointer target differs from the native path",
      "<ScrollArea.Scrollbar /> › track pointer down › ignores non-primary pointer presses",
      "<ScrollArea.Scrollbar /> › track pointer down › ignores thumb clicks when the native path differs from the synthetic target",
      "<ScrollArea.Scrollbar /> › track mouse down › cancels a $name press on the track so focus stays on the active element",
      "<ScrollArea.Scrollbar /> › track mouse down › cancels the press on the thumb so focus stays on the active element",
    ],
    "scroll-area-gestures.native.test.tsx": [
      "<ScrollArea.Scrollbar /> › track pointer down › handles a track press when no viewport is mounted",
      "<ScrollArea.Scrollbar /> › track pointer down › does not start a track gesture without a thumb",
      "<ScrollArea.Scrollbar /> › track pointer down › marks the scroll area as scrolling when pressing the track",
      "<ScrollArea.Scrollbar /> › track pointer down › clears track drag state on pointer cancel",
      "<ScrollArea.Scrollbar /> › track click by axis › scrolls down when clicking below the thumb on a vertical track",
      "<ScrollArea.Scrollbar /> › track click by axis › scrolls right when clicking the end of a horizontal LTR track",
      "<ScrollArea.Scrollbar /> › track click by axis › scrolls into the negative RTL range when clicking a horizontal RTL track",
      "<ScrollArea.Scrollbar /> › scroll snap on track press › does not snap the initial jump-to-click position",
      "<ScrollArea.Scrollbar /> › non-positive thumb offset › does not jump the scroll when dragging a thumb that fills the track",
      "<ScrollArea.Scrollbar /> › non-positive thumb offset › does not jump the scroll when dragging a thumb taller than the track",
      "<ScrollArea.Scrollbar /> › non-positive thumb offset › does not jump the scroll when clicking a track whose thumb fills the track",
      "<ScrollArea.Scrollbar /> › non-positive thumb offset › does not jump the scroll when clicking a track whose thumb is taller than the track",
    ],
    "scroll-area.native.test.tsx": [
      "<ScrollArea.Scrollbar /> › data-scrolling attribute › adds [data-scrolling] attribute when viewport is scrolled in the correct direction",
      "<ScrollArea.Scrollbar /> › data-hovering attribute › detects a viewport that is already hovered on mount",
      "<ScrollArea.Scrollbar /> › data-hovering attribute › does not enter hover state for touch pointers",
      "<ScrollArea.Scrollbar /> › data overflow attributes (scrollbars) › applies data attributes on vertical and horizontal scrollbars",
    ],
  },
  "number-field/increment/NumberFieldIncrement.test.tsx": {
    "number-field-hold.native.test.tsx": [
      "<NumberField.Increment /> › press and hold › stops the hold on release when an ancestor stops pointerup propagation",
      "<NumberField.Increment /> › places the caret at the end of the input when a mouse press focuses it",
      "<NumberField.Increment /> › press and hold › treats a touch press with several small moves as a tap",
      "<NumberField.Increment /> › press and hold › starts the hold once a touch press settles and ignores the compatibility click",
      "<NumberField.Increment /> › press and hold › does not start the hold when the touch moves like a scroll",
    ],
  },
  "number-field/scrub-area/NumberFieldScrubArea.test.tsx": {
    "number-field-scrub.native.test.tsx": [
      "<NumberField.ScrubArea /> › React.Activity › does not resume scrubbing when a hidden scrub area is revealed again",
      "<NumberField.ScrubArea /> › should fire onClick once when clicked without scrubbing",
      "<NumberField.ScrubArea /> › should fire onClick on child elements",
      "<NumberField.ScrubArea /> › has presentation role",
      "<NumberField.ScrubArea /> › touch input › blocks scrolling for a single-touch scrub",
      "<NumberField.ScrubArea /> › touch input › leaves multi-touch gestures such as pinch-zoom to the browser",
      "<NumberField.ScrubArea /> › pointerdown guards › does not start scrubbing when the field is read-only",
      "<NumberField.ScrubArea /> › pointerdown guards › keeps a selection the consumer sets in onFocus when a mouse press focuses the input",
      "<NumberField.ScrubArea /> › should increment or decrement the value when scrubbing with the pointer",
      "<NumberField.ScrubArea /> › clears the root scrubbing state when the scrub area unmounts mid-scrub",
      "<NumberField.ScrubArea /> › syncs the visible input value when scrubbing after pasting",
      "<NumberField.ScrubArea /> › calls onValueChange while scrubbing and onValueCommitted on pointerup",
      "<NumberField.ScrubArea /> › ignores pointer movement once the scrub has ended",
      "<NumberField.ScrubArea /> › prop: pixelSensitivity › does not change the value for a zero-distance move when sensitivity is 0",
      "<NumberField.ScrubArea /> › prop: pixelSensitivity › should only increment if the pointer movement was greater than or equal to the value",
    ],
    "controls-lifecycle.native.test.tsx": [
      "<NumberField.ScrubArea /> › prop: direction › scrubs on vertical movement when direction is vertical",
      "<NumberField.ScrubArea /> › prop: direction › should only scrub if the pointer moved in the given direction",
    ],
    "number-field-scrub-cursor.native.test.tsx": [
      "<NumberField.ScrubArea /> › pointerdown guards › ignores non-primary pointer buttons",
      "<NumberField.ScrubArea /> › prop: teleportDistance › wraps the virtual cursor around the allowed bounds",
    ],
  },
  "number-field/scrub-area-cursor/NumberFieldScrubAreaCursor.test.tsx": {
    "controls-lifecycle.native.test.tsx": [
      "<NumberField.ScrubAreaCursor /> › has presentation role",
      "<NumberField.ScrubAreaCursor /> › throws a descriptive error when rendered outside <NumberField.ScrubArea>",
      "<NumberField.ScrubAreaCursor /> › does not render when using touch input",
    ],
    "number-field-scrub-cursor.native.test.tsx": [
      "<NumberField.ScrubAreaCursor /> › renders when using mouse input",
      "<NumberField.ScrubAreaCursor /> › only renders a cursor for the active scrub area",
    ],
  },
  "radio/indicator/RadioIndicator.test.tsx": {
    "controls-lifecycle.native.test.tsx": [
      "<Radio.Indicator /> › should remove the indicator when there is no exit animation defined",
    ],
  },
  "checkbox/root/CheckboxRoot.test.tsx": {
    ...choiceControls.dedicatedCases["checkbox/root/CheckboxRoot.test.tsx"],
    "choice-cancel.native.test.tsx": [
      "<Checkbox.Root /> › interactions › does not update its state when onCheckedChange cancels the event",
    ],
  },
  "switch/root/SwitchRoot.test.tsx": {
    ...choiceControls.dedicatedCases["switch/root/SwitchRoot.test.tsx"],
    "choice-cancel.native.test.tsx": [
      "<Switch.Root /> › prop: onCheckedChange › does not change state when canceled via a root click",
    ],
  },
  "form/Form.test.tsx": {
    "form-invalid-selection.native.test.tsx": [
      "<Form /> › blocks submit and focuses the first invalid field across custom and native validation",
    ],
    "form.native.test.tsx": [
      "<Form /> › keeps the registration-order focus fallback stable across disconnected trees",
      "<Form /> › unmounted fields should be removed from the form",
      "<Form /> › excludes disabled fieldset fields from validation and onFormSubmit values",
    ],
  },
  "radio-group/RadioGroup.test.tsx": {
    ...choiceControls.dedicatedCases["radio-group/RadioGroup.test.tsx"],
    "radio-group-field.native.test.tsx": [
      "<RadioGroup /> › Field › [data-focused] without a blur event › is kept when a previously focused radio unmounts after focus moves to a sibling",
      "<RadioGroup /> › Field › [data-focused] without a blur event › is not acquired when focus lands on a disabled radio",
      "<RadioGroup /> › Field › [data-focused] without a blur event › is not reacquired when a radio disabled while focused is refocused",
      "<RadioGroup /> › Field › [data-focused] without a blur event › is reacquired when a radio that kept focus while disabled is re-enabled",
      "<RadioGroup /> › Field › [data-focused] without a blur event › is reacquired when an arrow key moves focus from a disabled radio to an enabled sibling",
      "<RadioGroup /> › Field › prop: validationMode › onBlur validates only when focus leaves the group",
    ],
    "radio-group.native.test.tsx": [
      "<RadioGroup /> › points inputRef to the first radio input when nativeButton wraps a button",
      "<RadioGroup /> › should return null when no radio is selected (matching native behavior)",
      "<RadioGroup /> › should return null in form data when no radio is selected",
      "<RadioGroup /> › should include selected radio value in form data",
      "<RadioGroup /> › does not forward `value` prop",
      "<RadioGroup /> › Fieldset › keeps inputRef available after an ancestor fieldset is enabled",
      "<RadioGroup /> › Form › submits to an external form when `form` is provided",
      "<RadioGroup /> › Form › omits a radio associated to another form via the `form` prop",
      "<RadioGroup /> › Form › focuses the first enabled radio when all radios start disabled",
      "<RadioGroup /> › Form › validates and focuses the first radio after its ancestor fieldset is enabled",
      "<RadioGroup /> › allows reading inputRef.current in an effect",
      "<RadioGroup /> › keeps inputRef pointing to the first radio when the value is cleared",
      "<RadioGroup /> › detaches inputRef when its current radio unmounts",
      "<RadioGroup /> › detaches inputRef when a radio selected after mount unmounts",
      "<RadioGroup /> › prop: onValueChange › does not change state when canceled via a root click",
    ],
  },
  "otp-field/input/OTPFieldInput.test.tsx": {
    "otp-composition.native.test.tsx": [
      "<OTPField.Input /> › does not commit a composition that ends after the field becomes $prop",
      "<OTPField.Input /> › reports characters rejected from a committed IME composition",
      "<OTPField.Input /> › ignores keyboard commands while a composition is buffered",
      "<OTPField.Input /> › commits an IME composition once on compositionend instead of per intermediate change",
    ],
    "otp-slot-names.native.test.tsx": [
      "<OTPField.Input /> › keeps the shared label on the first slot even if an aria-label is provided",
    ],
    "otp-input.native.test.tsx": [
      "<OTPField.Input /> › selects the slot value on mousedown",
      "<OTPField.Input /> › allows a composed mousedown handler to prevent focus",
      "<OTPField.Input /> › allows a composed focus handler to prevent internal focus state",
      "<OTPField.Input /> › allows a composed blur handler to preserve internal focus state",
      "<OTPField.Input /> › keeps arrow and home/end navigation working in readonly mode",
      "<OTPField.Input /> › blocks Delete and Backspace from changing the value in readonly mode",
      "<OTPField.Input /> › blocks paste from changing the value in readonly mode",
      "<OTPField.Input /> › allows tabbing out of the field from the active slot",
      "<OTPField.Input /> › applies the Field label to every slot",
      "<OTPField.Input /> › moves focus with arrow keys",
      "<OTPField.Input /> › moves focus with arrow keys in RTL",
      "<OTPField.Input /> › moves focus to the field boundary with %s",
      "<OTPField.Input /> › stops propagation when ArrowDown moves focus to the empty end slot",
      "<OTPField.Input /> › keeps focus on the empty end slot with ArrowDown",
      "<OTPField.Input /> › keeps focus on the final slot with ArrowDown when the value is complete",
      "<OTPField.Input /> › moves focus to the first slot with Home",
      "<OTPField.Input /> › moves focus to the empty end slot with End",
      "<OTPField.Input /> › moves focus to the field boundaries with %s + arrow keys",
      "<OTPField.Input /> › moves focus to the field boundaries with %s + arrow keys in RTL",
      "<OTPField.Input /> › leaves vertical arrow navigation unhandled in disabled mode",
      "<OTPField.Input /> › clears all slots with %s + Backspace",
      "<OTPField.Input /> › deletes the current character with Delete without moving focus",
      "<OTPField.Input /> › deletes the current character and moves focus to the previous slot on backspace",
      "<OTPField.Input /> › deletes the previous filled slot when backspacing on an empty non-first slot",
      "<OTPField.Input /> › keeps focus in place when backspace is canceled",
      "<OTPField.Input /> › redirects focus to the first empty slot when a later empty slot is focused",
      "<OTPField.Input /> › moves focus to the next slot after typing",
      "<OTPField.Input /> › selects the last slot after typing into it for the first time",
      "<OTPField.Input /> › keeps the filled slot selected when typing an invalid character",
      "<OTPField.Input /> › moves focus to the next slot when typing the same character into a filled slot",
      "<OTPField.Input /> › does not reselect the final slot when typing the same character",
      "<OTPField.Input /> › selects the previous slot value after backspacing into the first slot",
      "<OTPField.Input /> › keeps focus in place when typing is canceled",
      "<OTPField.Input /> › keeps focus in place when paste is canceled",
      "<OTPField.Input /> › replaces values from the middle when pasting into a later slot",
    ],
  },
  "otp-field/root/OTPFieldRoot.test.tsx": {
    "native-server-boundaries.native.test.tsx": [
      "<OTPField.Root /> › Form › server-side rendering › renders visible inputs with unique IDs",
    ],
    "otp-input.native.test.tsx": [
      "<OTPField.Root /> › value handling › prop: onValueInvalid › fires `input-paste` when pasted text is normalized before the OTP value updates",
      "<OTPField.Root /> › value handling › prop: onValueInvalid › fires `input-paste` when custom normalization removes characters after built-in validation",
      "<OTPField.Root /> › value handling › prop: onValueComplete › fires `input-paste` when pasting completes the OTP",
      "<OTPField.Root /> › value handling › prop: onValueComplete › fires `input-paste` when a complete paste replaces a complete OTP",
      "<OTPField.Root /> › value handling › prop: onValueComplete › fires `input-paste` when pasting into a middle slot completes the OTP",
      "<OTPField.Root /> › Field › associates Field.Label with the first slot",
      "<OTPField.Root /> › prop: readOnly › tracks focus state when a readonly slot receives focus",
      "<OTPField.Root /> › interactions › external value changes › keeps focus on the tab stop when leading slots unmount as the value is cleared",
      "<OTPField.Root /> › interactions › external value changes › accepts typing and Backspace after a controlled clear while focused",
      "<OTPField.Root /> › Form › accepts valid hidden-input autofill and moves focus to the first slot when autofill is cleared",
      "<OTPField.Root /> › Form › handles password manager autofill through the hidden input",
      "<OTPField.Root /> › Form › composes validation and custom normalization during hidden input autofill",
      "<OTPField.Root /> › Form › ignores hidden-input autofill when $lockState inside Field",
      "<OTPField.Root /> › Form › ignores hidden-input autofill when $lockState outside Field",
      "<OTPField.Root /> › [data-focused] without a blur event › is kept when a previously focused slot unmounts after focus moves to a sibling",
      "<OTPField.Root /> › Field › validates the latest value only after focus leaves the OTP field in onBlur mode",
      "<OTPField.Root /> › value handling › prop: normalizeValue › composes with built-in validation and advances focus",
      "<OTPField.Root /> › value handling › prop: normalizeValue › composes built-in validation and custom normalization from a non-first slot",
      "<OTPField.Root /> › value handling › prop: onValueComplete › does not fire when a completion-making paste is canceled",
      "<OTPField.Root /> › interactions › pasting › fills consecutive slots when pasting a code",
      "<OTPField.Root /> › interactions › external value changes › moves focus to the first empty slot when a controlled value is $name while focused",
      "<OTPField.Root /> › interactions › external value changes › keeps focus on a slot that is still reachable after a controlled value shrinks",
      "<OTPField.Root /> › interactions › external value changes › does not move focus into the field when the value is cleared while focus is outside",
      "<OTPField.Root /> › interactions › keyboard › removes a character and moves focus to the previous slot with backspace",
      "<OTPField.Root /> › interactions › keyboard › does not fire `onValueChange` for Delete on an empty slot",
      "<OTPField.Root /> › interactions › keyboard › does not fire `onValueChange` for Backspace on an already-empty first slot",
      "<OTPField.Root /> › interactions › keyboard › does not move focus later for a stale controlled change",
      "<OTPField.Root /> › interactions › keyboard › moves focus after an asynchronously accepted controlled change",
    ],
    "ranges.native.test.tsx": [
      "<OTPField.Root /> › value handling › splits the default value across inputs",
      "<OTPField.Root /> › value handling › assigns slot indexes from render order when omitted",
      "<OTPField.Root /> › value handling › updates the rendered value in controlled mode",
    ],
    "otp-form.native.test.tsx": [
      "<OTPField.Root /> › value handling › prop: validationType › built-in filtering › applies single-character validation to each visible slot",
      "<OTPField.Root /> › prop: mask › slot overrides › allows overriding the input type on individual slots",
      "<OTPField.Root /> › Form › prop: autoSubmit › submits the hidden input form when $name",
      "<OTPField.Root /> › Form › prop: autoSubmit › keeps the completed value when the owning form has no requestSubmit method",
      "<OTPField.Root /> › value handling › clamps an overlong default value to the rendered slot count",
      "<OTPField.Root /> › Field › applies the Field description to the group",
      "<OTPField.Root /> › accessibility › forwards root `aria-describedby` to the group",
      "<OTPField.Root /> › accessibility › prop: autoComplete › allows overriding the autocomplete attribute",
      "<OTPField.Root /> › prop: mask › native masking › renders password slot inputs when enabled",
      "<OTPField.Root /> › Form › blocks form submission while the code is incomplete",
      "<OTPField.Root /> › Form › allows form submission when the code is complete",
      "<OTPField.Root /> › Form › prop: autoSubmit › does not auto-submit the owning form when the OTP becomes complete by default",
      "<OTPField.Root /> › Form › prop: autoSubmit › submits the completed named OTP value from the owning form when enabled",
      "<OTPField.Root /> › Form › prop: autoSubmit › does not submit the owning form before the OTP becomes complete when enabled",
      "<OTPField.Root /> › Form › prop: autoSubmit › submits its own form when an unscoped control in another form mounts later",
      "<OTPField.Root /> › Form › prop: autoSubmit › keeps focus on the first invalid field when auto-submit is blocked",
      "<OTPField.Root /> › Form › prop: form › submits an associated external form when used with `autoSubmit`",
      "<OTPField.Root /> › Form › prop: form › does not submit an ancestor form when the explicit form id is not a form",
    ],
  },
  "number-field/root/NumberFieldRoot.test.tsx": {
    "number-field-pointer-hold.native.test.tsx": [
      "<NumberField /> › prop: largeStep › should not use the `largeStep` prop if no longer holding the shift key",
      "<NumberField /> › prop: largeStep › should increment the value by the default `largeStep` prop of 10 while holding the shift key",
      "<NumberField /> › prop: largeStep › should decrement the value by the default `largeStep` prop of 10 while holding the shift key",
      "<NumberField /> › prop: largeStep › should use explicit `largeStep` value if provided while holding the shift key",
      "<NumberField /> › prop: smallStep › should increment the value by the default `smallStep` prop of 0.1 while holding the alt key",
      "<NumberField /> › prop: smallStep › should decrement the value by the default `smallStep` prop of 0.1 while holding the alt key",
      "<NumberField /> › prop: smallStep › should use explicit `smallStep` value if provided while holding the alt key",
      "<NumberField /> › prop: smallStep › should not use the `smallStep` prop if no longer holding the alt key",
    ],
    "number-field-hold.native.test.tsx": [
      "<NumberField /> › prop: onValueCommitted › fires once per press-release even after mouseleave/mouseenter during a hold",
    ],
    "number-field-keys.native.test.tsx": [
      "<NumberField /> › integration: exotic inputs and IME › allows composition key events (IME) without preventing default",
      "<NumberField /> › typing behavior (parseable changes) › allows typing a decimal while replacing a selection",
      "<NumberField /> › typing behavior (parseable changes) › allows backspace to remove trailing currency symbol that follows a locale literal",
      "<NumberField /> › prop: readOnly › keeps focus state in sync on a readOnly field",
      "<NumberField /> › prop: readOnly › does not render aria-readonly on stepper buttons",
      "<NumberField /> › should allow navigation keys and not prevent their default behavior",
      "<NumberField /> › does not prevent native caret movement for Home/End without min/max",
      "<NumberField /> › does not swallow non-printing keys it does not handle",
    ],
    "number-field-input.native.test.tsx": [
      "<NumberField /> › typing behavior (parseable changes) › does not fire onValueChange for non-numeric composition/partial input",
      "<NumberField /> › integration: exotic inputs and IME › pastes %s numerals through the input contract",
      "<NumberField /> › pasting › should allow pasting a valid number",
      "<NumberField /> › pasting › should not allow pasting an invalid number",
      "<NumberField /> › pasting at the caret › ignores a paste that does not parse to a number",
      "<NumberField /> › pasting at the caret › does not paste into a readOnly field",
      "<NumberField /> › pasting at the caret › inserts pasted text at the caret instead of replacing the whole value",
      "<NumberField /> › pasting at the caret › replaces the selected range when pasting over a selection",
      "<NumberField /> › prop: inputMode › should set the inputMode to numeric",
      "<NumberField /> › pasting at the caret › keeps the caret just after the pasted text",
    ],
    "number-field-wheel.native.test.tsx": [
      numberFieldHorizontalWheel,
      ...numberFieldWheelCases,
      ...numberFieldEditorWheelCases,
    ],
    "number-field-autofill.native.test.tsx": [
      "<NumberField /> › hidden input › validates the autofilled value even when the change is canceled",
    ],
    "number-field-form.native.test.tsx": [
      "<NumberField /> › prop: required › should mark the input as required",
      "<NumberField /> › prop: name › should set the name attribute on the hidden input",
      "<NumberField /> › prop: name › marks the hidden input readOnly when the field is readOnly",
      "<NumberField /> › hidden input › clears the value when autofill empties the hidden input",
      "<NumberField /> › hidden input › applies an autofilled value to the visible input",
      "<NumberField /> › Field › Field.Label",
      "<NumberField /> › Form › should handle browser autofill",
      "<NumberField /> › Form › validates the parsed number when handling browser autofill",
      "<NumberField /> › Form › ignores hidden-input autofill when $lockState inside Field",
      "<NumberField /> › Form › ignores hidden-input autofill when $lockState outside Field",
      "<NumberField /> › blocks submission when step mismatch occurs",
      "<NumberField /> › blocks submission when step mismatch occurs with default step",
      '<NumberField /> › does not block submission when step="any"',
      "<NumberField /> › prop: allowOutOfRange › allows typing a negative value via keyboard when min is 0",
      "<NumberField /> › prop: allowOutOfRange › allows range overflow validation when true",
      "<NumberField /> › prop: allowOutOfRange › still clamps step interactions when true",
      "<NumberField /> › prop: allowOutOfRange › clamps to range when false",
      "<NumberField /> › Field › prevents form submission when the value does not match the step",
      "<NumberField /> › Form › updates both input form owners when `form` changes or is removed",
      "<NumberField /> › Form › focuses the input when the field receives an error from Form",
    ],
    "ranges.native.test.tsx": [
      "<NumberField /> › prop: defaultValue › should accept a number value",
      "<NumberField /> › prop: value › should accept a number value that can change over time",
      "<NumberField /> › prop: value › should accept a `null` value",
    ],
  },
  "otp-field/input/OTPFieldInput.android.test.tsx": {
    "otp-input.native.test.tsx": [
      "<OTPField.Input /> Android › commits each change during an IME composition",
    ],
  },
  "otp-field/utils/otp.test.ts": {
    "otp-input.native.test.tsx": [
      "otp utils › applies custom normalization after built-in validation",
      "otp utils › returns an empty string for negative lengths",
      "otp utils › leaves the value unchanged when removing an out-of-bounds index",
    ],
  },
  "slider/root/SliderRoot.test.tsx": {
    "slider-drag.native.test.tsx": [
      "<Slider.Root /> › prop: onValueChange › keeps focus and the active index on the logical thumb after a swap from a %s",
      '<Slider.Root /> › prop: onValueChange › should pass "name" and "value" as part of the event.target for onValueChange',
      "<Slider.Root /> › prop: onValueChange › should not rely on the global event when cloning change events",
      "<Slider.Root /> › prop: onValueCommitted › does not commit a canceled track press",
      "<Slider.Root /> › prop: onValueCommitted › does not commit a canceled drag",
      "<Slider.Root /> › prop: onValueCommitted › commits the last applied value when a later move is canceled",
      "<Slider.Root /> › prop: onValueCommitted › commits the last applied range value when a later move is canceled",
    ],
  },
  "slider/control/SliderControl.test.tsx": {
    "slider-contacts.native.test.tsx": [
      "<Slider.Control /> › handles touch interactions that originate on a text node",
      "<Slider.Control /> › ignores touch interactions when no thumbs are composed",
      "<Slider.Control /> › cancelled gestures › ignores %s from another finger during a touch drag",
      "<Slider.Control /> › cancelled gestures › keeps a touch drag going after pointercancel and commits and ends it on touchcancel",
    ],
  },
  "scroll-area/root/ScrollAreaRoot.test.tsx": {
    "scroll-area.native.test.tsx": [
      ...scrollAreaSizingAudit.map(({ line, title, retained, browserBoundary }) => ({
        line,
        title: scrollAreaSizingTitle(title),
        platformEvidence: {
          platform: "ios-fabric",
          status: "passed",
          receipt: retained
            ? "../device/scroll-area-insets/observations.json"
            : "../device/scroll-area-sizing/observations.json",
          ...(browserBoundary && { browserBoundary }),
        },
      })),
      "<ScrollArea.Root /> › data-scrolling attribute › adds [data-scrolling] attribute when viewport is scrolled",
      "<ScrollArea.Root /> › sizing › recomputes corner size when content starts overflowing",
      "<ScrollArea.Root /> › overflow data attributes › recomputes horizontal overflow edges when direction changes",
      "<ScrollArea.Root /> › overflow data attributes › applies data attributes on root, viewport and scrollbars based on overflow and edges",
      "<ScrollArea.Root /> › overflow data attributes › recomputes overflow edges when overflowEdgeThreshold changes",
      "<ScrollArea.Root /> › overflow data attributes › correctly handles RTL",
      "<ScrollArea.Root /> › context stability › does not re-render parts on scroll when the corner size is unchanged",
      "<ScrollArea.Root /> › sizing › should correctly set thumb height and width based on scrollable content",
      "<ScrollArea.Root /> › overflow data attributes › treats near-edge scroll offsets as fully scrolled",
      "<ScrollArea.Root /> › overflow data attributes › applies numeric overflowEdgeThreshold to every edge",
      "<ScrollArea.Root /> › overflow data attributes › does not add state attributes when content does not overflow",
    ],
  },
  "scroll-area/corner/ScrollAreaCorner.test.tsx": {
    "scroll-area.native.test.tsx": [
      "<ScrollArea.Corner /> › interactions › should apply correct corner size when both scrollbars are present",
    ],
  },
  "scroll-area/content/ScrollAreaContent.test.tsx": {
    "scroll-area.native.test.tsx": [
      "<ScrollArea.Content /> › recomputes overflow when observed content resizes",
      "<ScrollArea.Content /> › supports a custom content renderer that does not forward its ref",
    ],
  },
  "scroll-area/viewport/ScrollAreaViewport.test.tsx": {
    "scroll-area-viewport-animation.native.test.tsx": [
      "<ScrollArea.Viewport /> › without the Web Animations API › does not throw after mount",
      {
        title: subtreeOverflow,
        parameterTitles: () =>
          ["no infinite animation", "infinite iterations", "infinite duration"].map((timing) =>
            subtreeOverflow.replace("%s", timing),
          ),
      },
      detachedViewportAnimation,
    ],
    "scroll-area.native.test.tsx": [
      "<ScrollArea.Viewport /> › does not use a presentational role on the focusable viewport",
      "<ScrollArea.Viewport /> › data-scrolling attribute › adds [data-scrolling] attribute when viewport is scrolled",
      "<ScrollArea.Viewport /> › data-scrolling attribute › ignores data-scrolling during programmatic scroll",
      "<ScrollArea.Viewport /> › data-scrolling attribute › adds [data-scrolling] in touch modality even when the gesture delivers no events",
      "<ScrollArea.Viewport /> › data-scrolling attribute › keeps ignoring programmatic scrolls in mouse modality",
      "<ScrollArea.Viewport /> › data-scrolling attribute › restores programmatic scroll suppression after modality flips back to mouse",
      "<ScrollArea.Viewport /> › overflow data attributes (viewport) › applies data attributes on viewport",
      "<ScrollArea.Viewport /> › handles a user scroll callback unmounting the viewport",
      "<ScrollArea.Viewport /> › data-scrolling attribute › removes [data-scrolling] after timeout",
      "<ScrollArea.Viewport /> › overscroll feedback › shrinks and pins the thumb to the start edge while overscrolling past the top",
      "<ScrollArea.Viewport /> › overscroll feedback › shrinks and pins the thumb to the end edge while overscrolling past the bottom",
      "<ScrollArea.Viewport /> › overscroll feedback › restores the resting thumb size once the viewport settles back into range",
      "<ScrollArea.Viewport /> › overscroll feedback › shrinks and pins the horizontal thumb to the inline start while overscrolling (LTR)",
      "<ScrollArea.Viewport /> › overscroll feedback › shrinks and pins the horizontal thumb to the inline end while overscrolling (LTR)",
      "<ScrollArea.Viewport /> › overscroll feedback › shrinks and pins the horizontal thumb to the inline start while overscrolling (RTL)",
      "<ScrollArea.Viewport /> › overscroll feedback › shrinks and pins the horizontal thumb to the inline end while overscrolling (RTL)",
    ],
  },
};

const nativeContracts = {
  ...(process.env.RNBASE_OTP_EDITOR_EXCHANGE && {
    "otp-editor-window.native.test.tsx": Object.fromEntries(
      [
        [
          "root-769",
          "<OTPField.Root /> › prop: readOnly › tracks focus state when a readonly slot receives focus",
        ],
        [
          "root-769-readonly-editing",
          "A filled read-only OTP slot accepts accessibility input focus and rejects editing",
        ],
        [
          "root-769-enabled",
          "An enabled OTP editor accepts the same accessibility focus and edit actions",
        ],
        [
          "root-769-disabled",
          "A disabled OTP editor rejects accessibility input focus and leaves focus outside",
        ],
      ]
        .filter(([id]) => new RegExp(process.env.RNBASE_OTP_EDITOR_FILTER ?? ".").test(id))
        .map(([, title]) => [title, 1]),
    ),
  }),
  "form-invalid-selection.native.test.tsx": {
    "<Form /> › selects the current single-line text on each failed submission and leaves multiline selection alone": 1,
    "<Form /> › selects the displayed number editor text when validation fails": 1,
    "<Form /> › selects the displayed combobox editor text when validation fails": 1,
    "<Form /> › selects the displayed otp editor text when validation fails": 1,
  },
  "number-field-keys.native.test.tsx": {
    "<NumberField.Input /> › single sign character › checks the iOS smart dash from a rejected minus for a %s": 5,
    "<NumberField /> › prop: largeStep › steps the editor up by the default large step on Shift+ArrowUp": 1,
    "<NumberField /> › prop: largeStep › steps the editor down by the default large step on Shift+ArrowDown": 1,
    "<NumberField /> › prop: largeStep › uses the configured large step on Shift+ArrowUp": 1,
    "<NumberField /> › prop: smallStep › steps the editor up by the default small step on Alt+ArrowUp": 1,
    "<NumberField /> › prop: smallStep › steps the editor down by the default small step on Alt+ArrowDown": 1,
    "<NumberField /> › prop: smallStep › uses the configured small step on Alt+ArrowUp": 1,
    "<NumberField /> › prop: smallStep › returns to the ordinary keyboard step after releasing Alt": 1,
  },
  "scroll-area-viewport-animation.native.test.tsx": {
    "<ScrollArea.Viewport /> › subtree animations › keeps replacement measurements after changing axes and returning to horizontal": 1,
  },
  "component-presence-animation.native.test.tsx": {
    "<Tabs.Panel /> › animations › hides a kept panel after its exit and cancels the pending exit on reactivation": 1,
    "<Field.Error /> › animations › ignores a retained exit completion after a field error reopens": 1,
  },
  "number-field-form.native.test.tsx": {
    "<NumberField /> › does not validate a canceled TextInput edit of 7": 1,
    "<NumberField /> › does not validate a canceled TextInput edit of 77": 1,
  },
  "number-field-scrub-cursor.native.test.tsx": {
    "<NumberField.ScrubAreaCursor /> › forwards a stock View ref and keeps the cursor decorative": 1,
    "<NumberField.ScrubAreaCursor /> › positions the render override without replacing the caller transform": 1,
    "NumberField native mouse scrubbing › wraps against the owning surface by default and steps by the real mouse travel": 1,
    "NumberField native mouse scrubbing › applies each move once with %s": 4,
    "NumberField native mouse scrubbing › cancels without a stale commit on %s": 4,
    "NumberField native mouse scrubbing › ignores a prevented press and cleans up when the primary up is dropped": 1,
  },
  "number-field-scrub.native.test.tsx": {
    "<NumberField.ScrubArea /> › pointerdown guards › ignores non-primary pointer buttons": 1,
    "NumberField native scrub cancellation › commits the last accepted value when a later move is canceled": 1,
    "NumberField native scrub cancellation › clears scrubbing on responder termination without a stale commit": 1,
  },
  ...(process.env.RNBASE_NUMBER_FIELD_SCRUB_SCROLL_EXCHANGE && {
    "number-field-scrub-scroll-window.native.test.tsx": {
      "Android NumberField scrub and scroll with pointer dispatch %s › 75 keeps a single scrub in the child and lets the same drag scroll from a nearby peer": 2,
      "Android NumberField scrub and scroll with pointer dispatch %s › 83 hands two simultaneous contacts to the parent before movement": 2,
      "Android NumberField scrub and scroll with pointer dispatch %s › 83 keeps a quick second finger lift from resuming or committing the original scrub": 2,
      "Android NumberField scrub and scroll with pointer dispatch %s › 75 clears a canceled scrub without committing and restores scrolling": 2,
    },
  }),
  ...(process.env.RNBASE_NUMBER_FIELD_INCREMENT_EXCHANGE && {
    "number-field-increment-window.native.test.tsx": Object.fromEntries(
      [
        "34-release",
        "finger",
        ...(process.env.RNBASE_NUMBER_FIELD_INCREMENT_LEGACY_BRIDGE === "1"
          ? []
          : [
              "held",
              "cancel",
              "value-veto",
              ...(process.env.RNBASE_NUMBER_FIELD_INCREMENT_POINTER_EVENTS === "1"
                ? ["pointer-veto"]
                : []),
            ]),
      ].map((scene) => [`Android NumberField Increment window › ${scene}`, 1]),
    ),
  }),
  "checkbox-submit-event.native.test.tsx": {
    "native submitter click event › ordinary press › keeps the activation separate from the key phase (%s)": 3,
    "native submitter click event › direct Enter › keeps the activation separate from the key phase (%s)": 3,
    "native submitter click event › bridged Enter › keeps the activation separate from the key phase (%s)": 3,
  },
  "choice-labels.native.test.tsx": {
    "<CheckboxGroup /> › Field.Label › registers a generated child ID through a composed native render callback": 1,
  },
  "checkbox-enter.native.test.tsx": {
    "native default submitter › lets the default Button prevent implicit submission without falling through": 1,
    "native default submitter › retains submitter identity on a direct native press": 1,
  },
  "radio-native-labels.native.test.tsx": {
    "<Radio.Root /> › preserves the Apple native label when the explicit label is blank": 1,
    "<RadioGroup /> › preserves explicit, Field.Label and Legend precedence while normalizing name overrides": 1,
  },
  "field-registration.native.test.tsx": {
    "<Field.Control /> native edit registration › submits the latest accepted edit from the active control": 1,
  },
  "field-validation.native.test.tsx": {
    "<Field.Control /> › respects a canceled default button and activates the replacement submitter once": 1,
    "<Field.Control /> › validates comma-separated email addresses only when multiple is enabled": 1,
    "<Field.Root /> › prop: validate › publishes an imperative mount validation before any control registers": 1,
    "<Field.Root /> › prop: validate › async validation pending state › reads the current native constraint when asynchronous validation settles": 1,
  },
  "slider-contacts.native.test.tsx": {
    "<Slider.Control /> › cancelled gestures › commits responder cancellation for a %s fallback after disable and re-enable": 2,
    "<Slider.Control /> › cancelled gestures › commits responder cancellation for a %s fallback without pointer coordinates": 2,
    "Slider native touch ownership › updates from the owning member of a batched move and ignores unrelated movement": 1,
    "Slider native touch ownership › commits on owner lift while another touch keeps the native responder active": 1,
    "Slider native touch ownership › preserves responder transfer to an ancestor after a second contact": 1,
  },
  "scroll-area-gestures.native.test.tsx": {
    "<ScrollArea.Scrollbar /> › uses the inset-adjusted interval for thumb hit testing and drag distance": 1,
    "<ScrollArea.Thumb /> › scroll snap › restores the latest snap offsets and paging policy when the thumb detaches": 1,
    "<ScrollArea.Thumb /> › scroll snap › settles a moved interval thumb on release and only restores policy when canceled": 1,
    "<ScrollArea.Thumb /> › scroll snap › leaves an unsnapped track and ordinary viewport drags at the native offset": 1,
    "<ScrollArea.Thumb /> › scroll snap › preserves free scrolling outside the consumer's last offset": 1,
    "<ScrollArea.Thumb /> › scroll snap › honors an intentional replacement viewport snap policy": 1,
    "<ScrollArea.Scrollbar /> › scroll snap on track press › settles Android RTL at the corresponding physical offset": 1,
    "<ScrollArea.Scrollbar /> › track pointer down › keeps the measured overflowing viewport stationary without a mounted thumb": 1,
    "<ScrollArea.Scrollbar /> › track pointer down › finishes an active gesture when the thumb detaches from its mounted track": 1,
    "<ScrollArea.Scrollbar /> › track pointer down › finishes an active track gesture when its viewport detaches": 1,
    "<ScrollArea.Scrollbar /> › track click by axis › maps Android RTL track and thumb gestures to physical ScrollView offsets": 1,
  },
  "scroll-area-wheel.native.test.tsx": {
    "<ScrollArea.Scrollbar /> › wheel › preserves the custom root renderer and ignores stale native event tags": 1,
    "<ScrollArea.Scrollbar /> › wheel › registers the nested horizontal viewport separately from the vertical viewport": 1,
  },
  "scroll-area-thumb-contacts.native.test.tsx": {
    "ScrollArea native thumb ownership › ends the owning contact while another touch holds the native responder": 1,
    "ScrollArea native thumb ownership › does not take over from a delivered start outside the scrollbar": 1,
    "ScrollArea native track ownership › matches cancellation by pointer source and ID after the track jumps": 1,
    "ScrollArea native track ownership › keeps touch-only track taps working when the whole contact arrives in one batch": 1,
  },
  "number-field-autofill.native.test.tsx": {
    "<NumberField /> › applies and validates a single accepted autofill after ignoring a stale host": 1,
    "<NumberField /> › preserves the canceled typing draft without validating it when autofill is opted in": 1,
    "<NumberField /> › preserves the canceled paste draft without validating it when autofill is opted in": 1,
    "<NumberField /> › unregisters autofill on opt out": 1,
    "<NumberField /> › unregisters autofill on read-only mode": 1,
  },
  "number-field-autofill-legacy.native.test.tsx": {
    "keeps the stock fallback when the Android autofill transport is unavailable": 1,
  },
  "number-field-wheel.native.test.tsx": {
    "<NumberField /> › uses the delivered direction, large step and small step, and skips a boundary commit": 1,
    "<NumberField /> › keeps a canceled value and ignores a payload from a different editor": 1,
    "<NumberField /> › removes the wheel registration for $label": 4,
  },
  "number-field-wheel-legacy.native.test.tsx": {
    "keeps the native editor and keyboard behavior on Android without a wheel manager": 1,
  },
  "number-field-pointer-hold.native.test.tsx": {
    "useNumberFieldStepperButton › <$name /> › press and hold › only commits a vetoed mouse press on its matching release": 2,
  },
  "number-field-hold.native.test.tsx": {
    "<NumberField /> › prop: largeStep › uses the modifier on each supplied pointer press": 1,
    "useNumberFieldStepperButton › <$name /> › dirty input › steps from dirty text when the touch hold settles": 2,
    "useNumberFieldStepperButton › <$name /> › press and hold › repeats the settled touch hold until release": 2,
    "useNumberFieldStepperButton › <$name /> › press and hold › steps once across touch hold release and its compatibility click": 2,
    "useNumberFieldStepperButton › <$name /> › press and hold › keeps the dirty text and controlled value when a touch hold is vetoed": 2,
    "NumberField native responder release › commits a quick %s tap once before Pressable's delayed press-out": 2,
    "NumberField native responder release › keeps a canceled decrement hold from committing or repeating on release": 1,
  },
  "number-field-input.native.test.tsx": {
    "NumberField native input without formatToParts › accepts and commits the localized edit for %s": 9,
    "NumberField native input without formatToParts › keeps an incomplete sign and rejects an irreversible compact suffix": 1,
    "NumberField native localized input › commits edits in pt-BR accounting currency and cancels the next edit": 1,
    "NumberField native localized input › commits a fullwidth percentage with a Unicode sign": 1,
  },
  "number-field-ios-paste.native.test.tsx": {
    "classifies only opted-in edits identified by their own editor tag and event count": 1,
    "allows a public veto and accepts the next ordinary edit without a paste commit": 1,
  },
  "android-editability.native.test.tsx": {
    "keeps public Android text fields non-editable when accessibilityState declares them enabled": 1,
  },
  "default-form-submitter.native.test.tsx": {
    "shares the public lookup with Enter as keyed buttons reorder and unmount": 1,
    "follows a swapped Form host and ignores unrelated native Views": 1,
    "moves an external submitter between Forms and stops Enter at a disabled first button": 1,
    "composes a bare submitter with useRender and preserves managed button defaults": 1,
    "honors an input submitter's explicit owner, disabled state, and canceled activation": 1,
    "routes input reset to the owning Form and preserves ordinary TextInput editing": 1,
  },
  "default-form-submitter-fabric.native.test.tsx": {
    "uses Fabric host order and activation for a bare button and an associated input": 1,
  },
  "form.native.test.tsx": {
    "<Form /> › renders multiple validation errors as native list items": 1,
  },
  "otp-input.native.test.tsx": {
    "<OTPField.Input /> › reports rejected characters in an ordinary native text change": 1,
    "<OTPField.Input /> › ignores a final native text change after the field becomes $prop": 2,
    "<OTPField.Input /> › respects the composing flag on a delivered native Backspace": 1,
    "<OTPField.Input /> › keeps a collapsed caret in place when a matching key does not replace a selection": 1,
    "<OTPField.Input /> › keeps readonly slots non-editable when hardware input is available": 1,
    "<OTPField.Root /> › Field › validates the latest complete value after focus leaves the OTP field in onBlur mode": 1,
  },
  "otp-ios-composition.native.test.tsx": {
    "accepts ordinary edits through a custom iOS input with an imperative ref": 1,
    "buffers iOS marked changes until the stock editor unmarks the same text": 1,
    "discards an iOS finish after a read-only transition and accepts the next ordinary edit": 1,
    "preserves a vetoed marked edit and accepts a different committed replacement": 1,
  },
  "otp-composition.native.test.tsx": {
    "native OTP composition bridge › deletes the preceding digit on the first Backspace after a keyless replacement": 1,
    "native OTP composition bridge › keeps unmarked typing, paste, and deletion immediate": 1,
    "native OTP composition bridge › preserves a canceled final OTP request and editor focus": 1,
    "native OTP composition bridge › discards a composition whose final text change was prevented": 1,
  },
  "otp-slot-names.native.test.tsx": {
    "<OTPField.Input /> › preserves explicit slot references and group-only references": 1,
  },
  ...(process.env.RNBASE_OTP_LABEL_EXCHANGE && {
    "otp-label-window.native.test.tsx": {
      "reads six Field.Label associations and clears withdrawn names on the same Android editors": 1,
      "reads actual first-slot and per-slot Android ID destinations independently of the group": 1,
      "keeps stock Android text separate from an HTML label-for association": 1,
    },
  }),
  "radio-group-field.native.test.tsx": {
    "<RadioGroup /> › requests focus and commits selection for a delivered arrow": 1,
    "<RadioGroup /> › prop: onValueChange › keeps selection and Field state unchanged when a delivered arrow change is canceled": 1,
    "<RadioGroup /> › should manage arrow key navigation › leaves a delivered ignored arrow unprevented and issues no focus request (%s)": 4,
    "<RadioGroup /> › Field › [data-focused] without a blur event › clears the previous focus when the focused radio is replaced": 1,
    "<RadioGroup /> › Field › [data-focused] without a blur event › keeps the destination after a disabled radio blurs to the %s": 2,
  },
  "radio-group.native.test.tsx": {
    "<RadioGroup /> › submits the source Form's current choice when the %s is hosted in a popup": 3,
    "<RadioGroup /> › focuses the remaining radio for required validation after the public ref detaches": 1,
    "<RadioGroup /> › Form › updates an externally owned radio field when the name, owner or mounted control changes": 1,
    "<RadioGroup /> › Form › keeps required radio validation with the explicit owner": 1,
  },
};

function otpLabelEvidence(scene) {
  return {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "otp-label-window.native.test.tsx",
    receipt: "android-focus-scope/otp-slot-labels.json",
    scene,
  };
}

const behaviorResiduals = [
  {
    file: "src/otp-field/root/OTPFieldRoot.test.tsx",
    line: 769,
    title:
      "<OTPField.Root /> › prop: readOnly › tracks focus state when a readonly slot receives focus",
    remaining:
      "In both Android API 35 key profiles the public read-only ref focuses the first stock editor and sets OTP and Field focused state. Tab moves to the outside button and clears both states. Accessibility focus alone stays independent of input focus, and the filled read-only editor rejects edit actions. The literal DOM data-focused attribute and installed input and assistive delivery remain outside the mounted exchange.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "otp-editor-window.native.test.tsx",
      receipt: "android-focus-scope/otp-readonly-focus-observations.json",
      scenes: ["root-769", "root-769-readonly-editing", "root-769-enabled", "root-769-disabled"],
    },
  },
  {
    file: "src/fieldset/root/FieldsetRoot.test.tsx",
    title: "<Fieldset.Root /> › sets the native disabled attribute",
    remaining:
      "The stock group exposes its disabled state and the public Input switches its TextInput's editable prop when the group is re-enabled. A bare React Native TextInput does not consume the Fieldset context. The original also requires a raw HTML input to inherit the disabled state.",
  },
  {
    file: "src/scroll-area/viewport/ScrollAreaViewport.test.tsx",
    title: subtreeOverflow,
    remaining:
      "The finite native width animation finishes alongside each infinite-timing variant. Delivering the resulting ScrollView content size updates horizontal overflow. Fabric layout event timing and browser subtree animation enumeration and completion promises remain open.",
  },
  {
    file: "src/scroll-area/viewport/ScrollAreaViewport.test.tsx",
    title: detachedViewportAnimation,
    remaining:
      "A custom native ScrollView defers its measured size until a shared animation completes after unmount. The replacement viewport retains its own measurements. Browser animation enumeration and promise delivery remain open.",
  },
  ...Object.entries(scrollbarWheelOriginals).map(([title, remaining]) => ({
    file: "src/scroll-area/scrollbar/ScrollAreaScrollbar.test.tsx",
    title: scrollbarWheelTitle(title),
    remaining: `${remaining} Installed delivery through the optional Android manager and Fabric event queue remains unverified.`,
  })),
  {
    file: "src/form/Form.test.tsx",
    line: 96,
    title:
      "<Form /> › keeps the registration-order focus fallback stable across disconnected trees",
    remaining:
      "Two distinct Fabric PortalHosts mount required checkboxes for the source Form. In both mounted Android API 35 profiles, window focus reaches the first registered checkbox before and after two toggles, and reaches the other checkbox once the first is valid. Installed Fabric input delivery, iOS focus, and the original browser ShadowRoot activeElement assertions remain open.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "invalid-submit-window.native.test.tsx",
      receipt: "android-focus-scope/form-disconnected-registration.json",
      scene: "form-96",
    },
  },
  {
    file: "src/field/error/FieldError.test.tsx",
    title:
      "<Field.Error /> › animations › triggers enter animation via data-starting-style when mounting",
    remaining:
      "A native Animated.View enters with the starting marker and reaches its target opacity. Browser CSS transition discovery, transitionend delivery and physical paint remain open.",
  },
  {
    file: "src/field/error/FieldError.test.tsx",
    title: "<Field.Error /> › animations › applies data-ending-style before unmount",
    remaining:
      "The native error keeps its ending marker and mounted host until its animation completes. Browser keyframe discovery and physical paint remain open.",
  },
  {
    file: "src/number-field/root/NumberFieldRoot.test.tsx",
    title: numberFieldHorizontalWheel,
    remaining:
      "The packed input registration matches its public props. On the Android JVM each excluded motion reaches the actual ScrollView parent without a bridge event. Physical gestures, browser zoom and document scrolling remain unverified.",
  },
  ...numberFieldWheelCases.map((title) => ({
    file: "src/number-field/root/NumberFieldRoot.test.tsx",
    title,
    remaining:
      "The packed field consumes wheel payloads captured from a focused Android ReactEditText in the JVM. Delivery through a rebuilt Fabric app with a physical mouse or trackpad and browser wheel dispatch remain open.",
  })),
  {
    file: "src/number-field/root/NumberFieldRoot.test.tsx",
    title:
      "<NumberField /> › hidden input › validates the autofilled value even when the change is canceled",
    remaining:
      "Android API 35 View.autofill on a mounted stock ReactEditText supplies the source-tagged text before insertion. The opted-in packed NumberField cancels 7, keeps the editor empty, and validates 7 exactly once. A real Android autofill provider, an installed Fabric replay, and the browser hidden input remain outside this verification.",
  },
  {
    file: "src/fieldset/legend/FieldsetLegend.test.tsx",
    title: fieldsetLegendHydration,
    remaining:
      "The server assigns the legend an ID before the group links to it. A fresh native mount links the group to its generated legend ID. Hydration of the same server tree remains open.",
  },
  {
    file: "src/number-field/root/NumberFieldRoot.test.tsx",
    title: "<NumberField /> › prop: inputMode › should set the inputMode to numeric",
    remaining:
      "Checks the public TextInput mode on Android and iOS: text when minus entry is allowed, decimal for a nonnegative enforced range, and an explicit numeric override. The original requires the HTML numeric hint on the unbounded default. Actual software keyboard layout is platform-owned.",
  },
  {
    file: "src/number-field/scrub-area/NumberFieldScrubArea.test.tsx",
    line: 667,
    title: "<NumberField.ScrubArea /> › should fire onClick on child elements",
    remaining:
      "One mounted Android mouse contact on the Amount label calls both the child and the scrub area once. The child receives the stock click and the scrub area reports its click from pointer-up. The separate Pressable touch stays with its native responder. Installed pointer capture and the browser's bubbling click and Pointer Lock synthesis remain open.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "number-field-scrub-window.native.test.tsx",
      receipt: "android-drawer-text-selection/number-field-wheel-child-click-observations.json",
      scene: "child-click",
    },
  },
  {
    file: "src/otp-field/input/OTPFieldInput.test.tsx",
    line: 235,
    title: "<OTPField.Input /> › ignores keyboard commands while a composition is buffered",
    remaining:
      "Stock Android InputConnection erases marked a in same-message and later-message batches. The opt-in editor bridge identifies the deferred Backspace and preserves 12 and focus on slot three. Independent Backspace removes 2 once, including a keyless replacement and fresh edits within the open batch. The retained iOS Fabric receipt shows the mark clearing with zero callbacks. Installed Android transport, release builds, OEM keyboards and browser key ordering remain open.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "otp-editor-window.native.test.tsx",
      receipt: "android-focus-scope/otp-split-composition.ndjson",
      scenes: ["input-235-together", "input-235-split"],
    },
  },
  ...[
    [
      "root",
      231,
      "value handling › prop: normalizeValue › composes built-in validation and custom normalization for pasted values",
      "The clipboard text ab-12 cd! becomes AB12CD through built-in and custom normalization.",
    ],
    [
      "root",
      391,
      "value handling › prop: onValueInvalid › fires `input-paste` when pasted text is normalized before the OTP value updates",
      "12a34 reports one invalid callback with input-paste before updating to 1234.",
    ],
    [
      "root",
      405,
      "value handling › prop: onValueInvalid › fires `input-paste` when custom normalization removes characters after built-in validation",
      "1209 reports one invalid callback with input-paste before custom normalization updates the value to 120.",
    ],
    [
      "root",
      440,
      "value handling › prop: onValueComplete › fires `input-paste` when pasting completes the OTP",
      "123456 completes once with input-paste and selects the final slot.",
    ],
    [
      "root",
      453,
      "value handling › prop: onValueComplete › fires `input-paste` when a complete paste replaces a complete OTP",
      "123456, 654321 and the identical second 654321 each complete once with input-paste. The identical paste emits no duplicate value change.",
    ],
    [
      "root",
      472,
      "value handling › prop: onValueComplete › fires `input-paste` when pasting into a middle slot completes the OTP",
      "Pasting 3456 from slot three completes 123456 once with input-paste.",
    ],
    [
      "root",
      490,
      "value handling › prop: onValueComplete › does not fire when a completion-making paste is canceled",
      "Canceling the paste request leaves the slots blank and emits no completion.",
    ],
    [
      "root",
      829,
      "interactions › pasting › fills consecutive slots when pasting a code",
      "123456 fills consecutive slots and requests the value once with input-paste.",
    ],
    [
      "input",
      794,
      "keeps focus in place when paste is canceled",
      "Canceling 1234 leaves all slots blank and keeps the original stock editor focused.",
    ],
    [
      "input",
      815,
      "replaces values from the middle when pasting into a later slot",
      "The stock editor starts with its caret after 3. Pasting 99 replaces two slots without copying the old digit and selects slot five.",
    ],
  ].map(([part, line, title, result]) => ({
    file:
      part === "root"
        ? "src/otp-field/root/OTPFieldRoot.test.tsx"
        : "src/otp-field/input/OTPFieldInput.test.tsx",
    line,
    title: `${part === "root" ? "<OTPField.Root />" : "<OTPField.Input />"} › ${title}`,
    remaining: `${result} Verified with a mounted API 35 stock ReactEditText and the packed public OTP. Installed Fabric, iOS clipboard delivery, and DOM paste behavior remain open.`,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "otp-editor-window.native.test.tsx",
      receipt: "android-focus-scope/otp-clipboard.ndjson",
      scene: part === "root" ? `paste-${line}` : `paste-input-${line}`,
    },
  })),
  {
    file: "src/otp-field/input/OTPFieldInput.test.tsx",
    line: 174,
    title:
      "<OTPField.Input /> › commits an IME composition once on compositionend instead of per intermediate change",
    remaining:
      "In both mounted Android key profiles the first stock editor holds d, dd and ddd with zero callbacks. Finishing the unchanged mark commits ddd once, fills the first three slots and focuses slot four. The retained UIKit receipt matches that sequence. Camoufox verifies the dispatched non-Android DOM events. Installed Fabric and OS keyboard delivery remain open.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "otp-editor-window.native.test.tsx",
      receipt: "android-focus-scope/otp-android-marked-policy.ndjson",
      scene: "input-174",
    },
  },
  ...[
    [
      "reports characters rejected from a committed IME composition",
      "The packed Android OTP and iOS Fabric OTP buffer 1a without callbacks. Finishing the composition reports 1a as invalid once, commits 1 once and focuses slot two. The iPhone simulator used UIKit marked text. Installed IME delivery and Safari composition events remain open.",
    ],
    [
      "does not commit a composition that ends after the field becomes $prop",
      "The Android renderer buffered abc and iOS Fabric buffered a in slot one. Switching to disabled or readOnly cleared the marked input on iOS. Finishing after either transition left six empty slots and zero value callbacks on both. Installed IME delivery and browser composition events remain open.",
    ],
    [
      "selects the slot value on mousedown",
      "A stock API 35 ReactEditText selects the filled digit after a real mouse-down and before release. A second press on an already focused editor selects its collapsed caret again. The fixture measures both native selection endpoints, retains stock release focus timing, and checks selection restoration after release. Installed Fabric transport, iOS pointer delivery and the browser mousedown remain open.",
    ],
    [
      "allows a composed mousedown handler to prevent focus",
      "The composed press-in veto keeps input focus off the empty first slot on window mouse-down. Stock Android independently focuses it on mouse-up. When pressing a later empty slot, the veto preserves the current filled slot through down and the stock release briefly focuses the pressed slot before OTP redirects to the earliest reachable slot. The browser event return value and installed input delivery remain open.",
    ],
    [
      "allows a composed focus handler to prevent internal focus state",
      "The public Input ref focuses the stock ReactEditText in the window with caret 0–0. Its delivered focus callback vetoes both OTP and Field focus state. Installed Fabric transport and literal browser focus attributes remain open.",
    ],
    [
      "allows a composed blur handler to preserve internal focus state",
      "The public Input ref first focuses the stock editor and sets OTP and Field focused state. Android window focus moves to the outside Pressable and the delivered blur veto preserves both states. Installed Fabric transport and literal browser focus attributes remain open.",
    ],
    [
      "redirects focus to the first empty slot when a later empty slot is focused",
      "With 12 in the field, the public fifth-slot ref briefly focuses its stock ReactEditText. The delivered native focus event redirects to the third slot with caret 0–0, unchanged digits and no value callback. Installed Fabric transport and iOS focus remain open.",
    ],
    [
      "keeps arrow and home/end navigation working in readonly mode",
      "The packed read-only stock editors receive Android keyboard down and up for Right, Home, End, Up and Down. The window confirms every destination and selection with the code unchanged. Installed Fabric transport and iOS key delivery remain open.",
    ],
    [
      "blocks Delete and Backspace from changing the value in readonly mode",
      "Android Delete and Backspace down and up preserve all six stock editor values, the selected 2 and the focused slot, with zero change events. Installed Fabric transport and iOS key delivery remain open.",
    ],
    [
      "blocks paste from changing the value in readonly mode",
      "Checks rejection of the same text payload and retained focus. Native clipboard delivery and paste provenance remain unverified.",
    ],
    [
      "allows tabbing out of the field from the active slot",
      "The Android window types 1 into slot one and focuses slot two. Real Tab advances directly to the stock Next control and Shift+Tab traverses the one OTP stop. Installed Fabric transport and iOS key delivery remain open.",
    ],
    [
      "applies the Field label to every slot",
      "Six distinct stock Android editors each resolve the exact registered Field.Label node. Its text updates and its node can be replaced under the same native ID. The slot tooltip fields are empty. The literal aria-labelledby and aria-describedby attributes and installed assistive speech remain separate.",
      "field-label",
    ],
    [
      "keeps the shared label on the first slot even if an aria-label is provided",
      "Stock Android still resolves Field.Label for slot one when a competing aria-label is passed, and slot two exposes its direct name. Mounted iOS TextInputs independently expose the shared and direct names. HTML label for and installed assistive speech remain separate.",
      "field-label",
    ],
  ].map(([title, remaining, scene]) => ({
    file: "src/otp-field/input/OTPFieldInput.test.tsx",
    title: "<OTPField.Input /> › " + title,
    remaining,
    ...(scene && { platformEvidence: otpLabelEvidence(scene) }),
  })),
  {
    file: "src/otp-field/input/OTPFieldInput.android.test.tsx",
    line: 23,
    title: "<OTPField.Input /> Android › commits each change during an IME composition",
    remaining:
      "The renderer mapping checks a delivered unmarked change. The forced Android web guard commits a and focuses slot two before compositionend. A mounted stock Android marked a instead stays on slot one until finish with zero callbacks in both key profiles. The same first native events precede later replacement or cancellation, so eagerly committing that prefix would also break buffered edits. Ordinary unmarked input and clipboard paste still advance immediately.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "failed",
      nativeFile: "otp-editor-window.native.test.tsx",
      receipt: "android-focus-scope/otp-android-marked-policy.ndjson",
      scenes: ["input-android-23-finish", "input-android-23-replace", "input-android-23-cancel"],
    },
  },
  ...[
    [
      "Field › associates Field.Label with the first slot",
      "The first stock Android editor points to the exact Field.Label node. The ordinary renderer also checks the first-slot label focus command. The HTML for attribute and installed focus delivery remain separate.",
      "field-label",
    ],
    [
      "interactions › external value changes › keeps focus on the tab stop when leading slots unmount as the value is cleared",
      "Removing the leading three editors changes the public callback refs and preserves the three remaining Fabric and Android host identities. The first remaining editor receives focus, is the only OTP Tab candidate and Tabs directly to the outside control. Literal HTML tabindex and installed Fabric transport remain open.",
    ],
    [
      "interactions › external value changes › accepts typing and Backspace after a controlled clear while focused",
      "A stock InputConnection completes 111111 and reaches slot six. The 300 ms clear moves focus to slot one. Android hardware 9, 8 and two Backspaces reproduce every focus and value with one callback per accepted edit. Installed Fabric transport and iOS key delivery remain open.",
    ],
    [
      "Form › accepts valid hidden-input autofill and moves focus to the first slot when autofill is cleared",
      "Checks the complete replacement and last-slot focus command. Native TextInput has no hidden field or whole-code clear notification.",
    ],
    [
      "Form › handles password manager autofill through the hidden input",
      "Checks the original text, matching reason, normalization, sequence, and final focus command on the visible TextInput. Password manager and OS delivery remain unverified.",
    ],
    [
      "Form › composes validation and custom normalization during hidden input autofill",
      "Checks the original payload, normalized text, reason, and callbacks at the native event boundary. OS autofill delivery remains unverified.",
    ],
    [
      "Form › ignores hidden-input autofill when $lockState inside Field",
      "Checks both lock states and retains the original server error when the native text payload arrives. OS autofill delivery remains unverified.",
    ],
    [
      "Form › ignores hidden-input autofill when $lockState outside Field",
      "Checks both lock states, callback suppression and values without Field. OS autofill delivery remains unverified.",
    ],
    [
      "[data-focused] without a blur event › is kept when a previously focused slot unmounts after focus moves to a sibling",
      "The window moves focus from the filled editor to its sibling, then the old editor detaches. The same sibling host keeps focus and both public OTP and Field states remain focused until focus exits. Installed Fabric transport and browser data attributes remain open.",
    ],
    [
      "value handling › prop: validationType › built-in filtering › applies single-character validation to each visible slot",
      "Checks the projected pattern and real component rejection on a visible slot. React Native has no browser pattern-validation engine.",
    ],
    [
      "prop: mask › slot overrides › allows overriding the input type on individual slots",
      "Checks that type tel overrides secure entry on the one masked slot and the default restores it. HTML type is browser-only and the on-device keyboard layout was not exercised.",
    ],
    [
      "Form › prop: autoSubmit › submits the hidden input form when $name",
      "Both original branches submit from a native Modal, preserving Form context. DOM portal ownership and the hidden input are browser-specific.",
    ],
    [
      "Form › prop: autoSubmit › keeps the completed value when the owning form has no requestSubmit method",
      "Checks completion with no registered native submit owner. The browser-specific missing requestSubmit method has no native equivalent.",
    ],
  ].map(([title, remaining, scene]) => ({
    file: "src/otp-field/root/OTPFieldRoot.test.tsx",
    title: "<OTPField.Root /> › " + title,
    remaining,
    ...(scene && { platformEvidence: otpLabelEvidence(scene) }),
  })),
  ...[
    "should handle browser autofill",
    "validates the parsed number when handling browser autofill",
    "ignores hidden-input autofill when $lockState inside Field",
    "ignores hidden-input autofill when $lockState outside Field",
  ].map((title) => ({
    file: "src/number-field/root/NumberFieldRoot.test.tsx",
    title: "<NumberField /> › Form › " + title,
    remaining:
      "Checks the visible TextInput replacement payload and the field's callback, validation or locked state. OS autofill delivery and the browser hidden-input path remain unverified.",
  })),
  ...[
    [
      "allows unicode plus/minus, permille and fullwidth digits on keydown when formatted as percent",
      "The renderer accepts all four keys. UIKit inserted the Unicode sign, digit and permille strings and committed 0.001. Hardware key delivery for those Unicode characters remains open.",
    ],
    [
      "blocks percent and permille symbols on keydown when not formatted as percent",
      "The renderer cancels both keys. The iPhone rejected a keyboard percent and a UIKit-inserted permille, preserving the text and caret. Hardware delivery of the permille key remains open.",
    ],
    [
      "focus selection › keeps the selection the browser set when focus moves into the input",
      "The iPhone selected the whole value on a ref focus request with selectTextOnFocus, then replaced it with one key. The original also relies on selection established by the browser before focus on its default input.",
    ],
  ].map(([title, remaining]) => ({
    file: "src/number-field/input/NumberFieldInput.test.tsx",
    title: "<NumberField.Input /> › " + title,
    remaining,
  })),
  ...[
    [
      "integration: exotic inputs and IME › allows composition key events (IME) without preventing default",
      "Checks delivered composition metadata. Physical IME event delivery and ordering remain unverified.",
    ],
    [
      "prop: largeStep › should not use the `largeStep` prop if no longer holding the shift key",
      "Android reports both shifted presses across the editor keyup and the next ordinary press. The browser fixture injects consecutive pointerdown events without intervening releases.",
    ],
    ...[
      "hidden input › clears the value when autofill empties the hidden input",
      "hidden input › applies an autofilled value to the visible input",
    ].map((title) => [
      title,
      "Checks native TextInput replacement and the value callback. OS autofill delivery remains unverified.",
    ]),
  ].map(([title, remaining]) => ({
    file: "src/number-field/root/NumberFieldRoot.test.tsx",
    title: "<NumberField /> › " + title,
    remaining,
  })),
  ...[
    [
      "increment/NumberFieldIncrement.test.tsx",
      "<NumberField.Increment /> › places the caret at the end of the input when a mouse press focuses it",
      "The Android API 35 window replay moves focus from another View to the stock editor and puts the caret at the end before mouse release, including when a step adds a digit. Installed Fabric and physical mouse delivery remain unverified.",
    ],
    [
      "root/useNumberFieldStepperButton.test.tsx",
      "useNumberFieldStepperButton › <$name /> › press and hold › removes the global release listener when unmounted during a hold",
      "Checks cancellation of the specific native hold timer during unmount. The browser installs a separate global release listener.",
    ],
    [
      "scrub-area/NumberFieldScrubArea.test.tsx",
      "<NumberField.ScrubArea /> › pointerdown guards › keeps a selection the consumer sets in onFocus when a mouse press focuses the input",
      "The Android API 35 window replay focuses the stock editor and honors the selection made by the consumer's onFocus before mouse release. Without that callback the caret stays at the end. Installed Fabric and physical mouse delivery remain unverified.",
    ],
  ].map(([path, title, remaining]) => ({ file: "src/number-field/" + path, title, remaining })),
  {
    file: "src/number-field/increment/NumberFieldIncrement.test.tsx",
    line: 34,
    title:
      "<NumberField.Increment /> › press and hold › stops the hold on release when an ancestor stops pointerup propagation",
    remaining:
      "In both Android API 35 pointer modes the stock primary down changes 0 to 1 and the same View's release commits 1 once. No repeat runs after release. With pointers enabled the button and stopping ancestor see pointer-up while the outer View does not. Stock mode has only the responder phases. Literal browser mouseup ordering and installed delivery remain open.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "number-field-increment-window.native.test.tsx",
      receipt: "android-focus-scope/number-field-increment-observations.json",
      scenes: ["default/34-release", "pointer/34-release"],
    },
  },
  ...[
    [
      "prop: readOnly › keeps focus state in sync on a readOnly field",
      "The renderer checks NumberField state after focus and blur are delivered. On iPhone the stock read-only UITextField remained unfocused after a tap and Command+A.",
    ],
    [
      "should allow navigation keys and not prevent their default behavior",
      "Checks that delivered native navigation keys reach the consumer without changing, committing, or canceling. Native navigation and key delivery remain unverified.",
    ],
    [
      "does not prevent native caret movement for Home/End without min/max",
      "The Android API 35 window replay moves the stock editor caret to both endpoints without a value change. The bounded control takes the NumberField keyboard path. Installed Fabric and the DOM cancellation assertion remain unverified by this replay.",
    ],
    [
      "does not swallow non-printing keys it does not handle",
      "All four keys have the same Android API 35 window handling as a plain stock editor. With generic key events enabled, the consumer receives both phases with Unidentified key and code. The default profile emits no generic callbacks. Installed Fabric and the DOM cancellation assertion remain unverified by this replay.",
    ],
    [
      "prop: smallStep › should use explicit `smallStep` value if provided while holding the alt key",
      "The field receives a native Alt keydown before a modified pointer press and increments by the configured half step. The original dispatches the keydown to document.body.",
    ],
    [
      "prop: smallStep › should not use the `smallStep` prop if no longer holding the alt key",
      "Android reports Alt on the first press and clears it on editor keyup and the next press. The browser fixture injects consecutive pointerdown events without an intervening release.",
    ],
  ].map(([title, remaining]) => ({
    file: "src/number-field/root/NumberFieldRoot.test.tsx",
    title: "<NumberField /> › " + title,
    remaining,
  })),
  ...[
    [
      "touch › always steps on quick touch ($order, before TOUCH_TIMEOUT)",
      "Both directions step twice on genuine quick iPhone contacts. The renderer supplies a touch click on either side of native responder release. The original browser pointer and compatibility mouse events, including touchend before click, have no matching sequence in this iPhone receipt.",
    ],
    [
      "press and hold › does not step twice with pointerdown and click",
      "The packed Android Fabric renderer steps once through the stock touch, mouse pointer and click sequence. Android emits click detail 0. Browser synthesis with detail 1 and installed mouse delivery remain open.",
    ],
    [
      "press and hold › cancels the compatibility click from a touch press when disabled",
      "Checks rejection of the stale native touch release and acceptance of the next clean press after re-enabling. Physical compatibility-event delivery remains unverified.",
    ],
  ].map(([title, remaining]) => ({
    file: "src/number-field/root/useNumberFieldStepperButton.test.tsx",
    title: "useNumberFieldStepperButton › <$name /> › " + title,
    remaining,
  })),
  {
    file: "src/number-field/scrub-area/NumberFieldScrubArea.test.tsx",
    title: "<NumberField.ScrubArea /> › should fire onClick once when clicked without scrubbing",
    remaining:
      "Checks one click from a native responder tap and the absence of a second View click handler. Physical mouse and compatibility click delivery remain unverified.",
  },
  {
    file: "src/slider/root/SliderRoot.test.tsx",
    title:
      "<Slider.Root /> › prop: onValueChange › keeps focus and the active index on the logical thumb after a swap from a %s",
    remaining:
      "Checks the logical thumb's focus styling and active index for both starting points, plus the committed range. Physical focus transfer between native thumbs is unverified.",
  },
  {
    file: "src/number-field/input/NumberFieldInput.test.tsx",
    title: "<NumberField.Input /> › does not report a change when blurring a NaN value",
    remaining:
      "The iPhone displayed NaN before and after blur with no change or commit. The original also checks a React DOM warning about the NaN value attribute.",
  },
  ...[
    [
      2686,
      "integration: exotic inputs and IME › pastes %s numerals through the input contract",
      "Mounted Android API 35 and the retained iPhone both replay the four clipboard strings over the selected zero, retain the source glyphs while focused, and report 123 once as input-paste. The iPhone route requires classifyNativePaste and the version-matched Fabric module, dynamically loaded for this replay. The retained binary alone reports input-change. Installed Android Fabric and an installed ordinarily linked iOS consumer remain open.",
      ["2686-Persian", "2686-Arabic-Indic", "2686-fullwidth", "2686-Han"],
    ],
    [
      2965,
      "pasting at the caret › does not paste into a readOnly field",
      "The mounted read-only Android editor focuses through its public ref, selects 1 and retains it when the stock Paste action is requested. On iPhone a paste left the read-only editor at 1 with no change callback. The stock read-only UITextField did not acquire focus or select the text.",
      ["2965-read-only"],
    ],
  ].map(([line, title, remaining, scenes]) => ({
    file: "src/number-field/root/NumberFieldRoot.test.tsx",
    line,
    title: "<NumberField /> › " + title,
    remaining,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "number-field-paste-window.native.test.tsx",
      receipt: "android-focus-scope/number-field-paste.ndjson",
      scenes,
    },
  })),
  ...[
    [
      "Form › omits a radio associated to another form via the `form` prop",
      "The parent onFormSubmit callback includes choice: null and the external native Form receives the selected value. The original HTML FormData membership assertion remains browser-specific.",
    ],
  ].map(([title, remaining]) => ({
    file: "src/radio-group/RadioGroup.test.tsx",
    title: "<RadioGroup /> › " + title,
    remaining,
  })),
  ...[
    [
      "value handling › clamps an overlong default value to the rendered slot count",
      "Checks all six slots and registered submission. Per-slot browser maxlength and the hidden input have no native counterpart.",
    ],
    [
      "accessibility › prop: autoComplete › allows overriding the autocomplete attribute",
      "Checks the first TextInput hint override and the later slots. The browser hidden-input attribute and OS autofill delivery remain unverified.",
    ],
    [
      "interactions › external value changes › moves focus to the first empty slot when a controlled value is $name while focused",
      "The Android window moves focus from slot six to slot one for a clear and slot three for a shortening to 12. Each destination is the only editor in native forward focus search and Tabs directly outside. Callback refs change while the original hosts are retained. Literal HTML tabindex and installed Fabric transport remain open.",
    ],
    [
      "Form › prop: autoSubmit › keeps focus on the first invalid field when auto-submit is blocked",
      "Checks the invalid state and per-host focus command. Physical focus needs device verification.",
    ],
  ].map(([title, remaining]) => ({
    file: "src/otp-field/root/OTPFieldRoot.test.tsx",
    title: "<OTPField.Root /> › " + title,
    remaining,
  })),
  ...[
    [
      "src/radio-group/RadioGroup.test.tsx",
      2307,
      "<RadioGroup /> › Form › focuses the first enabled radio when all radios start disabled",
      "radios-2307",
      "After Enable and Submit, the mounted Android Activity focuses the original first radio. The required form blocks submission with both radios unchecked. Installed Fabric transport and browser activeElement remain open.",
    ],
    [
      "src/radio-group/RadioGroup.test.tsx",
      2338,
      "<RadioGroup /> › Form › validates and focuses the first radio after its ancestor fieldset is enabled",
      "radios-2338",
      "After enabling Fieldset.Root, the mounted Android Activity focuses the original first radio and the packed Field.Error exposes required. Installed Fabric transport and the browser's HTML fieldset constraint behavior remain open.",
    ],
    [
      "src/number-field/root/NumberFieldRoot.test.tsx",
      1825,
      "<NumberField /> › Form › focuses the input when the field receives an error from Form",
      "number-1825",
      "The native Submit button supplies the error through Form.errors. The packed Field becomes invalid, the error is shown, and the original stock Android editor takes window focus while retaining 1. Installed Fabric transport and the literal browser aria-invalid attribute remain open.",
    ],
  ].map(([file, line, title, scene, remaining]) => ({
    file,
    line,
    title,
    remaining,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "invalid-submit-window.native.test.tsx",
      receipt: "android-focus-scope/invalid-submit-observations.json",
      scene,
    },
  })),
  ...[
    [
      "prop: teleportDistance › wraps the virtual cursor around the allowed bounds",
      "Delivers two mouse moves with the same sample deltas through stock Fabric. The packed cursor's center wraps to surface x=50 and x=170. Physical movement, native painting, and browser Pointer Lock remain outside the renderer.",
    ],
    [
      "syncs the visible input value when scrubbing after pasting",
      "The renderer delivers replacement text through TextInput. Device clipboard delivery and selection replacement are unverified.",
    ],
  ].map(([title, remaining]) => ({
    file: "src/number-field/scrub-area/NumberFieldScrubArea.test.tsx",
    title: "<NumberField.ScrubArea /> › " + title,
    remaining,
  })),
  ...[
    [
      75,
      "blocks scrolling for a single-touch scrub",
      "In a mounted Android ScrollView the single finger keeps the offset at zero and changes and commits the value, while the same movement on a nearby peer scrolls. A stock cancellation clears the scrub without committing. The original DOM touchstart cancellation result and installed input delivery remain open.",
      ["75-single-responder", "75-single-pointer", "75-cancel-responder", "75-cancel-pointer"],
    ],
    [
      83,
      "leaves multi-touch gestures such as pinch-zoom to the browser",
      "Android reports one down and then a second contact. The packed field yields before movement, the stock ScrollView scrolls, and a quick second release cannot resume the scrub or commit. The DOM touchstart dispatch result, browser pinch zoom, and installed input delivery remain open.",
      [
        "83-handoff-responder",
        "83-handoff-pointer",
        "83-quick-lift-responder",
        "83-quick-lift-pointer",
      ],
    ],
  ].map(([line, title, remaining, scenes]) => ({
    file: "src/number-field/scrub-area/NumberFieldScrubArea.test.tsx",
    line,
    title: "<NumberField.ScrubArea /> › touch input › " + title,
    remaining,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "number-field-scrub-scroll-window.native.test.tsx",
      receipt: "android-drawer-text-selection/number-field-scrub-scroll-observations.json",
      scenes,
    },
  })),
  ...["renders when using mouse input", "only renders a cursor for the active scrub area"].map(
    (title) => ({
      file: "src/number-field/scrub-area-cursor/NumberFieldScrubAreaCursor.test.tsx",
      title: "<NumberField.ScrubAreaCursor /> › " + title,
      remaining:
        "Delivers a primary mouse press through the stock Fabric view and observes the mounted cursor of its area. Physical mouse delivery and web Pointer Lock remain outside this verification.",
    }),
  ),
  {
    file: "src/radio-group/RadioGroup.test.tsx",
    title:
      "<RadioGroup /> › Field › [data-focused] without a blur event › is kept when a previously focused radio unmounts after focus moves to a sibling",
    remaining:
      "The fixture observes focus and blur on the actual forwarded hosts and keeps the focused sibling and Field state after detachment. OS focus retention after an unmount is outside the renderer.",
  },
  {
    file: "src/radio-group/RadioGroup.test.tsx",
    title:
      "<RadioGroup /> › Field › [data-focused] without a blur event › is not acquired when focus lands on a disabled radio",
    remaining:
      "The fixture delivers focus to the disabled host and verifies that Field does not acquire focus. Whether a platform can focus the disabled host is outside the renderer.",
  },
  {
    file: "src/radio-group/RadioGroup.test.tsx",
    title:
      "<RadioGroup /> › Field › [data-focused] without a blur event › is not reacquired when a radio disabled while focused is refocused",
    remaining:
      "The fixture delivers blur and refocus to the same disabled host and verifies that Field stays unfocused. The platform's ability to refocus the disabled host is outside the renderer.",
  },
  {
    file: "src/radio-group/RadioGroup.test.tsx",
    title:
      "<RadioGroup /> › Field › [data-focused] without a blur event › is reacquired when a radio that kept focus while disabled is re-enabled",
    remaining:
      "The fixture verifies the same host and restored Field state without a second focus event. This assumes the native host kept focus while disabled.",
  },
  {
    file: "src/radio-group/RadioGroup.test.tsx",
    title:
      "<RadioGroup /> › Field › [data-focused] without a blur event › is reacquired when an arrow key moves focus from a disabled radio to an enabled sibling",
    remaining:
      "The fixture delivers ArrowDown to the disabled host, observes a focus request on the exact enabled sibling, then delivers its host focus event. Physical key delivery and OS focus are outside the renderer.",
  },
  ...choiceControls.behaviorResiduals,
  {
    file: "src/field/control/FieldControl.test.tsx",
    line: 455,
    title: "<Field.Control /> › validates when Enter does not implicitly submit the form",
    remaining:
      "The native substitute delivers TextInput keyPress in multiline newline mode and validates the active editor once without submitting. The Android replay observes the actual editor events from Gboard. Two single-line editors do not suppress an RN submitEditing event as they do in the HTML implicit-submit algorithm.",
  },
  {
    file: "src/field/control/FieldControl.test.tsx",
    line: 506,
    title: "<Field.Control /> › validates the latest value when Enter does not submit the form",
    remaining:
      "A delivered native Enter keyPress in multiline newline mode reaches the enclosing Form handler and validates its committed controlled value once. This adapts the original synthetic DOM keydown. On Android the stock editor's keyPress depends on IME delivery and is distinct from a raw hardware keydown.",
  },
  {
    file: "src/field/control/FieldControl.test.tsx",
    title: "<Field.Control /> › validates when a disabled submit button blocks implicit submission",
    remaining:
      "A retained Android keyboard-path injection produced submitEditing and validated only the focused field while the disabled default Button stayed inactive. The renderer delivers submitEditing directly. The original browser implicit-submit algorithm remains a platform distinction.",
  },
  {
    file: "src/field/control/FieldControl.test.tsx",
    title: "<Field.Control /> › validates once when Enter implicitly submits a form",
    remaining:
      "The renderer and retained Android Gboard action exercise one native default Button activation and one validation per field in a single Form submission. The HTML implicit-submit algorithm and DOM keyboard event remain distinct.",
  },
  {
    file: "src/field/root/FieldRoot.test.tsx",
    title: "<Field.Root /> › custom validity ownership › clears the message it set itself",
    remaining:
      "Native Field.Error exposes and clears the custom message and control invalidity. HTML validationMessage newline normalization is browser-specific.",
  },
  {
    file: "src/field/root/FieldRoot.test.tsx",
    title:
      "<Field.Root /> › custom validity ownership › clears its own message on an input that became disabled",
    remaining:
      "Native Field.Error and control invalidity clear after validation while disabled. React Native does not expose the HTML control's validationMessage property.",
  },
  {
    file: "src/field/root/FieldRoot.test.tsx",
    title:
      "<Field.Root /> › custom validity ownership › does not adopt a native message as the message it displaced",
    remaining:
      "Field.Validity reports the custom error while the email constraint also fails, then clears the message and both flags on the valid address. Reading validationMessage from the individual HTML input remains browser-specific.",
  },
  ...scrollAreaSizingAudit.flatMap(({ line, title, remaining }) =>
    remaining
      ? [
          {
            file: "src/scroll-area/root/ScrollAreaRoot.test.tsx",
            line,
            title: scrollAreaSizingTitle(title),
            remaining,
          },
        ]
      : [],
  ),
  {
    file: "src/scroll-area/scrollbar/ScrollAreaScrollbar.test.tsx",
    title:
      "<ScrollArea.Scrollbar /> › data-hovering attribute › detects a viewport that is already hovered on mount",
    remaining:
      "The port mounts the track after a native mouse enter. An element already under the pointer without a React enter notification depends on the CSS :hover query.",
  },
  {
    file: "src/scroll-area/scrollbar/ScrollAreaScrollbar.test.tsx",
    title:
      "<ScrollArea.Scrollbar /> › data-hovering attribute › adds [data-hovering] when the synthetic pointer target differs from the native path",
    remaining:
      "A mouse PointerOver from a stock viewport descendant bubbles to Root, sets the track hover marker, and clears on Root leave. The browser's deliberately inconsistent composedPath and synthetic target remain browser assertions.",
  },
  {
    file: "src/scroll-area/scrollbar/ScrollAreaScrollbar.test.tsx",
    line: 225,
    title: "<ScrollArea.Scrollbar /> › track pointer down › ignores non-primary pointer presses",
    remaining:
      "A mounted Android secondary mouse press leaves offset zero and native snapping intact. The provisional stock JS responder clears on up. A primary press on the same track moves the viewport. Literal CSS scroll snap and installed-device delivery remain open.",
  },
  {
    file: "src/scroll-area/scrollbar/ScrollAreaScrollbar.test.tsx",
    title:
      "<ScrollArea.Scrollbar /> › track pointer down › ignores thumb clicks when the native path differs from the synthetic target",
    remaining:
      "A native thumb descendant bubbles to the track without a jump, even beyond the logical thumb interval, and can drag. A track hit at the same page coordinate jumps. Browser shadow retargeting and composedPath disagreement remain browser assertions.",
  },
  ...[
    "cancels a $name press on the track so focus stays on the active element",
    "cancels the press on the thumb so focus stays on the active element",
  ].map((title) => ({
    file: "src/scroll-area/scrollbar/ScrollAreaScrollbar.test.tsx",
    title: `<ScrollArea.Scrollbar /> › track mouse down › ${title}`,
    remaining:
      "The packed renderer retains the mounted stock TextInput focus across the delivered mouse button and responder sequence. Native hardware mouse focus transfer and DOM mousedown default prevention remain unverified here.",
  })),
  {
    file: "src/scroll-area/scrollbar/ScrollAreaScrollbar.test.tsx",
    line: 261,
    title:
      "<ScrollArea.Scrollbar /> › track pointer down › does not start a track gesture without a thumb",
    remaining:
      "A primary mouse press on the mounted Android track keeps the 200-point and 1,000-point content trials at offset zero with snap settings intact. Neither grants the track responder without a thumb. Literal CSS scroll snap and installed-device delivery remain open.",
  },
  {
    file: "src/scroll-area/scrollbar/ScrollAreaScrollbar.test.tsx",
    title:
      "<ScrollArea.Scrollbar /> › track pointer down › clears track drag state on pointer cancel",
    remaining:
      "Native responder termination clears the active drag and leaves native snapToInterval set. Browser pointer capture and temporary CSS scroll-snap-style restoration are browser assertions.",
  },
  {
    file: "src/scroll-area/scrollbar/ScrollAreaScrollbar.test.tsx",
    title:
      "<ScrollArea.Scrollbar /> › track click by axis › scrolls into the negative RTL range when clicking a horizontal RTL track",
    remaining:
      "The iOS RTL track moves toward the logical end using stock ScrollView nonnegative horizontal offsets. Negative scrollLeft is a browser convention.",
  },
  {
    file: "src/scroll-area/scrollbar/ScrollAreaScrollbar.test.tsx",
    title:
      "<ScrollArea.Scrollbar /> › scroll snap on track press › does not snap the initial jump-to-click position",
    remaining:
      "The packed native ScrollView uses the original 400-point viewport, 2000-point content, 900-point jump and neighboring 800- and 1000-point stops. Chromium CSS scroll-snap restoration and DOM pointer dispatch remain browser assertions.",
  },
  {
    file: "src/scroll-area/thumb/ScrollAreaThumb.test.tsx",
    line: 235,
    title:
      "<ScrollArea.Thumb /> › clears scrolling state on pointer cancel without releasing stale capture",
    remaining:
      "Stock Android ACTION_CANCEL ends the mouse responder, clears thumb scrolling and restores snap settings at offset 165 without a settling command or a stale Fabric capture release. The throwing DOM releasePointerCapture spy and installed-device cancellation remain open.",
  },
  {
    file: "src/scroll-area/thumb/ScrollAreaThumb.test.tsx",
    line: 535,
    title:
      "<ScrollArea.Thumb /> › scroll snap › lets a new pointer take over when capture was silently dropped",
    remaining:
      "A replacement Android ACTION_DOWN whose active list contains only the new contact resumes at 100, moves to 165, and settles the mounted viewport at 200 on release. Silent browser capture loss, literal CSS snap restoration, and installed-device delivery remain open.",
  },
  {
    file: "src/scroll-area/thumb/ScrollAreaThumb.test.tsx",
    line: 555,
    title: "<ScrollArea.Thumb /> › scroll snap › ignores non-primary pointer presses",
    remaining:
      "A mounted Android secondary mouse press preserves snap policy and offset zero and never requests Fabric pointer capture. It provisionally grants the stock JS responder in the touch-first sequence, then clears it on up. DOM capture, literal CSS snap and installed-device delivery remain open.",
  },
  {
    file: "src/scroll-area/thumb/ScrollAreaThumb.test.tsx",
    title: "<ScrollArea.Thumb /> › handles a thumb gesture when no viewport is mounted",
    remaining:
      "The port verifies the stationary native thumb and inactive responder without a viewport. The blank CSS transform string is specific to browser layout.",
  },
  {
    file: "src/scroll-area/thumb/ScrollAreaThumb.test.tsx",
    title: "<ScrollArea.Thumb /> › handles the viewport unmounting from a user pointer-up callback",
    remaining:
      "The original user release removes the viewport and leaves no scrolling or native scroll commands. Reading the detached viewport CSS scroll-snap style is a browser assertion.",
  },
  {
    file: "src/scroll-area/thumb/ScrollAreaThumb.test.tsx",
    title:
      "<ScrollArea.Thumb /> › horizontal dragging › updates LTR scroll position and pointer capture state",
    remaining:
      "The native responder retains the original movement and release sequence. The DOM setPointerCapture and releasePointerCapture methods are browser assertions.",
  },
  {
    file: "src/scroll-area/thumb/ScrollAreaThumb.test.tsx",
    title:
      "<ScrollArea.Thumb /> › horizontal dragging › uses the negative RTL range and clears scrolling on pointer cancel",
    remaining:
      "The native RTL thumb moves toward logical end and termination clears scrolling. Negative scrollLeft and DOM capture are browser conventions.",
  },
  {
    file: "src/scroll-area/thumb/ScrollAreaThumb.test.tsx",
    line: 305,
    title:
      "<ScrollArea.Thumb /> › ends a drag whose release was missed instead of scrolling on hover",
    remaining:
      "A buttonless Android hover from the owning mouse restores snap at offset 180 and clears scrolling without waiting for a timeout or terminal event. Another mouse ID leaves the drag active, and a late release does not settle it. Silent browser capture loss, literal CSS snap restoration, and installed-device delivery remain open.",
  },
  {
    file: "src/scroll-area/thumb/ScrollAreaThumb.test.tsx",
    title:
      "<ScrollArea.Thumb /> › scroll snap › disables viewport scroll snap while dragging and restores it on release",
    remaining:
      "The mounted ScrollView suspends its snap interval for the owning scrollbar responder and restores it on release. Browser pointer capture and CSS scroll-snap, and the platform’s final settled offset, remain open.",
  },
  {
    file: "src/scroll-area/thumb/ScrollAreaThumb.test.tsx",
    line: 503,
    title: "<ScrollArea.Thumb /> › scroll snap › restores viewport scroll snap on pointer cancel",
    remaining:
      "Android mouse down suspends interval, offsets and paging on the mounted ScrollView. ACTION_CANCEL restores all three at the unchanged offset zero and clears ownership. Browser pointer capture, literal CSS scroll snap, and installed-device delivery remain open.",
  },
  {
    file: "src/scroll-area/thumb/ScrollAreaThumb.test.tsx",
    line: 517,
    title: "<ScrollArea.Thumb /> › scroll snap › ignores a second pointer while a drag is active",
    remaining:
      "Android pointer down and up for the second contact leave the first contact's responder active at offset 100 with snap suspended. The first contact can move to 165 and settle the viewport to 200 on release. Browser pointer capture, literal CSS snap restoration, and installed-device delivery remain open.",
  },
  {
    file: "src/scroll-area/viewport/ScrollAreaViewport.test.tsx",
    title: "<ScrollArea.Viewport /> › does not use a presentational role on the focusable viewport",
    remaining:
      "The native ScrollView has focusable set and no presentational role. HTML tabindex ordering is a browser assertion.",
  },
  {
    file: "src/scroll-area/viewport/ScrollAreaViewport.test.tsx",
    title:
      "<ScrollArea.Viewport /> › data-scrolling attribute › adds [data-scrolling] in touch modality even when the gesture delivers no events",
    remaining:
      "The iOS Fabric user-scroll flag preserves the transition when JS receives scroll without a gesture callback. The browser result derives this from persisted WebKit touch modality.",
  },
  {
    file: "src/scroll-area/viewport/ScrollAreaViewport.test.tsx",
    title:
      "<ScrollArea.Viewport /> › data-scrolling attribute › restores programmatic scroll suppression after modality flips back to mouse",
    remaining:
      "The iOS native scroll provenance preserves the transition back to programmatic suppression. Browser document pointer modality is implemented separately.",
  },
  {
    file: "src/checkbox/root/CheckboxRoot.test.tsx",
    title:
      "<Checkbox.Root /> › Form › should include the checkbox value in form submission, matching native checkbox behavior",
    remaining:
      "The native Form submits the logical checked boolean and preserves the original sequence and association. HTML checkbox serialization to default or custom strings, or omission when unchecked, remains specific to FormData.",
  },
  {
    file: "src/checkbox/root/CheckboxRoot.test.tsx",
    title: "<Checkbox.Root /> › Form › submits to an external form when `form` is provided",
    remaining:
      "The native Form submits the logical checked boolean and preserves the original sequence and association. HTML checkbox serialization to default or custom strings, or omission when unchecked, remains specific to FormData.",
  },
  {
    file: "src/checkbox/root/CheckboxRoot.test.tsx",
    title: "<Checkbox.Root /> › Form › submits uncheckedValue to an external form when unchecked",
    remaining:
      "The native Form submits the logical checked boolean and preserves the original sequence and association. HTML checkbox serialization to default or custom strings, or omission when unchecked, remains specific to FormData.",
  },
  {
    file: "src/checkbox/root/CheckboxRoot.test.tsx",
    title:
      "<Checkbox.Root /> › Form › should include the custom checkbox value in form submission, matching native checkbox behavior",
    remaining:
      "The native Form submits the logical checked boolean and preserves the original sequence and association. HTML checkbox serialization to default or custom strings, or omission when unchecked, remains specific to FormData.",
  },
  {
    file: "src/switch/root/SwitchRoot.test.tsx",
    title:
      "<Switch.Root /> › Form › should include the switch value in form submission, matching native checkbox behavior",
    remaining:
      "The native Form submits the logical checked boolean and preserves the original submission sequence and association. HTML serialization through value or uncheckedValue remains specific to hidden checkbox FormData.",
  },
  {
    file: "src/switch/root/SwitchRoot.test.tsx",
    title: "<Switch.Root /> › Form › submits to an external form when `form` is provided",
    remaining:
      "The native Form submits the logical checked boolean and preserves the original submission sequence and association. HTML serialization through value or uncheckedValue remains specific to hidden checkbox FormData.",
  },
  {
    file: "src/switch/root/SwitchRoot.test.tsx",
    title: "<Switch.Root /> › Form › submits uncheckedValue to an external form when off",
    remaining:
      "The native Form submits the logical checked boolean and preserves the original submission sequence and association. HTML serialization through value or uncheckedValue remains specific to hidden checkbox FormData.",
  },
  {
    file: "src/switch/root/SwitchRoot.test.tsx",
    title:
      "<Switch.Root /> › Form › should submit uncheckedValue when switch is off and uncheckedValue is specified",
    remaining:
      "The native Form submits the logical checked boolean and preserves the original submission sequence and association. HTML serialization through value or uncheckedValue remains specific to hidden checkbox FormData.",
  },
  {
    file: "src/switch/root/SwitchRoot.test.tsx",
    title: "<Switch.Root /> › Form › should submit custom uncheckedValue when switch is off",
    remaining:
      "The native Form submits the logical checked boolean and preserves the original submission sequence and association. HTML serialization through value or uncheckedValue remains specific to hidden checkbox FormData.",
  },
  {
    file: "src/switch/root/SwitchRoot.test.tsx",
    title:
      "<Switch.Root /> › Form › submits custom value and uncheckedValue across an off/on/off cycle",
    remaining:
      "The native Form submits the logical checked boolean and preserves the original submission sequence and association. HTML serialization through value or uncheckedValue remains specific to hidden checkbox FormData.",
  },
  {
    file: "src/switch/root/SwitchRoot.test.tsx",
    title: "<Switch.Root /> › Form › does not submit uncheckedValue when disabled",
    remaining:
      "The native Form verifies that the disabled switch field is absent from submitted values. Exact hidden checkbox FormData serialization is browser-specific.",
  },
  {
    file: "src/switch/root/SwitchRoot.test.tsx",
    title: "<Switch.Root /> › Field › Field.Description",
    remaining:
      "The native switch retains the user-provided and field description IDs on its public host. The standalone hidden checkbox description ID is specific to HTML.",
  },
  {
    file: "src/number-field/root/NumberFieldRoot.test.tsx",
    title: "<NumberField /> › Form › should include the input value in the form submission",
    remaining:
      "The native Form retains the original value or form-owner sequence with numeric values and null for empty input. String serialization and the empty string are HTML FormData assertions.",
  },
  {
    file: "src/number-field/root/NumberFieldRoot.test.tsx",
    title: "<NumberField /> › Form › should not include formatting in the submitted value",
    remaining:
      "The native Form retains the original value or form-owner sequence with numeric values and null for empty input. String serialization and the empty string are HTML FormData assertions.",
  },
  {
    file: "src/number-field/root/NumberFieldRoot.test.tsx",
    title: "<NumberField /> › Form › submits to an external form when `form` is provided",
    remaining:
      "The native Form retains the original value or form-owner sequence with numeric values and null for empty input. String serialization and the empty string are HTML FormData assertions.",
  },
  {
    file: "src/number-field/root/NumberFieldRoot.test.tsx",
    title: "<NumberField /> › Form › only validates the form specified by `form`",
    remaining:
      "The native Form retains the original value or form-owner sequence with numeric values and null for empty input. String serialization and the empty string are HTML FormData assertions.",
  },
  {
    file: "src/form/Form.test.tsx",
    title:
      "<Form /> › focuses the first invalid field in document order when keyed fields are reordered",
    remaining:
      "A mounted Android API 35 Activity confirms that both original checkbox hosts survive the keyed reorder. Invalid submit focuses the original b, then a after b is checked. The registration-order control focuses a on the first submit. Installed Fabric delivery remains open. On iOS a request to a generic checkbox did not move keyboard focus or dispatch a focus event.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "invalid-submit-window.native.test.tsx",
      receipt: "android-focus-scope/form-keyed-order.json",
      scene: "form-151",
    },
  },
  {
    file: "src/field/root/FieldRoot.test.tsx",
    title: "<Field.Root /> › prop: validate › treats $label result as valid",
    remaining:
      "The four original rows assert native validity, error absence, and successful submission. The browser constraint validationMessage property has no counterpart on TextInput.",
  },
  {
    file: "src/checkbox-group/useCheckboxGroupParent.test.tsx",
    title: "useCheckboxGroupParent › does not select a child without an identifying value",
    remaining:
      "The native no-value child stays unchecked and keeps its ID on the public control. The sibling hidden input ID assertion is specific to HTML.",
  },
  {
    file: "src/radio/root/RadioRoot.test.tsx",
    title:
      "<Radio.Root /> › prop: disabled › does not acquire the field focused state when focused programmatically",
    remaining:
      "The disabled radio remains disabled and does not acquire Field focus in response to a dispatched native focus notification. Programmatically focusing a disabled web radio is a distinct HTML behavior.",
  },
  {
    file: "src/radio-group/RadioGroup.test.tsx",
    title:
      "<RadioGroup /> › Form › excludes a disabled selected radio from onFormSubmit to match native form data",
    remaining:
      "The native Form assertions retain the logical projection and before/after transitions. Raw HTML FormData checks are browser-specific. A whole field disabled by a native Fieldset is omitted.",
  },
  {
    file: "src/radio-group/RadioGroup.test.tsx",
    title:
      "<RadioGroup /> › Form › includes a selected radio again when it is re-enabled before form submission",
    remaining:
      "The native Form assertions retain the logical projection and before/after transitions. Raw HTML FormData checks are browser-specific. A whole field disabled by a native Fieldset is omitted.",
  },
  {
    file: "src/radio-group/RadioGroup.test.tsx",
    title:
      "<RadioGroup /> › Form › excludes an initially disabled selected radio from onFormSubmit to match native form data",
    remaining:
      "The native Form assertions retain the logical projection and before/after transitions. Raw HTML FormData checks are browser-specific. A whole field disabled by a native Fieldset is omitted.",
  },
  {
    file: "src/radio-group/RadioGroup.test.tsx",
    title: "<RadioGroup /> › Form › projects an enabled selected radio, matching native form data",
    remaining:
      "The native Form assertions retain the logical projection and before/after transitions. Raw HTML FormData checks are browser-specific. A whole field disabled by a native Fieldset is omitted.",
  },
  {
    file: "src/radio-group/RadioGroup.test.tsx",
    title:
      "<RadioGroup /> › Form › excludes a radio disabled through an ancestor <fieldset disabled> to match native form data",
    remaining:
      "The native Form assertions retain the logical projection and before/after transitions. Raw HTML FormData checks are browser-specific. A whole field disabled by a native Fieldset is omitted.",
  },
  {
    file: "src/radio-group/RadioGroup.test.tsx",
    title:
      "<RadioGroup /> › Form › includes a selected radio after its ancestor fieldset is enabled",
    remaining:
      "The native Form assertions retain the logical projection and before/after transitions. Raw HTML FormData checks are browser-specific. A whole field disabled by a native Fieldset is omitted.",
  },
  {
    file: "src/radio-group/RadioGroup.test.tsx",
    title:
      "<RadioGroup /> › Form › includes a context-portaled radio without native form association in onFormSubmit",
    remaining:
      "The native Form assertions retain the logical projection and before/after transitions. Raw HTML FormData checks are browser-specific. A whole field disabled by a native Fieldset is omitted.",
  },
  {
    file: "src/radio-group/RadioGroup.test.tsx",
    title:
      "<RadioGroup /> › Form › submits null when the selected radio in a required group is disabled, matching native validity",
    remaining:
      "The native Form assertions retain the logical projection and before/after transitions. Raw HTML FormData checks are browser-specific. A whole field disabled by a native Fieldset is omitted.",
  },
  {
    file: "src/slider/control/SliderControl.test.tsx",
    title: "<Slider.Control /> › handles touch interactions that originate on a text node",
    remaining:
      "The mounted Android 35 ReactTextView supplies the original touch target and the packed Slider changes to 60 with track-press and thumb index 0. The literal DOM text node under a span is browser-specific.",
  },
  {
    file: "src/slider/control/SliderControl.test.tsx",
    title:
      "<Slider.Control /> › cancelled gestures › ignores %s from another finger during a touch drag",
    remaining:
      "The mounted Android 35 replay removes only the competing contact with ACTION_POINTER_UP, using FLAG_CANCELED for the cancellation variant. Stock React Native delivers both as touch end for contact 2, and contact 1 continues to 80 before its own cancellation commits once. An injected topTouchCancel terminates the entire React Native responder in the renderer-only fixture. Browser document routing remains browser-specific.",
  },
  {
    file: "src/slider/control/SliderControl.test.tsx",
    title:
      "<Slider.Control /> › cancelled gestures › ends a cancelled %s drag after disabling and re-enabling during a touch drag",
    remaining:
      "After the disabled touch is canceled and the Slider re-enabled, mounted Android 35 mouse and pen streams commit 70 once. The default dispatcher commits through the responder. With pointer events enabled, the same streams commit on pointer cancellation. The stale outside move and up leave the Slider unchanged. Browser document routing and installed pointer capture are outside the replay.",
  },
  {
    file: "src/slider/control/SliderControl.test.tsx",
    title: "<Slider.Control /> › cancelled gestures › commits and ends a %s drag on pointercancel",
    remaining:
      "Mounted Android 35 mouse and pen streams commit 70 once and clear dragging on cancellation. With pointer events enabled, the pointer cancellation supplies the commit. The subsequent outside contact starts on the mounted neighboring View and leaves the Slider unchanged. Browser document routing and installed pointer capture are outside the replay.",
  },
  {
    file: "src/slider/control/SliderControl.test.tsx",
    title:
      "<Slider.Control /> › cancelled gestures › keeps a touch drag going after pointercancel and commits and ends it on touchcancel",
    remaining:
      "Stock Android 35 delivers touch cancellation before pointer cancellation from the same ACTION_CANCEL, and only the touch cancellation commits 70. The renderer-only counterpart exercises the original pointer-cancel, continue dragging, touch-cancel order. The attached Android fixture also verifies that later outside touches emit no Slider callback.",
  },
  {
    file: "src/slider/control/SliderControl.test.tsx",
    title:
      "<Slider.Control /> › does not resurrect a removed thumb value when the range shrinks mid-drag",
    remaining:
      "The mounted Android 35 mouse starts on thumb 2 and drags it to 50 in a measured 100-point control. Shrink preserves the first two tags and values, and the subsequent move and release emit zero callbacks. The original mock changes only the DOM control rect, so the browser reaches 100 at the same x.",
  },
  {
    file: "src/slider/control/SliderControl.test.tsx",
    title:
      "<Slider.Control /> › clears cached interaction state when the controlled range grows mid-drag",
    remaining:
      "The mounted Android 35 mouse release after the range grows emits zero commits. The first two thumb tags survive, and a fresh drag starts on the added thumb and changes and commits [10, 20, 80] once. The original mock changes only the DOM control rect, so the browser reaches 100 at the same x.",
  },
];

const otpRoot = "otp-field/root/OTPFieldRoot.test.tsx";
const otpModeGroup =
  "<OTPField.Root /> › value handling › prop: validationType › hidden validation input";
const otpModes = [
  "allows a custom inputMode when validation is set to `none`",
  "allows overriding the built-in inputMode when needed",
].map((name) => otpModeGroup + " › " + name);
dedicatedCases[otpRoot]["otp-keyboard-mode.native.test.tsx"] = otpModes;
behaviorResiduals.push(
  ...otpModes.map((title) => ({
    file: `src/${otpRoot}`,
    title,
    remaining:
      "All six stock TextInputs convert the requested mode to the native keyboard type while the Root still applies its selected value validation. The hidden HTML validation input and displayed system keyboard remain outside the renderer replay.",
  })),
);

const otpFallbackFile = "otp-field/root/OTPFieldRoot.react17.test.tsx";
const otpFallbackTitle =
  "<OTPField.Root /> with the React 17 id fallback › omits generated slot ids during SSR until the client fallback is assigned";
dedicatedCases[otpFallbackFile] = { "choice-id-fallback.native.test.tsx": [otpFallbackTitle] };
behaviorResiduals.push({
  file: `src/${otpFallbackFile}`,
  title: otpFallbackTitle,
  remaining:
    "The pinned SafeReact fallback omits both native slot IDs in server rendering, preserves explicit server IDs, and assigns distinct generated IDs on a fresh stock native mount. HTML serialization and same-tree hydration are browser observations.",
});

const sliderCatalog = require("#slider-behavior-catalog");
for (const [file, fixtures] of [
  ...Object.entries(sliderCatalog.dedicatedCases),
  ...Object.entries(choiceIndicator.dedicatedCases),
]) {
  dedicatedCases[file] = { ...dedicatedCases[file], ...fixtures };
}

module.exports = {
  behaviorCases,
  behaviorGaps,
  behaviorResiduals: [
    ...behaviorResiduals,
    ...sliderCatalog.behaviorResiduals,
    ...choiceIndicator.behaviorResiduals,
  ],
  dedicatedCases,
  nativeContracts: {
    ...nativeContracts,
    ...sliderCatalog.nativeContracts,
    ...choiceIndicator.nativeContracts,
    ...choiceControls.nativeContracts,
  },
};
