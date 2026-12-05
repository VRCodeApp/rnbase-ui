const sharedCases = [];
const sharedGaps = [];

function addCases(registration, suite, titles, parameterRows) {
  const {
    file,
    fixtureTitle,
    nativeParameterNames,
    nativeParameter = "name",
    resolveFixtureTitle,
    ...mapping
  } = registration;
  for (const title of titles) {
    const helperTitle = [suite, title].filter(Boolean).join(" › ");
    const registeredTitle = resolveFixtureTitle ? resolveFixtureTitle(helperTitle) : helperTitle;
    const nativeTitle = `${file} › ${fixtureTitle} › ${registeredTitle}`;
    sharedCases.push({
      ...mapping,
      file,
      fixtureTitle,
      helperTitle,
      registeredTitle,
      nativeTitle,
      ...(nativeParameterNames && {
        nativeTitleVariants: nativeParameterNames.map((name) =>
          nativeTitle.replace(`$${nativeParameter}`, name),
        ),
      }),
      ...(parameterRows === undefined ? {} : { parameterRows }),
    });
  }
}

function addGaps({ file, helper, fixtureTitle }, suite, titles, reason, status = "browser-only") {
  for (const title of titles) {
    sharedGaps.push({
      file,
      helper,
      fixtureTitle,
      helperTitle: `${suite} › ${title}`,
      status,
      reason,
    });
  }
}

function addConditionalCase(registration, suite, title, enabled, skipReason) {
  if (enabled) {
    addCases(registration, suite, [title]);
  } else {
    addGaps(registration, suite, [title], skipReason, "upstream-inapplicable");
  }
}

const rootInvocations = {
  AlertDialog: "src/alert-dialog/root/AlertDialogRoot.test.tsx",
  Combobox: "src/combobox/root/ComboboxRoot.test.tsx",
  Dialog: "src/dialog/root/DialogRoot.test.tsx",
  Menu: "src/menu/root/MenuRoot.test.tsx",
  Popover: "src/popover/root/PopoverRoot.test.tsx",
  PreviewCard: "src/preview-card/root/PreviewCardRoot.test.tsx",
  Select: "src/select/root/SelectRoot.test.tsx",
  Tooltip: "src/tooltip/root/TooltipRoot.test.tsx",
};

const popupRoles = {
  AlertDialog: "alertdialog",
  Combobox: "listbox",
  Dialog: "dialog",
  Menu: "menu",
  Popover: "dialog",
  Select: "listbox",
};

const newPopupEntryParts = new Set(["PreviewCard", "Select", "Tooltip"]);
const popupCompletionFile = "shared-popup-completion.native.test.tsx";
const popupHoverDelayFile = "shared-popup-hover-delay.native.test.tsx";
const popupCompletionControls = {};
const nativeContracts = {
  "shared-focus-default.native.test.tsx": {
    "public popup editor discovery › skips a noneditable stock editor and an editor inside a hidden subtree": 1,
    "public popup editor discovery › keeps focus that moved to another editor while the opening frame was pending": 1,
  },
  "shared-positioner.native.test.tsx": {
    "updates the available popup dimensions when its clipping boundary changes": 1,
  },
  "filterable-exit-keys.native.test.tsx": {
    "opens a prefiltered Select on the last matching option with ArrowUp": 1,
  },
  "popup-list-tab.native.test.tsx": {
    "honors Select item, popup and root cancellation before moving Tab focus": 1,
  },
  [popupCompletionFile]: popupCompletionControls,
  [popupHoverDelayFile]: Object.fromEntries(
    ["PreviewCard", "Tooltip"].flatMap((part) =>
      [
        "a return to the same trigger interrupts a retained hover exit",
        "a new trigger owns the popup after the first trigger's delay expires",
      ].map((title) => [`${part} stock Android hover controls › ${title}`, 1]),
    ),
  ),
  "shared-list-pointer-fabric.native.test.tsx": {
    "preserves a Menu highlight when Fabric delivers another item's child as the leave destination": 1,
  },
  "shared-list.native.test.tsx": {
    "keeps focus on a custom editor after a previously focused Menu item loses hover": 1,
  },
  "filterable-editor.native.test.tsx": {
    "binds hardware keys only to the editable open Select filter and preserves the public ref": 1,
  },
  "shared-focus.native.test.tsx": {
    "native popup close press › preserves the activation event for a pen release after an unrelated cancel": 1,
    "native popup close press › preserves the activation event for a responder press after mouse cancellation": 1,
    "native popup close press › preserves the activation event for a stock click after an unpaired mouse down": 1,
  },
};

function rootTitle(part) {
  return `<${part}.Root />${part === "Select" ? " › conformance" : ""}`;
}

const detachedInvocations = {
  AlertDialog: rootInvocations.AlertDialog,
  Dialog: "src/dialog/root/DialogRoot.detached-triggers.test.tsx",
  Menu: "src/menu/root/MenuRoot.detached-triggers.test.tsx",
  Popover: "src/popover/root/PopoverRoot.detached-triggers.test.tsx",
  PreviewCard: "src/preview-card/root/PreviewCardRoot.detached-triggers.test.tsx",
  Tooltip: "src/tooltip/root/TooltipRoot.detached-triggers.test.tsx",
};

