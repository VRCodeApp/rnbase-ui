const focusReplay = require("#floating-focus-selection");

const prefix = "utils/popups/";
const focusPath = prefix + "focus/FloatingFocusManager.test.tsx";
const dismissPath = prefix + "interactions/useDismiss.test.tsx";
const dismissWindowFile = "private-dismiss-window.native.test.tsx";
const referenceWindowFile = "private-reference-dismiss-window.native.test.tsx";
const referenceWindowCases = [
  [332, "dismisses with outside pointer press"],
  [403, "dismisses with reference press"],
  [409, "dismisses with native click"],
  [415, "outsidePress function guard"],
  [540, "outsidePress not ignored for nested floating elements"],
  [656, "does not dismiss with outside press"],
  [662, "does not dismiss with reference pointer down"],
  [668, "does not dismiss when clicking portaled children"],
  [704, "outsidePress function guard"],
];
const outsideBubbleCases = [
  [803, "when true"],
  [821, "when false"],
  [844, "mixed"],
];
const intentionalMouseCases = [
  [1361, "mouse click whose press started before open does not close"],
  [
    1376,
    "compatibility events whose pointerdown opened the floating element do not count as a new press",
  ],
  [1472, "press seen before a same-batch close and reopen does not leak into the new session"],
  [1519, "press survives a redundant open dispatch while already open"],
  [1557, "press survives listener re-attachment while open"],
  [1571, "pointerdown-only press while open allows the outside click to close"],
  [1581, "non-primary-button press does not count as an outside press"],
  [1596, "cancelled press does not count as an outside press"],
];
const referenceWindowScenes = new Map([
  ...intentionalMouseCases.map(([line, title]) => [
    "useDismiss › outsidePressEvent: intentional › " + title,
    line,
  ]),
  ...referenceWindowCases.map(([line, title]) => [
    "useDismiss › " + (line < 649 ? "default options" : "options set to false") + " › " + title,
    line,
  ]),
  ...outsideBubbleCases.map(([line, title]) => [
    "useDismiss › prop: bubbles › prop: bubbles.outsidePress › " + title,
    line,
  ]),
]);
function mapDismissWindowCase([title, remaining]) {
  if (remaining) return title;
  const escape = dismissWindowScenes.get(title) ?? escapeBubbleScenes.get(title);
  if (escape) return { line: escape, title, platformEvidence: dismissWindowEvidence(escape) };
  const reference = referenceWindowScenes.get(title);
  return reference
    ? { line: reference, title, platformEvidence: referenceWindowEvidence(reference) }
    : title;
}

function dismissWindowEvidence(line) {
  return {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: dismissWindowFile,
    receipt: "android-focus-scope/private-dismiss-window.md",
    scene: String(line),
    ...([91, 98, 112].includes(line) && { scenes: [String(line), "inline-" + line] }),
  };
}

function referenceWindowEvidence(line) {
  return {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: referenceWindowFile,
    receipt: "android-focus-scope/private-reference-dismiss.md",
    scene: String(line),
  };
}
const dismissWindowCases = [
  [91, "dismisses with escape key"],
  [98, "calls preventDefault on escape key dismiss"],
  [112, "does not call preventDefault on escape key if close is canceled"],
];
const escapeBubbleCases = [
  [938, "when true"],
  [956, "when false"],
  [979, "mixed"],
];
const escapeBubbleSuite = "useDismiss › prop: bubbles › prop: bubbles.escapeKey";
const escapeBubbleScenes = new Map(
  escapeBubbleCases.map(([line, title]) => [escapeBubbleSuite + " › " + title, line]),
);
const windowOrderSuite = escapeBubbleSuite + " › when Escape reaches the document";
const windowOrderCases = [
  [1046, "closes only the most recently opened layer"],
  [1065, "closes the layers below when the layers above bubble"],
  [1080, "handles the Escape again once the layer above closed"],
];
const dismissWindowScenes = new Map([
  ...windowOrderCases.map(([line, title]) => [windowOrderSuite + " › " + title, line]),
  ...dismissWindowCases.map(([line, title]) => ["useDismiss › default options › " + title, line]),
  ["useDismiss › options set to false › does not dismiss with escape key", 649],
]);
const imeWindowScenes = new Map([
  [
    "useDismiss › default options › does not dismiss with escape key if IME is active",
    "between-phases",
  ],
  [
    "useDismiss › default options › does not dismiss with escape key while a composition spans a reopen",
    "after-up",
  ],
  [
    "useDismiss › default options › dismisses with escape key after closing during IME composition",
    "detached-editor",
  ],
]);
const focusFile = "utility-floating-focus-manager.native.test.tsx";
const dismissFile = "utility-use-dismiss.native.test.tsx";
const hostFile = "utility-popup-native-host.native.test.tsx";
const layerFile = "utility-popup-layer-ownership.native.test.tsx";
const interactionsFile = "utility-dismiss-interactions.native.test.tsx";
const strictOwnerTitle =
  "useDismiss › default options › clears the inside marker when the interaction owner unmounts (strict: %s)";
