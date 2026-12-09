const { touchScrollLockTitles } = require("#collection-gaps");
const ts = require("typescript-js");
const { callName, findAll } = require("#upstream");
const selectFocusEvidence = require("#select-focus-observations");
const selectHoverFocusEvidence = require("#select-hover-focus-observations");
const selectHoverResiduals = new Map(
  selectHoverFocusEvidence.cases.map(({ id, remaining }) => [id, remaining]),
);

const popupPath = "select/popup/SelectPopup.test.tsx";
const triggerPath = "select/trigger/SelectTrigger.test.tsx";
const rootPath = "select/root/SelectRoot.test.tsx";
const itemPath = "select/item/SelectItem.test.tsx";
const alignmentFixture = "select-alignment.native.test.tsx";
const highlightFixture = "select-highlight.native.test.tsx";
const focusRoutingFixture = "select-focus-routing.native.test.tsx";

// Generated tests sit one directory below this catalog and use the same packed modules as Select.
const nativeModule = (path) => `../../../../../../../npm/@rnbase-ui/react/dist/native/${path}`;
const storeBehavior = {
  coverageScope: "native-internal",
  only: [
    "publishes synchronized values in a single store transaction",
    "provides setOpen to a descendant ref callback on the first commit",
    "synchronizes an updated disabled prop after descendant ref callbacks",
  ].map((title) => `select store synchronization › ${title}`),
  importReplacements: {
    "./root/SelectRootContext": nativeModule("select/root/SelectRootContext.js"),
    "./store": nativeModule("select/store.native.js"),
    "../internals/createBaseUIEventDetails": nativeModule("internals/createBaseUIEventDetails.js"),
    "../internals/reasons": nativeModule("internals/reasons.js"),
  },
  sourceEdits(source) {
    const edit = (node, replacement) => [node.getStart(source), node.end, replacement];
    const [hover, click] = ["user.hover", "element.click"].map((name) => {
      const matches = findAll(
        source,
        (node) => ts.isCallExpression(node) && callName(node.expression) === name,
      );
      if (matches.length !== 1) throw new Error(`Review the Select store fixture's ${name}`);
      return matches[0];
    });
    const [clicked] = findAll(source, (node) => {
      return (
        ts.isVariableStatement(node) &&
        node.declarationList.declarations[0]?.name.getText(source) === "clicked"
      );
    });
    const [item] = clicked
      ? findAll(clicked.parent, (node) => {
          return ts.isJsxOpeningElement(node) && node.tagName.getText(source) === "Select.Item";
        })
      : [];
    const itemRef = item?.attributes.properties.find((prop) => prop.name?.text === "ref")
      ?.initializer?.expression;
    const firstRefStatement = itemRef?.body?.statements?.[0];
    if (!firstRefStatement) throw new Error("Review the Select store ref fixture");
    return [
      [
        0,
        0,
        'import { fireEvent } from "@testing-library/react-native";\nimport { collectionKeyEvent } from "#collection-fixture";\n',
      ],
      [clicked.end, clicked.end, "\n    let pressItem;\n    let itemHost;"],
      [
        item.tagName.end,
        item.tagName.end,
        `
                  render={(props) => {
                    pressItem = props.onPress;
                    return <Pressable {...props} />;
                  }}`,
      ],
      [
        firstRefStatement.getStart(source),
        firstRefStatement.getStart(source),
        "itemHost = element;\n",
      ],
      edit(
        click,
        'pressItem(collectionKeyEvent({ pointerType: "mouse", target: element, currentTarget: element }))',
      ),
      edit(
        hover.parent.parent,
        `const item = ${hover.arguments[0].getText(source)};
    await fireEvent(item, "pointerMove", collectionKeyEvent({
      pointerType: "mouse", movementX: 1, target: itemHost, currentTarget: itemHost,
    }));
    expect(item).toHaveProp("data-highlighted", "");`,
      ),
    ];
  },
};

const popupAlignment = [
  "aligns the selected item with the trigger inline start in ltr",
  "aligns the selected item with the trigger inline start in ltr when popup padding shifts the item text",
  "aligns the selected item with the trigger inline end in rtl",
  "aligns the popup with the trigger inline end in rtl when no selected item text is available",
  "keeps item text aligned with the trigger after reopening",
  "rtl alignment › aligns the selected item with the trigger inline end on first open in the docs-style rtl layout",
].map((title) => `<Select.Popup /> › ${title}`);
const rootAlignment = [
  "aligns the first selected item with the trigger when alignItemWithTrigger is active",
  "anchors to the first selected item when opened with the keyboard",
].map((title) => `<Select.Root /> › prop: multiple › ${title}`);
const firstAlignedHighlight =
  "<Select.Root /> › prop: highlightItemOnHover › highlights the first item after opening when alignItemWithTrigger is active and no value is selected";
