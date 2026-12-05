const {
  indicatorPath,
  keyboardCases,
  parityCases,
  rootPath,
  assertParameterSources,
} = require("#slider-tables");

const thumbPath = "slider/thumb/SliderThumb.test.tsx";
const labelPath = "slider/label/SliderLabel.test.tsx";
const controlPath = "slider/control/SliderControl.test.tsx";
const keyboardFixture = "slider-keyboard.native.test.tsx";
const behaviorFixture = "slider-behavior.native.test.tsx";
const focusFixture = "slider-focus.native.test.tsx";
const labelDestinations = "slider-label-destinations.native.test.tsx";
const gestureAndLayoutFixture = "slider-remaining.native.test.tsx";
const mouseCaptureFixture = "slider-mouse-capture.native.test.tsx";
const progressFixture = "slider-progress-window.native.test.tsx";
const buttonsFixture = "slider-buttons-window.native.test.tsx";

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

const keyboardMappings = keyboardGroups.flatMap(([key, field, names]) =>
  names.map((name) => {
    const title = path(directionSuite, `key: ${key}`, name);
    if (!field) return title;
    return {
      title,
      parameterTitles(node) {
        assertParameterSources(node, ["keyboardCases", `${field}.map((key)=>({key}))`]);
        return keyboardCases.flatMap(({ direction, orientation, ...row }) =>
          row[field].map((arrowKey) =>
            path(
              root,
              "keyboard interactions",
              `${direction}, orientation: ${orientation}`,
              `key: ${arrowKey}`,
              name,
            ),
          ),
        );
      },
    };
  }),
);

const indicatorMapping = {
  title: indicatorTitle,
  parameterTitles(node) {
    assertParameterSources(node, ["parityCases"]);
    return parityCases.map(({ axis, alignment, valueShape }) =>
      path(
        "<Slider.Indicator />",
        `preserves keyboard and indicator parity for ${axis} ${alignment} ${valueShape} sliders`,
      ),
    );
  },
};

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
const pointerCases = {
  "commits a %s track tap": {
    line: 866,
    scene: "866-touch and 866-pen with both pointer configurations",
    remaining:
      "Stock API 35 finger and stylus phases on the controlled slider each change to 50 and commit 50 once on release. The archived iPhone receipt confirms the finger result in three trials. Android delivers touch first, and the packed renderer separately exercises the original browser order. Browser compatibility-event synthesis and installed stylus delivery remain separate.",
  },
  "handles a touch press normally after a cancelled %s gesture": {
    line: 990,
    scene: "990-mouse, 990-pen and 990-touch with fresh finger contact",
    remaining:
      "After stock API 35 cancellation of mouse, stylus or finger input, a fresh finger changes from 50 to 30 and commits 30 once on release. With pointer dispatch enabled, the fresh responder start precedes the consumer's prevented pointer-down. The packed renderer separately delivers the pinned pointer-first sequence. Browser document routing and installed cancellation delivery remain separate.",
  },
  "does not change the value on a %s tap on the thumb": {
    line: 1061,
    scene: "1061-touch and 1061-pen at the thumb set to 100 with step 3",
    remaining:
      "A stock API 35 hit on the thumb at value 100 with step 3 yields zero changes and commits for finger and stylus. A following track tap yields 30. The archived iPhone receipt confirms the finger and track control. The original uses mocked DOM geometry and document release; installed stylus delivery remains separate.",
  },
};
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
const invalidSubmitFocus = path(
  fieldValidation,
  "moves focus to the range input on invalid submit",
);
const disabledThumbFocus = path(disabled, "explicitly blurs the focused thumb when disabled");
const fieldFocusChanges = inSuite(path(root, "Field", "[data-focused] without a blur event"), [
  "is removed when the focused thumb becomes disabled",
  "is removed when the focused thumb unmounts",
  "is kept when focus moved to a sibling before the first thumb is disabled",
  "is kept when a sibling thumb is disabled or unmounted",
]);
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
const rootAria = path(root, "ARIA attributes", "has the correct aria attributes");
const orientation = path(root, "prop: orientation", "sets the `aria-orientation` attribute");
const pointerFocus = inSuite(path(root, "events"), [
  "should focus the slider when touching",
  "should focus the slider when dragging",
]);
const swappedFocus = path(
  change,
  "keeps focus and the active index on the logical thumb after a swap from a %s",
);
const canceledSwapFocus = path(
  change,
  "keeps the original pressed thumb after a canceled swap and commits the next accepted move",
);
const contactFocusCases = [
  [
    1765,
    pointerFocus[0],
    ["1765"],
    "A stock Android finger down at the start of the track focuses the only adjustable View and updates 30 to 0. The outside contact does neither.",
  ],
  [
    1780,
    pointerFocus[1],
    ["1780"],
    "Primary mouse down at x=1 hits the laid-out adjustable View and focuses it at value 30 with step 10. The ensuing drag and release retain that View's focus.",
  ],
  [
    2119,
    swappedFocus,
    ["2119-thumb-drag", "2119-track-press"],
    "Both starting targets focus the first Android View. A drag from 20 to 70 reaches [40, 70], transfers focus to the same second View, changes with active index 1, and commits once.",
  ],
  [
    2181,
    canceledSwapFocus,
    ["2181"],
    "A mounted first thumb starts focused. The vetoed [40, 70] proposal reports index 1 while focus and the value stay on the original path. The next accepted move and release keep the first View focused and commit [30, 40] with the drag reason.",
  ],
];
const dragStyling = path(
  root,
  "dragging state",
  "should apply data-dragging for dragging modality",
);
const [restoresFocus, focusTarget] = inSuite(path(thumb, "events", "focus and blur"), [
  "does not emit extra blur and focus events when restoring focus-visible",
  "forwards focus and blur to the input so `currentTarget` is the input",
]);
const defaultTabIndex = path(
  thumb,
  "prop: tabIndex",
  "does not apply tabIndex to the thumb element by default",
);
const skipsTab = path(thumb, "prop: tabIndex", "can be removed from the tab sequence");
const unhandledKey = path(
  thumb,
  "prop: onKeyDown",
  "forwards key events that the slider does not handle",
);
const tabEnter =
  "Android Slider keyboard ownership › forwards Enter once after Tab focuses the thumb";
