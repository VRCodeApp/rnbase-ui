const checkbox = "checkbox/root/CheckboxRoot.test.tsx";
const indicator = "checkbox/indicator/CheckboxIndicator.test.tsx";
const group = "checkbox-group/CheckboxGroup.test.tsx";
const parent = "checkbox-group/useCheckboxGroupParent.test.tsx";
const radio = "radio/root/RadioRoot.test.tsx";
const radioGroup = "radio-group/RadioGroup.test.tsx";
const fieldLabel = "field/label/FieldLabel.test.tsx";
const switchRoot = "switch/root/SwitchRoot.test.tsx";
const interactions = "choice-interactions.native.test.tsx";
const labels = "choice-labels.native.test.tsx";
const labelActions = "choice-label-actions.native.test.tsx";
const field = "choice-field.native.test.tsx";
const fallback = "choice-id-fallback.native.test.tsx";
const choiceModifier = "choice-modifier-fabric.native.test.tsx";
const modifierTitle =
  "should report keyboard modifier event properties when calling onCheckedChange";
const shiftSpaceTitle = "preserves the Shift modifier and change details on Shift+Space";

const hidden =
  "The native fixture exercises the exposed control and its state. A separate hidden HTML checkbox and its ID, checked state or click target are specific to the browser.";
const labelFor =
  "The native fixture verifies the label text, host IDs, accessibilityLabelledBy association and applicable activation. The HTML label for attribute and hidden input association remain browser-specific.";
const mountedLabelFor =
  "The mounted Android 15 choice node's labeledBy destination matches the sibling Field.Label node with the expected text and distinct native ID. The separate hidden input, literal HTML for and aria-labelledby attributes, and assistive speech remain open. See android-focus-scope/choice-label-nodes.md.";
const mountedLabelRetarget =
  "The same mounted Android 15 choice node retargets its labeledBy destination from Label A to Label B when the control ID and registered Field.Label change. The separate hidden input, literal HTML for and aria-labelledby attributes, and assistive speech remain open. See android-focus-scope/choice-label-nodes.md.";
const required =
  "The native fixture verifies the component's public required state. Browser accessibility tree interpretation of aria-required remains platform-specific.";
const readOnly =
  "The native fixture verifies the public readOnly state and actual activation behavior. React Native accessibilityState has no readOnly field for checkbox and switch hosts.";
const disabled =
  "The native fixture verifies accessibilityState.disabled and native activation eligibility. The HTML distinction between aria-disabled and the disabled attribute applies to the web host.";
const keyDelivery = " Installed Android Fabric delivery and iOS hardware keys remain unverified.";
const modifier =
  "Mounted Android API 35 dispatchers and the packed Fabric controls preserve Shift at mouse release and emit one change with default and opt-in pointer events. Browser DOM delivery, iOS mouse input and installed Android hardware delivery remain open.";
const ref =
  "The forwarded and input refs resolve to the same native host, and focus and blur are callable during attachment. The HTML click method and hidden-input mount interval have no native equivalent.";
const values =
  "Native Form preserves the submission order, registration key and logical checked value. The source's uncheckedValue, value and default on strings describe HTML FormData tokens.";
const name =
  "The native Form submission proves registration under the original name without exposing it on the public host. A hidden HTML input name attribute is browser-only.";
const ssr =
  "The native fixture preserves the mounted control IDs and label or parent association for every original row. The pre-hydration HTML markup and browser hydration step remain browser-only.";
const namePriority =
  "The native fixture verifies explicit-name precedence over the actual Field.Label association, including render element labels. The paired wrapping HTML label row uses the browser's implicit label association.";
const changingName =
  "The same committed iPhone Checkbox reflects each name transition through Field.Label. Packed renderer cases exercise both default and custom-rendered labels. Automatic association with an arbitrary HTML label remains browser coverage.";
const radioTabReceipt = (scene) => ({
  platform: "android-jvm-api-35",
  status: "passed",
  nativeFile: "radio-hardware-arrows.native.test.tsx",
  receipt: "android-focus-scope/radio-tab-navigation-observations.json",
  scene,
});
const wrapped =
  "The native fixture preserves control press and label activation behavior through Field.Label. A wrapping or sibling HTML label and its native input lookup are browser-specific.";