for (const [part, file] of Object.entries(detachedInvocations)) {
  const registration = {
    file,
    helper: "detachedTriggersConformanceTests",
    fixtureTitle: part === "Menu" ? "<MenuRoot />" : rootTitle(part),
    nativeFile: "shared-detached.native.test.tsx",
  };
  const multiple = "detached triggers conformance › $mode triggers › multiple triggers";
  addCases(registration, multiple, [
    "sets the payload of the active trigger and renders content based on it",
    "reports the trigger the popup was opened from for an Escape close",
    "reports no trigger for a close once the trigger the popup was opened from has unmounted",
    "reuses the popup DOM nodes when switching triggers",
    "marks the trigger matching a controlled `triggerId` as active",
    "opens initially with the payload of a non-first `defaultTriggerId`",
    "keeps the trigger a controlled `triggerId` moved the popup to while it closes",
  ]);
  const externalFocusRemaining = ["AlertDialog", "Dialog", "Popover"].includes(part)
    ? {
        remaining:
          "The original openTrigger2.toHaveFocus() checks DOM input focus. Stock React Native 0.88.1 Pressable touch does not acquire input focus in the plain or popup device probe. The native test observes the original opener activation and absence of input focus.",
      }
    : {};
  addCases({ ...registration, ...externalFocusRemaining }, multiple, [
    "allows controlling the open state and active trigger programmatically",
  ]);
  addCases(
    registration,
    multiple,
    ["opens with any trigger on $interaction and marks only that trigger as active"],
    part === "PreviewCard" || part === "Tooltip" ? 4 : 2,
  );
  const detached = "detached triggers conformance › detached triggers";
  addCases(registration, `${detached} › imperative actions on the handle`, [
    "opens by trigger id with its payload and closes",
    part === "Dialog" || part === "AlertDialog"
      ? "opens unassociated with a warning when opened with an unregistered trigger id"
      : "throws when opened with an unregistered trigger id",
  ]);
  addCases(registration, `${detached} › root ownership`, [
    "ignores imperative calls while no root is attached and follows the root across remounts",
    "registers a detached trigger declared after the root",
    "resolves a trigger still registered to the previous root during a transient overlap",
  ]);
  addCases(registration, `${detached} › reparenting`, ["keeps a detached trigger working $name"]);
  addConditionalCase(
    registration,
    `${detached} › root ownership`,
    "drops a hover open pending when the root mounts and opens on the next hover",
    part === "PreviewCard" || part === "Tooltip",
    `The ${part} fixture enables only click in openInteractions. The upstream helper skips pending hover opens for this fixture.`,
  );
  if (part !== "AlertDialog" && part !== "Dialog") {
    addCases(
      {
        ...registration,
        remaining:
          "Both triggers deliver their payload without closing the popup, and the native popup host has no scale transform after the switch. CSS transition precedence and painted frames remain open.",
      },
      multiple,
      ["does not leave an inline scale style on the popup after switching triggers"],
    );
  }
}

for (const part of ["AlertDialog", "Dialog"]) {
  const registration = {
    file: rootInvocations[part],
    helper: "dialogRootSharedTests",
    fixtureTitle: rootTitle(part),
    nativeFile: "shared-dialog.native.test.tsx",
  };
  addCases(registration, "Dialog root shared behavior › prop: onOpenChange", [
    "reports the trigger and reason when opened by a trigger and closed by a close button",
    "reports the trigger the popup was opened from for an Escape close",
  ]);
  addCases(registration, "Dialog root shared behavior › prop: actionsRef", [
    "unmounts the popup when the `unmount` method is called",
    "clears manual unmount state after the `unmount` method is called",
    "closes the popup when the `close` method is called",
  ]);
  addCases(registration, "Dialog root shared behavior › imperative actions on the handle", [
    "opens with a payload set programmatically",
  ]);
}

