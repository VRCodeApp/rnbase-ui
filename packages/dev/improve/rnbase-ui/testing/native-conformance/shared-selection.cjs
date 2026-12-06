const popupListOutsideMouse = require("#popup-list-outside-mouse-observations");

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
const popupCompletionWindowFile = "shared-popup-retention-window.native.test.tsx";
const popupCompletionWindowCases = {
  control:
    "Popup conformance › prop: onOpenChangeComplete › ordinary Escape completes close without retention",
  retain:
    "Popup conformance › prop: onOpenChangeComplete › is not called on close when onOpenChange prevents unmounting after an await",
  entry:
    "Popup conformance › prop: onOpenChangeComplete › is called on open once the enter animation finishes",
  "entry-unregistered":
    "Popup conformance › prop: onOpenChangeComplete › completes open while an unregistered enter animation is running",
  "entry-interrupted":
    "Popup conformance › prop: onOpenChangeComplete › cancels the running enter and completes the reopened popup once",
  exit: "Popup conformance › prop: onOpenChangeComplete › is called on close once the exit animation finishes",
  "exit-unretained":
    "Popup conformance › prop: onOpenChangeComplete › completes close before an unretained exit finishes",
  "exit-native-select":
    "Popup conformance › prop: onOpenChangeComplete › removes the native Select host on explicit release without keepMounted",
  kept: "Popup conformance › animations › hides the kept-mounted popup once the exit animation finishes",
  "kept-unreleased":
    "Popup conformance › animations › keeps the finished exit mounted and shown until the caller releases it",
};
const popupHoverDelayFile = "shared-popup-hover-delay.native.test.tsx";
const popupImeFile = "shared-popup-ime.native.test.tsx";
const popupCompletionControls = {};
const popupImeControls = {};
const nativeContracts = {
  ...(process.env.RNBASE_DETACHED_ACTIVE_EXCHANGE && {
    "detached-active-window.native.test.tsx": Object.fromEntries(
      require("#detached-active-window-cases").map(({ id }) => [id, 1]),
    ),
  }),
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
  ...(process.env.RNBASE_POPUP_RETENTION_EXCHANGE && {
    [popupCompletionWindowFile]: {},
  }),
  [popupImeFile]: popupImeControls,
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
    "binds traversal and editing keys for the open Select filter and preserves the public ref": 1,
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
          "In both API 35 key profiles, a primary mouse click switches the controlled active trigger and payload without replacing the popup. Close returns to the active trigger after mouse, while a separately Tab-focused opener receives return focus after Enter. Bare stock Pressables do not acquire input focus on the measured mouse or touch gestures. Browser openTrigger2.toHaveFocus(), HTML trigger attributes and installed input delivery remain separate." +
          (part === "Popover"
            ? " The focus exchange measures vertical anchor retargeting and leaves exact browser rectangles open."
            : ""),
        platformEvidence: {
          platform: "android-jvm-api-35",
          status: "passed",
          nativeFile: "detached-active-window.native.test.tsx",
          receipt: "android-focus-scope/detached-active-trigger.md",
          scenarios: [`${part}-contained-mouse`, `${part}-detached-mouse`],
        },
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
    const hover = {
      ...registration,
      nativeFile: popupHoverDelayFile,
      implementation: "native",
      platformEvidence: {
        platform: "android-jvm-api-35",
        status: "passed",
        nativeFile: popupHoverDelayFile,
        receipt: "android-drawer-text-selection/popup-hover-delay.md",
        scene: part,
      },
    };
    const changes = `${popup} › prop: onOpenChange`;
    addCases(hover, changes, [
      "cancels a pending hover open when the `close` action is called",
      "is not called when the pointer leaves the trigger before the hover delay ends",
      "opens once the hover delay ends without a `close` action",
    ]);
    addCases(
      {
        ...hover,
        remaining:
          "The Android Window replays keyboard Escape and mouse reentry on the retained popup. Its public open state drives native opacity. The literal data-open attribute remains browser-specific. See android-focus-scope/hover-popup-escape.md.",
      },
      changes,
      [
        "cancels a pending hover open when the `close` action is called while the popup is still mounted",
        "reopens a popup that is still mounted once the hover delay ends without a `close` action",
      ],
    );
  }
  const ime = `${popup} › IME dismissal`;
  popupImeControls[
    `${file} › ${registration.fixtureTitle} › ${ime} › preserves the popup for a caller-supplied numeric IME marker`
  ] = 1;
  addCases(
    {
      ...registration,
      nativeFile: popupImeFile,
      implementation: "native",
      nativeParameterNames: ["isComposing"],
      platformEvidence: {
        platform: "android-jvm-api-35",
        status: "passed",
        nativeFile: "shared-popup-ime-window.native.test.tsx",
        receipt: "android-focus-scope/shared-partial-assertions.md",
        scene: part,
      },
      remaining:
        "The delivered RN isComposing flag keeps the popup visible and silent. In both Android API 35 keyboard profiles a composing stock editor retains focus and the same public popup stays visible without a close request. A separate unmarked Escape closes it once. Browser activeElement targeting and the exact legacy keyCode 229 variant remain browser assertions. Android key 229 is KEYCODE_LAST_CHANNEL. Installed IME and Fabric delivery and iOS remain open.",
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
    const windowEvidence = (mode) => ({
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: popupCompletionWindowFile,
      receipt: "android-focus-scope/shared-popup-animation.md",
      scene: `${part}-${mode}`,
    });
    const windowContracts = nativeContracts[popupCompletionWindowFile];
    if (windowContracts) {
      const filter = new RegExp(process.env.RNBASE_POPUP_RETENTION_FILTER ?? ".");
      for (const [mode, testTitle] of Object.entries(popupCompletionWindowCases)) {
        if (mode === "exit-native-select" && part !== "Select") continue;
        if (filter.test(`${part}-${mode}`)) {
          windowContracts[`${file} › ${rootTitle(part)} › ${testTitle}`] = 1;
        }
      }
    }
    addCases(
      {
        ...animated,
        platformEvidence: windowEvidence("kept"),
        remaining:
          "The caller retains the controlled React Native opacity exit and releases when Animated.timing finishes. The same Fabric ref and stock Android View stay attached and shown during the exit. The retained ancestor hides that View after release. CSS keyframe discovery, Web Animations API state and installed paint and accessibility delivery remain open." +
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
        platformEvidence: windowEvidence("retain"),
        remaining:
          "A stock Android API 35 window delivers Escape from the focused popup subtree. The same packed public popup remains attached after a caller-owned React Native opacity exit and reports close completion only after explicit release. Browser CSS keyframes, installed input delivery, and device paint remain unverified.",
      },
      completion,
      ["is not called on close when onOpenChange prevents unmounting after an await"],
    );
    addCases(
      {
        ...animated,
        platformEvidence: windowEvidence("exit"),
        remaining:
          "The caller arms public close retention before changing controlled open. The stock Android View stays attached with intermediate opacity and no close callback. The successful Animated callback releases that View, and the owner completes the close once. Browser CSS exit discovery, Web Animations API state and installed paint remain open." +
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
        platformEvidence: windowEvidence("entry"),
        remaining:
          "Public onEnter runs React Native Animated.timing. The same Fabric ref and stock Android View remain attached while opacity increases. The animation finishes before one true completion. Browser CSS keyframe discovery, Web Animations API state and installed paint remain open.",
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
    addCases(initialFocus, "prop: initialFocus", [
      "focuses the first focusable element by default",
      "focuses the element of a ref",
      "does not move focus when `false`",
      "passes the interaction type to a function, and does nothing when it returns undefined",
      "is not called again when the popup closes",
    ]);
    addCases(
      { ...initialFocus, nativeParameterNames: ["an element", "true", "null"] },
      "prop: initialFocus",
      ["focuses the right element when a function returns $name"],
      3,
    );
  }
  addCases(registration, "prop: finalFocus", [
    "focuses the element of a ref",
    "focuses the trigger by default",
    "passes the close type to a function",
  ]);
  addCases(
    {
      ...registration,
      nativeParameter: "name",
      nativeParameterNames: ["an element", "true", "null"],
    },
    "prop: finalFocus",
    ["focuses the right element when a function returns $name"],
    3,
  );
  addCases(
    file.includes("/select/")
      ? registration
      : {
          ...registration,
          remaining: file.includes("/menu/")
            ? "Pinned helper line 283. The packed stock Android API 35 window stays focused with no focused View after the mouse closes and detaches the Menu item, under default and opt-in keyboard settings. The original also asserts focus on document.body. See android-focus-scope/popup-final-focus.md."
            : "After the close control unmounts, the stock Android window stays focused with no focused View and the popup sends no return-focus command. The original also asserts focus on document.body. See android-focus-scope/popup-final-focus.md.",
        },
    "prop: finalFocus",
    ["does not move focus when `false`"],
  );
}

for (const part of ["Combobox", "Menu", "Select"]) {
  const outsideMouseScene = part.toLowerCase();
  const outsideMouse = popupListOutsideMouse.runs.baseline.scenes[outsideMouseScene];
  const outsideMouseEvidence = outsideMouse?.passed && {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "popup-list-outside-mouse-window.native.test.tsx",
    receipt: "android-focus-scope/popup-list-outside-mouse-observations.json",
    scene: outsideMouseScene,
    verification: "android-focus-scope/popup-list-outside-mouse-integration.json",
  };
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
  addCases(
    {
      ...scrollList,
      platformEvidence: {
        platform: "android-emulator-api-36",
        status: "passed",
        nativeFile: "../device/popup-list-resting-mouse-android/replay.py",
        receipt: "../device/popup-list-resting-mouse-android/observations.json",
        scene: part,
      },
      remaining:
        "On installed Android with pointer dispatch enabled, eight Down arrows scroll Item 8 under the stationary mouse while Item 9 stays highlighted. Moving the mouse then highlights Item 8. Stock Android delivers the keys but no idle pointer moves. Chromium and WebKit event sequences remain open. See android-focus-scope/popup-list-scroll.md.",
    },
    "Popup list conformance › pointer",
    ["keeps the keyboard highlight while the list scrolls under a resting pointer"],
  );
  addCases(scrollList, "Popup list conformance › pointer", [
    "does not scroll the list when hovering a partially visible item at either edge",
  ]);
  addCases(scrollList, "Popup list conformance › opening", [
    "scrolls the last item into view when opening with ArrowUp",
  ]);
  if (part !== "Menu") {
    addCases(scrollList, "Popup list conformance › opening", [
      "reveals and highlights the selected item when opening",
    ]);
  }
  addCases(scrollList, "Popup list conformance › keyboard", [
    "scrolls the highlighted item into view in both directions, only as far as needed",
  ]);
  if (part !== "Combobox") {
    addCases(scrollList, "Popup list conformance › keyboard", [
      "scrolls the last and first items into view with End and Home",
    ]);
    addCases(scrollList, "Popup list conformance › keyboard", [
      "reveals an item reached by typing its label",
    ]);
  }
  addConditionalCase(
    scrollList,
    "Popup list conformance › list boundaries",
    "scrolls the first item into view when wrapping past the last item",
    part === "Menu",
    `The upstream ${part} fixture sets listEnd to ${part === "Combobox" ? "escape" : "stop"}. This test requires wrap.`,
  );
  addCases(registration, "Popup list conformance › pointer", ["does not activate a disabled item"]);
  for (const { name, title } of require("#popup-list-tab-cases").cases) {
    addCases(
      {
        ...registration,
        nativeFile: "popup-list-tab.native.test.tsx",
        platformEvidence: {
          platform: "android-jvm-api-35",
          status: "passed",
          nativeFile: "popup-list-scroll-window.native.test.tsx",
          scene: `${part.toLowerCase()}-${name}`,
          receipt: "android-focus-scope/README.md",
        },
      },
      "Popup list conformance › dismissal",
      [title],
    );
  }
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
  const keyboardItemFocus =
    part === "Combobox"
      ? {
          ...registration,
          remaining:
            "An accessibility client on the installed Android 16 app reads the highlighted label from the same focused editor on ArrowDown and ArrowUp, and reads a null state description after Escape. The browser active-descendant ID, accessibility-focus following and speech remain open. See testing/device/combobox-editor-android.",
        }
      : registration;
  addCases(keyboardItemFocus, "Popup list conformance › opening", [
    "opens on the first item with ArrowDown",
    "opens on the last item with ArrowUp",
  ]);
  addCases(measuredItemFocus, "Popup list conformance › opening", [
    "starts without a highlight after a pointer opening",
    "starts fresh when reopened after Escape",
  ]);
  addCases(registration, "Popup list conformance › opening", ["opens past a disabled first item"]);
  addCases(keyboardItemFocus, "Popup list conformance › keyboard", [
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
      ...(outsideMouseEvidence
        ? {
            platformEvidence: {
              ...outsideMouseEvidence,
              verificationCase: `${outsideMouseScene}-outside-press`,
              browserBoundary:
                "Dispatch on document.body and installed Fabric mouse delivery remain open. The mounted Android replay uses a neutral native page View.",
            },
          }
        : {
            remaining:
              "A delivered primary mouse press on the mounted native backdrop or outside surface closes the list without committing its highlighted item. Browser document dispatch and OS hit testing remain open.",
          }),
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
      ...(outsideMouseEvidence
        ? {
            platformEvidence: {
              ...outsideMouseEvidence,
              verificationCase: `${outsideMouseScene}-page-click`,
              browserBoundary:
                "Browser forced-click dispatch and DOM hit testing, and installed Fabric mouse delivery, remain open. The mounted Android replay uses Window hit testing at the measured After button.",
            },
          }
        : {
            remaining:
              "The mounted native popup closes after a delivered press at the outside button. On iPhone Fabric a touch at that button activated the nonmodal Combobox underlay and left the modal Menu and Select underlays untouched. Physical mouse delivery and browser hit testing remain open.",
          }),
    },
    "Popup list conformance › dismissal",
    ["closes on a real outside click $modal"],
  );

  addCases(
    {
      ...registration,
      platformEvidence: {
        platform: "android-emulator-api-36",
        status: "passed",
        nativeFile: "../device/popup-list-secondary-android/replay.py",
        receipt: "../device/popup-list-secondary-android/observations.json",
        scene: part,
      },
    },
    "Popup list conformance › pointer",
    ["ignores right clicks on the trigger and on items"],
  );
  if (part !== "Combobox") {
    addCases(registration, "Popup list conformance › keyboard", [
      "starts a new typeahead search after a pause",
    ]);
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
  addCases(registration, "Popup list conformance › keyboard", [
    "does not submit a surrounding form",
  ]);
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
  addCases(registration, "Popup list conformance › dismissal", [
    "closes only itself on Escape inside a dialog",
  ]);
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
        (part === "Combobox"
          ? "The mounted Android Activity dispatches ArrowDown and ArrowUp from the focused stock editor. Its active descendant follows the highlighted option. Home and End remain editor keys."
          : "The mounted Android Activity dispatches ArrowDown, ArrowUp, End, and Home from the focused stock item.") +
        " The packed Fabric renderer cancels the registered keys and the native ancestor keeps its scroll offset in both Android keyboard modes. The unbound key control scrolls the same ancestor. The literal DOM fireEvent return, installed Fabric transport, and iOS remain open. See android-focus-scope/popup-list-navigation-default.md.",
    },
    "Popup list conformance › keyboard",
    ["prevents the default scrolling of navigation keys"],
  );
}

if (process.env.RNBASE_FILTER_LIST_FOCUS_EXCHANGE) {
  nativeContracts["filterable-list-focus-window.native.test.tsx"] = Object.fromEntries(
    require("#filterable-list-focus-cases").map(({ id, title }) => [`${id} › ${title}`, 1]),
  );
}

if (process.env.RNBASE_FILTER_RESTING_MOUSE_EXCHANGE) {
  nativeContracts["filter-resting-mouse-window.native.test.tsx"] = Object.fromEntries(
    require("#filter-editor-window-cases").selected.map(({ family, title }) => [
      `${family} ${title}`,
      1,
    ]),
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

  if (process.env.RNBASE_RETAINED_FILTER_EDITOR_EXCHANGE) {
    const filter = new RegExp(process.env.RNBASE_RETAINED_FILTER_EDITOR_FILTER ?? ".");
    const controls = (nativeContracts["retained-filter-editor-window.native.test.tsx"] ??= {});
    for (const [name, title] of [
      ...["ArrowDown", "ArrowUp", "Enter", "End"].map((key) => [
        key,
        `retained editor › ${key} (upstream 364)`,
      ]),
      ...["empty", "prefilled"].map((query) => [
        query,
        `retained editor › ${query} (upstream 385)`,
      ]),
      ["controlled-reopen", "controlled filter › controlled-reopen (upstream 146)"],
      ["controlled-ignored-open", "controlled filter › controlled-ignored-open (upstream 275)"],
      ["active-option-name", "controlled filter › active option name changes on the same host"],
    ]) {
      if (filter.test(`${folder}-${name}`)) controls[`${part} ${title}`] = 1;
    }
  }

  const retainedEditor = {
    ...registration,
    nativeFile: "filterable-exit-keys.native.test.tsx",
    platformEvidence: {
      platform: "android-emulator-api-36",
      status: "passed",
      nativeFile: "../device/filter-retained-android/replay-android.py",
      receipt: "../device/filter-retained-android/observations.json",
      scene: folder,
    },
    remaining:
      "Installed Android Fabric replays the keys and text on the same focused editor during a ten-second native exit animation. The API 35 Window covers individual key phases. Browser DOM focus and CSS exit timing, iOS and physical input remain open. See android-focus-scope/retained-filter-editor-keys.md.",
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
  for (const [title, scenario] of [
    [
      "does not highlight an item when a controlled open follows a keyboard open",
      "controlled-reopen",
    ],
    [
      "does not highlight an item when a controlled open follows an ignored keyboard open",
      "controlled-ignored-open",
    ],
  ]) {
    addCases(
      {
        ...registration,
        platformEvidence: {
          platform: "android-jvm-api-35",
          status: "passed",
          nativeFile: "retained-filter-editor-window.native.test.tsx",
          receipt: "android-focus-scope/controlled-filter-editor.md",
          scene: `${folder}-${scenario}`,
        },
        remaining:
          "A mounted Android editor exposes the highlighted option after an accepted keyboard open. Both controlled reopening and opening after a refused request yield no active option. Browser IDREF representation, installed accessibility service and hardware input delivery, and UIKit remain open.",
      },
      "filterable popup conformance",
      [title],
    );
  }
  function addEditorWindowCases(prefix, group, nativeFile) {
    for (const scene of require("#filter-editor-window-cases").cases) {
      if (scene.family !== part || !scene.variant.startsWith(prefix)) continue;
      addCases(
        {
          ...registration,
          nativeFile,
          platformEvidence: {
            platform: "android-jvm-api-35",
            status: "passed",
            nativeFile: "filter-resting-mouse-window.native.test.tsx",
            receipt: "android-focus-scope/filter-resting-mouse.md",
            scene: scene.id,
          },
        },
        "filterable popup conformance › " + group,
        [scene.title],
      );
    }
  }
  addEditorWindowCases("space-", "Space in the input", "filterable-editor.native.test.tsx");
  addCases(
    {
      ...registration,
      nativeFile: "filterable-editor.native.test.tsx",
      platformEvidence: {
        platform: "android-jvm-api-35",
        status: "passed",
        nativeFile: "filter-resting-mouse-window.native.test.tsx",
        receipt: "android-focus-scope/filter-resting-mouse.md",
        scene: `${folder}-199`,
      },
      remaining:
        "The mounted Android window checks row reflow, native hit testing, a same-point hover sample that delivers leave, and the active option on the focused editor. Browser IDREF and layout semantics, layout-triggered synthesis in an installed app, installed input delivery and UIKit remain open.",
    },
    "filterable popup conformance",
    ["keeps the automatic highlight when typing moves it out from under the pointer"],
  );
  addCases(registration, "filterable popup conformance › labels", [
    "uses an explicit label from the $name",
  ]);

  addEditorWindowCases("relay-", "trigger relay", "filterable-trigger-keys.native.test.tsx");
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
      platformEvidence: {
        platform: "android-jvm-api-35",
        status: "passed",
        nativeFile: "filterable-list-focus-window.native.test.tsx",
        receipt: "android-focus-scope/filterable-list-focus.md",
        scenes: ["mouse", "touch", "pen"].map((tool) => `${folder}-open-${tool}`),
      },
      remaining:
        "Stock Android mouse, finger and stylus contacts open the popup. Only the mouse focuses the named editor, and all three leave it without an active option. Installed input, UIKit and literal browser dispatch remain open.",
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

function sharedPopupGeometryEvidence(scenes) {
  return {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "shared-popup-geometry-window.native.test.tsx",
    receipt: "android-focus-scope/shared-popup-geometry.md",
    scenes,
  };
}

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
      platformEvidence: sharedPopupGeometryEvidence(
        ["top", "bottom", "left", "right", "inline-start", "inline-end"].flatMap((side) =>
          ["ltr", "rtl"].map((direction) => `156-${part}-${side}-${direction}`),
        ),
      ),
      remaining:
        "The packed renderer, Android API 35 stock Window and retained iPhone Fabric measurements verify edge docking and centering at both popup sizes for all 12 side and direction combinations. The original asserts the literal DOM Popup.style position, top, right, bottom and left values, including empty declarations.",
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
    platformEvidence: sharedPopupGeometryEvidence([`277-${part}`]),
    remaining:
      "The Android API 35 stock Window and retained iPhone Fabric measurements place the public Positioner and Popup at (10, 36) with a 72 by 36 anchor at the window origin. Native uses absolute layout. The original asserts the literal inline transform translate(10px, 36px).",
  };
  addCases(placement, "Positioner conformance", ["uses transform positioning without Viewport"]);
  if (part !== "Combobox" && part !== "Select") {
    addCases(registration, "Positioner conformance", ["uses top/left positioning with Viewport"]);
    addCases(
      {
        ...registration,
        platformEvidence: sharedPopupGeometryEvidence([`302-${part}`]),
        remaining:
          "Two stock activations mount and remove Viewport. Android API 35 Window measurements preserve the same trigger, Positioner and Popup. The retained iPhone Fabric captures preserve Positioner identity. Both measure (10, 36) through all three states. The original asserts inline translate(10px, 36px), then an empty transform and top of 36px while Viewport is mounted, then the original translate again.",
      },
      "Positioner conformance",
      ["updates positioning when Viewport mounts and unmounts"],
    );
  }
}

module.exports = { sharedCases, sharedGaps, nativeContracts, popupCompletionWindowCases };