const groupValidity =
  "The native fixture verifies the original group value sequence and the disabled child's invalid state clearing. HTML input.validity.customError remains browser-specific.";
const radioLabel =
  "Native Field.Item and Field.Label provide the associated name. The browser's wrapping HTML label and its implicit association are platform-specific.";
const radioLabelDelivery =
  "On iPhone, tapping the two Field.Item labels changes the RadioGroup selection to apple and banana in that order, once each. The original plain wrapping or sibling HTML label routes through the browser.";
const radioName =
  "Native Form submits the selected option under the registered name and separates it from the visible host. The per-radio HTML input name and value attributes are browser-specific.";
const radioFocus =
  "The renderer checks the native eligibility or logical highlight and the requested focus command. Hardware key delivery and OS Tab traversal depend on the platform.";
const radioAction =
  "The public native accessibility activation exercises the visible control and its inputRef alias. React Native does not have a separately clickable hidden input.";
const labelFocus =
  "The renderer verifies the native label and control IDs. On iPhone the label focused the first editor, kept targeting it after its sibling unmounted, and targeted the remaining editor after the first unmounted. The HTML for attribute remains browser-specific.";

const choiceClick = "choice-click-fabric.native.test.tsx";
const clickPropagation = [
  [
    "prop: onClick › propagates a single click event to ancestors per user click (nativeButton=%s)",
    "Both nativeButton variants activate the caller and commit checked state once at the mounted Android mouse release. With pointer dispatch enabled the later compatibility click bubbles once to the stock View. The direct Fabric click also bubbles once. Default Android mouse input and iPhone taps deliver only touch events to that ancestor View.",
  ],
  "prop: onClick › does not propagate to ancestors when stopPropagation() is called (nativeButton=%s)",
];
const activation = [
  [
    "interactions › tolerates imperative interaction in its ref callback before the hidden input mounts",
    ref,
  ],
  ["prop: disabled › uses aria-disabled instead of HTML disabled", disabled],
  ["prop: readOnly › should have the `aria-readonly` attribute", readOnly],
  ["prop: readOnly › should not have the aria attribute when `readOnly` is not set", readOnly],
  ["prop: readOnly › should not change its state when its label is clicked", wrapped],
];
const associations = [
  ["sets `aria-labelledby` from a sibling label associated with the hidden input", mountedLabelFor],
  ["updates fallback `aria-labelledby` when the hidden input id changes", mountedLabelRetarget],
  ["prefers `aria-label` over an associated label", namePriority],
  ["prefers a render element's `aria-label` over an associated label", namePriority],
];
const form = [
  ["Field › should receive name prop from Field.Root", name],
  ["should set the name attribute only on the input", name],
  ["Form › matches native checkbox form submission behavior", values],
];
const inlineActivation =
  "The wrapping stock native Text hosts the choice and dispatches the label press once. HTML label default activation and hidden-input lookup remain browser behavior.";
const siblingActivation =
  "A stock Pressable Field.Label activates the explicitly identified sibling through the shared Field.Item registration. The original arbitrary HTML label can target a control by htmlFor without a Field provider.";
const buttonLabelActivation =
  "On iPhone the explicit ID belongs to the committed Pressable host, inputRef aliases it, and a registered label tap activates it once. The original checks a separate hidden input's ID and arbitrary HTML label routing.";
const fieldChoiceActivation =
  "On iPhone the control links to the mounted Field.Label and changes checked state once on touch. The HTML for attribute and hidden input identity remain browser assertions.";
const groupIds =
  "Mounted iPhone Fabric controls and the label have distinct, nonempty IDs in both render variants. The allValues parent points to the committed children. Document-wide ID counts including hidden HTML inputs remain browser assertions.";