const standaloneMouseFile = "utility-dismiss-mouse-fabric.native.test.tsx";
const openingOrderTitle =
  "press ownership across independent non-modal layers › $name layer › $name respects opening order";
const openingOrderVariants = ["later-opened", "earlier-opened"].flatMap((owner) =>
  [
    "intentional mouse click",
    "sloppy pointerdown",
    "sloppy mousedown",
    "sloppy touchend",
    "sloppy touchmove",
  ].map(
    (mode) =>
      "press ownership across independent non-modal layers › " +
      owner +
      " layer › " +
      mode +
      " respects opening order",
  ),
);
const staleContactTitle =
  "useDismiss › default options › does not dismiss a reopened popup when an old touch moves %s pixels and ends";

const focusCases = new Map(
  [
    [
      "initialFocus",
      "ref",
      "In both API 35 key profiles the stock window keeps the reference focused before frame one, then focuses the supplied second Button ref with one request. Browser activeElement and installed React Native delivery remain separate.",
      "226",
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
      "In both API 35 key profiles the same mounted child keeps stock window focus with zero requests while the same callback binds to the other mounted Button. A native mouse Close unmounts the private manager and popup and restores focus to the new reference exactly once. Browser pointer and focus sequencing and installed React Native delivery remain separate.",
      "705",
    ],
    [
      "disabled",
      "resets close modality between keep-mounted open sessions",
      "The kept-mounted native manager returns focus with keyboard, touch after a programmatic close, and keyboard after a new Escape in successive sessions. DOM pointerdown and click detail classification, HTMLElement.focus options, and physical focus remain separate.",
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
  ].map(([suite, title, remaining, scene]) => [
    "FloatingFocusManager › JSDOM-only coverage › prop: " + suite + " › " + title,
    {
      remaining,
      ...(scene && { platformEvidence: focusReplay.privateInitialFocusWindowEvidence(scene) }),
    },
  ]),
);

focusCases.set(
  "FloatingFocusManager › JSDOM-only coverage: combobox, focus return, hover and tabIndex scenarios › returns focus to last connected element",
  {
    remaining:
      "The public Popover gives its focused action to a Drawer while closing. Native Escape restores the original Popover trigger after the disconnected action has unmounted. Physical focus remains unverified.",
  },
);

for (const [line, name] of [
  [1461, "true -> false"],
  [1500, "when false"],
]) {
  const title = "FloatingFocusManager › JSDOM-only coverage › prop: disabled › " + name;
  focusCases.set(title, {
    title,
    line,
    platformEvidence: {
      ...focusReplay.privateInitialFocusWindowEvidence(String(line)),
      receipt: "android-focus-scope/floating-focus-disabled.md",
    },
  });
}

const bubblePrefix = "prop: bubbles › prop: bubbles.";
const backPrefix = bubblePrefix + "escapeKey › when Escape reaches the document › ";
const dismissCases = new Map(
  [
    [
      "default options › dismisses with escape key",
      "The unhandled Android keydown leaves the inline tooltip and its editor mounted. The matched release closes it once in both key profiles. The original browser closes on document.body keydown.",
    ],
    [
      "default options › calls preventDefault on escape key dismiss",
      "In the inline and portaled cases the Activity receives both phases. The inline Escape marks the Fabric event default-prevented on release. The browser asserts synchronous cancellation of the original document keydown.",
    ],
    [
      "default options › does not call preventDefault on escape key if close is canceled",
      "A veto keeps the inline tooltip mounted and the delivered Fabric event uncanceled. Both native phases reach the Activity. The original browser inspects the canceled-close decision on its document keydown.",
    ],
    [
      "default options › does not dismiss with escape key if IME is active",
      "A mounted stock editor marks あ through its Android InputConnection. Escape remains with the editor across the mark ending between down and up. A fresh Escape closes once on release. Installed IME keyboard delivery and DOM composition events remain separate.",
    ],
    [
      "default options › does not dismiss with escape key while a composition spans a reopen",
      "The same focused native reference editor retains its mark across close and reopen. Escape while marked leaves the popup open, and a separate unmarked Escape dismisses it. Installed IME delivery and document-level composition tracking remain separate.",
    ],
    [
      "default options › dismisses with escape key after closing during IME composition",
      "The close detaches the marked popup editor. Stock finishComposingText on its connection clears the mark. A new mounted editor on reopen accepts fresh Escape and dismisses once. The original document compositionend and installed IME delivery remain separate.",
    ],
    ["default options › dismisses with outside pointer press"],
    ["default options › dismisses with reference press"],
    ["default options › dismisses with native click"],
    ["default options › outsidePress function guard"],
    ["options set to false › does not dismiss with escape key"],
    ["options set to false › does not dismiss with outside press"],
    ["options set to false › does not dismiss with reference pointer down"],
    ["options set to false › outsidePress function guard"],
    ["options set to false › does not dismiss when clicking portaled children"],
    ["prop: capture › normalizeProp › undefined"],
    ["prop: capture › normalizeProp › {}"],
    ["prop: capture › normalizeProp › when true"],
    ["prop: capture › normalizeProp › when false"],
    ["prop: capture › normalizeProp › { escapeKey: true }"],
    ["prop: capture › normalizeProp › { outsidePress: false }"],
    ["prop: bubbles › normalizeProp › undefined"],
    ["prop: bubbles › normalizeProp › when false"],
    ["prop: bubbles › normalizeProp › {}"],
    ["prop: bubbles › normalizeProp › { escapeKey: false }"],
    ["prop: bubbles › normalizeProp › { outsidePress: false }"],
    [bubblePrefix + "outsidePress › when true"],
    [bubblePrefix + "outsidePress › when false"],
    [bubblePrefix + "outsidePress › mixed"],
    [bubblePrefix + "escapeKey › when true"],
    [bubblePrefix + "escapeKey › when false"],
    [bubblePrefix + "escapeKey › mixed"],
    [
      backPrefix + "closes only the most recently opened layer",
      "The Android mouse opens the inner popup. With focus empty, successive completed Escape presses close the inner and then the same outer popup. Android leaves both visible on initial keydown. The original browser checks immediately after document.body keydown.",
    ],
    [
      backPrefix + "closes the layers below when the layers above bubble",
      "An unhandled Android Escape release closes both independent layers in one host when the newer layer bubbles. The original browser checks after document.body keydown. The Android mouse opening leaves focus empty.",
    ],
    [
      backPrefix + "handles the Escape again once the layer above closed",
      "A second Android mouse click reopens the inner sibling. Unhandled Escape closes that sibling in both sessions and then closes the older popup. The browser checks after document.body keydown and explicitly blurs the active element.",
    ],
  ].map(([title, remaining]) => ["useDismiss › " + title, remaining]),
);

const focusHostCases = new Map(
  [
    [
      "fallback to floating element when it has no tabbable content",
      "The packed Dialog requests native accessibility focus for its popup when it contains only text. System Tab and Shift+Tab after the focus request remain device behavior.",
    ],
    [
      "true - applies aria-hidden to outside nodes",
      "The packed renderer hides the reference and both outside controls through PortalHost accessibility, then restores them after Escape. Stock API 35 traversal excludes the reference, both outside actions and the live-region View in the hidden underlay and restores their original nodes on close. The browser uses per-element attributes and keeps its outside live region exposed.",
      "portal",
    ],
    [
      "false - does not apply inert to outside nodes",
      "The public nonmodal Dialog keeps both inside and outside controls reachable in stock API 35 traversal. The packed renderer also verifies that an outside press reaches its handler and dismisses the popup. Browser inert markers remain separate.",
      "nonmodal",
    ],
  ].map(([title, remaining, scene]) => [
    "FloatingFocusManager › JSDOM-only coverage › prop: modal › " + title,
    {
      remaining,
      ...(scene && {
        platformEvidence: {
          platform: "android-jvm-api-35",
          status: "passed",
          nativeFile: "floating-focus-modal-android.native.test.tsx",
          receipt: "android-focus-scope/modal-inside-traversal.json",
          scene,
        },
      }),
    },
  ]),
);

const dismissHostCases = new Map(
  [
    [
      "prop: bubbles › prop: bubbles.escapeKey › without PopupTree",
      "Focusing the public Tooltip trigger opens a child layer. The delivered Escape closes only that child without an explicit PopupTree. Browser focus dispatch and physical keyboard delivery remain separate.",
    ],
    [
      "outsidePressEvent: intentional › dragging outside the floating element does not close",
      "A touch beginning inside the public Popover and moving outside leaves it open. Native PortalHost handles the touch sequence. The browser's intentional mouse mode and mouse-up dispatch remain separate.",
    ],
    [
      "outsidePressEvent: intentional › dragging inside the floating element does not close",
      "A touch starting outside and moving into the Popover does not dismiss it. Browser mouse-up and the follow-on click on the common ancestor remain separate.",
    ],
    [
      "outsidePressEvent: intentional › dragging outside the floating element then clicking outside closes",
      "The native inside-origin drag preserves the Popover and a separate outside tap dismisses it once. Browser compatibility clicks and intentional mouse press bookkeeping remain separate.",
    ],
    [
      "outsidePressEvent: intentional › cancelled press does not count as an outside press",
      "An Android finger down followed by ACTION_CANCEL leaves the same popup open. A fresh primary mouse click dismisses it in both pointer profiles. The renderer also checks a trailing release. A standalone browser compatibility click after pointer cancellation remains separate.",
    ],
  ].map(([title, remaining]) => ["useDismiss › " + title, remaining]),
);

const captureFile = "dismiss-capture-fabric.native.test.tsx";
const captureCases = new Map([
  [
    "useDismiss › default options › outsidePress ignored for third party elements",
    "A mounted modal keeps its host when a later control in a sibling PortalHost or the modal underlay receives a native mouse click. The owning backdrop dismisses it once. Browser body insertion, browser inert markers and OS hit testing remain open.",
  ],
  [
    "useDismiss › prop: capture › prop: capture.outsidePress › when true",
    "In nested nonmodal Dialogs, clicking the parent closes the child. A background wrapper stops pointer-down propagation, and the completed click closes the parent with the original down payload. Browser document listener timing and physical mouse delivery remain open.",
  ],
  [
    "useDismiss › prop: capture › prop: capture.escapeKey › when false",
    "A stopped background Escape leaves both nonmodal Dialogs open. Delivered Escape closes each visible Dialog in turn. Browser document listeners, OS focus and physical key delivery remain open.",
  ],
]);

const dismissLayerCases = new Map([
  [
    staleContactTitle,
    "Both pinned distances exercise a controlled child Dialog closing and reopening while an outside native contact remains active. Fresh contacts dismiss each owner in order. Device touch delivery remains separate.",
  ],
  [
    "useDismiss › outsidePressEvent: intentional › press seen before a same-batch close and reopen does not leak into the new session",
  ],
  [
    "useDismiss › outsidePressEvent: intentional › press survives a redundant open dispatch while already open",
  ],
]);

const dismissInteractionCases = new Map([
  [
    "useDismiss › outsidePressEvent: intentional › dragging outside the floating element then clicking outside closes with mouse clicks",
    "The actual PortalHost rejects the native click after an inside-origin pointer drag and accepts a new outside mouse click. Browser compatibility mousedown, mouseup and OS target retargeting remain separate.",
  ],
  [
    "useDismiss › outsidePressEvent: intentional › inside click then programmatic outside click closes",
    "A complete mouse press on a mounted TextInput leaves its popup open, then the payload produced by Android View.performClick() on a stock outside View closes it once. The Android JVM and JS renderer exercise their respective parts independently. Browser document.body dispatch and the combined OS sequence remain open.",
  ],
  [
    "useDismiss › outsidePressEvent: intentional › keyboard-generated outside click without a prior press closes",
    "The native host accepts the empty click payload used by Android ViewGroup activation and records one outside close without a preceding contact. Hardware keyboard delivery remains unobserved for this row.",
  ],
  [
    "useDismiss › outsidePressEvent: intentional › press-less outside click reporting a pointer type closes",
    "Two retained Android TalkBack trials activated a focused sibling from blank space without a preceding app touch or pointer event. The identity matched across native capture, target, bubble and one outside-press close. The renderer replays the recorded untyped payload. The original browser MouseEvent on document.body with pointerType mouse and detail zero remains separate.",
  ],
  [
    "useDismiss › outsidePressEvent: intentional › pointerdown-only press while open allows the outside click to close",
  ],
  [
    "useDismiss › outsidePressEvent: intentional › non-primary-button press does not count as an outside press",
    "Android delivers a real secondary mouse contact over the outside ancestor. The popup remains through release, and a new primary press closes it once. The renderer also checks a pointer-backed click without matching down. The browser context menu and compatibility click remain separate.",
  ],
  [
    "useDismiss › outsidePressEvent: intentional › press start prevented inside suppresses only immediate outside click",
    "The delivered cancelled inside pointer-down cannot authorize its trailing outside click. A fresh primary pointer sequence closes once. The browser programmatic click and timer-based suppression remain separate.",
  ],
  [
    strictOwnerTitle,
    "In both original StrictMode settings, an inside press on the old portaled layer does not suppress a fresh outside touch after the interaction owner unmounts and remounts. The browser's document inside marker remains separate.",
  ],
  ["useDismiss › default options › outsidePress not ignored for nested floating elements"],
  [
    "useDismiss › outsidePressEvent: intentional › an outside click stopped before its target does not close on a later click inside",
    "The renderer stops a delivered outside touch end before it reaches PortalHost, then verifies the next touch inside keeps the popup open. The browser's document capture order remains separate.",
  ],
  [
    "useDismiss › outsidePressEvent: intentional › mouse click whose press started before open does not close",
  ],
  [
    "useDismiss › outsidePressEvent: intentional › compatibility events whose pointerdown opened the floating element do not count as a new press",
    "An actual Android mouse down on a separate Button opens the inline popup. Releasing over the outside ancestor keeps the same popup. A fresh press closes it. Android supplies a responder release or a pointer-backed click. The browser also dispatches a compatibility mousedown on the opener.",
  ],
  [
    "useDismiss › outsidePressEvent: intentional › press seen in a previous open session does not leak into a reopen",
    "A complete outside contact dismisses the public Dialog. A trailing release after the Dialog reopens has no ownership, while a new contact dismisses normally. Browser click bookkeeping remains separate.",
  ],
  [
    "useDismiss › outsidePressEvent: intentional › press survives listener re-attachment while open",
    "A mounted Android mouse press survives changing escapeKey while the popup is open, then closes the same popup on release in both dispatch modes. The native hook uses stable callbacks. Document listener re-attachment is specific to the browser.",
  ],
  [
    "useDismiss › outsidePressEvent: intentional › inside click after drag does not cause immediate close on first outside click",
    "A native inside-origin drag and a subsequent inside tap leave the popup open. A release without a new start also leaves it open, and a complete new outside contact dismisses. Browser click suppression remains separate.",
  ],
  [
    "useDismiss › outsidePressEvent: intentional › drag ending on outsidePress-ignored target does not consume next outside click",
    "The inside drag leaves the popup open. A complete tap at the ignored native target invokes the guard, and the next complete press at the allowed target dismisses once. The browser uses an HTMLElement guard and a mouse click.",
  ],
  [
    "useDismiss › outsidePressEvent: intentional › press start prevented inside does not require double outside click",
    "The scrubber prevents the delivered native touch start. Its release outside leaves the popup open, and one fresh outside touch closes it. The browser's pointer-down and mouse compatibility sequence remains separate.",
  ],
  [
    "useDismiss › outsidePressEvent: intentional › pointercancel after prevented press start suppresses immediate outside click",
    "A prevented native start followed by cancellation and a trailing release does not close the popup. The next complete outside touch does. Native PortalHost needs a fresh contact, so the browser's later press-less click remains separate.",
  ],
  [
    "useDismiss › nested floating elements with different portal containers",
    "The two public Dialogs use distinct native PortalHosts and both remain open after opening the child. An outside touch at the child's host closes only the child. Browser container resolution remains separate.",
  ],
  [
    openingOrderTitle,
    "All ten parameter cases run. Both opening orders receive an independently dispatched primary mousedown through an imperative Fabric surface. Pointer, click and touch paths run on the native portal. Stock Android hardware compatibility-event generation and browser event ordering remain separate.",
  ],
]);

const dedicatedCases = {
  [focusPath]: {
    [focusFile]: [...focusCases].map(([title, evidence]) =>
      evidence.remaining ? title : evidence,
    ),
    [hostFile]: [...focusHostCases.keys()],
    ...focusReplay.dedicatedCases,
  },
  [dismissPath]: {
    [dismissFile]: [...dismissCases].map(mapDismissWindowCase),
    [hostFile]: [...dismissHostCases.keys()],
    [captureFile]: [...captureCases.keys()],
    [layerFile]: [...dismissLayerCases.keys()],
    [interactionsFile]: [...dismissInteractionCases].map(mapDismissWindowCase),
  },
};

const behaviorResiduals = [
  ...focusReplay.behaviorResiduals,
  ...[...focusCases]
    .filter(([, evidence]) => evidence.remaining)
    .map(([title, evidence]) => ({
      file: "src/" + focusPath,
      title,
      ...evidence,
    })),
  ...[...focusHostCases].map(([title, evidence]) => ({
    file: "src/" + focusPath,
    title,
    ...evidence,
  })),
  ...[
    ...dismissCases,
    ...dismissHostCases,
    ...captureCases,
    ...dismissLayerCases,
    ...dismissInteractionCases,
  ].flatMap(([title, remaining]) =>
    remaining
      ? [
          {
            file: "src/" + dismissPath,
            title,
            remaining,
            ...(dismissWindowScenes.has(title) && {
              line: dismissWindowScenes.get(title),
              platformEvidence: dismissWindowEvidence(dismissWindowScenes.get(title)),
            }),
            ...(imeWindowScenes.has(title) && {
              platformEvidence: {
                platform: "android-jvm-api-35",
                status: "passed",
                nativeFile: "popup-ime-reopen-window.native.test.tsx",
                receipt: "android-focus-scope/popup-ime-reopen-observations.json",
                scene: imeWindowScenes.get(title),
              },
            }),
            ...(referenceWindowScenes.has(title) && {
              line: referenceWindowScenes.get(title),
              platformEvidence: referenceWindowEvidence(referenceWindowScenes.get(title)),
            }),
          },
        ]
      : [],
  ),
];

const nativeContracts = {
  ...focusReplay.nativeContracts,
  ...(process.env.RNBASE_PRIVATE_REFERENCE_DISMISS_EXCHANGE && {
    [referenceWindowFile]: Object.fromEntries(
      [
        ...referenceWindowCases,
        ...outsideBubbleCases,
        ...intentionalMouseCases,
        ["finger-drag", "dismisses a drag-enabled popup on a moving finger"],
        ["secondary-drag", "keeps a secondary mouse drag from dismissing a drag-enabled popup"],
        ["outside-other-tree", "keeps dismissal inside an independent nested popup tree"],
        ["outside-finger", "defers a nested finger press until release"],
        ["outside-intentional", "waits for intentional mouse activation"],
        ["outside-veto", "offers one outside request when the child vetoes dismissal"],
        ["unmanaged-parent", "preserves nested inline popups without a focus manager"],
        ["hosted-parent", "presses an inline child inside a portaled parent"],
        ["outside-host", "ignores mouse contact in a sibling PortalHost"],
        ["owned-portal", "keeps an explicitly owned portaled child inside its floating layer"],
        ["nested-portal", "preserves the inline owner through a second storeless portal"],
        ["sibling-portal", "dismisses on a press in an unrelated storeless portal"],
        ["accessibility", "activates the stock reference through its accessibility action"],
        ["late-reference", "accepts a click when reference dismissal was enabled after mouse down"],
        ["secondary", "leaves a secondary mouse press alone"],
        ["prevented-down", "does not bypass a prevented pointer down with its mouse click"],
        ["prevented-click", "honors an independently prevented stock View click"],
        ["veto", "requests a single close when the caller vetoes a mouse contact"],
        ["touch", "activates the reference on a completed finger press"],
        ["canceled", "keeps an aborted press from poisoning an independent click"],
        ["raw-403", "distinguishes stock View pointer delivery from Pressable activation"],
        ["button-secondary", "rejects secondary release on the public Button host"],
        [
          "button-prevented-down",
          "preserves a prevented pointer down through Button responder release",
        ],
        ["button-veto", "offers one veto on the public Button host"],
        [
          "button-prevented-start",
          "honors a prevented primary press in either Android delivery mode",
        ],
        ["button-disabled", "keeps a disabled reference from dismissing on mouse down"],
        ["button-canceled", "clears aborted Button responder ownership"],
      ].map(([scene, title]) => [
        "useDismiss reference and portal in an Android Window › " + scene + " › " + title,
        1,
      ]),
    ),
  }),
  ...(process.env.RNBASE_PRIVATE_DISMISS_EXCHANGE && {
    [dismissWindowFile]: {
      ...Object.fromEntries(
        [
          ...windowOrderCases,
          ["window-siblings", "bubbles to an earlier independent sibling in the same host"],
          ["window-foreign", "leaves an independent layer in another host open"],
        ].map(([scene, title]) => [windowOrderSuite + " › " + scene + " › " + title, 1]),
      ),
      "useDismiss › options set to false › 649 › does not dismiss with escape key": 1,
      ...Object.fromEntries(
        [
          ...escapeBubbleCases,
          ["tree-veto", "keeps both inline layers open when the child vetoes Escape"],
        ].map(([scene, title]) => [escapeBubbleSuite + " › " + scene + " › " + title, 1]),
      ),
      ...Object.fromEntries(
        [
          ...dismissWindowCases,
          ["inline-91", "dismisses an inline tooltip after an unhandled Escape"],
          ["inline-98", "prevents the delivered inline Escape on accepted dismissal"],
          ["inline-112", "keeps the delivered inline Escape available when dismissal is vetoed"],
          ["sibling", "leaves focused sibling keys with their original owner"],
          ["ime", "leaves a composing sibling editor and its Escape alone"],
          ["canceled", "leaves canceled and stale releases alone and accepts a new press"],
          ["layer", "gives each press to one hosted layer and preserves a canceled close"],
          ["separate-host", "hands the next press back to an older layer in a separate PortalHost"],
          ["disabled", "leaves native Escape alone until the mounted layer enables it"],
          ["inside", "dismisses through a focused private popup's own keyboard scope"],
        ].map(([scene, title]) => ["useDismiss › default options › " + scene + " › " + title, 1]),
      ),
    },
  }),
  [standaloneMouseFile]: {
    "standalone Fabric mouse events › honors cancellation, secondary buttons and the intentional phase": 1,
    "standalone Fabric mouse events › keeps a separate PortalHost outside the mouse dismissal scope": 1,
    "standalone Fabric mouse events › ignores the paired mouse event through release or cancellation": 1,
  },
  [interactionsFile]: {
    "public native outside pointer dismissal › honors the Dialog outside phase and consumes a vetoed gesture": 1,
    "public native outside pointer dismissal › honors the Popover outside phase and consumes a vetoed gesture": 1,
    "useDismiss › outsidePressEvent: intentional › rejects cancelled mouse input and pairs touch and pointer events without duplicate closes": 1,
    "useDismiss › outsidePressEvent: intentional › requires mouse contact history for a pointer-backed click with detail zero": 1,
    "useDismiss › outsidePressEvent: intentional › keeps a pointer press inside the current layer and dismisses its child without closing the parent": 1,
    "native touch start cancellation › does not dismiss when an outside start is prevented and still accepts a fresh contact": 1,
    "native Tooltip reference dismissal › honors the trigger pointer-down veto before accepting a primary mouse press": 1,
  },
  [captureFile]: {
    "preserves nested Dialogs for a delivered process-key Escape then dismisses the child on ordinary Escape": 1,
    "keeps the layer open for canceled, secondary and retargeted stopped presses": 1,
  },
  [layerFile]: {
    "native overlay touch ownership › preserves an in-flight contact when a controlled Dialog vetoes a close": 1,
    "native overlay touch ownership › discards an earlier %s point contact after reopening an inline NavigationMenu": 2,
    "native overlay touch ownership › rejects touches from an unrelated PortalHost and still accepts touches at the owning host": 1,
  },
  [focusFile]: {
    "native floating focus routes › resolves initial focus with the current open interaction": 1,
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
    const replay = focusReplay.disposition(title);
    if (replay) return replay;
    if (focusCases.has(title) || focusHostCases.has(title)) {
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
    if (/default behavior focuses the (first tabbable|checked radio)/.test(title)) {
      return unported(
        "The native focus manager targets an explicit ref or the floating host. It does not enumerate DOM tabbables or select a checked radio from a named DOM group.",
      );
    }
    if (/same frame as the Tab|prop: modal › when (true|false)/.test(title)) {
      return unported(
        "The pinned declaration exercises real forward and reverse Tab, wrapping, or closing on focus leaving the popup. Native accessibility exposure is covered separately, and platform focus traversal remains unverified.",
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
    if (title === openingOrderTitle) {
      return {
        coverageScope: "native-internal",
        exactNativeTitles: true,
        nativeTitleVariants: openingOrderVariants,
        nativeFilesByTitle: Object.fromEntries(
          openingOrderVariants
            .filter((title) => title.includes("sloppy mousedown"))
            .map((title) => [title, standaloneMouseFile]),
        ),
        nativeParameterRows: openingOrderVariants.length,
      };
    }
    if (
      dismissCases.has(title) ||
      dismissHostCases.has(title) ||
      captureCases.has(title) ||
      dismissLayerCases.has(title) ||
      dismissInteractionCases.has(title)
    ) {
      const variants =
        title === staleContactTitle
          ? [6, 12].map((distance) => title.replace("%s", String(distance)))
          : title === strictOwnerTitle
            ? [false, true].map((strict) => title.replace("%s", String(strict)))
            : [title];
      return {
        coverageScope: "native-internal",
        exactNativeTitles: true,
        nativeTitleVariants: variants,
      };
    }
    if (/as passive|prop: capture|shadow root/.test(title)) {
      return browserOnly(
        "Asserts browser listener capture, a DOM marker, or shadow-root routing absent from the selected native useDismiss module.",
      );
    }
    if (
      title.endsWith(
        "does not dismiss with the escape key that ends a composition spanning a reopen",
      )
    ) {
      return browserOnly(
        "Safari orders document compositionend before the Escape keydown and uses the browser timeout guard. A mounted Android editor whose mark finishes before the first observed down receives an ordinary Escape with no way to associate it with that composition. See android-focus-scope/popup-ime-reopen.md.",
      );
    }
    return unported(
      "The native overlay or PortalHost owns this interaction. The original event sequence or the equivalent device delivery is unverified.",
    );
  }
  return undefined;
}

module.exports = { behaviorResiduals, dedicatedCases, disposition, nativeContracts };
