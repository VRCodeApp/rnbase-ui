const prefix = "utils/popups/";
const focusPath = prefix + "focus/FloatingFocusManager.test.tsx";
const dismissPath = prefix + "interactions/useDismiss.test.tsx";
const focusFile = "utility-floating-focus-manager.native.test.tsx";
const dismissFile = "utility-use-dismiss.native.test.tsx";

const focusCases = new Map(
  [
    [
      "initialFocus",
      "ref",
      "The native renderer observes focus requests to the supplied host ref. Physical focus delivery remains device-only.",
    ],
    [
      "returnFocus",
      "when true",
      "Changing the active option to false leaves native focus requests alone during the open session and on close. Reopening with true restores the reference. DOM activeElement and physical focus delivery remain unverified.",
    ],
    [
      "returnFocus",
      "when false",
      "The native renderer sees the explicit initial request and verifies its absence on close. Physical focus delivery remains device-only.",
    ],
    [
      "returnFocus",
      "ref",
      "The native renderer observes the request to the supplied return host rather than the trigger. Physical focus delivery remains device-only.",
    ],
    [
      "returnFocus",
      "always returns to the reference for nested elements",
      "Two delivered outside presses close the nested public Dialogs from the inside out. The renderer observes each return focus request to its own trigger. Physical focus delivery remains device-only.",
    ],
    [
      "returnFocus",
      "does not return focus while open when the reference changes",
      "The native renderer sees no new request while open and restores only the replacement reference on close. Physical focus ownership remains device-only.",
    ],
    [
      "disabled",
      "true -> false",
      "The same open native popup requests focus only after enabling the manager. Physical focus delivery remains device-only.",
    ],
    [
      "disabled",
      "when false",
      "The native renderer observes the default request to the floating host. Physical focus delivery remains device-only.",
    ],
    [
      "disabled",
      "supports keepMounted behavior",
      "The same native host stays mounted, restores the reference after Escape, and receives initial focus on reopen. Physical focus delivery and DOM visibility attributes remain unverified.",
    ],
    [
      "disabled",
      "treats a returnFocus resolver returning true as explicit",
      "The resolver returns true and the native renderer observes the resulting request to the reference after outside close. Physical focus delivery remains device-only.",
    ],
  ].map(([suite, title, remaining]) => [
    "FloatingFocusManager › JSDOM-only coverage › prop: " + suite + " › " + title,
    remaining,
  ]),
);

const bubblePrefix = "prop: bubbles › prop: bubbles.";
const backPrefix = bubblePrefix + "escapeKey › when Escape reaches the document › ";
const dismissCases = new Map(
  [
    [
      "default options › dismisses with escape key",
      "The native Escape handler closes the popup and reports escape-key. DOM body dispatch and physical keyboard delivery remain unverified.",
    ],
    [
      "default options › calls preventDefault on escape key dismiss",
      "An accepted native Escape closes the layer, prevents default, and stops the delivered key event before an ancestor. DOM body dispatch and physical keyboard delivery remain separate.",
    ],
    [
      "default options › does not call preventDefault on escape key if close is canceled",
      "Native Escape leaves defaultPrevented false, invokes the cancelable close callback once, and preserves the popup and its parent. Native propagation is stopped at the veto. Document KeyboardEvent default prevention remains browser-specific.",
    ],
    [
      "default options › dismisses with outside pointer press",
      "The public Dialog routes delivered native touches through the real PortalHost, protecting an inside press and dismissing an outside press. Device hit-testing and the original mouse click remain unverified.",
    ],
    [
      "default options › dismisses with native click",
      "Delivered native click invokes the actual reference handler and closes with trigger-press. The browser's click generation is outside the native renderer.",
    ],
    ["default options › outsidePress function guard"],
    [
      "options set to false › does not dismiss with escape key",
      "Delivered native Escape respects the option and a subsequent enabled outside press still closes the layer. DOM body dispatch and physical key delivery remain unverified.",
    ],
    ["options set to false › does not dismiss with outside press"],
    [
      "options set to false › does not dismiss with reference pointer down",
      "Delivered native pointer-down and click do not close the reference with the guard disabled. Physical pointer delivery remains device-only.",
    ],
    ["options set to false › outsidePress function guard"],
    [
      "options set to false › does not dismiss when clicking portaled children",
      "A child in the public Dialog Portal receives a native press without dismissal, and a press on the underlay closes it. The original child is in an additional nested DOM portal, which is outside this assertion.",
    ],
    ["prop: bubbles › normalizeProp › undefined"],
    ["prop: bubbles › normalizeProp › when false"],
    ["prop: bubbles › normalizeProp › {}"],
    ["prop: bubbles › normalizeProp › { escapeKey: false }"],
    ["prop: bubbles › normalizeProp › { outsidePress: false }"],
    [
      bubblePrefix + "outsidePress › when true",
      "The native registry closes the child and parent in order on one delivered outside press using the original default options. Browser pointer-down dispatch through the document remains separate.",
    ],
    [
      bubblePrefix + "outsidePress › when false",
      "The native registry closes only the top layer per delivered outside press. The original uses browser pointer-down and document capture.",
    ],
    [
      bubblePrefix + "outsidePress › mixed",
      "The native registry stops at the non-bubbling child, then closes the parent on the next outside press. The original uses browser pointer-down and document capture.",
    ],
    [
      bubblePrefix + "escapeKey › when true",
      "Delivered native Escape closes the child and its parent with the original boolean options. Browser key dispatch and physical key delivery remain unverified.",
    ],
    [
      bubblePrefix + "escapeKey › when false",
      "Delivered native Escape closes the child, then the parent on a separate event. Browser key dispatch and physical key delivery remain unverified.",
    ],
    [
      bubblePrefix + "escapeKey › mixed",
      "Delivered native Escape stops at the non-bubbling child even though the parent allows bubbling. Browser key dispatch and physical key delivery remain unverified.",
    ],
    [
      backPrefix + "closes only the most recently opened layer",
      "The registered Android BackHandler callback exercises the same native layer routing used by delivered Escape. Document focus, body dispatch, and physical Back or key delivery remain unverified.",
    ],
    [
      backPrefix + "closes the layers below when the layers above bubble",
      "The registered Android BackHandler callback exercises the native child-to-parent route. Document focus, body dispatch, and physical Back or key delivery remain unverified.",
    ],
    [
      backPrefix + "handles the Escape again once the layer above closed",
      "The registered Android BackHandler callback closes a later independent layer in both open sessions, then closes the earlier layer. Document focus and physical Back or key delivery remain unverified.",
    ],
  ].map(([title, remaining]) => ["useDismiss › " + title, remaining]),
);

