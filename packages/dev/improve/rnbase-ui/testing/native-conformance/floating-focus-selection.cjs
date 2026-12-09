const path = "src/utils/popups/focus/FloatingFocusManager.test.tsx";
const prefix = "FloatingFocusManager › ";
const jsdom = "JSDOM-only coverage › ";
const lifecycle = "floating-focus-lifecycle.native.test.tsx";
const boundaries = "floating-focus-boundaries.native.test.tsx";
const modalOwnership = "floating-focus-modal-ownership.native.test.tsx";
const hover = "floating-focus-hover.native.test.tsx";
const fallbacks = "floating-focus-fallbacks.native.test.tsx";
const triggerClose = "floating-focus-trigger-close.native.test.tsx";
const combobox = "floating-focus-combobox.native.test.tsx";
const comboboxAndHover =
  "JSDOM-only coverage: combobox, focus return, hover and tabIndex scenarios › ";
const focusOut = prefix + "prop: closeOnFocusOut › focus leaving the reference $name";

const hostFocus =
  "The renderer observes native host focus requests. Physical focus delivery remains device-only.";
const restoresPopup =
  "The native pointer-removal hook defers a popup request until the next frame. DOM's immediate popup focus, document.body focus, and physical focus delivery remain separate.";

const cases = new Map();
function record(nativeFile, suite, rows) {
  for (const [title, remaining] of rows) {
    cases.set(prefix + suite + title, { nativeFile, remaining });
  }
}

function privateInitialFocusWindowEvidence(scene) {
  return {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "private-floating-initial-focus-window.native.test.tsx",
    receipt: "android-focus-scope/private-floating-initial-focus.md",
    scene,
  };
}

function nonmodalFocusWindowEvidence(line) {
  return {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "popup-reference-focus-out-window.native.test.tsx",
    receipt: "android-focus-scope/popup-reference-focus-out.md",
    scene: String(line),
  };
}

for (const [line, title] of [
  [208, "default behavior focuses first tabbable element"],
  [217, "default behavior focuses the checked radio in a named group"],
  [234, "respects autoFocus"],
]) {
  cases.set(prefix + jsdom + "prop: initialFocus › " + title, {
    nativeFile: lifecycle,
    line,
    platformEvidence: privateInitialFocusWindowEvidence(String(line)),
  });
}

for (const [scene, title, remaining] of [
  [
    "245-accessibility",
    "focuses without a frame delay when a screen reader press opens it",
    "A stock Android API 35 View handles framework ACTION_CLICK and opens the public Dialog. Its first eligible Button takes input focus from the outside editor before the first renderer frame. Browser mousedown detail 0, installed Fabric, and assistive service focus and speech remain open.",
  ],
  [
    "257-mouse",
    "keeps the frame delay for a real mouse press",
    "The API 35 Activity receives a primary mouse down and release. The public Dialog opens on release, keeps native input focus on its trigger while the renderer frame is held, and transfers it to the first Button on frame one. Browser mousedown detail 1 and installed mouse and Fabric delivery remain open.",
  ],
]) {
  cases.set(prefix + jsdom + "prop: initialFocus › " + title, {
    nativeFile: lifecycle,
    remaining,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "popup-press-focus-window.native.test.tsx",
      receipt: "android-focus-scope/popup-press-focus-observations.json",
      scene,
    },
  });
}

for (const [line, scene] of [
  [393, "modal"],
  [447, "non-modal"],
]) {
  const title = `preserves tabbable context next to reference element if removed (${scene})`;
  cases.set(prefix + jsdom + "prop: returnFocus › " + title, {
    nativeFile: lifecycle,
    line,
    platformEvidence: {
      platform: "android-fabric-api-36",
      status: "passed",
      receipt: "../device/floating-removed-reference-android/observations.json",
      scene,
    },
  });
}

cases.set(
  prefix +
    jsdom +
    "prop: disabled › uses the latest explicitReturnFocus value without moving focus while open",
  {
    nativeFile: lifecycle,
    remaining:
      "The API 35 Window keeps the same child focused through the explicitReturnFocus rerender and keeps outside Close focused when the conditional manager unmounts. A retained-manager control distinguishes implicit policy from explicit restoration, and the public filtered submenu checks the same distinction for its dynamic return target and finalFocus ref. The literal browser click and installed React Native delivery remain separate.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "popup-return-policy-window.native.test.tsx",
      receipt: "android-focus-scope/popup-return-policy.md",
      scene: "1628",
    },
  },
);