const popupTransforms =
  "<Select.Popup /> › restores transform-related inline styles after measurement";
const windowResize =
  "<Select.Popup /> › aligned popup scroll resizing › closes the aligned popup when the window is resized";
const touchPositioning =
  "<Select.Root /> › scroll locking › interaction type tracking (openMethod) › keeps touch positioning during the close transition";
const touchReopen =
  "<Select.Root /> › scroll locking › interaction type tracking (openMethod) › keeps touch interaction type when reopening quickly after close";
const touchReposition =
  "<Select.Root /> › scroll locking › interaction type tracking (openMethod) › recomputes positioning before the popup becomes visible again after touch dismiss";
const rtlCustomAnchor =
  "<Select.Popup /> › rtl alignment › seeds anchor width from the custom anchor on first open";
const retainedOptionFocus =
  "<Select.Root /> › prop: actionsRef › does not leave a tabbable option while closed and kept mounted after tabbing out";
const restoreOpener =
  "<Select.Root /> › select inside popover › returns focus to the opener when a select is opened programmatically inside a popover";
// Rows verified on the installed Fabric apps in testing/device/select-installed.
const installed = (
  line,
  title,
  scene,
  platform = "android-and-ios-fabric",
  receipt = "receipt",
) => ({
  line,
  title,
  platformEvidence: {
    platform,
    status: "passed",
    receipt: `../device/select-installed/${receipt}.json`,
    scene,
  },
});
// Android reruns that have a failing Android control, mostly in the pointer-event host.
const installedAndroid = (line, title, scene) =>
  installed(line, title, scene, "android-fabric-api-36", "android-pointer");
// iOS rows that need View focus, run in a host with enableImperativeFocus.
const installedIosFocus = (line, title, scene) => ({
  line,
  title,
  platformEvidence: {
    platform: "ios-fabric-imperative-focus",
    status: "passed",
    receipt: "../device/select-focus-ios/receipt.json",
    scene,
  },
});
// Android key, focus and mouse-drag rows replayed in testing/device/select-keys-android.
const installedKeys = (line, title, scene) => ({
  line,
  title,
  platformEvidence: {
    platform: "android-fabric-api-36",
    status: "passed",
    receipt: "../device/select-keys-android/receipt.json",
    scene,
  },
});
const installedKeyCases = [
  "popup-49",
  "popup-96",
  "popup-1734",
  "root-2906",
  "root-3120",
  "root-3150",
  "root-6198",
  "root-7195",
  "root-7419",
  "trigger-29",
  "trigger-72",
];
const triggerSides = [
  "sets data-popup-side to the current popup side",
  "sets data-popup-side to the resolved side when alignItemWithTrigger is active",
].map((title) => `<Select.Trigger /> › style hooks › ${title}`);

const filterPath = "select/filter-root/SelectFilterRoot.test.tsx";
const screenReaderPath = "select/filter-root/SelectFilterRoot.screenReaderPress.test.tsx";
const labelPath = "select/label/SelectLabel.test.tsx";
const positionerPath = "select/positioner/SelectPositioner.test.tsx";
const earlyScroll =
  "<Select.Popup /> › does not resize the positioner when the list scrolls before the popup is placed";
const listOwnsScroll =
  "<Select.Popup /> › aligned popup scroll resizing › ignores scroll events bubbling to the popup while a Select.List owns scrolling";
const closedCoordinates =
  "<Select.Positioner /> › kept-mounted positioner › does not retain stale coordinates while closed";
const viewportFixture = "select-viewport.native.test.tsx";
const alignedHover =
  "<Select.Root /> › item-aligned popup interaction › does not move the popup or its list when hovering items at its edges";
const alignedGrowth =
  "<Select.Root /> › item-aligned popup interaction › keeps the highlighted item visible while keyboard navigation grows the popup";
const replacedOptions = [
  "resets aligned positioning after controlled value reset and option replacement",
  "resets aligned positioning when value reset, option replacement, and controlled open happen together",
  "resets aligned positioning when a stale controlled value, option replacement, and controlled open happen together",
].map((title) => `<Select.Root /> › dynamic items › ${title}`);
const formFixture = "select-form-state.native.test.tsx";
const embeddedFixture = "select-embedded.native.test.tsx";
const selectionsFixture = "select-selection.native.test.tsx";
const heldMouseFixture = "select-held-mouse.native.test.tsx";
const triggerReleaseFixture = "select-trigger-release.native.test.tsx";
const heldDragInstant =
  "<Select.Popup /> › data-instant › is absent when a drag from the trigger releases on an item";