for (const [part, file] of Object.entries(rootInvocations)) {
  const registration = {
    file,
    helper: "popupConformanceTests",
    fixtureTitle: rootTitle(part),
    nativeFile: "shared-popup.native.test.tsx",
  };
  const popup = "Popup conformance";
  addCases(registration, `${popup} › controlled mode`, [
    "opens the popup with the `open` prop",
    "reports every close request while `open={true}` keeps the popup open",
  ]);
  addCases(registration, `${popup} › prop: defaultOpen`, [
    "opens initially and remains uncontrolled",
    "is ignored when `open={false}` is passed",
    "is ignored when `open={true}` is passed, so Escape cannot close",
  ]);
  addCases(registration, `${popup} › prop: onOpenChange`, [
    "is called with the new open state and the change details",
    "keeps the popup closed when the open change is canceled",
    "is not called when the `close` action is called while closed",
    "is not called when the `close` action is called after the `open` prop opened and closed the popup",
    "is called when the `close` action is called while open",
    "closes normally after a canceled close that asked to keep the popup mounted",
    "keeps a controlled popup from finishing its close when it prevents unmounting after an await, with $name",
  ]);
  if (popupRoles[part]) {
    addCases(
      {
        ...registration,
        nativeParameter: "expectedPopupRole",
        nativeParameterNames: [popupRoles[part]],
        ...(popupRoles[part] === "listbox" && {
          remaining:
            "React Native exposes the popup as a list. The original checks the more specific HTML listbox role.",
        }),
      },
      `${popup} › ARIA attributes`,
      ["has the $expectedPopupRole role on the popup"],
    );
  }
  if (part !== "PreviewCard" && part !== "Tooltip") {
    addCases(registration, `${popup} › ARIA attributes`, [
      "has the `aria-controls` attribute on the trigger",
      "opens on trigger click and sets `aria-expanded` on the trigger",
      "has the `aria-haspopup` attribute on the trigger",
      "allows a custom `id` prop",
    ]);
  }
  addCases(registration, `${popup} › animations`, [
    "removes the popup when there is no exit animation defined",
  ]);
  addCases(registration, `${popup} › prop: onOpenChangeComplete without animations`, [
    "is called on open in the commit that mounts the popup",
  ]);
  addCases(registration, `${popup} › prop: onOpenChangeComplete`, [
    "is not called on mount when closed",
    "is called on open when there is no enter animation",
    "is called on close when there is no exit animation",
  ]);
  if (part === "Tooltip" || part === "PreviewCard") {
    addCases(
      {
        ...registration,
        nativeFile: popupHoverDelayFile,
        implementation: "native",
        remaining:
          "Stock RN mouse hover in a mounted Android window is replayed into the packed public Fabric tree. Browser mouse events, keyboard Escape and DOM attributes, installed Android and iOS input delivery, and paint remain unverified.",
      },
      `${popup} › prop: onOpenChange`,
      [
        "cancels a pending hover open when the `close` action is called",
        "cancels a pending hover open when the `close` action is called while the popup is still mounted",
        "reopens a popup that is still mounted once the hover delay ends without a `close` action",
        "is not called when the pointer leaves the trigger before the hover delay ends",
        "opens once the hover delay ends without a `close` action",
      ],
    );
  }
  const ime = `${popup} › IME dismissal`;
  addCases(
    {
      ...registration,
      nativeFile: "shared-popup-ime.native.test.tsx",
      implementation: "native",
      nativeParameterNames: ["isComposing", "keyCode 229"],
      remaining:
        "Both delivered Escape payloads keep the mounted popup open. An ordinary Escape closes it once. The numeric 229 case exercises a caller-supplied compatibility field. The stock Android bridge uses a composing span, and physical delivery of the legacy field and browser focus remain unverified.",
    },
    ime,
    ["preserves the popup for an IME Escape identified by $name"],
  );
  addCases(
    {
      ...registration,
      nativeFile:
        part === "Combobox"
          ? "floating-focus-combobox.native.test.tsx"
          : "shared-popup-dropped-ime.native.test.tsx",
      implementation: "native",
      remaining:
        part === "Combobox"
          ? "The mounted Android editor loses its composing span without finishComposingText. The first subsequent Escape from the packed key scope closes the default-open public Combobox once. Browser compositionstart on the popup, installed IME key routing and iOS remain open."
          : "A stock Android editor in a mounted popup scope loses its composing span without finishComposingText. The renderer delivers the resulting first Escape through the editor’s actual ancestor scope in the public popup and observes one close. DOM compositionstart on a popup, installed IME delivery and iOS remain open.",
    },
    ime,
    ["dismisses after a composition is dropped without compositionend"],
  );
  if (part !== "Combobox") {
    const completion = `${popup} › prop: onOpenChangeComplete`;
    const animated = {
      ...registration,
      nativeFile: popupCompletionFile,
      implementation: "native",
    };
    addCases(
      {
        ...animated,
        remaining:
          "The caller holds a controlled React Native opacity exit with preventUnmountOnClose and releases after Animated.timing finishes. The same host stays visible during exit and becomes inaccessible after release. CSS keyframe discovery, Web Animations API state, and physical paint and timing remain unverified." +
          (part === "Select"
            ? " The native Select portal uses keepMounted only after the first open."
            : ""),
      },
      `${popup} › animations`,
      ["hides the kept-mounted popup once the exit animation finishes"],
    );
    addCases(
      {
        ...animated,
        remaining:
          "Exercises a renderer Escape and a caller-owned React Native opacity exit. Browser CSS keyframes and physical keyboard dispatch and paint remain separate.",
      },
      completion,
      ["is not called on close when onOpenChange prevents unmounting after an await"],
    );
    addCases(
      {
        ...animated,
        remaining:
          "The caller arms public close retention before changing controlled open, then releases the host after Animated.timing finishes. Browser CSS exit discovery, Web Animations API state, and physical paint remain uncovered." +
          (part === "Select"
            ? " The native fixture uses Select.Portal keepMounted after first opening to preserve the pinned hidden-host contract on explicit release."
            : ""),
      },
      completion,
      ["is called on close once the exit animation finishes"],
    );
    addCases(
      {
        ...animated,
        remaining:
          "Exercises public onEnter with React Native Animated.timing in the renderer. Browser CSS keyframe discovery, Web Animations API state, and physical paint and timing remain uncovered.",
      },
      completion,
      ["is called on open once the enter animation finishes"],
    );
    if (newPopupEntryParts.has(part)) {
      const prefix = `${file} › ${registration.fixtureTitle} › ${completion} › `;
      popupCompletionControls[
        `${prefix}completes open independently of a caller animation without registering onEnter`
      ] = 1;
      popupCompletionControls[
        `${prefix}cancels a running onEnter on close and completes the next entry`
      ] = 1;
    }
  } else {
    addGaps(
      registration,
      `${popup} › animations`,
      ["hides the kept-mounted popup once the exit animation finishes"],
      "The pinned Combobox invocation sets exitAnimation: false and skips this declaration.",
    );
  }
}

const focusInvocations = [
  ["src/dialog/popup/DialogPopup.test.tsx", "<Dialog.Popup /> › modal"],
  ["src/dialog/popup/DialogPopup.test.tsx", "<Dialog.Popup /> › non-modal"],
  ["src/menu/popup/MenuPopup.test.tsx", "<Menu.Popup />"],
  ["src/popover/popup/PopoverPopup.test.tsx", "<Popover.Popup />"],
  ["src/select/popup/SelectPopup.test.tsx", "<Select.Popup />"],
];

