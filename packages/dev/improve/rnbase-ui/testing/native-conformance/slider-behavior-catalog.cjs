const { indicatorPath, keyboardCases, parityCases, rootPath } = require("#slider-tables");

const thumbPath = "slider/thumb/SliderThumb.test.tsx";
const labelPath = "slider/label/SliderLabel.test.tsx";
const controlPath = "slider/control/SliderControl.test.tsx";
const keyboardFixture = "slider-keyboard.native.test.tsx";
const behaviorFixture = "slider-behavior.native.test.tsx";
const focusFixture = "slider-focus.native.test.tsx";

const root = "<Slider.Root />";
const thumb = "<Slider.Thumb />";
const label = "<Slider.Label />";
const control = "<Slider.Control />";
const path = (...parts) => parts.join(" › ");
const inSuite = (suite, names) => names.map((name) => path(suite, name));

const directionSuite = path(root, "keyboard interactions", "$direction, orientation: $orientation");
/** @type {Array<[string, "decrementKeys" | "incrementKeys" | null, string[]]>} */
const keyboardGroups = [
  [
    "$key",
    "decrementKeys",
    [
      "decrements the value",
      "decrements the value by largeStep when Shift is pressed",
      "stops at min when decrementing while Shift is pressed",
    ],
  ],
  [
    "$key",
    "incrementKeys",
    [
      "increments the value",
      "rounds fractional values to the configured step",
      "increments the value by largeStep when Shift is pressed",
      "stops at max when incrementing while Shift is pressed",
    ],
  ],
  [
    "End",
    null,
    [
      "sets value to max in a single value slider",
      "sets value to the maximum possible value in a range slider",
    ],
  ],
  [
    "Home",
    null,
    [
      "sets value to min in a single value slider",
      "sets value to the minimum possible value in a range slider",
    ],
  ],
  [
    "PageUp",
    null,
    [
      "increments the value by largeStep",
      "preserves largeStep increments when step uses a different grid",
      "does not exceed max",
    ],
  ],
  ["PageDown", null, ["decrements the value by largeStep", "does not go below min"]],
];
const keyboardTitles = keyboardGroups.flatMap(([key, , names]) =>
  inSuite(path(directionSuite, `key: ${key}`), names),
);
const fixedKeyTitles = [
  path(root, "keyboard interactions", "keypresses should correct invalid values"),
  path(root, "prop: min", "should not go less than the min"),
  path(root, "prop: max", "should not go more than the max"),
  path(
    root,
    "prop: minStepsBetweenValues",
    "should enforce a minimum difference between range slider values",
  ),
];
const indicatorTitle = path(
  "<Slider.Indicator />",
  "preserves keyboard and indicator parity for $axis $alignment $valueShape sliders",
);

const fieldValidation = path(root, "Field", "prop: validate");
const rootForm = path(root, "Form");
const rootSubmission = path(rootForm, "form submission");
const disabled = path(root, "prop: disabled");
const commit = path(root, "prop: onValueCommitted");
const change = path(root, "prop: onValueChange");
const thumbChange = path(thumb, "events", "change");
const alignment = path(thumb, "prop: thumbAlignment");
const positions = path(thumb, "positioning styles");
const thumbVisibility = [
  "recomputes inset positions when the slider becomes visible (strict: $strict)",
  "recomputes range inset positions when the slider becomes visible (strict: $strict)",
];
const pointerCases = [
  "commits a %s track tap",
  "handles a touch press normally after a cancelled %s gesture",
  "does not change the value on a %s tap on the thumb",
];
const formTitles = [
  "should include the slider value",
  "should include range slider value",
  "submits to an external form when `form` is provided",
];
const dirtyTitles = ["[data-dirty]", "[data-dirty] with a range value"];
const validationFromRendererFocus = [
  "validates once when changed by the user",
  "validates once with an array value for range sliders when changed by the user",
];
const validationProjection = [
  "validationMode=onSubmit",
  "validationMode=onBlur",
  "validationMode=onChange",
  "revalidates when the controlled value changes externally",
];
const rootFocus = [
  path(fieldValidation, "moves focus to the range input on invalid submit"),
  path(disabled, "explicitly blurs the focused thumb when disabled"),
];
const thumbFocus = inSuite(path(thumb, "events", "focus and blur"), [
  "does not commit field validation when moving focus between range thumbs",
  "commits field validation when focus moves from a thumb to an arbitrary Control child",
]);
const thumbFocusCallbacks = inSuite(path(thumb, "events", "focus and blur"), [
  "single thumb",
  "multiple thumbs",
]);
const thumbStacking = path(
  thumb,
  "stacking order",
  "keeps the most recently active thumb on top after focus moves away",
);