const genericVirtualClick =
  "<Select.Item /> › should ignore an unhighlighted item with a generic virtual click";
const heldItems = [
  "should not select an item on quick mouseup when showing a placeholder (no null item)",
  "should not select an unselected item within the selected delay when aligned with the trigger",
  "should call onClick when selecting via drag-to-select (mousedown on trigger, mouseup on item)",
  "does not fire click handlers on a disabled item during drag-to-select",
  "should not select a disabled item via drag-to-select",
  "should accumulate drag-to-select movement across items",
  "should select via drag-to-select when hover highlighting is disabled",
  "focuses the selected item after drag-to-select so arrow navigation continues from it",
  "should not treat small pointer movement as drag-to-select",
  "should allow small pointer movement to select after the opening delay",
  "should ignore an opening click that did not start on the item",
].map((title) => `<Select.Item /> › quick selection › ${title}`);
const heldTrigger = [
  "ignores a later release when the opening press was released immediately",
  "keeps the popup open when the press slips up to 5px off the trigger",
  "closes the popup when the press is dragged off the trigger and released",
  "keeps the popup open when the press is released inside a popup in a shadow root",
].map((title) => `<Select.Trigger /> › releasing the opening press › ${title}`);
const heldFilter =
  "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › drag to select › keeps focus on the input after drag-to-select";
const heldNested = [
  "dismisses the popover with one outside press after reopening an aligned select",
  "dismisses the popover after reopening a selected aligned select",
  "does not consume the next outside press after a native drag from a modal select trigger outside all popups",
].map((title) => `<Select.Root /> › select inside popover › ${title}`);
const nativeTouchRelease =
  "<Select.Item /> › quick selection › should not select on mouseup that follows a touch interaction";
const nativeClickCancellation =
  "<Select.Item /> › quick selection › should not select item when onClick calls preventBaseUIHandler during drag-to-select";
const exitFixture = "select-exit.native.test.tsx";
const lifecycleFixture = "select-popup-lifecycle.native.test.tsx";
const exits =
  "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › query lifecycle › keeps externally filtered options while the popup animates out";
const interruptedExit =
  "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › closing › opens at the selected option when reopened during the exit animation";
const clearedQueryExit =
  "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › closing › does not highlight the selected option during the exit after the query was cleared";
const inputDuringExit =
  "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › typing on the closed trigger › does not select a matching item when typing in the input while it animates out";
const initialClose =
  "<Select.Root /> › closing before the popup attaches › finishes closing when a layout effect closes it on mount";
const disabledTrigger = "<Select.Trigger /> › disabled state › cannot be focused when disabled";
const screenReader = [
  "does not highlight an option after an ordinary mouse press",
  "selects an unhighlighted option pressed from the screen reader cursor",
].map((title) => `<Select.FilterProvider /> with a screen reader press › ${title}`);
const screenReaderOpen =
  "<Select.FilterProvider /> with a screen reader press › opens the popup, focuses the input, and highlights the first option";
const {
  selectListKeyRegistrations,
  selectFilterTabEvidence,
} = require("#filterable-list-focus-cases");
const filteredFocus = selectListKeyRegistrations.filter(
  ({ line }) => line === 1480 || line === 1492,
);
const filteredTab =
  "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › focus › closes and moves focus past the popup on Tab from a $name select";
const filterListClass =
  "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › resolves a function className on the list alongside scroll arrows";
const toolbarKeys =
  "<Select.Popup /> › keeps arrow keys inside the popup when the trigger lives in a toolbar";
const fieldFocus = selectFocusEvidence.neighborDeclarations.map(({ title }) => title);
const triggerFocus = [
  "closes an aligned popup when focus lands on the trigger so it is not obscured",
  "keeps a non-aligned popup open when focus lands on the trigger",
].map((title) => `<Select.Trigger /> › ${title}`);
const filterViewport = [
  "keyboard › scrolls the selected option into view on open",
  "scroll arrows › hides the down arrow once the filtered list no longer scrolls",
].map((title) => `<Select.FilterProvider><Select.Root/></Select.FilterProvider> › ${title}`);
const filteredForm =
  "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › forms › serializes the value through itemToStringValue while the selected option is filtered out";
const rootViewport = [
  "prop: multiple › scrolls the first selected item into view on open",
  "scroll arrows › normalizes overlapping fractional scroll ranges when toggling scroll arrow visibility",
  "prop: actionsRef › clears scroll arrow visibility when manually unmounted (strict: %s)",
].map((title) => `<Select.Root /> › ${title}`);
const scrollArrowExit =
  "<Select.Root /> › scroll arrows › keeps a scroll arrow mounted while its exit animation runs";