for (const [file, fixtureTitle] of focusInvocations) {
  const registration = {
    file,
    fixtureTitle,
    helper: "popupFocusPropsTests",
    nativeFile: "shared-focus.native.test.tsx",
  };
  if (file.includes("dialog") || file.includes("popover")) {
    const initialFocus = {
      ...registration,
      nativeFile: "shared-focus-default.native.test.tsx",
    };
    const initialFocusTransport =
      " Installed Android Fabric input and frame transport remain open. See android-focus-scope/popup-initial-focus.md.";
    for (const [title, mounted] of [
      [
        "focuses the element of a ref",
        "The API 35 window focuses the second stock TextInput on the first opening frame.",
      ],
      [
        "does not move focus when `false`",
        "The API 35 window retains mouse focus on the stock trigger through the opening frames.",
      ],
      [
        "is not called again when the popup closes",
        "The API 35 window focuses the second stock TextInput and returns to the trigger after a mouse Close with one initial-focus callback total.",
      ],
      [
        "passes the interaction type to a function, and does nothing when it returns undefined",
        "The API 35 window delivers mouse, Enter, Escape and touch. The callback records mouse, keyboard and touch. The trigger keeps mouse focus and Enter moves focus to the second stock TextInput.",
      ],
      [
        "focuses the first focusable element by default",
        "The API 35 window focuses the first stock TextInput on the third opening frame.",
      ],
    ]) {
      addCases(
        { ...initialFocus, remaining: mounted + initialFocusTransport },
        "prop: initialFocus",
        [title],
      );
    }
    addCases(
      {
        ...initialFocus,
        nativeParameterNames: ["an element", "true", "null"],
        remaining:
          "The API 35 window focuses the explicit stock TextInput on the first frame or the first stock TextInput on the third frame for true and null. Each callback runs once." +
          initialFocusTransport,
      },
      "prop: initialFocus",
      ["focuses the right element when a function returns $name"],
      3,
    );
  }
  addCases(registration, "prop: finalFocus", ["focuses the element of a ref"]);
  const focusTransport =
    " Installed Android Fabric delivery and iOS focus remain open. See android-focus-scope/popup-final-focus.md.";
  addCases(
    {
      ...registration,
      remaining:
        "The packed public popup returns input focus to the trigger after a stock mouse close in the API 35 Activity." +
        focusTransport,
    },
    "prop: finalFocus",
    ["focuses the trigger by default"],
  );
  addCases(
    {
      ...registration,
      remaining:
        "The API 35 Activity supplies the mouse and Escape events. The callback records mouse then keyboard exactly once each, and the Activity focuses the trigger then the outside editor." +
        focusTransport,
    },
    "prop: finalFocus",
    ["passes the close type to a function"],
  );
  addCases(
    {
      ...registration,
      remaining:
        "The API 35 Activity has no trigger focus after dismissal. The packed popup issues no return-focus command." +
        (file.includes("/select/")
          ? " The stock item remains attached in a hidden ancestor."
          : " The close control is removed. The body-focus assertion remains browser coverage.") +
        focusTransport,
    },
    "prop: finalFocus",
    ["does not move focus when `false`"],
  );
  addCases(
    {
      ...registration,
      nativeParameter: "name",
      nativeParameterNames: ["an element", "true", "null"],
      remaining:
        "The callback runs once per row. The API 35 Activity focuses the outside editor for the element result and the trigger for true and null." +
        focusTransport,
    },
    "prop: finalFocus",
    ["focuses the right element when a function returns $name"],
    3,
  );
}