record(lifecycle, jsdom + "prop: disabled › ", [
  [
    "preserves keyboard close modality when reopening before focus restoration",
    "The native owner cancels the stale frame on reopening, keeps the same popup open, and reports keyboard on the next accepted Escape. The original expects an earlier return with HTMLElement.focus({ preventScroll, focusVisible }); native deliberately cancels that return.",
  ],
]);

record(lifecycle, "prop: restoreFocus › ", [
  [
    "false: does not restore focus to nearest tabbable element if currently focused element is removed",
    "Removing the focused editor without the native removal handler sends no focus request and clears editor focus. The browser's restoreFocus mode and document.body activeElement remain separate.",
  ],
  ["popup: keeps focus that moved elsewhere before the deferred re-focus", restoresPopup],
  ["popup: re-focuses the popup when focus is still lost on the next frame", restoresPopup],
]);

cases.set(
  prefix +
    jsdom +
    "prop: returnFocus › return to the first focusable descendent of the reference, if the reference is not focusable",
  { nativeFile: fallbacks, line: 373, platformEvidence: privateInitialFocusWindowEvidence("373") },
);

for (const [line, title, nativeFile] of [
  [951, "when true", boundaries],
  [982, "wraps focus within the same frame as the Tab", modalOwnership],
  [1000, "when false", boundaries],
  [1023, "closeOnFocusOut: false keeps a non-modal element open when focus leaves", fallbacks],
]) {
  cases.set(prefix + jsdom + "prop: modal › " + title, {
    nativeFile,
    line,
    platformEvidence: privateInitialFocusWindowEvidence(String(line)),
  });
}

record(fallbacks, "prop: restoreFocus › ", [
  [
    "true: restores focus to nearest tabbable element if currently focused element is removed",
    "Detaching the accepted focused native editor requests the next eligible mounted sibling after a frame. Reverse sibling fallback and preservation of newly accepted outside focus are tested separately. Actual OS focus application remains a device assertion.",
  ],
  [
    "restores focus to the nearest tabbable element when the focused element becomes hidden",
    "A connected native editor with display none loses its accepted focus and requests the next eligible sibling. Native display and delivered blur model the original CSS visibility and document body focus. OS focus-loss and restoration timing remain device assertions.",
  ],
]);

cases.set(
  prefix +
    jsdom +
    "prop: modal › clicking a nested click trigger does not suppress the next focus-out close",
  {
    nativeFile: boundaries,
    line: 1048,
    platformEvidence: nonmodalFocusWindowEvidence(1048),
  },
);

record(boundaries, jsdom + "prop: modal › ", [
  [
    "false - comboboxes do not hide all other nodes",
    "The focused native editor, its popup and both outside controls remain accessible. The DOM inert attributes are a browser assertion.",
  ],
  ["mixed modality and nesting"],
]);

cases.set(
  prefix +
    jsdom +
    "prop: modal › true - keeps supplied inside elements outside the floating node exposed to assistive tech",
  {
    nativeFile: modalOwnership,
    remaining:
      "Stock Android API 35 traversal reaches the exact earlier nonmodal portal root supplied by the active modal's private getInsideElements in the same host. Retargeting and stacked modal changes preserve node identity and hide unrelated entries. Public same-portal composition and application-managed masking remain supported. Arbitrary underlay descendants, consumer-hidden ancestors, literal HTML attributes and installed service delivery and speech remain separate.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "floating-focus-modal-android.native.test.tsx",
      receipt: "android-focus-scope/modal-inside-scope.json",
      scene: "scoped",
    },
  },
);

record(boundaries, jsdom + "prop: disabled › ", [
  [
    "clears outside pointer state between keep-mounted open sessions",
    "An outside native touch closes the popup. The same mounted host reopens and a fresh focus-out closes with the new event identity. The original DOM pointer-down-only dismissal and insideReactTree flag remain browser behavior.",
  ],
]);