const rootEmbedded = [
  "does not dismiss when pressing portalled content inside the popup but outside the list",
  "select inside popover › keeps a modal popover open when choosing a non-modal aligned select item",
  "select inside popover › does not bubble Escape from a non-modal select to the popover",
].map((title) => `<Select.Root /> › ${title}`);
const popupEmbedded = [
  "moves focus into the items when the boundary item is already highlighted",
  "passes the keyboard close type of an item press to a finalFocus function",
].map((title) => `<Select.Popup /> › ${title}`);
const rootHighlight = [
  "prop: multiple › keeps the active index on a deselected item in multiple mode",
  "prop: onItemHighlighted › reports the highlighted value and index with the reason for each change",
  "opening › does not carry an ArrowUp opening over to a later pointer opening",
  "prop: highlightItemOnHover › does not remove highlight when mousing out of popup when disabled",
  "closing › keeps the highlight on the item while the popup animates out",
].map((title) => `<Select.Root /> › ${title}`);
const touchHighlight =
  "<Select.Root /> › scroll locking › interaction type tracking (openMethod) › keeps the selected item highlighted when reopening after a touch-driven mouseleave";
function selectFocusRows(ids, receipt) {
  return selectFocusEvidence.cases
    .filter(({ id }) => ids.includes(id))
    .map(({ id, line, title }) => ({
      line,
      title,
      platformEvidence: {
        platform: "android-jvm-api-35",
        status: "passed",
        nativeFile: "select-focus-window.native.test.tsx",
        scene: id,
        receipt,
      },
    }));
}
const itemFocus = selectFocusRows(
  ["item-152", "item-220", "item-281"],
  "android-focus-scope/select-focus.md",
);
const fieldValidation = selectFocusRows(
  ["root-4399", "root-4447", "root-4533"],
  "android-focus-scope/select-field-validity.json",
);

const rootForm = [
  "prop: disabled › sets the disabled state",
  "prop: disabled › updates the disabled state when the disabled prop changes",
  "prop: readOnly › sets the readOnly state",
  "prop: readOnly › opens the popup when clicked",
  "prop: readOnly › marks the listbox as readonly when rendered with Select.List",
  "prop: itemToStringValue › does not invoke itemToStringValue with the value array in multiple mode",
  "with Field.Root parent › should receive name prop from Field.Root",
  "with Field.Root parent › applies the root id to the trigger",
  "Form › revalidates immediately after form submission errors",
  "Field › [data-dirty]",
  "Field › [data-filled] › adds [data-filled] attribute when filled",
  "Field › Select.Label focuses trigger without opening",
  "Field › Field.Label links to trigger and focuses it",
  "Field › Field.Label links to trigger when trigger has an explicit id",
  "prop: multiple › does not mark the hidden input as required when selection exists",
].map((title) => `<Select.Root /> › ${title}`);
const serializeEmptyMultiple =
  "<Select.Root /> › prop: multiple › should serialize empty array as empty string in multiple mode";