for (const part of ["Combobox", "Menu", "Select"]) {
  const registration = {
    file: rootInvocations[part],
    fixtureTitle: rootTitle(part),
    helper: "popupListConformanceTests",
    nativeFile: "shared-list.native.test.tsx",
  };
  const scrollList = {
    ...registration,
    nativeFile: "shared-list-scroll.native.test.tsx",
  };
  const measuredScroll = (observed, open) => ({
    ...scrollList,
    remaining: `${observed} ${open} See android-focus-scope/popup-list-scroll.md.`,
  });
  const keyDelivery =
    (part === "Select" ? "The Select scrolling replay enables RN's generic key capture. " : "") +
    "Installed hardware delivery and the browser's keyboard and DOM geometry remain open.";
  addCases(
    measuredScroll(
      "A mounted stock Android ScrollView moves under the held mouse coordinates, and the packed Fabric highlight survives the resulting boundary events. An Android mouse move then changes the highlight.",
      "Installed mouse and key delivery and the Chromium and WebKit pointer behavior remain open.",
    ),
    "Popup list conformance › pointer",
    ["keeps the keyboard highlight while the list scrolls under a resting pointer"],
  );
  addCases(
    measuredScroll(
      "Mouse hit testing reaches the visible fragments on mounted Android. The packed popup highlights each row and keeps the actual offsets at 0 and 45 without sending a scroll command.",
      "Installed mouse delivery and the original browser hover and DOM geometry remain open.",
    ),
    "Popup list conformance › pointer",
    ["does not scroll the list when hovering a partially visible item at either edge"],
  );
  addCases(
    measuredScroll(
      "In the mounted Android and packed Fabric replay, ArrowUp opens the popup on the last row. The row is fully visible and the stock viewport reports 260.",
      keyDelivery,
    ),
    "Popup list conformance › opening",
    ["scrolls the last item into view when opening with ArrowUp"],
  );
  if (part !== "Menu") {
    addCases(scrollList, "Popup list conformance › opening", [
      "reveals and highlights the selected item when opening",
    ]);
  }
  addCases(
    measuredScroll(
      "The mounted Android ScrollView reports 170 at Item 8 and stays at 170 while moving to visible Item 7. It moves to 200 at Item 9 and back to 60 at Item 2. The packed replay checks the highlighted rows and the viewport command target.",
      keyDelivery,
    ),
    "Popup list conformance › keyboard",
    ["scrolls the highlighted item into view in both directions, only as far as needed"],
  );
  if (part !== "Combobox") {
    addCases(
      measuredScroll(
        "Scoped End and Home reach the packed popup from the mounted Android window. The last and first rows are visible at native offsets 260 and 0.",
        keyDelivery,
      ),
      "Popup list conformance › keyboard",
      ["scrolls the last and first items into view with End and Home"],
    );
    addCases(
      part === "Menu"
        ? measuredScroll(
            "The mounted Android window and packed Menu type Item 9 across a native focus transfer and both phases of Space. The Menu stays open and Item 9 has native focus, the only highlight, and full visibility at stock offset 200.",
            keyDelivery,
          )
        : measuredScroll(
            "The mounted Android window and packed Select type Item 9, keep the popup open through Space, and reach Item 9 at native offset 200.",
            keyDelivery,
          ),
      "Popup list conformance › keyboard",
      ["reveals an item reached by typing its label"],
    );
  }
  addConditionalCase(
    measuredScroll(
      "The mounted Android window opens the packed Menu on Item 11 at offset 260. ArrowDown wraps the highlight to Item 0 and the native viewport moves to 0.",
      keyDelivery,
    ),
    "Popup list conformance › list boundaries",
    "scrolls the first item into view when wrapping past the last item",
    part === "Menu",
    `The upstream ${part} fixture sets listEnd to ${part === "Combobox" ? "escape" : "stop"}. This test requires wrap.`,
  );
  addCases(registration, "Popup list conformance › pointer", ["does not activate a disabled item"]);
  addCases(
    {
      ...registration,
      nativeFile: "popup-list-tab.native.test.tsx",
      remaining:
        "A mounted Android Activity replays Tab and Shift+Tab against the renderer’s registered hosts. The original checks popup closure, focus and selection. Installed Fabric keyboard delivery, iOS traversal and browser focus guards remain open.",
    },
    "Popup list conformance › dismissal",
    [
      "closes on Tab without committing, and moves focus past the trigger",
      "closes on Shift+Tab without committing, and moves focus to the element before the popup",
    ],
  );
  addCases(
    {
      ...registration,
      remaining:
        part === "Combobox"
          ? "A mounted Android window hit-tests the outside control, clears the highlight and focused editor’s accessibility state description, and verifies Enter commits nothing. The hovered-item control activates once. Installed pointer and accessibility service delivery and the browser focus assertion remain open. See android-focus-scope/popup-list-mouse-leave.md and android-focus-scope/combobox-active-option.md."
          : "A mounted Android window hit-tests the outside control, clears the Fabric highlight, and checks the actual focus owner and zero item/value commits on Enter. A hovered-item control activates once. Installed pointer delivery and the browser focus assertion remain open. See android-focus-scope/popup-list-mouse-leave.md.",
    },
    "Popup list conformance › pointer",
    ["clears the highlight when the pointer leaves the list without leaving focus on an item"],
  );
  addCases(
    {
      ...registration,
      remaining:
        "Android's root hover intercept emits a leave for the departing row on window exit. The packed highlight clears and the mounted focus matches the outside-hover case. JS Fabric separately checks explicit null. Browser React's window destination and installed delivery remain open. See android-focus-scope/popup-list-mouse-leave.md.",
    },
    "Popup list conformance › pointer",
    ["clears the highlight when the pointer leaves an item to outside the document"],
  );
  addCases(
    {
      ...registration,
      remaining:
        "On iPhone Fabric, a finger pan on Item 2 and a fresh pan on Item 3 each move the stock list and terminate the press responder. Item 2 stays highlighted and the popup stays open without an item click or value change. A separate tap activates exactly once. The initial hover is fixture setup. Browser pointer cancellation and leave delivery remain open. See testing/device/popup-touch-highlight-ios.",
    },
    "Popup list conformance › pointer",
    ["keeps the highlight when a touch scroll starts on the highlighted item"],
  );
  addCases(
    {
      ...registration,
      remaining:
        "JS Fabric leaves to a connected child of the next item and retains the old highlight. A disconnected child clears it. The mounted Android window hits that child with a mouse move and transfers highlight and focus directly to the new row or editor active descendant. Android emits separate events without relatedTarget. Browser DOM destination and installed delivery remain open. See android-focus-scope/popup-list-mouse-leave.md.",
    },
    "Popup list conformance › pointer",
    ["keeps the highlight when the pointer moves straight onto content inside another item"],
  );
  const measuredItemFocus =
    part === "Combobox"
      ? {
          ...registration,
          remaining:
            "The mounted Android 15 editor retains input focus and exposes the highlighted option’s label as its accessibility state description. The browser ID relation, installed accessibility-service delivery and speech remain open. See android-focus-scope/combobox-active-option.md.",
        }
      : registration;
  addCases(measuredItemFocus, "Popup list conformance › pointer", [
    "highlights and focuses the hovered item",
    "continues keyboard navigation from the hovered item",
    "activates the hovered item with Enter",
    "lets the pointer take the highlight back after keyboard navigation",
  ]);
  addCases(measuredItemFocus, "Popup list conformance › opening", [
    "opens on the first item with ArrowDown",
    "opens on the last item with ArrowUp",
  ]);
  const openingObservation = (observation) => ({
    ...registration,
    remaining: `${observation} Installed input delivery and the original browser assertions remain open. See android-focus-scope/popup-list-opening.md.`,
  });
  addCases(
    openingObservation(
      {
        Menu: "The mounted Android mouse opens Menu without a highlight and focuses its stock list viewport. Scoped ArrowDown highlights and focuses Item 0.",
        Select:
          "The mounted Android mouse opens Select without a highlight and focuses its stock list viewport. RN's opt-in generic key capture sends ArrowDown, which highlights and focuses Item 0.",
        Combobox:
          "The mounted Android editor opens with an empty state description. ArrowDown highlights Item 0 and its label appears in the same focused editor’s accessibility node. Screen-reader delivery remains open. See android-focus-scope/combobox-active-option.md.",
      }[part],
    ),
    "Popup list conformance › opening",
    ["starts without a highlight after a pointer opening"],
  );
  addCases(
    openingObservation(
      {
        Menu: "The mounted Android accessibility node reports Item 0 disabled. Scoped ArrowDown highlights Item 1 and its stock View receives focus through release.",
        Select:
          "The mounted Android accessibility node reports Item 0 disabled. ArrowDown highlights Item 1 and its stock View takes input focus through key release.",
        Combobox:
          "The mounted Android accessibility node reports Item 0 disabled. First ArrowDown highlights Item 1 and exposes its label in the same focused editor’s accessibility node. Screen-reader delivery remains open. See android-focus-scope/combobox-active-option.md.",
      }[part],
    ),
    "Popup list conformance › opening",
    ["opens past a disabled first item"],
  );
  addCases(
    openingObservation(
      {
        Menu: "Android Escape release closes the packed Menu from focused Item 7. The mouse reopens Menu without a highlight and its stock list viewport takes focus.",
        Select:
          "Android Escape release closes the packed Select from focused Item 7. The mouse reopens Select without a highlight and its stock list viewport takes focus.",
        Combobox:
          "The mounted editor exposes Item 7 before Escape. The editor keeps input focus, its accessibility state description clears, and it stays empty at pointer reopening. Screen-reader delivery remains open. See android-focus-scope/combobox-active-option.md.",
      }[part],
    ),
    "Popup list conformance › opening",
    ["starts fresh when reopened after Escape"],
  );
  addCases(measuredItemFocus, "Popup list conformance › keyboard", [
    "moves focus along with the highlight",
  ]);
  addCases(registration, "Popup list conformance › keyboard", [
    "moves the highlight one item at a time with the arrow keys",
  ]);
  addCases(registration, "Popup list conformance › keyboard", [
    "stops on a disabled item while navigating",
  ]);
  if (part !== "Combobox") {
    addCases(registration, "Popup list conformance › keyboard", [
      "moves the highlight to the last and first items with End and Home",
      "moves to disabled ends with End and Home",
    ]);
  }
  addCases(registration, "Popup list conformance › list boundaries", [
    "keeps a single item reachable",
    "opens and handles keys without losing focus when the list is empty",
    "does not activate anything when every item is disabled",
  ]);
  addCases(
    {
      ...registration,
      resolveFixtureTitle: (title) =>
        title.replace(
          "$pastEndVerb",
          { Combobox: "leaves the list", Menu: "wraps", Select: "stops" }[part],
        ),
      ...(part === "Combobox" && {
        remaining:
          "The mounted Android editor keeps input focus and its accessibility state description clears when the highlight leaves either edge. The browser ID relation, installed accessibility-service delivery and speech remain open. See android-focus-scope/combobox-active-option.md.",
      }),
    },
    "Popup list conformance › list boundaries",
    ["$pastEndVerb past the first item", "$pastEndVerb past the last item"],
  );
  addCases(
    {
      ...registration,
      nativeFile: "shared-list-outside.native.test.tsx",
      remaining:
        "A delivered primary mouse press on the mounted native backdrop or outside surface closes the list without committing its highlighted item. Browser document dispatch and OS hit testing remain open.",
    },
    "Popup list conformance › dismissal",
    ["closes on an outside press without committing"],
  );
  addCases(
    {
      ...registration,
      nativeFile: "shared-list-outside.native.test.tsx",
      resolveFixtureTitle: (title) =>
        title.replace(
          "$modal",
          part === "Combobox"
            ? "that reaches the page underneath"
            : "that the page underneath does not receive",
        ),
      remaining:
        "The mounted native popup closes after a delivered press at the outside button. On iPhone Fabric a touch at that button activated the nonmodal Combobox underlay and left the modal Menu and Select underlays untouched. Physical mouse delivery and browser hit testing remain open.",
    },
    "Popup list conformance › dismissal",
    ["closes on a real outside click $modal"],
  );

  addCases(
    {
      ...registration,
      remaining:
        "The mounted trigger and item receive secondary mouse down, up and the Android pointer-backed compatibility click. Physical mouse delivery, Android responder synthesis and browser context-menu dispatch remain open.",
    },
    "Popup list conformance › pointer",
    ["ignores right clicks on the trigger and on items"],
  );
  if (part !== "Combobox") {
    addCases(
      {
        ...registration,
        remaining:
          "The mounted list receives b and c on the focused native hosts a second apart and matches each item independently. OS keyboard delivery remains unverified.",
      },
      "Popup list conformance › keyboard",
      ["starts a new typeahead search after a pause"],
    );
    addCases(
      registration,
      "Popup list conformance › opening",
      ["opens with %s without activating an item"],
      2,
    );
  }
  addCases(
    part === "Combobox"
      ? {
          ...registration,
          nativeFile: "floating-focus-combobox.native.test.tsx",
          remaining:
            "Android hardware Enter and Space each activate Item 1 once while the stock editor keeps focus. Fabric points at that option before activation. Accessibility-service delivery of the active descendant remains open. See android-focus-scope/popup-list-pointer-keys.md.",
        }
      : registration,
    "Popup list conformance › keyboard",
    ["activates the highlighted item once with %s"],
    2,
  );
  addCases(
    {
      ...registration,
      remaining:
        "The public Form receives zero submissions through mouse opening, Escape, keyboard opening and item activation in a mounted Android window. Enter on the adjacent Submit button submits the same Form once. Browser implicit submission remains open. See android-focus-scope/popup-list-pointer-keys.md.",
    },
    "Popup list conformance › keyboard",
    ["does not submit a surrounding form"],
  );
  addCases(
    part === "Combobox"
      ? {
          ...registration,
          remaining:
            "Android Escape closes the popup and returns to the stock editor with no committed value. Fabric clears the active descendant. Screen-reader delivery of that change remains open. See android-focus-scope/popup-list-pointer-keys.md.",
        }
      : registration,
    "Popup list conformance › dismissal",
    ["closes on Escape without committing, and keeps focus on the trigger"],
  );
  addCases(
    {
      ...registration,
      remaining:
        "The first delivered Escape closes the child and leaves the mounted Dialog visible. The second closes the Dialog. OS delivery and focus remain unverified.",
    },
    "Popup list conformance › dismissal",
    ["closes only itself on Escape inside a dialog"],
  );
  if (part !== "Menu") {
    addCases(registration, "Popup list conformance › opening", [
      "marks only the selected item as selected",
    ]);
    addCases(
      registration,
      "Popup list conformance › opening",
      ["opens on the selected item with %s"],
      2,
    );
  }
  if (part !== "Combobox")
    addCases(registration, "Popup list conformance › dismissal", [
      "closes when the trigger is clicked again",
    ]);
  addCases(
    {
      ...registration,
      remaining:
        "The native renderer opens by keyboard, checks the focused item or active descendant, and observes cancellation on the delivered navigation keys. Hardware key delivery and platform focus traversal remain separate.",
    },
    "Popup list conformance › keyboard",
    ["prevents the default scrolling of navigation keys"],
  );
}