const originalCases = [
  [
    radio,
    "<Radio.Root />",
    "radio-hardware-arrows.native.test.tsx",
    [
      [
        "prop: onClick › does not propagate a click to ancestors when selecting with arrow keys",
        "A coordinate-driven Android mouse prelude reaches the child and ancestor once with pointer dispatch enabled. The mounted ArrowDown then moves focus and selects the second radio with zero child or ancestor clicks in the paired Fabric replay. On iPhone the tap activated the first radio and ArrowDown left it checked. Installed Android keyboard delivery remains open.",
      ],
    ],
  ],
  [
    radioGroup,
    "<RadioGroup />",
    "radio-hardware-arrows.native.test.tsx",
    [
      [
        "prop: onValueChange › does not change state when canceled via arrow key navigation",
        "The packed Fabric and mounted Android API 35 Activity replay verifies Down and Up on the original native hosts. Each change is canceled, both radios remain unchecked and the group stays untouched, clean and empty after focus transfers. Separate HTML radio input checked properties are browser-only. Installed Android delivery and iOS focus remain open.",
      ],
      [
        "should automatically select radio upon navigation",
        "The packed Fabric and mounted Android API 35 Activity replay verifies untouched entry, actual focus transfer to the original radio, checked state and touched state in both directions. Installed Android delivery and iOS focus remain open.",
      ],
      [
        "should manage arrow key navigation › does not select on refocus after an ignored arrow (%s)",
        "A mounted Android API 35 window receives ArrowDown with Meta, Control or Alt, or plain Down with the second radio disabled. Focus stays on the original a, leaves for Outside on Tab and returns to the same a on Shift+Tab. Both native checked states and Fabric value callbacks stay unchanged. On iPhone, UIKit focus stayed on a through the Tab sequence. Installed Android transport and physical keyboards remain open.",
        "ignored-metaKey, ignored-ctrlKey, ignored-altKey, ignored-single",
      ],
      [
        "should manage arrow key navigation › direction: $direction › moves focus with arrow keys and Tab",
        "The mounted Android API 35 Activity verifies all nine arrow moves and four Tab transitions on the original stock View tags in LTR and RTL. Both tracks return to the remembered radio from either side. A read-only control traverses the same route with every radio unchecked. UIKit kept focus on the preceding button in the earlier iPhone replay. Installed Android transport and the iOS cycle remain open.",
        "tab-ltr, tab-rtl",
      ],
      [
        "should manage arrow key navigation › direction: $direction › modifier keys › when Shift is pressed arrow keys move focus normally",
        "The Android Activity delivers Tab, then Shift plus the direction-specific horizontal arrow and Shift+Down, focusing the original a, b and c in LTR and RTL. The recorded arrow payloads preserve Shift. With Full Keyboard Access enabled, the earlier iPhone replay left focus on a and all radios unchecked in both directions. Installed Android keyboard delivery remains open.",
        "ltr, rtl",
      ],
    ],
  ],
  [checkbox, "<Checkbox.Root />", choiceClick, clickPropagation],
  [switchRoot, "<Switch.Root />", choiceClick, clickPropagation],
  [radio, "<Radio.Root />", choiceClick, clickPropagation],
  [checkbox, "<Checkbox.Root />", choiceModifier, [[`interactions › ${modifierTitle}`, modifier]]],
  [
    switchRoot,
    "<Switch.Root />",
    choiceModifier,
    [[`prop: onCheckedChange › ${modifierTitle}`, modifier]],
  ],
  [
    radioGroup,
    "<RadioGroup />",
    choiceModifier,
    [[`prop: onValueChange › ${modifierTitle}`, modifier]],
  ],
  [
    switchRoot,
    "<Switch.Root /> › prop: inputRef",
    "switch-input-ref.native.test.tsx",
    [
      [
        "should be able to access the native input",
        "The public inputRef points to the committed Fabric switch host. The original checks a separate hidden HTML checkbox.",
      ],
    ],
  ],
  [
    checkbox,
    "<Checkbox.Root /> › with native <label>",
    labelActions,
    [
      ["should toggle the checkbox when a wrapping <label> is clicked", inlineActivation],
      ["should toggle the checkbox when a explicitly linked <label> is clicked", siblingActivation],
      [
        "assigns an input id to a valueless child in a parent checkbox group",
        "The valueless native child has a nonempty host ID and inputRef points to that same host. The original checks the ID on a separate hidden HTML checkbox.",
      ],
    ],
  ],
  [
    switchRoot,
    "<Switch.Root /> › with native <label>",
    labelActions,
    [
      ["should toggle the switch when a wrapping <label> is clicked", inlineActivation],
      ["should toggle the switch when a explicitly linked <label> is clicked", siblingActivation],
    ],
  ],
  [
    fieldLabel,
    "<Field.Label />",
    "field-registration.native.test.tsx",
    [
      ["should set htmlFor referencing the control automatically", labelFocus],
      "when nativeLabel={false}, clicking focuses the associated control",
      [
        "control selection › keeps the selected control id when another control unmounts",
        labelFocus,
      ],
      [
        "control selection › falls over to the remaining control when the selected one unmounts",
        labelFocus,
      ],
      "dev warnings › does not warn by default",
      "dev warnings › does not warn when the render function returns no element",
      "prop: render › labels the control with the id prop when the render element id goes away",
    ],
  ],
  [
    "field/item/FieldItem.test.tsx",
    "<Field.Item />",
    "field-registration.native.test.tsx",
    ["associates a Field.Item label with a parent checkbox"],
  ],
  [
    "field/validity/FieldValidity.test.tsx",
    "<Field.Validity />",
    "field-registration.native.test.tsx",
    ["surfaces valueMissing immediately after a stale custom error in $validationMode mode"],
  ],
  [
    checkbox,
    "<Checkbox.Root /> › Field › [data-focused] without a blur event",
    "checkbox-mount-focus.native.test.tsx",
    [
      [
        "is kept when the checkbox is focused during mount in StrictMode",
        "React 19 StrictMode replays both effects and focus commands on the same native View, and the test host delivers its focus events. Generic View.focus delivery depends on the operating system and hardware bridge.",
      ],
    ],
  ],
  [
    radioGroup,
    "<RadioGroup />",
    "radio-navigation.native.test.tsx",
    [
      [
        "prop: onValueChange › should select an item with Space on keyup",
        'The public Radio ref focuses the stock Android host. Space down and repeat emit no change, and release selects "a" once with the same Fabric event as the click.' +
          keyDelivery,
      ],
      [
        "prop: onValueChange › should not select an item with Enter",
        "The public Radio ref focuses the stock Android host. Enter down, repeat and release emit no click or selection, and the host stays unchecked." +
          keyDelivery,
      ],
      [
        "item removal › moves the tab stop to the checked radio when the highlighted radio is removed",
        "With controlled value b, Android initially Tabs to b, moves focus and the sole sequential candidate to c on ArrowDown, then restores b as the sole candidate and actual Tab destination from either side after c detaches. The original a and b survive, and b stays checked. Installed Android transport, iOS traversal and literal HTML tabindex remain open.",
        "removal",
      ],
      [
        "sets tabIndex=0 to the correct element initially",
        "The initially checked radio owns the Android group's sole sequential focus stop in the packed registration. Installed focus traversal, iOS and the literal HTML tabindex remain open.",
      ],
    ],
  ],
  [
    radioGroup,
    "<RadioGroup />",
    "radio-registration.native.test.tsx",
    [
      [
        "prop: onValueChange › does not change state when canceled via a hidden input click",
        radioAction,
      ],
      ["prop: disabled › should have the `aria-disabled` attribute", disabled],
      ["prop: disabled › is not a tab stop when the whole group is disabled", radioFocus],
      ["prop: disabled › lets a tabIndex prop override the disabled group tab index", radioFocus],
      ["prop: readOnly › should have the `aria-readonly` attribute", readOnly],
      ["prop: readOnly › should not have the aria attribute when `readOnly` is not set", readOnly],
      ["should update its state if the underlying input is toggled", radioAction],
      ["should set the name attribute on each radio input", radioName],
      ["with native <label> › associates implicitly", radioLabelDelivery],
      ["with native <label> › associates explicitly", radioLabelDelivery],
      ["Field › passes the `name` prop to the radio input", radioName],
      ["Field › Field.Root › should receive name prop from Field.Root", radioName],
      "Field › Field.Label › associates implicitly",
      "Field › Field.Label › associates explicitly",
      [
        "Field › Field.Description › links the group and individual radios",
        "The renderer preserves both ordered description ID strings. On mounted Android API 35 both nodes expose the Field.Description text as a tooltip and update and clear it on the same hosts. Fabric drops aria-describedby and the stock native hosts do not resolve arbitrary native-ID description targets. Installed accessibility delivery and the literal HTML attributes remain open. See control-followup-observations.json.",
      ],
    ],
  ],
  [
    radio,
    "<Radio.Root />",
    "radio-registration.native.test.tsx",
    [
      ["associates `id` with the native button when `nativeButton=true`", buttonLabelActivation],
      [
        "sets `aria-labelledby` from a sibling label associated with the hidden input",
        mountedLabelFor,
      ],
      ["updates fallback `aria-labelledby` when the hidden input id changes", mountedLabelRetarget],
      ["prop: disabled › uses aria-disabled instead of HTML disabled", disabled],
    ],
  ],
  [
    radio,
    "<Radio.Root />",
    "radio-navigation.native.test.tsx",
    [["prop: disabled › keeps the tab stop on a checked radio that is disabled", radioFocus]],
  ],
  [
    checkbox,
    "<Checkbox.Root />",
    interactions,
    [
      ...activation,
      [
        "can render a native button",
        "Tab focuses the supplied stock Pressable. Enter leaves it unchecked, Space checks it once on release, and a subsequent Android touch unchecks it. The browser asserts intrinsic HTML button identity." +
          keyDelivery,
      ],
      ["ARIA attributes › sets the correct aria attributes", required],
      ["interactions › should change its state when clicked", hidden],
      "interactions › should update its state when changed from outside",
      "interactions › should call onCheckedChange when clicked",
      ["interactions › should update its state if the underlying input is toggled", hidden],
      ["should update its state if the underlying input is toggled", hidden],
      [
        "interactions › can be activated with Space key",
        "Android Tab focuses the stock Checkbox host. Space down and repeat leave it unchecked, and release checks it with one Fabric click and change." +
          keyDelivery,
      ],
      [
        "interactions › does not activate with Enter key",
        "Android Tab focuses the stock Checkbox host. Enter down, repeat and release leave it unchecked and emit no click or change." +
          keyDelivery,
      ],
      "prop: disabled › should not change its state when clicked",
      "prop: readOnly › should not change its state when clicked",
      "prop: indeterminate › should not change its state when clicked",
      "should place the style hooks on the root and the indicator",
    ],
  ],
  [
    checkbox,
    "<Checkbox.Root /> › prop: indeterminate",
    "checkbox-indeterminate.native.test.tsx",
    [
      [
        "sets the native input state when indeterminate",
        "The native checkbox host exposes a mixed accessibility state and the root's style callback reports indeterminate independently of checked. The hidden HTML input.indeterminate property remains browser coverage.",
      ],
      [
        "keeps the native input state when checked changes while indeterminate remains",
        "The native checkbox host stays mixed as presses change the controlled boolean submitted by Form. The browser's hidden input click and simultaneous HTML input.checked and input.indeterminate properties remain browser coverage.",
      ],
      [
        "sets grouped parent native input state when manually indeterminate",
        "The native parent stays mixed across a group selection change until the manual flag is cleared. The parent's hidden HTML input.indeterminate property remains browser coverage.",
      ],
    ],
  ],
  [
    indicator,
    "<Checkbox.Indicator />",
    interactions,
    ["should remove the indicator when there is no exit animation defined"],
  ],
  [
    switchRoot,
    "<Switch.Root />",
    interactions,
    [
      ...activation,
      [
        "can render a native button",
        "Android Tab focuses the supplied stock Pressable. Enter, Space and a subsequent touch alternate the checked state with one change each. The browser asserts intrinsic HTML button identity." +
          keyDelivery,
      ],
      [
        "interactions › can be activated with $key key",
        "Android Tab focuses the stock Switch host for both variants. Enter checks it on down and Space checks it on release, with one Fabric click and change per press including held repeats." +
          keyDelivery,
      ],
      ["interactions › ignores a hidden input click canceled before React handles it", hidden],
    ],
  ],
  [
    checkbox,
    "<Checkbox.Root />",
    labels,
    [
      ...associations,
      ["id › drops an explicit id when the prop is removed (nativeButton=%s)", labelFor],
      [
        "id › does not reuse an unmounted Checkbox id for a keyed id-less Checkbox (nativeButton=%s)",
        labelFor,
      ],
      [
        "with native <label> › should associate `id` with the native button when `nativeButton=true`",
        buttonLabelActivation,
      ],
      [
        "with native <label> › falls back to the Field control id when id is empty",
        fieldChoiceActivation,
      ],
      [
        "Field › Field.Label › explicit association › when label and checkbox are siblings",
        fieldChoiceActivation,
      ],
      [
        "Field › Field.Label › implicit association › sets `for` on the label",
        fieldChoiceActivation,
      ],
      "Field › Field.Description",
      "should change state when clicking the checkbox if it has a wrapping label",
      ["ignores a blank `aria-label` (%j)", namePriority],
      [
        "dynamic %s label › updates the accessible name when `aria-label` is added, cleared, or removed",
        changingName,
      ],
      [
        "dynamic %s label › updates the accessible name when the associated label mounts and unmounts",
        changingName,
      ],
    ],
  ],
  [
    switchRoot,
    "<Switch.Root />",
    labels,
    [
      ...associations.map(([title, remaining]) => ["extra props › " + title, remaining]),
      [
        "with native <label> › should associate `id` with the native button when `nativeButton=true`",
        buttonLabelActivation,
      ],
      ["Field › Field.Label › implicit › sets `for` on the label", fieldChoiceActivation],
      [
        "Field › Field.Label › explicit association › when the label is sibling to the switch",
        fieldChoiceActivation,
      ],
      ["Field › Field.Label › explicit association › when rendering a non-native button", labelFor],
      "Field › Field.Label › explicit association › when rendering a non-native label",
    ],
  ],
  [
    group,
    "<CheckboxGroup />",
    labels,
    [
      [
        "Field.Label › keeps checkbox ids unique when the group shares one Field.Root (nativeButton=%s)",
        groupIds,
      ],
      [
        "Field.Label › keeps ids unique without allValues in a shared Field.Root (nativeButton=%s)",
        groupIds,
      ],
      [
        "Field.Label › labels the group rather than pointing Field.Label at one checkbox inside it",
        ssr,
      ],
      [
        "Field.Label › gives each checkbox in a shared Field.Root its own accessible name",
        "Under one Field.Root, the mounted Android 15 checkbox nodes resolve distinct Field.Label nodes for All, Fuji and Gala. The HTML wrapping-label relation and assistive speech remain open. See android-focus-scope/choice-label-nodes.md.",
      ],
      [
        "Field.Label › associates Field.Label with a grouped Checkbox during SSR (nativeButton=$nativeButton, parent=$parent)",
        ssr,
      ],
      [
        "Field.Label › points parent aria-controls at the children once they register (nativeButton=%s)",
        ssr,
      ],
      ["Field.Label › implicit association", fieldChoiceActivation],
      [
        "Field.Label › explicit association",
        "On iPhone each mounted sibling label names its own checkbox and Gala changes once. The packed renderer verifies the description IDs. The original checks the label's HTML for target and DOM aria-describedby relationship.",
      ],
    ],
  ],
  [
    parent,
    "useCheckboxGroupParent",
    labels,
    [
      "keeps a rendered child id in aria-controls (nativeButton=%s)",
      ["references the exposed child rather than its custom-id input without nativeButton", hidden],
    ],
  ],
  [
    checkbox,
    "<Checkbox.Root />",
    field,
    [
      ...form,
      [
        "Form › should submit uncheckedValue when checkbox is unchecked and uncheckedValue is specified",
        values,
      ],
      "Form › does not submit uncheckedValue when disabled",
      ["Form › should submit custom uncheckedValue when checkbox is unchecked", values],
      "Field › [data-touched]",
      "Field › [data-valid]",
      "Field › prop: validationMode=onBlur",
    ],
  ],
  [
    checkbox,
    "<Checkbox.Root />",
    "checkbox-enter.native.test.tsx",
    [
      [
        "Form › submits the form when Enter is pressed while focused",
        "After Android Tab focuses Checkbox, Enter invokes the owning native Form once with the exact committed first submitter and one button callback. The unchanged unchecked field submits false to onFormSubmit. The original HTML FormData omits that field." +
          keyDelivery,
      ],
      [
        "Form › does not submit the form with Enter when the consumer prevents default",
        "The focused Checkbox consumer prevents the Android Enter down. The owning Form receives the same canceled key event and emits no submission. Checkbox stays unchecked." +
          keyDelivery,
      ],
      [
        "Form › does not submit the form with Enter when an ancestor prevents default",
        "The owning native Form receives the same Enter payload and sees defaultPrevented false before its veto. It receives no submission and Checkbox stays unchecked. A stock intermediate View also vetoes through Fabric bubbling." +
          keyDelivery,
      ],
      [
        "Form › submits the form with Enter when readOnly",
        "The read-only stock Checkbox receives Tab and submits its owning Form once with the first committed button on initial Enter down. It stays unchecked through release." +
          keyDelivery,
      ],
      [
        "Form › submits the form once with Enter when rendered as a native button",
        "The custom stock Pressable holds Android focus. Enter calls the first submitter once, reports the correct Form and submitter, and emits no change. The original uses an intrinsic HTML button." +
          keyDelivery,
      ],
      [
        "Form › does not submit the form with Enter when there is no submit button",
        "The focused stock Checkbox stays unchecked and the native Form without a submitter receives no submission across down, repeat and release." +
          keyDelivery,
      ],
      [
        "Form › does not submit the form with Enter when the default button is disabled",
        "Android Enter on Checkbox leaves it unchecked. The first native submitter is disabled, the second is never invoked, and the Form sees no submission." +
          keyDelivery,
      ],
      [
        "Form › submits to an external form with Enter when `form` is provided",
        "Android Enter on the focused Checkbox submits the externally associated native Form once with its committed first button. The owning Form wins even under an unrelated enclosing native Form. The original uses a bare HTML form and DOM form association." +
          keyDelivery,
      ],
    ],
  ],
  [
    radio,
    "<Radio.Root />",
    "radio-native-labels.native.test.tsx",
    [
      ["prefers `aria-label` over an associated label", radioLabel],
      ["prefers a render element's `aria-label` over an associated label", radioLabel],
    ],
  ],
  [
    radioGroup,
    "<RadioGroup />",
    "radio-native-labels.native.test.tsx",
    [
      "Fieldset › labels the radio group from the fieldset legend",
      "Fieldset › updates label precedence without retaining replaced or unmounted IDs",
    ],
  ],
  [
    switchRoot,
    "<Switch.Root />",
    field,
    [
      ...form,
      ["should not set the value attribute by default", values],
      ["should set the value attribute only on the input", values],
      ["prop: required › should have the `aria-required` attribute", required],
      ["prop: required › should not have the aria attribute when `required` is not set", required],
    ],
  ],
  [
    group,
    "<CheckboxGroup />",
    field,
    [
      [
        "Field › clears custom validity from disabled registered inputs when the group becomes valid",
        groupValidity,
      ],
    ],
  ],
  [
    "checkbox/root/CheckboxRoot.react17.test.tsx",
    "<Checkbox.Root /> with the React 17 id fallback",
    fallback,
    [
      ["drops an explicit id when the prop is removed (nativeButton=%s)", labelFor],
      [
        "does not reuse an unmounted Checkbox id for a keyed id-less Checkbox (nativeButton=%s)",
        labelFor,
      ],
      [
        "assigns the label association once the fallback ids arrive (nativeButton=%s)",
        "The native server emits no fallback IDs, and fresh native mounts link the generated label and control IDs. The original checks HTML label-for and hydrates the same browser tree.",
      ],
      "wires parent aria-controls once the fallback ids are assigned (nativeButton=%s)",
    ],
  ],
  [
    "field/root/FieldRoot.react17.test.tsx",
    "<Field.Root /> with the React 17 id fallback",
    fallback,
    [
      [
        "falls back to a generated id when an explicit control id is removed",
        "The native fixture verifies the fallback ID, the label reference and focus routing after clearing the explicit ID. The original checks the HTML label for attribute.",
      ],
      "allows mount-time imperative validation before the fallback id is assigned",
    ],
  ],
];