const touchScrollLock = touchScrollLockTitles.Select;
const scrollLockFixture = "select-touch-scroll-lock.native.test.tsx";
const dedicatedCases = {
  [popupPath]: {
    [alignmentFixture]: [...popupAlignment, popupTransforms, windowResize, rtlCustomAnchor],
    [embeddedFixture]: [
      installedKeys(96, popupEmbedded[0], "popup_96"),
      installedKeys(1734, popupEmbedded[1], "popup_1734"),
    ],
    [focusRoutingFixture]: [installedKeys(49, toolbarKeys, "popup_49")],
    [heldMouseFixture]: [heldDragInstant],
    [viewportFixture]: [earlyScroll, listOwnsScroll],
    [formFixture]: [
      "<Select.Popup /> › places aria attributes on Select.List instead if it is present",
    ],
  },
  [positionerPath]: { [alignmentFixture]: [closedCoordinates] },
  [triggerPath]: {
    [alignmentFixture]: [
      installed(377, triggerSides[0], "side-right"),
      installedAndroid(405, triggerSides[1], "side-aligned"),
      installedKeys(29, triggerFocus[0], "trigger_29"),
      installedKeys(72, triggerFocus[1], "trigger_72"),
    ],
    [selectionsFixture]: [
      {
        line: 217,
        title: disabledTrigger,
        platformEvidence: {
          platform: "android-jvm-api-35",
          status: "passed",
          scene: "disabled-trigger-217",
          nativeFile: "select-focus-window.native.test.tsx",
          receipt: "android-focus-scope/select-focus.md",
        },
      },
    ],
    [triggerReleaseFixture]: [
      installedAndroid(142, heldTrigger[0], "release-later"),
      ...heldTrigger.slice(1),
    ],
  },
  [filterPath]: {
    [viewportFixture]: [
      installed(838, filterViewport[0], "filter-scroll"),
      filterViewport[1],
      filterListClass,
    ],
    [formFixture]: [filteredForm],
    [exitFixture]: [exits, interruptedExit, clearedQueryExit, inputDuringExit],
    [focusRoutingFixture]: [
      ...filteredFocus,
      { line: 1169, title: filteredTab, platformEvidence: selectFilterTabEvidence[1169] },
    ],
    [heldMouseFixture]: [installedKeys(1259, heldFilter, "filter_1259")],
  },
  [itemPath]: {
    [highlightFixture]: itemFocus,
    [selectionsFixture]: [nativeTouchRelease, nativeClickCancellation],
    [heldMouseFixture]: [
      genericVirtualClick,
      ...heldItems.slice(0, 7),
      installedKeys(956, heldItems[7], "item_956"),
      ...heldItems.slice(8),
    ],
  },
  [screenReaderPath]: {
    [selectionsFixture]: screenReader,
    [focusRoutingFixture]: [screenReaderOpen],
  },
  [rootPath]: {
    [scrollLockFixture]: touchScrollLock,
    [alignmentFixture]: [
      installedAndroid(6406, rootAlignment[0], "first-selected"),
      installedKeys(6459, rootAlignment[1], "root_6459"),
      installedKeys(7135, firstAlignedHighlight, "root_7135"),
      touchPositioning,
      touchReopen,
      touchReposition,
    ],
    [exitFixture]: [initialClose],
    [viewportFixture]: [
      ...rootViewport,
      scrollArrowExit,
      installedAndroid(5185, replacedOptions[0], "replace-closed"),
      installedAndroid(5247, replacedOptions[1], "replace-reset"),
      installedAndroid(5315, replacedOptions[2], "replace-stale"),
      alignedHover,
      installedKeys(7358, alignedGrowth, "root_7358"),
    ],
    [embeddedFixture]: [
      installed(1234, rootEmbedded[0], "portalled"),
      installed(2869, rootEmbedded[1], "popover-modal"),
      installedKeys(2906, rootEmbedded[2], "root_2906"),
      installedIosFocus(2943, restoreOpener, "opener"),
      installedAndroid(2760, heldNested[0], "popover-gala"),
      installedAndroid(2808, heldNested[1], "popover-reopen"),
      installedAndroid(2996, heldNested[2], "popover-drag"),
    ],
    [formFixture]: [
      installedKeys(3120, rootForm[0], "root_3120"),
      installedKeys(3150, rootForm[1], "root_3150"),
      ...rootForm.slice(2, 11),
      installedIosFocus(4652, rootForm[11], "select-label"),
      ...rootForm.slice(12),
      ...fieldValidation,
      serializeEmptyMultiple,
    ],
    [highlightFixture]: [
      installedKeys(6198, rootHighlight[0], "root_6198"),
      rootHighlight[1],
      installedKeys(7419, rootHighlight[2], "root_7419"),
      installedKeys(7195, rootHighlight[3], "root_7195"),
      ...rootHighlight.slice(4),
      touchHighlight,
    ],
    [focusRoutingFixture]: fieldFocus,
    [lifecycleFixture]: [
      "<Select.Root /> › prop: actionsRef › unmounts the select when the `unmount` method is called",
      installedKeys(2525, retainedOptionFocus, "root_2525"),
      "<Select.Root /> › closing › does not notify the interactions of a close that onOpenChange cancels",
    ],
  },
  [labelPath]: {
    [formFixture]: [
      "<Select.Label /> › prop: render › labels the trigger with the id of the render element",
    ],
  },
};

const residual = (file, titles, remaining) =>
  titles.map((title) => ({ file: `src/${file}`, title, remaining }));
const viewportLayout =
  "Checks native ScrollView layout and scroll events and the resulting scroll command or arrow state. Physical offsets and native scroll delivery remain unverified.";
const formData =
  "Checks serialized values in the native Form callback. The hidden HTML input and direct DOM serialization remain browser-specific.";
const readOnly =
  "Checks read-only state or refused selection through the public native hosts. The original aria-readonly attribute has no React Native projection.";
const labelFocus =
  "A native Field.Label press opens the list and focuses it, in the renderer and on an installed Android app (select-state root_4676, root_4707). The literal HTML `for` and `id` attributes remain browser-specific.";