for (const part of ["Menu", "Select"]) {
  const folder = part.toLowerCase();
  const registration = {
    file: `src/${folder}/filter-root/${part}FilterRoot.test.tsx`,
    fixtureTitle: `<${part}.FilterProvider><${part}.Root/></${part}.FilterProvider>`,
    helper: "filterablePopupConformanceTests",
    nativeFile: "shared-filterable.native.test.tsx",
  };
  for (const route of ["Android default click", "activate action", "accessibility tap"]) {
    nativeContracts["filterable-editor.native.test.tsx"][
      `${registration.file} › ${registration.fixtureTitle} › requests editor focus for the ${route}`
    ] = 1;
  }

  const retainedEditor = {
    ...registration,
    nativeFile: "filterable-exit-keys.native.test.tsx",
    remaining:
      "The native renderer holds the popup during exit. Android and iOS keyboard delivery and browser CSS animation timing remain open.",
  };
  addCases(
    retainedEditor,
    "filterable popup conformance › while the popup animates out",
    ["ignores %s in the input"],
    4,
  );
  addCases(
    {
      ...retainedEditor,
      nativeParameterNames: ["an empty query", "a query"],
    },
    "filterable popup conformance › while the popup animates out",
    ["ignores text typed in the input with $name"],
    2,
  );
  addCases(
    {
      ...registration,
      remaining:
        "The native editor exposes the active item after keyboard opening and clears it on controlled reopening. Physical key and accessibility delivery remain unverified.",
    },
    "filterable popup conformance",
    [
      "does not highlight an item when a controlled open follows a keyboard open",
      "does not highlight an item when a controlled open follows an ignored keyboard open",
    ],
  );
  addCases(
    {
      ...registration,
      nativeFile: "filterable-editor.native.test.tsx",
      remaining:
        "The Android editor binding handles delivered navigation and an empty-editor Space. With text present the stock editor supplies the edit. Installed hardware delivery, soft-keyboard Space and iOS remain open.",
    },
    "filterable popup conformance › Space in the input",
    [
      "activates the highlighted item while the input is empty",
      "does nothing while the input is empty and no item is highlighted",
      "types into a non-empty input with a highlighted item",
    ],
  );
  addCases(
    {
      ...registration,
      nativeFile: "filterable-editor.native.test.tsx",
      remaining:
        "The native renderer delivers a mouse move and leave to the item and checks the active item after filtering. Platform pointer hit testing and the movement of the painted rows remain unverified.",
    },
    "filterable popup conformance",
    ["keeps the automatic highlight when typing moves it out from under the pointer"],
  );
  addCases(registration, "filterable popup conformance › labels", [
    "uses an explicit label from the $name",
  ]);
  addCases(
    {
      ...registration,
      nativeFile: "filterable-trigger-keys.native.test.tsx",
      remaining:
        "The packed trigger handles the Android key and the stock Android editor commits the requested letter in a mounted JVM replay. Installed hardware delivery, iOS trigger typing and browser default text insertion remain open.",
    },
    "filterable popup conformance › trigger relay",
    [
      "moves focus to the input and highlights once for an arrow key on the trigger",
      "moves typing on the trigger into the input",
    ],
  );
  const listFocusCases = [
    [
      "returns focus to the input when a press focuses the list",
      "A stock Android window hits a nested group label and retains editor input focus until an explicit list focus request during mouse down. The list receives input focus and the packed component returns it to the editor before release. The browser's mousedown-driven focus transfer remains open.",
    ],
    [
      "returns focus to the input when a touch press focuses the list after the touch ends",
      `A stock Android window hits a nested group label on touch down and release. An explicit list input-focus request after release returns focus to the editor.${part === "Menu" ? " The baseline unbounded Menu left focus on the list after its Pressable completed the tap." : " Select already returned focus to the editor on the baseline."} Browser compatibility mousedown remains open.`,
    ],
    [
      "keeps focus on the list when a screen reader moves it there from the input",
      "A stock Android window lets the list retain input focus after an explicit request with no intervening pointer event. Safari VoiceOver navigation and Android accessibility focus remain open.",
    ],
    [
      "leaves focus on the list when the input did not have it",
      "A touch opening of the public native popup leaves the editor without input focus, and a later explicit list request leaves input focus on the list. The renderer mapping separately exercises the original explicit blur setup.",
    ],
  ];
  for (const [title, observed] of listFocusCases) {
    addCases(
      {
        ...registration,
        nativeFile: "filterable-list-focus.native.test.tsx",
        remaining: `${observed} Installed Android event transport and iOS input focus remain open. See android-focus-scope/filterable-list-focus.md.`,
      },
      "filterable popup conformance › list focus",
      [title],
    );
  }
  addCases(
    {
      ...registration,
      nativeFile: "filterable-editor.native.test.tsx",
      nativeParameter: "pointerType",
      nativeParameterNames: ["mouse", "touch", "pen"],
      remaining:
        "Checks the filter editor's focus request, delivered focus callback and active descendant for each opening contact. Physical input delivery, OS focus and browser compatibility mouse events remain open.",
    },
    "filterable popup conformance › input focus on open",
    ["focuses the input only for a mouse open: $pointerType"],
    3,
  );
  addCases(
    {
      ...registration,
      nativeFile: "filterable-editor.native.test.tsx",
      remaining:
        "The native trigger receives the original subpixel, zero-pressure touch and the editor receives focus. VoiceOver activation on an installed app and browser compatibility mouse dispatch remain open.",
    },
    "filterable popup conformance › input focus on open",
    ["focuses the input when a screen reader touch press opens"],
  );
  addCases({ ...registration, implementation: "native" }, "filterable popup conformance", [
    "does not submit a surrounding form with Enter while nothing is highlighted",
    'names the input "search" and leaves it out of a surrounding form',
  ]);
}