for (const [line, title] of [
  [1993, "focuses inside element, tabbing out focuses last document element"],
  [2217, "shift+tab"],
]) {
  cases.set(prefix + jsdom + "non-modal + FloatingPortal › " + title, {
    nativeFile: boundaries,
    line,
    platformEvidence: nonmodalFocusWindowEvidence(line),
  });
}

const emptyPortalRef =
  prefix +
  jsdom +
  "non-modal + FloatingPortal › falls back to the outside focus guard when $name is an empty ref";
cases.set(emptyPortalRef, {
  nativeFile: boundaries,
  line: 2036,
  variants: ["nextFocusableElement", "previousFocusableElement"].map((name) =>
    emptyPortalRef.replace("$name", name),
  ),
  platformEvidence: {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "popup-reference-focus-out-window.native.test.tsx",
    receipt: "android-focus-scope/popup-reference-focus-out.md",
    scenes: ["2036-next", "2036-previous"],
  },
});

cases.set(
  prefix + comboboxAndHover + "standard tabbing back and forth of a non-modal floating element",
  {
    nativeFile: boundaries,
    remaining:
      "The packed nonmodal Popover focuses its only inside Button on mouse open. A stock Android API 35 window moves focus back to the trigger on Shift+Tab and returns it to the same Button on Tab, preserving the same open host. Browser tabindex serialization and installed input delivery remain separate.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "popover-tab-window.native.test.tsx",
      receipt: "private-browser-only-audit.md",
      scene: "3138-contained",
    },
  },
);

cases.set(
  prefix +
    comboboxAndHover +
    "floating element with managed tabIndex is downgraded once content becomes tabbable",
  {
    nativeFile: boundaries,
    remaining:
      "The same open nonmodal Popover lets Tab reach the empty popup. An enabled mounted Button takes that stop, and disabling or removing it restores the empty-popup stop. Shift+Tab returns to the trigger in each state. The original tabindex and data-tabindex assertions remain browser-specific.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "popover-tab-window.native.test.tsx",
      receipt: "android-focus-scope/popover-dynamic-tab.md",
      scene: "3018-contained",
    },
  },
);

cases.set(focusOut, {
  nativeFile: boundaries,
  remaining:
    "The renderer visits the kept-mounted public Popover before leaving its trigger. The packed private manager starts open with initialFocus disabled and no popup focus. In both exact rows a stock Android API 35 Window Tab moves from the reference to last. The open row closes exactly once with the destination focus event and focus-out reason, and the already-closed row emits zero callbacks. Browser DOM traversal and installed React Native delivery remain separate.",
  variants: [
    "closes the floating element while it is open",
    "does not close again a floating element that already closed",
  ].map((name) => focusOut.replace("$name", name)),
  platformEvidence: {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "popup-reference-focus-out-window.native.test.tsx",
    receipt: "android-focus-scope/popup-reference-focus-out.md",
    scenes: ["open", "already-closed"],
  },
});

record(hover, jsdom + "Navigation › ", [
  [
    "does not focus reference when hovering it",
    "Delivered mouse enter and leave open and close the native popup without a trigger focus request. OS pointer and focus delivery remain device-only.",
  ],
  [
    "returns focus to reference when floating element was opened by hover but is closed by esc key",
    hostFocus +
      " The delivered opening pointer event and closing Escape preserve their identities.",
  ],
  [
    "returns focus to reference when floating element was opened by hover but is closed by an explicit close button",
    "A delivered focus and activation of the popup close control request the reference. OS Tab and Enter traversal/activation remain device-only.",
  ],
  [
    "does not re-open after closing via escape key",
    "The renderer sees the Escape close stay settled through the next frame. Physical refocus and any subsequent OS focus event remain device-only.",
  ],
  [
    "closes when unhovering floating element even when focus is inside it",
    "The native hover hooks close once for the delivered popup leave after an inside focus event and still close a later reference hover session. Browser safe-polygon and physical focus delivery remain separate.",
  ],
]);