const behaviorResiduals = [
  ...selectFocusEvidence.cases
    .filter(
      ({ id }) =>
        !installedKeyCases.includes(id) &&
        ![...itemFocus, ...fieldValidation].some(
          ({ platformEvidence }) => platformEvidence.scene === id,
        ),
    )
    .map(({ id, file, title, remaining, platformEvidence }) => ({
      file,
      title,
      remaining: selectHoverResiduals.get(id) ?? remaining,
      ...(platformEvidence && { platformEvidence }),
    })),
  ...residual(
    rootPath,
    touchScrollLock,
    "Stock ReactFabric touch delivery holds the containing iOS scroll view for a 380-point modal and leaves a 240-point one free on a 390-point viewport. The retained iPhone replay measured the corresponding page offsets. Browser document lock state, Android and physical devices remain open.",
  ),
  ...[
    [
      274,
      "Stock text hosts share their left edge. The source's DOM bounds and literal data-side remain browser-specific.",
    ],
    [
      336,
      "Stock text hosts share their left edge with the measured 24-point popup inset. CSS box sizing, DOM bounds and literal data-side remain browser-specific.",
    ],
    [
      410,
      "The Android Window and retained iPhone Fabric measurements align the right edge of unequal text hosts. Native pads the RTL trigger using the physical placement from the retained fixture. The source's CSS direction, logical padding, DOM bounds and literal data-side remain browser-specific.",
    ],
    [
      472,
      "With no ItemText and no selected value, the stock Positioner and trigger share their right edge. The DOM rectangles and literal data-side remain browser-specific.",
    ],
    [
      528,
      "A stock mouse open, Window Escape and stock item click exercise three mounted alignments, including the selected Banana text. DOM rectangles and literal aria-expanded and data-side remain browser-specific.",
    ],
    [
      749,
      "A stock mouse press opens the Arabic list once and aligns the unequal text hosts at their right edges. The renderer projects both styles of the grid to a Yoga row and exercises the padding and popup width changes. CSS grid, custom-property sizing, DOM bounds and literal data-side remain browser-specific.",
    ],
  ].map(([line, remaining], index) => ({
    ...residual(popupPath, [popupAlignment[index]], remaining)[0],
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "select-text-alignment-window.native.test.tsx",
      receipt: "android-focus-scope/select-text-alignment.md",
      scenes: [`select-popup-alignment-${line}`],
    },
  })),
  ...residual(
    popupPath,
    [windowResize],
    "Closes a measured item-aligned popup on the native Dimensions notification and checks the window-resize reason. On an installed Android app a display size change closes the aligned popup with that reason (testing/device/select-state-android, popup_1711). The initial bottom pin is not reproduced there: that fixture's popup sits above the window bottom.",
  ),
  ...residual(
    popupPath,
    [rtlCustomAnchor],
    "Checks the custom host's 240-point width in the first public sideOffset calculation and compares the aligned RTL text edges. The browser --anchor-width property and device-side layout remain unverified.",
  ),
  ...residual(
    rootPath,
    [touchPositioning],
    "A finger tap on the installed Android app opens and closes the popup, and the positioner keeps its measured bounds through a retained ending phase; see testing/device/select-state-android. The source reads the computed CSS position 'absolute', which has no installed native observation.",
  ),
  ...residual(
    rootPath,
    [touchReopen],
    "Checks the original rapid touch open, close and reopen sequence across a retained native exit. The popup keeps its offset side and scroll host, and a subsequent mouse open overlaps the trigger. Browser document scroll locking and physical pointer delivery remain unverified.",
  ),
  ...residual(
    rootPath,
    [touchReposition],
    "On the installed Android app a finger dismissal and reopen returns the popup to the top side, the same bounds and a list over 200 points; see testing/device/select-state-android. The source also reads the closed positioner's CSS opacity 0 and its removal before reveal: the installed check that the closed list is hidden still passes when the positioner never hides, so that gate is checked only by the renderer.",
  ),
  ...residual(
    filterPath,
    [exits],
    "The renderer holds the native ending phase with preventUnmountOnClose and finishes it with the public unmount action. The browser holds and finishes a CSS exit animation.",
  ),
  ...residual(
    filterPath,
    [interruptedExit],
    "The renderer reopens a popup retained by the public close opt-out, verifies the cleared query and selected highlight, and tracks the focus request. CSS exit timing and physical focus remain unverified.",
  ),
  ...residual(
    filterPath,
    [clearedQueryExit],
    "Replays typing and Backspace, observes the complete public highlight callback during a retained native exit, and verifies the absence of a highlighted row before public unmount. CSS timing and DOM mutation delivery remain unverified.",
  ),
  ...residual(
    filterPath,
    [inputDuringExit],
    "The renderer fixture reports no focused editor, so it sees focus return to the trigger during retained exit; the installed filter_1318 case keeps it in the input. The replay delivers a queued text edit to the mounted editor, verifies that the query and selection stay unchanged, and selects successfully after reopening. Browser exit-time focus and physical keyboard delivery remain unverified.",
  ),
  ...residual(
    itemPath,
    [genericVirtualClick],
    "An unhighlighted native item ignores the generic detail-zero host click and still accepts an explicit accessibility activation. OS-generated virtual clicks and assistive-technology delivery remain unverified.",
  ),
  ...residual(
    itemPath,
    [heldItems[10]],
    "The renderer replays a compatibility click delivered to the option under the opening pointer. Stock Android sends its click to the common ancestor and Pressability ends at the trigger, so the browser's option-targeted click synthesis remains open.",
  ),
  ...residual(
    triggerPath,
    [heldTrigger[3]],
    "Delivers the (500,500) release to the public popup in a separate native portal destination. A later background release and a stale release on an option cannot cancel or select. Browser Shadow DOM retargeting and hardware hit testing remain unverified.",
  ),
  ...residual(
    itemPath,
    [nativeTouchRelease],
    "On iPhone Fabric, the stock list moves and terminates the option's press responder during a finger pan. The raw touch ends with no click or value change and no option selected. A separate tap commits once. Browser-generated mouseup following touch remains open. See testing/device/popup-touch-highlight-ios.",
  ),
  ...selectFocusEvidence.neighborDeclarations.map(({ file, title, remaining }) => ({
    file,
    title,
    remaining,
  })),
  ...residual(
    screenReaderPath,
    [screenReaderOpen],
    "A TalkBack double tap on the installed Android app opens the popup, focuses the filter and highlights the first option; see testing/device/select-state-android. The input's aria-activedescendant relation to that option is not exposed to Android accessibility, and VoiceOver delivery remains unverified.",
  ),
  ...residual(
    rootPath,
    [rootHighlight[4]],
    "The installed Android app keeps the highlight through a retained ending phase; see testing/device/select-state-android. Mouse movement over another option never reaches the closing list there, so that movement cannot move the highlight is checked only by the renderer.",
  ),
  ...residual(
    screenReaderPath,
    [screenReader[0]],
    "A mouse press on the installed Android app focuses the filter and highlights no option; see testing/device/select-state-android. The absent aria-activedescendant attribute has no native counterpart to observe.",
  ),
  ...residual(
    screenReaderPath,
    [screenReader[1]],
    "Checks an unhighlighted option's native accessibility activation payload, selection callback and dismissal. Actual screen-reader cursor delivery remains unverified.",
  ),
  ...residual(
    filterPath,
    [filterListClass],
    "Checks the resolved className on the native ScrollView while measured scroll makes the up arrow visible. The second generated CSS class and browser scrollbar styling remain browser-specific.",
  ),
  ...residual(
    rootPath,
    [alignedHover],
    "Verifies measured native popup geometry and ScrollView commands at both edges, then checks that ArrowUp still reveals its focus target. Physical mouse movement, platform focus and browser geometry remain unverified.",
  ),
  ...residual(
    rootPath,
    [touchHighlight],
    "On iPhone Fabric, a finger tap selects Item 2 once. Reopening with a finger tap highlights the selected item without another selection. The renderer also delivers a pointer leave. Browser compatibility mouseleave generation remains open. See testing/device/popup-touch-highlight-ios.",
  ),
  ...residual(
    rootPath,
    [rootViewport[1]],
    "The renderer distinguishes the literal offsets 0.4 and 0.2 in the original 0.6-point range. The iPhone rounds both offsets to one device pixel. Its separate pixel-aligned replay verifies the same opposing arrow states on either side of the midpoint.",
  ),
  ...residual(
    rootPath,
    [rootViewport[2]],
    "Both StrictMode rows have real iOS trigger taps before imperative unmount. Controlled-open controls show both arrows at native offset 20, then clear them on the trigger close before the retained list unmounts. An iOS touch opening suppresses the hover-only arrows, so physical mouse opening remains separate.",
  ),
  ...residual(popupPath, [earlyScroll], viewportLayout),
  ...residual(
    popupPath,
    [listOwnsScroll],
    "A delivered popup scroll leaves the measured geometry and list arrows unchanged, while a native Select.List scroll changes the arrows. The aligned resizing fixture separately verifies growth from the owning list. The browser DOM scroll-bubbling path remains browser-specific.",
  ),
  ...residual(
    positionerPath,
    [closedCoordinates],
    "Checks the retained native host is hidden, clears its transform and returns to the coordinate origin. CSS fixed positioning and mobile browser zoom are browser-specific.",
  ),
  ...residual(filterPath, [filteredForm], formData),
  ...residual(rootPath, rootForm.slice(2, 5), readOnly).slice(1),
  ...residual(rootPath, [rootForm[5], rootForm[6], rootForm[14]], formData),
  ...residual(
    rootPath,
    [rootForm[7]],
    "Checks the root's native ID and the label-to-trigger relationship. The HTML label for attribute remains browser-specific.",
  ),
  ...residual(rootPath, rootForm.slice(12, 14), labelFocus),
  ...residual(
    rootPath,
    [serializeEmptyMultiple],
    "Checks that native Form submits a named empty array for the original empty multiple selection. The nameless hidden HTML input and its empty string value remain browser-specific.",
  ),
];