const keyCorrection = fixedKeyTitles[0];
const fractionalIncrement = path(
  directionSuite,
  "key: $key",
  "rounds fractional values to the configured step",
);
const inputRef = path(thumb, "prop: inputRef", "can focus the input element");
const children = inSuite(path(thumb, "prop: children"), [
  "renders the nested input as a sibling to children",
  "renders the nested input when using the short form render prop",
  "renders the nested input when using the long form render prop",
]);
const beforePaint = inSuite(path(alignment, "updates inset positions before the next paint"), [
  "after the control resizes",
  "after the slider is shown again",
]);
const valuePath = "slider/value/SliderValue.test.tsx";
const associatedValue = path("<Slider.Value />", "associates the output with every thumb input");
const keyboardInDestination = path(change, "should handle keyboard changes inside a shadow root");
const labelWithDuplicateId = path(
  label,
  "focuses the thumb in its shadow root when the outer document has a matching ID",
);
const labelInSeparateDestination = path(
  label,
  "focuses a thumb in the light DOM from a label in a shadow root",
);
const labelInDetachedRoot = path(
  label,
  "does not throw when the label is clicked in a detached React root",
);

const dedicatedCases = {
  [rootPath]: {
    [mouseCaptureFixture]: [
      path(root, "events", "should hedge against a dropped mouseup event"),
      ...inSuite(commit, Object.keys(pointerCases)),
    ],
    [gestureAndLayoutFixture]: [
      rootAria,
      orientation,
      ...pointerFocus,
      path(root, "dragging state", "should not apply data-dragging for click modality"),
      dragStyling,
      path(change, "is called even if the $name did not change"),
    ],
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
      path(root, "events", "should not override the event.target on mouse events"),
      path(change, "should not react to right clicks"),
    ],
    [focusFixture]: [invalidSubmitFocus, disabledThumbFocus],
    [keyboardFixture]: [
      ...keyboardMappings,
      ...fixedKeyTitles,
      path(change, "provides the change reason for keyboard interactions"),
      ...inSuite(commit, [
        "does not commit when keyboard interaction leaves the value unchanged",
        "does not commit when keyboard interaction leaves a range value unchanged",
      ]),
      ...inSuite(fieldValidation, validationFromRendererFocus),
    ],
    [labelDestinations]: [keyboardInDestination],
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
      path(commit, "single value"),
      canceledSwapFocus,
      path(change, "is not called when clicking on the thumb"),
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
        "does not call validate on change when validationMode is omitted",
      ]),
    ],
  },
  [thumbPath]: {
    [gestureAndLayoutFixture]: [
      restoresFocus,
      defaultTabIndex,
      inputRef,
      ...children,
      ...inSuite(alignment, [
        "hides the thumb when min and max become equal",
        "moves the indicator end to a thumb that becomes the last thumb ($name)",
        "moves the indicator start to a thumb that becomes the first thumb",
      ]),
      ...beforePaint,
    ],
    [focusFixture]: [thumbStacking],
    [keyboardFixture]: [
      ...thumbFocus,
      ...thumbFocusCallbacks,
      focusTarget,
      skipsTab,
      unhandledKey,
      ...inSuite(path(thumb, "prop: onKeyDown"), [
        "forwards handled $key key events",
        "allows preventing the internal key handling",
        "does not commit NaN when more thumbs are rendered than values",
      ]),
    ],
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
  [indicatorPath]: { [keyboardFixture]: [indicatorMapping] },
  [valuePath]: { [gestureAndLayoutFixture]: [associatedValue] },
  "slider/utils/resolveThumbCollision.test.ts": {
    [gestureAndLayoutFixture]: inSuite("resolveThumbCollision", [
      "keeps pushed thumbs in place when moving backward in push mode",
      "maintains swap continuity with minimum steps when provided current and initial values",
      "does not swap before reaching neighbour value with minimum steps",
      "swaps once reaching the neighbour value with minimum steps",
      "does not swap backward before reaching neighbour value with minimum steps",
      "swaps backward once reaching the neighbour value with minimum steps",
      "does not move the clamped neighbour when swapping across with minimum steps",
    ]),
  },
  [labelPath]: {
    [labelDestinations]: [labelWithDuplicateId, labelInSeparateDestination, labelInDetachedRoot],
    [behaviorFixture]: inSuite(label, [
      "focuses the registered thumb when composed within a Field",
      "does nothing when a Field slider has no thumb to focus",
    ]),
  },
  [controlPath]: {
    [mouseCaptureFixture]: [
      path(control, "releases pointer capture when the interaction ends"),
      path(
        control,
        "cancelled gestures",
        "ends a cancelled %s drag after disabling and re-enabling during a touch drag",
      ),
      path(control, "cancelled gestures", "commits and ends a %s drag on pointercancel"),
    ],
    [behaviorFixture]: [
      path(control, "degrades safely when a custom render function drops the control ref"),
    ],
  },
};