record(combobox, comboboxAndHover, [
  [
    "trapped combobox prevents focus moving outside floating element",
    "A public modal Combobox with an external editor opts into popup focus with initialFocus=true. The renderer verifies the request to the first button and the trap around only the popup. The packed Android JVM dispatches Tab from One to Two and back to One. The DOM manager defaults to moving focus for this authored role; the public native Combobox defaults to keeping the external editor. Browser guards and physical Fabric key and focus delivery remain separate.",
  ],
  [
    "untrapped combobox creates non-modal focus management",
    "A nonmodal public Combobox retains the external editor with initialFocus=false. The packed Android JVM follows the registered editor-to-popup Tab and Shift+Tab back to that editor while the renderer retains the same popup and one open callback through both accepted focus events. DOM portal guards, iOS traversal and physical Fabric delivery remain separate.",
  ],
  [
    "focus is placed on element with floating props when floating element is a wrapper",
    "The modal public Popover requests focus once on the marked inner Popup rather than the outer Positioner. A keyboard-ineligible Close part enables the public modal. Browser floating-prop marker discovery and physical View focus delivery remain separate.",
  ],
  [
    "floating element closes upon tabbing out of modal combobox",
    "The external editor in a public modal Combobox remains focused on open and the option is excluded from Tab. Android FocusFinder resolves the following outside control. The renderer accepts that focus, sends one focus-out callback with the same event and releases the popup without restoring the editor. Browser focus guards and physical Fabric traversal remain separate.",
  ],
  [
    "untrapped typeable combobox closes on second tab sequence (click -> tab -> click -> tab)",
    "With modal=true and initialFocus=false, both cycles use the same editor and outside control and a fresh popup. Each accepted outside focus closes once with its event. The packed Android JVM resolves the same outside control in both cycles. Browser activeElement and physical Fabric traversal remain separate.",
  ],
]);

record(hover, comboboxAndHover, [
  [
    "focus does not return to reference when floating element is triggered by hover",
    "A mounted native shared-manager consumer begins at the accepted reference, requests the empty floating host, accepts it, and closes on mouse leave without requesting return focus. A public Popover control keeps focus on the reference from the start of hover. Physical pointer dispatch and focus on the empty host remain separate.",
  ],
]);

const gaps = new Map(
  [
    [
      jsdom +
        "prop: modal › false - keeps marker on top-level outside ancestor when reference has siblings",
      [
        "browser-only",
        "Requires the DOM data-base-ui-inert marker on exactly two top-level ancestor nodes and its removal on close. Nonmodal PortalHost does not apply those markers.",
      ],
    ],
    [
      jsdom + "prop: disabled › classifies a click with an empty pointerType: $name",
      [
        "browser-only",
        "React Native's Android and iOS pointer producers set detail to zero, and Pressability discards clicks carrying a pointerType property, including the empty string. Pressability responder release and Android ViewGroup activation carry no click count. The native contracts separately exercise typed pointer history with responder release, keyboard and accessibility activation, and a stock untyped click.",
      ],
    ],
  ].map(([title, value]) => [prefix + title, value]),
);

const dedicatedCases = {};
const behaviorResiduals = [];
for (const [title, { nativeFile, line, remaining, platformEvidence }] of cases) {
  (dedicatedCases[nativeFile] ??= []).push(line ? { title, line, platformEvidence } : title);
  if (remaining) {
    behaviorResiduals.push({
      file: path,
      title,
      remaining,
      ...(platformEvidence && { platformEvidence }),
    });
  }
}

function disposition(title) {
  const replay = cases.get(title);
  if (replay) {
    return {
      coverageScope: "native-internal",
      exactNativeTitles: true,
      nativeTitleVariants: replay.variants ?? [title],
    };
  }
  const gap = gaps.get(title);
  if (gap) {
    const [status, reason] = gap;
    return {
      status,
      ...(status === "unported-behavior" && { coverageScope: "native-internal" }),
      reason,
    };
  }
  return undefined;
}