const dedicatedCases = {
  [rootPath]: {
    "slider-contacts.native.test.tsx": [
      path(commit, "commits a real touch track tap"),
      path(
        commit,
        "keeps tracking a touch drag with touch listeners after the browser cancels the pointer",
      ),
      path(
        root,
        "events",
        "does not call onValueCommitted on outside taps after a touch interaction",
      ),
      path(root, "events", "should not override the event.target on touch events"),
    ],
    [focusFixture]: rootFocus,
    [keyboardFixture]: [...keyboardTitles, ...fixedKeyTitles],
    [behaviorFixture]: [
      path(root, "warns when max is not greater than min"),
      path(root, "should not break when initial value is out of range"),
      path(root, "rtl", "should handle RTL"),
      path(root, "prop: orientation", "should report the right position"),
      ...inSuite(path(root, "prop: step"), [
        "should round value to step precision",
        "should not fail to round value to step precision when step is very small",
        "should not fail to round value to step precision when step is very small and negative",
      ]),
      path(root, "prop: max", "should reach right edge value"),
      ...inSuite(disabled, [
        "should not respond to drag events after becoming disabled",
        "should not respond to drag events if disabled",
        "does not drag a thumb disabled via the `disabled` prop",
        "does not drag a disabled thumb with touch events",
      ]),
      ...inSuite(path(root, "events"), [
        "should call handlers",
        "should support touch events",
        "should only listen to changes from the same touchpoint",
      ]),
      ...inSuite(commit, ["single value", ...pointerCases]),
      ...inSuite(change, [
        "keeps the original pressed thumb after a canceled swap and commits the next accepted move",
        "is not called when clicking on the thumb",
      ]),
      path(rootForm, "clears external errors on change"),
      ...inSuite(rootSubmission, formTitles),
      ...inSuite(path(root, "Field"), [
        "should receive name prop from Field.Root",
        ...dirtyTitles,
        "Field.Description",
        "Slider.Label focuses slider on click",
        "Slider.Label does not focus a thumb on click for range sliders",
      ]),
      ...inSuite(fieldValidation, [
        ...validationProjection,
        ...validationFromRendererFocus,
        "does not call validate on change when validationMode is omitted",
      ]),
    ],
  },
  [thumbPath]: {
    [focusFixture]: [...thumbFocus, ...thumbFocusCallbacks, thumbStacking],
    [keyboardFixture]: inSuite(path(thumb, "prop: onKeyDown"), [
      "forwards key events that the slider does not handle",
      "forwards handled $key key events",
      "allows preventing the internal key handling",
      "does not commit NaN when more thumbs are rendered than values",
    ]),
    [behaviorFixture]: [
      ...inSuite(thumbChange, [
        "does not change the value beyond min and max",
        "handles non-integer values",
      ]),
      ...inSuite(alignment, [
        ...thumbVisibility,
        "recomputes inset positions when the control resizes",
        "recomputes inset positions when the value changes",
      ]),
      ...inSuite(path(positions, "positions the thumb when dragged"), [
        "single thumb",
        "multiple thumbs",
      ]),
      ...inSuite(
        path(positions, "positions the thumb when dragged", "prop: thumbCollisionBehavior"),
        [
          'prevents thumbs from passing each other when set to "none"',
          'pushes adjacent thumbs forward when set to "push"',
          'allows thumbs to swap when set to "swap"',
          "maintains minimum steps between values when swapping",
        ],
      ),
      ...inSuite(
        path(positions, "positions the thumb when the controlled value changes externally"),
        ["single thumb", "multiple thumbs"],
      ),
      path(
        positions,
        "thumb should not go out of bounds when the controlled value goes out of bounds",
      ),
    ],
  },
  [indicatorPath]: { [keyboardFixture]: [indicatorTitle] },
  [labelPath]: {
    [behaviorFixture]: inSuite(label, [
      "focuses the registered thumb when composed within a Field",
      "does nothing when a Field slider has no thumb to focus",
    ]),
  },
  [controlPath]: {
    [behaviorFixture]: [
      path(control, "degrades safely when a custom render function drops the control ref"),
    ],
  },
};