function residual(file, titles, remaining) {
  return titles.map((title) => ({ file: `src/${file}`, title, remaining }));
}

function progressResidual(file, line, title, scene, remaining) {
  return {
    file: `src/${file}`,
    line,
    title,
    remaining,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: progressFixture,
      receipt: "android-focus-scope/slider-set-progress.md",
      scene,
    },
  };
}

const progressCases = [
  progressResidual(
    rootPath,
    824,
    path(commit, "single value"),
    "commits the requested single value once on the same adjustable node",
    "Two Android set-progress actions on the same node commit 10 and 23 once each with input-change. The separate renderer case preserves the track-press phase. HTML change dispatch and track geometry are outside this mounted action.",
  ),
  progressResidual(
    rootPath,
    1101,
    path(commit, "array value"),
    "targets the addressed thumb and commits the full range",
    "Absolute progress 23 on the first stock thumb commits [23, 30] after the range is at the original post-drag values. An independent action addresses the second thumb. The original pointer drag and HTML change dispatch are separate assertions.",
  ),
  progressResidual(
    rootPath,
    1469,
    path(root, "events", "should call handlers"),
    "reports both controlled callbacks without changing the committed node until the owner updates",
    "The controlled thumb reports changes and commits for 10 and 23 with input-change and active index zero on the change details. The same Android node remains at 0 until its owner supplies 23. The original DOM pointer phase and track-press reason are covered separately by the renderer.",
  ),
  progressResidual(
    rootPath,
    1975,
    path(change, "provides the change reason for input events"),
    "reports input-change and the active thumb for an absolute request",
    "An absolute Android request changes 30 to 35 exactly once with input-change and active index zero. HTML range-input change event delivery is browser-specific.",
  ),
  progressResidual(
    thumbPath,
    457,
    path(thumbChange, "does not change the value beyond min and max"),
    "clamps in both directions and suppresses repeated changes at either limit",
    "Android sends 30 and 70 to the same adjustable node with bounds 40–60. The thumb clamps and reports one change per boundary, including repeated requests. HTML aria-valuenow serialization remains a browser assertion.",
  ),
  progressResidual(
    thumbPath,
    483,
    path(thumbChange, "handles non-integer values"),
    "carries fractional and very small values at Android Bundle precision",
    "The Android float argument preserves 51.1 at platform precision and the configured grid resolves the next requests to 5e-8 and 1e-7. The literal HTML step attribute and exact decimal 51.1 string remain browser assertions.",
  ),
];
const validationState =
  "Native error content and the thumb's data-invalid state preserve the validity transitions. The original aria-invalid projection on the nested HTML range input is browser-specific.";