const nativeContracts = {
  "combobox-trigger-popup-entry.native.test.tsx": {
    "keeps the field untouched while a pressed trigger's popup has yet to take focus": 1,
  },
  "combobox-popup-shown-focus-android.native.test.tsx": {
    "asks Android's scope to focus a popup editor once it is shown": 1,
    "treats Android's bare view click as keyboard opening and focuses the popup": 1,
    "blur and press focus recovery › keeps the popup open when a press inside it follows its blur": 1,
    "blur and press focus recovery › focuses the popup again after a press inside it took its focus": 1,
  },
  "combobox-dismiss-traversal-android.native.test.tsx": {
    "orders Android internal dismiss buttons before the popup-hosted input and after the popup": 1,
    "orders Android internal dismiss buttons around an outside input and popup": 1,
  },
  "ios-surface-presenter-modules.native.test.tsx": {
    "creates every presenter-bound iOS module through the TurboModule host": 1,
    "keeps RCTTextInputComponentView from becoming first responder on iOS blur": 1,
  },
  "popup-editor-escape-ios.native.test.tsx": {
    "routes from the original editor through popup veto and separate close attempts": 1,
    "arms an external Combobox editor and calls its own handler before dismissal": 1,
    "arms only the innermost open popup and rearms the parent after a separate close": 1,
    "keeps the stock tree on a binary without the escape view": 1,
    "binds list arrows only to the open editable single-line Combobox and honors caller cancellation": 1,
    "binds list arrows to a Combobox editor inside its popup and closes once per Escape": 1,
    "closes an external editor's popup on its Tab binding unless the caller cancels": 1,
    "closes a popup editor's popup on Tab and Shift+Tab": 1,
    "cycles Tab and Shift+Tab inside a Dialog with modal=%s": 2,
    "leaves Tab alone in a nonmodal Dialog and after the editor cancels it": 1,
  },
  ...(process.env.RNBASE_MODAL_INSIDE_EXCHANGE && {
    "floating-focus-modal-android.native.test.tsx": {
      "Android modal accessibility traverses the %s topology": 5,
      "Android modal verifies exact same-host portal entry registrations and ownership changes": 1,
      "Android modal preserves both public Combobox dismiss controls in both editor placements": 1,
    },
  }),
  [combobox]: {
    "keeps Android Space in an empty open Combobox from changing text without a highlight": 1,
    "native Combobox focus transitions › reports a single canceled focus-out and leaves the accepted outside control focused": 1,
    "native Combobox focus transitions › places a popup editor's popup after its trigger in the Tab order": 1,
  },
  [triggerClose]: {
    "native floating trigger close › returns %s after a paired pointer and responder release": 3,
    "native floating trigger close › lets an explicit Enter activation take precedence over a preceding mouse": 1,
    "native floating trigger close › keeps an independent responder press separate from a preceding pen close": 1,
    "native floating trigger close › clears a canceled mouse before an independent responder press": 1,
    "native floating trigger close › keeps the stock Android click untyped after an unrelated mouse pointerdown": 1,
    "native floating trigger close › delivers an Android accessibility action independently of a stale mouse pointer": 1,
    "native floating trigger close › keeps a native pointer click with pointerType %j out of Pressability activation": 4,
    "native floating trigger close › reports a pen trigger close through the public Popover finalFocus": 1,
  },
  [fallbacks]: {
    "native focus fallback controls › chooses the first eligible reference child after activation from a later child": 1,
    "native focus fallback controls › closes an opted-in nonmodal popup with the outside native focus event": 1,
    "native focus fallback controls › keeps the popup and outside focus when focus-out dismissal is canceled": 1,
    "native focus fallback controls › falls back to the preceding host when the next host is disabled": 1,
    "native focus fallback controls › keeps accepted outside focus after removing the focused child": 1,
  },
  [lifecycle]: {
    "native radio initial focus › keeps a preceding control ahead of the checked radio": 1,
    "native radio initial focus › keeps an eligible radio ahead of the checked selection in another group": 1,
  },
  [hover]: {
    "native mouse hover focus return › restores the initially focused reference after hover with an explicit return option": 1,
    "native mouse hover focus return › keeps pointer hover from stealing focus in a public Popover": 1,
    "native mouse hover focus return › uses the mouse pointer payload when native omits the event type": 1,
    "native mouse hover focus return › honors an explicit focus resolver after a mouse leave": 1,
  },
};

module.exports = {
  behaviorResiduals,
  dedicatedCases,
  disposition,
  nativeContracts,
  privateInitialFocusWindowEvidence,
  nonmodalFocusWindowEvidence,
};