function residual(file, titles, remaining) {
  return titles.map((title) => ({ file: `src/${file}`, title, remaining }));
}

const renderKeyFocus =
  "The adjustable host receives native focus notifications and the original key with its modifier, values, and callback counts. The original browser Tab and Shift+Tab focus order remains browser-only. Device keyboard delivery was not exercised.";
const pointerModalities =
  "The fixture sends the original pointer modality markers and measured native responder events, preserving the value and commit assertions. Browser pointer-to-touch compatibility ordering and actual mouse, pen, and touch delivery were not exercised.";
const inputDispatch =
  "React Native exposes relative accessibility actions. The fixture preserves the reported reasons and callback counts. The original absolute HTML range-input assignment to 23 has no native host event.";
const validationState =
  "Native error content and the thumb's data-invalid state preserve the validity transitions. The original aria-invalid projection on the nested HTML range input is browser-specific.";
const behaviorResiduals = [
  ...residual(
    rootPath,
    [path(commit, "commits a real touch track tap")],
    "The fixture sends a tap through React Native's responder dispatcher. Device touch delivery and browser compatibility event ordering remain unverified.",
  ),
  ...residual(
    rootPath,
    [path(root, "events", "should not override the event.target on touch events")],
    "Checks the original native target observed by an ancestor capture responder and the cloned target sent to onValueChange. DOM document and React touch-listener propagation are browser-specific.",
  ),
  ...residual(
    rootPath,
    rootFocus,
    "The renderer spies on the actual adjustable host's focus and blur commands. Browser document.activeElement and device focus delivery remain platform checks.",
  ),
  ...residual(
    thumbPath,
    thumbFocus,
    "Native focus notifications preserve the Field focus, touched, and validation assertions across a thumb handoff and exit. The original browser Tab order and physical focus navigation remain platform checks.",
  ),
  ...residual(
    thumbPath,
    thumbFocusCallbacks,
    "Native focus notifications exercise the adjustable hosts and their callbacks. Browser Tab order and physical focus navigation remain platform checks.",
  ),
  ...residual(
    thumbPath,
    [thumbStacking],
    "Checks relative native stacking during focus and the retained zIndex after blur. Browser-specific z-index values and Tab traversal remain platform checks.",
  ),
  ...residual(rootPath, [...keyboardTitles, ...fixedKeyTitles], renderKeyFocus),
  ...residual(
    indicatorPath,
    [indicatorTitle],
    "The measured native indicator offsets and extents match the visual values, and native key handlers preserve the value transitions. CSS custom properties and browser Tab navigation remain specific to the original page.",
  ),
  ...residual(
    rootPath,
    [path(root, "should not break when initial value is out of range")],
    "At x=100 the measured native control correctly selects the upper thumb, moving to [20, 24]. Selecting the lower thumb at x=0 exercises the original [24, 40] result and preserves clamping of both external values.",
  ),
  ...residual(
    rootPath,
    [path(disabled, "should not respond to drag events after becoming disabled")],
    "The native adjustable host becomes non-focusable and the live drag can neither change nor commit after disabling. Physical focus from a touch and blur delivery remain device checks.",
  ),
  ...residual(rootPath, inSuite(commit, pointerCases), pointerModalities),
  ...residual(
    rootPath,
    [path(root, "events", "should call handlers"), path(commit, "single value")],
    inputDispatch,
  ),
  ...residual(
    rootPath,
    [
      path(
        change,
        "keeps the original pressed thumb after a canceled swap and commits the next accepted move",
      ),
    ],
    "The renderer delivers focus to the first native thumb, checks retained Field focus and unchanged values after canceling, and verifies the next move retains active thumb index zero. Browser document focus identity remains a platform assertion.",
  ),
  ...residual(
    rootPath,
    inSuite(rootSubmission, formTitles),
    "Native Form.onFormSubmit returns the same scalar or range values in the registered logical field. The original HTML FormData strings remain browser-only.",
  ),
  ...residual(
    rootPath,
    [path(root, "Field", "should receive name prop from Field.Root")],
    "The inherited name is verified through the native change event target. The HTML range input's name attribute has no adjustable-host equivalent.",
  ),
  ...residual(
    rootPath,
    [
      path(rootForm, "clears external errors on change"),
      ...inSuite(fieldValidation, validationProjection),
    ],
    validationState,
  ),
  ...residual(rootPath, inSuite(fieldValidation, validationFromRendererFocus), renderKeyFocus),
  ...residual(
    thumbPath,
    [path(thumbChange, "does not change the value beyond min and max")],
    "Relative accessibility increments and decrements use step 30 to preserve the original clamped value sequence and callback counts. An absolute out-of-bounds HTML input change has no native equivalent.",
  ),
  ...residual(
    thumbPath,
    [path(thumbChange, "handles non-integer values")],
    "Controlled one-step offsets enable real native increment events with the pinned step and decimal outcomes. The HTML step attribute and arbitrary absolute input changes remain browser-only.",
  ),
  ...residual(
    thumbPath,
    inSuite(alignment, thumbVisibility),
    "Native display hiding and measured layout preserve the visible positions in both StrictMode rows. The original initial CSS variables, ResizeObserver and browser visibility timing do not apply to native layout.",
  ),
];