const behaviorResiduals = [
  ...residual(
    rootPath,
    [path(root, "events", "should hedge against a dropped mouseup event")],
    "ReactFabric delivers the owning mouse's press and moves to the mounted native control, which changes only to 1 and 10. Physical pointer delivery and the original document.body routing remain outside the replay.",
  ),
  ...residual(
    controlPath,
    [path(control, "releases pointer capture when the interaction ends")],
    "The public Fabric View calls NativeDOMCxx to set, query and release capture for pointer 7 on the same host. The harness supplies the bridge responses. Device capture, capture retargeting, physical hit testing and the original document.body dispatch remain outside the replay.",
  ),
  ...residual(
    labelPath,
    [labelWithDuplicateId],
    "Fabric dispatches a focus command to the thumb in the mounted destination despite a matching nativeID in a second root. ShadowRoot.activeElement, browser ID precedence, and OS focus delivery remain open.",
  ),
  ...residual(
    labelPath,
    [labelInSeparateDestination],
    "A mounted portaled label requests focus on its owning slider thumb in a separate Fabric root. DOM ShadowRoot portal retargeting, HTML range focus, and OS focus delivery remain open.",
  ),
  ...residual(
    labelPath,
    [labelInDetachedRoot],
    "A separate Fabric root exercises the mounted thumb, removal and replacement, and disposal. A click in a detached DOM container and the window ErrorEvent assertion remain browser-only.",
  ),
  ...residual(
    rootPath,
    [keyboardInDestination],
    "The destination's mounted thumb receives the Fabric focus and ArrowRight notifications and calls onValueChange once. ShadowRoot KeyboardEvent routing, HTML range focus, and OS keyboard delivery remain open.",
  ),
  {
    file: `src/${rootPath}`,
    title: path(root, "events", "should not override the event.target on mouse events"),
    remaining:
      "The control and native ancestor observe the same injected pointer and its original target. An accepted measured responder event projects the change target only on a copy. Browser document listeners remain outside the fixture.",
  },
  {
    file: `src/${rootPath}`,
    line: 1959,
    title: path(change, "should not react to right clicks"),
    remaining:
      "A secondary mouse down and release at 41 on the measured stock Android API 35 Slider leave value 50 with no change or commit in both pointer modes. The same-coordinate primary, finger and pen contacts move and commit. The older linked module still allows a compatibility touch to move and commit on secondary input. The API 36 receipt covers that historical path. DOM pointer dispatch and installed delivery of the repair remain separate.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: buttonsFixture,
      receipt: "android-focus-scope/slider-secondary-button.md",
      scene: "slider-secondary",
    },
  },
  ...residual(
    rootPath,
    [rootAria],
    "Checks the adjustable host's accessible labeling, value range and text, and the configured step through a native accessibility action. The original nested range input's HTML attributes remain browser-only.",
  ),
  ...residual(
    rootPath,
    [orientation],
    "Checks the vertical data orientation and contact geometry. React Native's adjustable accessibility role has no `aria-orientation` projection.",
  ),
  ...contactFocusCases.map(([line, title, scenes, observed]) => ({
    file: `src/${rootPath}`,
    line,
    title,
    remaining: `${observed} The browser's range input, document event routing and installed focus delivery remain outside this Android JVM replay.`,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "slider-android-contacts.jest.tsx",
      receipt: "android-drawer-text-selection/slider-contact-focus-observations.json",
      scenes,
    },
  })),
  ...residual(
    rootPath,
    [dragStyling],
    "Checks the flag after measured responder movement and its removal at release. The browser's three touchmove sample threshold remains specific to its event sequence.",
  ),
  ...residual(
    thumbPath,
    [restoresFocus],
    "Checks that a key after a track gesture and retained focus adds no callbacks or imperative focus commands. Browser :focus-visible and device keyboard focus delivery remain unverified.",
  ),
  ...residual(
    thumbPath,
    [focusTarget, ...thumbFocusCallbacks],
    "Android Tab moves focus through the stock adjustable hosts and out of the Slider. Packed Fabric callbacks identify the mounted adjustable hosts. The HTML input tag and type are browser-specific. Installed Android Fabric focus-event transport remains open.",
  ),
  ...residual(
    thumbPath,
    [defaultTabIndex],
    "The stock adjustable View is focusable by default, and the Android Tab routes reach it. The separate outer thumb and inner range input tabindex attributes are browser-specific.",
  ),
  ...residual(
    thumbPath,
    [skipsTab],
    "The packed Android 35 default Slider.Control leaves input focus empty after Tab in the original sole-thumb fixture. The public adjustable View still reports focusable=false in Fabric and accepts explicit focus on Android. The older stock bridge focuses the same thumb on Tab. The HTML range input, custom Control hosts, installed Android transport, and iOS traversal remain outside this replay.",
  ),
  {
    file: `src/${thumbPath}`,
    line: 135,
    title: unhandledKey,
    remaining:
      "With imperative focus disabled, Android Tab focuses the thumb and Enter reaches its public handler once. The original direct focus request leaves focus on the preceding View in both keyboard modes. With imperative focus enabled the original sequence passes. Installed keyboard delivery remains unverified.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: keyboardFixture,
      receipt: "android-focus-scope/slider-enter.md",
      scenes: [unhandledKey, tabEnter],
    },
  },
  ...residual(
    thumbPath,
    [inputRef],
    "Checks that inputRef exposes the registered adjustable host and can issue focus through it. Physical focus and browser activeElement remain unverified.",
  ),
  ...residual(
    thumbPath,
    children,
    "Checks that rendered children and the adjustable role coexist for each render shape. The original hidden HTML input is browser-specific.",
  ),
  ...residual(
    thumbPath,
    beforePaint,
    "Checks inset offsets immediately after delivering layout for the resize or reveal. Relative timing against a physical native paint and the browser animation-frame sequence remain unverified.",
  ),
  ...residual(
    valuePath,
    [associatedValue],
    "Checks distinct thumb IDs and the live value text for both thumbs. React Native has no counterpart for the HTML output element's for attribute.",
  ),
  ...residual(
    rootPath,
    [path(root, "events", "should not override the event.target on touch events")],
    "Checks the original native target observed by an ancestor capture responder and the cloned target sent to onValueChange. DOM document and React touch-listener propagation are browser-specific.",
  ),
  ...residual(
    rootPath,
    [invalidSubmitFocus],
    "The renderer spies on the actual adjustable host's focus command. Browser document.activeElement and device focus delivery remain platform checks.",
  ),
  ...residual(
    rootPath,
    [disabledThumbFocus],
    "The packed renderer issues one blur command for the focused adjustable tag. The mounted Android Activity observes its blur, the outside focus destination, and a subsequent hardware Tab that skips the disabled thumb. The retained iPhone thumb does not acquire focus on request, while a stock editor reports both focus and blur. The browser input blur spy and installed Android Fabric transport remain outside these replays.",
  ),
  ...residual(
    rootPath,
    fieldFocusChanges,
    "The packed renderer observes Field focus at commit. The Android Activity records the exact focus tags and notifications for disable, unmount, and the unaffected sibling, followed by hardware Tab. Browser CSS data attributes and installed Fabric transport remain outside the replay. See android-focus-scope/slider-thumb-focus.md.",
  ),
  ...residual(
    thumbPath,
    [thumbStacking],
    "Checks relative native stacking during focus and the retained zIndex after blur. Browser-specific z-index values and Tab traversal remain platform checks.",
  ),
  ...residual(
    rootPath,
    [fractionalIncrement, keyCorrection],
    "The packed Android API 35 replay verifies the original hardware keys, exact Fabric numbers, and fractional RangeInfo on the stock adjustable View with the linked Slider registration. See android-focus-scope/slider-decimal-range.md. Installed Fabric delivery and accessibility service behavior remain unverified.",
  ),
  ...residual(
    indicatorPath,
    [indicatorTitle],
    "A stock Android window supplies Tab, the adjustment keys and the focused thumb. The packed Fabric indicator offsets, extents and value transitions match the originals after measured layout. CSS custom properties and installed Fabric geometry and keyboard transport remain open.",
  ),
  ...residual(
    rootPath,
    [path(root, "should not break when initial value is out of range")],
    "Stock Android touch input on a measured 100-point track preserves two original thumb tags and clamps [19, 41] to [20, 40]. A right-side drag moves the upper thumb to [20, 24] and the mirrored left-side drag produces the original [24, 40]. The browser mocks just the control rectangle and still reads its DOM thumb midpoints. Installed Fabric touch delivery remains open. See control-followup-observations.json.",
  ),
  ...residual(
    rootPath,
    [path(disabled, "should not respond to drag events after becoming disabled")],
    "A retained iPhone finger contact moves from 21% to 30% after disable, while the accessible value remains 21 and no commit fires. The stock thumb does not acquire UIKit or accessibility focus from the contact under the measured settings. The original HTML focus and blur assertions remain outside this iPhone replay. See ../device/slider-taps-ios/disabled-contact/README.md.",
  ),
  ...Object.entries(pointerCases).map(([name, { line, scene, remaining }]) => ({
    file: `src/${rootPath}`,
    line,
    title: path(commit, name),
    remaining,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "slider-android-contacts.jest.tsx",
      receipt: "android-drawer-text-selection/slider-contact-stream.md",
      scene,
    },
  })),
  ...progressCases,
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
  ...residual(
    thumbPath,
    inSuite(alignment, thumbVisibility),
    "Native display hiding and measured layout preserve the visible positions in both StrictMode rows. The original initial CSS variables, ResizeObserver and browser visibility timing do not apply to native layout.",
  ),
];