const triggerReleaseContracts = {
  "ignores disjoint releases before the opening contact reaches the background": 1,
  "honors a veto and consumes the release without requesting another close": 1,
  "disarms a %s background release before a later direct release": 3,
  "preserves direct trigger cancel and its native event": 1,
  "lets the direct item release select with its original event before portal bubble": 1,
  "closes a modal popup when the press is released on its backdrop": 1,
  "closes against delayed bounds using the original background release": 1,
  "discards asynchronous bounds after %s": 3,
};
const nativeContracts = {
  "portal-underlay-flattening.native.test.tsx": {
    "keeps the app content under one native view while a modal popup opens and closes": 1,
  },
  [embeddedFixture]: {
    "<Select.Root /> › keeps its list exposed when a second portal of the popup mounts above it": 1,
  },
  [formFixture]: {
    "<Select.Root /> › Field › a Field.Label that is not native focuses the trigger without opening": 1,
  },
  [scrollLockFixture]: {
    "checks the iOS responder at width 370 with modal=true": 1,
    "checks the iOS responder at width 369 with modal=true": 1,
    "checks the iOS responder at width 380 with modal=false": 1,
  },
  [triggerReleaseFixture]: Object.fromEntries(
    Object.entries(triggerReleaseContracts).map(([title, count]) => [
      `<Select.Trigger /> › ${title}`,
      count,
    ]),
  ),
};