const behaviorGaps = [
  [
    labelPath,
    path(label, "focuses the thumb in its shadow root when the outer document has a matching ID"),
    "Requires a DOM shadow root, a duplicate document ID, and ShadowRoot.activeElement.",
  ],
  [
    labelPath,
    path(label, "focuses a thumb in the light DOM from a label in a shadow root"),
    "Requires a DOM portal crossing the shadow root to a light-DOM range input.",
  ],
  [
    labelPath,
    path(label, "does not throw when the label is clicked in a detached React root"),
    "Clicks a DOM subtree detached from the document and observes window ErrorEvent delivery.",
  ],
  [
    rootPath,
    path(change, "should handle keyboard changes inside a shadow root"),
    "Requires DOM shadow-root keyboard and activeElement dispatch.",
  ],
].map(([file, title, reason]) => ({
  file: `src/${file}`,
  title,
  status: "browser-only",
  reason,
}));

const nativeContracts = {
  [focusFixture]: {
    "Slider native focus › focuses the first eligible thumb and keeps an already focused thumb on invalid submit": 1,
    "Slider native focus › blurs only the focused thumb when disabled through the %s": 2,
    "Slider native focus › validates only the accepted controlled single value when focus leaves": 1,
    "Slider native focus › controlled range blur › validates the latest controlled value only after leaving, even after a canceled change": 1,
    "Slider native focus › controlled range blur › discards an in-flight blur when disabled and validates a later exit after reenabling": 1,
  },
};

const expandedTitles = new Map();
for (const [key, field, names] of keyboardGroups) {
  for (const name of names) {
    const original = path(directionSuite, `key: ${key}`, name);
    const variants = keyboardCases.flatMap(({ direction, orientation, ...row }) =>
      (field ? row[field] : [key]).map((value) =>
        [
          root,
          "keyboard interactions",
          `${direction}, orientation: ${orientation}`,
          `key: ${value}`,
          name,
        ].join(" "),
      ),
    );
    expandedTitles.set(original, variants);
  }
}
expandedTitles.set(
  indicatorTitle,
  parityCases.map(
    ({ axis, alignment, valueShape }) =>
      `<Slider.Indicator /> preserves keyboard and indicator parity for ${axis} ${alignment} ${valueShape} sliders`,
  ),
);

module.exports = {
  behaviorGaps,
  behaviorResiduals,
  dedicatedCases,
  expandedTitles,
  nativeContracts,
};