for (const part of ["Combobox", "Select"]) {
  addCases(
    {
      file: rootInvocations[part],
      fixtureTitle: `<${part}.Root />`,
      helper: "hiddenInputTypeTests",
      nativeFile: "shared-form.native.test.tsx",
    },
    "hidden input type",
    ["stays focusable through inputRef"],
  );
}

for (const [part, folder] of Object.entries({
  Checkbox: "checkbox",
  Combobox: "combobox",
  NumberField: "number-field",
  OTPField: "otp-field",
  Radio: "radio",
  Select: "select",
  Switch: "switch",
})) {
  const fixtureTitle = part === "NumberField" ? "<NumberField />" : `<${part}.Root />`;
  const file = `src/${folder}/root/${part}Root.test.tsx`;
  addGaps(
    { file, fixtureTitle, helper: "hiddenInputSizeTests" },
    "hidden input size",
    ["grows from zero size to an on-screen 1px box when reported invalid"],
    "HTML constraint validation exposes a hidden input by resizing its CSS box.",
  );
  if (part === "Combobox" || part === "Select") {
    addGaps(
      { file, fixtureTitle, helper: "hiddenInputTypeTests" },
      "hidden input type",
      [
        "is hidden when the control takes no part in a form",
        "is a text input when $name is set",
        "is a text input inside Field.Root",
      ],
      "Asserts HTML hidden-input type switching for browser form participation and autofill.",
    );
  }
}