// Highlight, Field, exit, alignment, filter and screen-reader rows replayed in
// testing/device/select-state-android, each with a failing control.
const installedState = new Map(
  [
    [popupAlignment[0], 274, "popup_274"],
    [popupAlignment[1], 336, "popup_336"],
    [popupAlignment[2], 410, "popup_410"],
    [popupAlignment[3], 472, "popup_472"],
    [popupAlignment[4], 528, "popup_528"],
    [rootViewport[2], 2450, "root_2450"],
    [touchPositioning, 2109, "root_2109"],
    [touchReposition, 2201, "root_2201"],
    [fieldFocus[0], 4247, "root_4247"],
    [fieldFocus[1], 4288, "root_4288"],
    [inputDuringExit, 1318, "filter_1318"],
    [rootHighlight[1], 7019, "root_7019"],
    [alignedHover, 7326, "root_7326"],
    [interruptedExit, 490, "filter_490"],
    [clearedQueryExit, 527, "filter_527"],
    [exits, 1517, "filter_1517"],
    [screenReader[1], 98, "reader_98"],
  ].map(([title, line, scene]) => [
    title,
    {
      line,
      title,
      platformEvidence: {
        platform: "android-fabric-api-36",
        status: "passed",
        receipt: "../device/select-state-android/receipt.json",
        scene,
      },
    },
  ]),
);
for (const [title, line, scene] of [
  [touchScrollLock[0], 2344, "scroll-select-wide"],
  [touchScrollLock[1], 2369, "scroll-select-narrow"],
]) {
  installedState.set(title, {
    line,
    title,
    platformEvidence: {
      platform: "android-fabric-api-36",
      status: "passed",
      receipt: "../device/combobox-rows-android/observations.json",
      scene,
      note: "Rests on the measured page offset on Android and iPhone, not on document scroll-lock styles.",
      ios: {
        status: "passed",
        receipt: "../device/select-ios-page-scroll/repair/trigger-observations.json",
      },
    },
  });
}
for (const fixtures of Object.values(dedicatedCases)) {
  for (const [fixture, rows] of Object.entries(fixtures)) {
    fixtures[fixture] = rows.map((row) => installedState.get(row.title ?? row) ?? row);
  }
}

module.exports = {
  dedicatedCases,
  behaviorResiduals: behaviorResiduals.filter(({ title }) => !installedState.has(title)),
  storeBehavior,
  nativeContracts,
};