const dedicatedCases = {};
const behaviorResiduals = [];
for (const [file, suite, testFile, rows] of originalCases) {
  const titles = ((dedicatedCases[file] ??= {})[testFile] ??= []);
  for (const row of rows) {
    const [suffix, remaining, radioTabScene] = typeof row === "string" ? [row] : row;
    const title = suite + " › " + suffix;
    titles.push(title);
    if (remaining) {
      behaviorResiduals.push({
        file: "src/" + file,
        title,
        remaining,
        ...(radioTabScene && { platformEvidence: radioTabReceipt(radioTabScene) }),
      });
    }
  }
}

const behaviorGaps = [
  "errors if nativeLabel=true but ref is not a label",
  "errors if nativeLabel=false but ref is a label",
].map((title) => ({
  file: "src/" + fieldLabel,
  title: "<Field.Label /> › dev warnings › " + title,
  status: "browser-only",
  reason:
    "The warnings assert an actual HTML label tag and its implicit association rules. The native label adapter dispatches focus or activation through its registered control and has no HTML label tag.",
}));

const nativeContracts = {
  ...(process.env.RNBASE_CHOICE_LABEL_EXCHANGE &&
    new RegExp(process.env.RNBASE_CHOICE_LABEL_FILTER ?? ".").test("radio-description-1548") && {
      "choice-label-window.native.test.tsx": {
        "Android RadioGroup descriptions project the shared Field.Description as a native tooltip": 1,
      },
    }),
  [field]: {
    "<CheckboxGroup /> › keeps a required checkbox in its source group when a different Form hosts the popup": 1,
    "Hosted native choices › applies changes to %s disabled state across a popup destination": 3,
  },
  "radio-hardware-arrows.native.test.tsx": {
    "uses one selection per shifted arrow with generic Android key events enabled": 1,
    "moves native focus through the RadioGroup without any selection when it is read-only": 1,
    "updates Android tab eligibility when a highlighted radio unmounts or the caller overrides it": 1,
    "<RadioGroup /> › preserves unchecked Field state during both arrows with %s": 2,
  },
  [choiceClick]: {
    "Android choice click delivery › consumes only the matching pointer click after a stopped release": 1,
    "Android choice click delivery › keeps a nested radio press on the inner Pressable": 1,
    "Android choice click delivery › keeps stock Pressable and ancestor View activation separate in %s mouse mode": 2,
  },
  [choiceModifier]: {
    "Android choice modifier delivery › reports %s at mouse release on checkbox": 6,
    "Android choice modifier delivery › reports %s at mouse release on switch": 6,
    "Android choice modifier delivery › reports %s at mouse release on radio": 6,
    "Android choice modifier delivery › keeps finger and Space activation separate from mouse modifiers": 1,
    "Android choice modifier delivery › preserves choice cancellation and parent propagation on the original responder event": 1,
  },
  [interactions]: {
    [`<Checkbox.Root /> › interactions › ${shiftSpaceTitle}`]: 1,
    [`<Switch.Root /> › prop: onCheckedChange › ${shiftSpaceTitle}`]: 1,
  },
  "radio-navigation.native.test.tsx": {
    [`<RadioGroup /> › prop: onValueChange › ${shiftSpaceTitle}`]: 1,
  },
  [labelActions]: {
    "Native label actions › keeps the selected checkbox action distinct from other explicit IDs": 1,
    "Native label actions › keeps the selected switch action distinct from other explicit IDs": 1,
    "Native label actions › keeps the selected radio action distinct from other explicit IDs": 1,
    "Native label actions › preserves checkbox cancellation, disabled state and external Form ownership": 1,
    "Native label actions › preserves switch cancellation, disabled state and external Form ownership": 1,
    "Native label actions › keeps a raw native accessibility association and unregistered label inert": 1,
    "Native label actions › focuses the stock text editor without changing its value (nativeLabel=%s)": 2,
    "Native label actions › focuses a choice without activating it when nativeLabel is false": 1,
  },
  [fallback]: {
    "Field.Label native host contract with owner-stack detection hidden › accepts a custom native host with the default activating label": 1,
    "Field.Label native host contract with owner-stack detection hidden › accepts the default native host with a focus-only label": 1,
  },
};

module.exports = { behaviorGaps, behaviorResiduals, dedicatedCases, nativeContracts };