const nativeContracts = {
  ...(process.env.RNBASE_SLIDER_BUTTONS_EXCHANGE && {
    [buttonsFixture]: Object.fromEntries(
      [
        "ignores a secondary mouse press on the same measured track",
        ...(process.env.RNBASE_SLIDER_OLD_BUTTON_BRIDGE !== "1"
          ? [
              "changes on primary mouse down and commits on release",
              "changes and commits for a touchscreen contact",
              "changes and commits for an unbuttoned stylus tip",
              "keeps a canceled secondary press separate from the next primary press",
              "keeps the primary drag through a secondary button release",
            ]
          : []),
      ].map((title) => [`Android Slider mouse ownership › ${title}`, 1]),
    ),
  }),
  ...(process.env.RNBASE_SLIDER_KEY_EXCHANGE && {
    [progressFixture]: {
      ...(process.env.RNBASE_SLIDER_STOCK_RANGE !== "1" &&
        Object.fromEntries(
          [
            ...progressCases.map(({ platformEvidence }) => platformEvidence.scene),
            "rounds a fractional request and respects each thumb's advertised separation",
            "rejects missing and malformed progress payloads and preserves a canceled change",
          ].map((title) => [`Android Slider set progress › ${title}`, 1]),
        )),
      "Android Slider set progress › leaves disabled and unrelated stock nodes without an absolute action": 1,
      "Android Slider set progress › preserves the relative adjustment action on the registered or older stock bridge": 1,
    },
  }),
  [keyboardFixture]: {
    "Android Slider accessibility range › preserves the stock behavior when the installed range bridge is unavailable": 1,
    "Android Slider accessibility range › preserves each adjustable thumb, its value text and its adjustable actions as bounds change": 1,
    "Android Slider accessibility range › preserves caller-provided ranges, an overridden role, and unrelated adjustable Views": 1,
    "Android Slider accessibility range › keeps disabled thumbs and integer ranges on their original node": 1,
    "Android Slider keyboard ownership › adjusts once per physical press, keeps focus during holds and drops a canceled release": 1,
    "Android Slider keyboard ownership › leaves modified arrows to stock dispatch without changing the value": 1,
    [tabEnter]: 1,
    "Android Slider keyboard ownership › forwards repeated Enter on the thumb and keeps the stock release click": 1,
    "Android Slider keyboard ownership › keeps a canceled Enter release from clicking the Slider thumb": 1,
    "Android Slider keyboard ownership › keeps Enter on a separately focused View outside the Slider": 1,
    "Android Slider keyboard ownership › skips a disabled range thumb and leaves the outside View's PageUp outside": 1,
    "<Slider.Thumb /> › Android sequential focus controls › reaches the ordinary sole thumb when Tab starts with no input focus": 1,
    "<Slider.Thumb /> › Android sequential focus controls › skips only the opted-out thumb and preserves its explicit focus and adjustment": 1,
    "<Slider.Thumb /> › Android sequential focus controls › updates exclusion in place and removes it when the thumb unmounts": 1,
  },
  "slider-hardware-key.native.test.tsx": {
    "uses the same host, callbacks and event identity with or without the Slider manager prop": 1,
    ...Object.fromEntries(
      keyboardCases.map(({ direction, orientation }) => [
        `preserves pinned ${direction} ${orientation} arrows, Shift and page steps`,
        1,
      ]),
    ),
    "registers each eligible range thumb and keeps the accessible host through disable and enable": 1,
    "keeps normal accessibility actions and the public key cancellation path": 1,
  },
  [mouseCaptureFixture]: {
    "Slider native pointer ownership › ignores other pointers and events delivered outside the control": 1,
    "Slider native pointer ownership › commits once with compatibility events arriving %s": 4,
    "Slider native pointer ownership › keeps a canceled track change out of the compatibility commit": 1,
    "Slider native pointer ownership › preserves a responder press when a separate mouse presses at the same position": 1,
    "Slider native pointer ownership › leaves touch presses and pointer cancellation to the responder": 1,
    "Slider native pointer ownership › tracks an Android pen tip when the native button mask stays zero": 1,
    "Slider native pointer ownership › keeps the owning pen through unrelated contacts and compatibility touches": 1,
    "Slider native pointer ownership › ignores secondary and prevented mouse presses": 1,
    "Slider native pointer ownership › releases on disable and unmount without committing the active gesture": 1,
    "Slider native pointer ownership › ends the owning mouse on %s": 2,
    "Slider native pointer ownership › completes a gesture when the native bridge reports capture is unavailable": 1,
  },
  "slider-drag.native.test.tsx": {
    "<Slider.Root /> › keeps the focused thumb styled when a track contact ends": 1,
    "<Slider.Root /> › gives the last used thumb priority when measured thumb bounds overlap": 1,
  },
  [gestureAndLayoutFixture]: {
    "<Slider.Thumb /> › ARIA attributes › updates accessibility value text when the explicit locale changes after mount": 1,
    "preserves an exact fractional step gap while pushing a range with measured input": 1,
  },
  [focusFixture]: {
    "Slider native focus › focuses the first eligible thumb and keeps an already focused thumb on invalid submit": 1,
    "Slider native focus › blurs only the focused thumb when disabled through the %s": 2,
    "Slider native focus › validates only the accepted controlled single value when focus leaves": 1,
    "Slider native focus › controlled range blur › validates the latest controlled value only after leaving, even after a canceled change": 1,
    "Slider native focus › controlled range blur › discards an in-flight blur when disabled and validates a later exit after reenabling": 1,
  },
};

module.exports = {
  behaviorResiduals,
  dedicatedCases,
  nativeContracts,
};