const dedicatedCases = {
  [focusPath]: { [focusFile]: [...focusCases.keys()] },
  [dismissPath]: { [dismissFile]: [...dismissCases.keys()] },
};

const behaviorResiduals = [
  ...[...focusCases].map(([title, remaining]) => ({ file: "src/" + focusPath, title, remaining })),
  ...[...dismissCases].flatMap(([title, remaining]) =>
    remaining ? [{ file: "src/" + dismissPath, title, remaining }] : [],
  ),
];

const nativeContracts = {
  [focusFile]: {
    "native floating focus routes › resolves initial focus with the current open interaction": 1,
    "native floating focus routes › resets close modality between kept-mounted native open sessions": 1,
  },
  [dismissFile]: {
    "native dismissal routes › consumes Android Back when a bubbling root accepts dismissal": 1,
    "native dismissal routes › prevents default for an accepted child Escape even if its parent vetoes": 1,
    "native dismissal routes › uses the explicit outside press bubble policy of a nested layer": 1,
    "native dismissal routes › keeps both layers open when the child vetoes a bubbling outside press": 1,
    "native dismissal routes › honors a public controlled Dialog veto before accepting the next Escape": 1,
    "native dismissal routes › ignores a modified Escape and an Escape prevented by a native child": 1,
  },
};

function browserOnly(reason) {
  return { status: "browser-only", reason };
}

function unported(reason) {
  return { status: "unported-behavior", coverageScope: "native-internal", reason };
}

function disposition(file, title) {
  if (file === "src/" + focusPath) {
    if (focusCases.has(title)) {
      return {
        coverageScope: "native-internal",
        exactNativeTitles: true,
        nativeTitleVariants: [title],
      };
    }
    if (
      /iframe focus navigation|aria-owns|tabIndex|tabindex|outside focus guard|fallback element/.test(
        title,
      )
    ) {
      return browserOnly(
        "Exercises DOM focus guards, iframe navigation, or browser focus markup. The native focus manager does not emit those nodes or attributes.",
      );
    }
    if (/focusVisible|preventScroll/.test(title)) {
      return browserOnly(
        "Asserts options on HTMLElement.focus. The native focus manager issues native host focus and accessibility focus requests.",
      );
    }
    return unported(
      "The native focus manager is active, but this specific focus, modality or restoration sequence has no verified native mapping.",
    );
  }
  if (file === "src/" + dismissPath) {
    if (dismissCases.has(title)) {
      return {
        coverageScope: "native-internal",
        exactNativeTitles: true,
        nativeTitleVariants: [title],
      };
    }
    if (/as passive|prop: capture|third party elements|shadow root/.test(title)) {
      return browserOnly(
        "Asserts browser listener capture, a DOM marker, or shadow-root routing absent from the selected native useDismiss module.",
      );
    }
    if (
      title.endsWith("does not dismiss a reopened popup when an old touch moves %s pixels and ends")
    ) {
      return unported(
        "Both pinned distances reproduce a stale outside touch closing a newly opened controlled Dialog. The native PortalHost records the store and anchor across the close and reopen.",
      );
    }
    return unported(
      "The native overlay or PortalHost owns this interaction. The original event sequence or the equivalent device delivery is unverified.",
    );
  }
  return undefined;
}

module.exports = { behaviorResiduals, dedicatedCases, disposition, nativeContracts };