const popupFamilies = {
  Combobox: "combobox",
  Menu: "menu",
  Popover: "popover",
  PreviewCard: "preview-card",
  Select: "select",
  Tooltip: "tooltip",
};

for (const part of ["Menu", "Popover", "PreviewCard", "Tooltip"]) {
  const registration = {
    file: `src/${popupFamilies[part]}/viewport/${part}Viewport.test.tsx`,
    fixtureTitle: `<${part}.Viewport />`,
    helper: "viewportConformanceTests",
    nativeFile: "shared-viewport.native.test.tsx",
  };
  addCases(registration, "Viewport conformance", [
    "renders children in the `current` container by default",
    "remounts the `current` container when the active trigger changes",
    "does not restart a transition when the active trigger remounts while closed and retained (strict: $strict)",
  ]);
  addCases(
    {
      ...registration,
      implementation: "native",
      remaining:
        "The packed renderer and iPhone 17e Fabric replay verify both popup sizes for all 12 side and direction combinations. The residual is browser-only: the literal DOM Popup.style values for position, top, right, bottom and left.",
    },
    "Viewport conformance",
    ["anchors the popup for side=$side in $direction mode"],
    12,
  );
  addCases(
    { ...registration, implementation: "native" },
    "Viewport conformance › morphing containers",
    [
      "sets `data-activation-direction` from the previous to the new trigger",
      "creates morphing containers after a kept-mounted popup closes and reopens",
      "shows the latest content after rapid trigger changes",
    ],
  );
  addCases(
    { ...registration, implementation: "native" },
    "Viewport conformance › morphing containers",
    [
      "creates morphing containers during transitions",
      "keeps the latest transition active during rapid trigger changes",
      "cleans up the transition when a lagging payload remounts the current container",
    ],
  );
}

for (const [part, folder] of Object.entries(popupFamilies)) {
  const registration = {
    file: `src/${folder}/positioner/${part}Positioner.test.tsx`,
    fixtureTitle: `<${part}.Positioner />`,
    helper: "positionerConformanceTests",
    nativeFile: "shared-positioner.native.test.tsx",
  };
  addCases(registration, "Positioner conformance › prop: $prop", [
    "offsets the positioner when a number is specified",
    "offsets the positioner when a function is specified",
    "reads $description inside the function",
  ]);
  addCases(registration, "Positioner conformance", [
    "places the popup on the default side when it fits",
  ]);
  addConditionalCase(
    registration,
    "Positioner conformance",
    "passes the same state object while nothing it holds changes",
    part !== "Combobox" && part !== "Select",
    `The upstream ${part} positioner fixture skips the state identity test with stableState: false.`,
  );
  const collisionDefault = ["Popover", "PreviewCard", "Tooltip"].includes(part)
    ? "popup"
    : "dropdown";
  addCases(
    {
      ...registration,
      resolveFixtureTitle: (title) => title.replace("$defaultCollisionAvoidance", collisionDefault),
    },
    "Positioner conformance › prop: collisionAvoidance",
    [
      "uses the $defaultCollisionAvoidance default when the prop is not set",
      "uses the prop over the default",
    ],
  );
  addCases(registration, "Positioner conformance", [
    "rests exactly at collisionPadding from the colliding edge",
  ]);
  const placement = {
    ...registration,
    remaining:
      "iPhone Fabric measures the public Positioner at (10, 36) with a 72 by 36 anchor at the window origin. Native positions the host through absolute layout. The original asserts an inline CSS translate.",
  };
  addCases(placement, "Positioner conformance", ["uses transform positioning without Viewport"]);
  if (part !== "Combobox" && part !== "Select") {
    addCases(registration, "Positioner conformance", ["uses top/left positioning with Viewport"]);
    addCases(
      {
        ...registration,
        remaining:
          "Two simulator taps mount and remove the Viewport. iPhone Fabric measures the same Positioner at (10, 36) in all three commits. The original also switches its browser inline style from translate to top/left and back. Native uses absolute layout throughout.",
      },
      "Positioner conformance",
      ["updates positioning when Viewport mounts and unmounts"],
    );
  }
}

module.exports = { sharedCases, sharedGaps, nativeContracts };
