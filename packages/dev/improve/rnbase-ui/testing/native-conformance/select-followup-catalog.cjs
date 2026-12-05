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
const triggerSides = [
  "sets data-popup-side to the current popup side",
  "sets data-popup-side to the resolved side when alignItemWithTrigger is active",
].map((title) => `<Select.Trigger /> › style hooks › ${title}`);

const keyboardCases = {
  [rootPath]: ["<Select.Root /> › dynamic items › skips null items when navigating"],
};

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
const filteredFocus = [
  "moves a typed character into the input",
  "moves a character typed on a focused option into the input",
].map(
  (title) =>
    `<Select.FilterProvider><Select.Root/></Select.FilterProvider> › screen reader focus on the list › ${title}`,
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
const itemFocus = selectFocusEvidence.cases
  .filter(({ id }) => ["item-152", "item-220", "item-281"].includes(id))
  .map(({ id, line, title }) => ({
    line,
    title,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "select-focus-window.native.test.tsx",
      scene: id,
      receipt: "android-focus-scope/select-focus.md",
    },
  }));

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
const fieldValidation = [
  "prop: validateMode=onSubmit",
  "prop: validationMode=onChange",
  "prop: validationMode=onBlur",
].map((title) => `<Select.Root /> › Field › ${title}`);
const serializeEmptyMultiple =
  "<Select.Root /> › prop: multiple › should serialize empty array as empty string in multiple mode";

const touchScrollLock = touchScrollLockTitles.Select;
const scrollLockFixture = "select-touch-scroll-lock.native.test.tsx";
const dedicatedCases = {
  [popupPath]: {
    [alignmentFixture]: [...popupAlignment, popupTransforms, windowResize, rtlCustomAnchor],
    [embeddedFixture]: popupEmbedded,
    [focusRoutingFixture]: [toolbarKeys],
    [heldMouseFixture]: [heldDragInstant],
    [viewportFixture]: [earlyScroll, listOwnsScroll],
    [formFixture]: [
      "<Select.Popup /> › places aria attributes on Select.List instead if it is present",
    ],
  },
  [positionerPath]: { [alignmentFixture]: [closedCoordinates] },
  [triggerPath]: {
    [alignmentFixture]: [...triggerSides, ...triggerFocus],
    [selectionsFixture]: [disabledTrigger],
    [triggerReleaseFixture]: heldTrigger,
  },
  [filterPath]: {
    [viewportFixture]: [...filterViewport, filterListClass],
    [formFixture]: [filteredForm],
    [exitFixture]: [exits, interruptedExit, clearedQueryExit, inputDuringExit],
    [focusRoutingFixture]: [...filteredFocus, filteredTab],
    [heldMouseFixture]: [heldFilter],
  },
  [itemPath]: {
    [highlightFixture]: itemFocus,
    [selectionsFixture]: [nativeTouchRelease, nativeClickCancellation],
    [heldMouseFixture]: [genericVirtualClick, ...heldItems],
  },
  [screenReaderPath]: {
    [selectionsFixture]: screenReader,
    [focusRoutingFixture]: [screenReaderOpen],
  },
  [rootPath]: {
    [scrollLockFixture]: touchScrollLock,
    [alignmentFixture]: [
      ...rootAlignment,
      firstAlignedHighlight,
      touchPositioning,
      touchReopen,
      touchReposition,
    ],
    [exitFixture]: [initialClose],
    [viewportFixture]: [
      ...rootViewport,
      scrollArrowExit,
      ...replacedOptions,
      alignedHover,
      alignedGrowth,
    ],
    [embeddedFixture]: [...rootEmbedded, restoreOpener, ...heldNested],
    [formFixture]: [...rootForm, ...fieldValidation, serializeEmptyMultiple],
    [highlightFixture]: [...rootHighlight, touchHighlight],
    [focusRoutingFixture]: fieldFocus,
    [lifecycleFixture]: [
      "<Select.Root /> › prop: actionsRef › unmounts the select when the `unmount` method is called",
      retainedOptionFocus,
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
  "Checks the native label association and the trigger focus request. HTML label default activation and physical focus remain unverified.";

const behaviorResiduals = [
  ...selectFocusEvidence.cases
    .filter(({ id }) => !itemFocus.some(({ platformEvidence }) => platformEvidence.scene === id))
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
    rootPath,
    [rootAlignment[0]],
    "Checks the first selected item's highlight and center alignment after delivered native measurements. Physical viewport and browser layout remain unverified.",
  ),
  ...residual(
    rootPath,
    [rootAlignment[1]],
    "Checks keyboard opening and the first selected highlight through native event replay. Hardware key routing and browser layout remain unverified.",
  ),
  ...residual(
    rootPath,
    [firstAlignedHighlight],
    "Checks the first option highlight after mouse opening and verified native overlap. Physical mouse-down timing and device alignment remain unverified.",
  ),
  ...residual(
    popupPath,
    [windowResize],
    "Closes a measured item-aligned popup on the native Dimensions notification and checks the window-resize reason. The initial CSS bottom pin and a physical window resize remain unverified.",
  ),
  ...residual(
    popupPath,
    [rtlCustomAnchor],
    "Checks the custom host's 240-point width in the first public sideOffset calculation and compares the aligned RTL text edges. The browser --anchor-width property and device-side layout remain unverified.",
  ),
  ...residual(
    rootPath,
    [touchPositioning],
    "Checks the absolute positioning, resolved side and transform through a retained native ending phase with a touch payload. Physical touch dispatch and browser CSS animation timing remain unverified.",
  ),
  ...residual(
    rootPath,
    [touchReopen],
    "Checks the original rapid touch open, close and reopen sequence across a retained native exit. The popup keeps its offset side and scroll host, and a subsequent mouse open overlaps the trigger. Browser document scroll locking and physical pointer delivery remain unverified.",
  ),
  ...residual(
    rootPath,
    [touchReposition],
    "Replays touch dismissal and the zero-size layout observed on iOS when hidden. Reopening waits for the new anchor measurement before revealing the popup at the expected top offset. The physical reopen, actual viewport height and CSS animation remain unverified.",
  ),
  ...residual(
    rootPath,
    [retainedOptionFocus],
    "Forwards Tab from the focused native option, checks the public close reason and non-focusable retained hosts, and verifies that the following editor keeps its fixture focus through unmount. Physical Tab traversal and browser tabindex remain unverified.",
  ),
  ...residual(
    rootPath,
    [restoreOpener],
    "Checks the selected value, parent popup and native opener focus command after replaying PortalHost focus capture. Platform focus delivery remains unverified.",
  ),
  ...residual(
    triggerPath,
    [triggerSides[0]],
    "Checks side resolution with native measurements and clears it using the native outside-press backdrop. Browser document and physical outside-hit delivery remain unverified.",
  ),
  ...residual(
    triggerPath,
    [triggerSides[1]],
    "Checks the fallback side and overlapping alignment against delivered native measurements. Native layout and physical mouse delivery remain unverified.",
  ),
  ...residual(
    triggerPath,
    [disabledTrigger],
    "Checks the original disabled hook and focus eligibility on the actual native host. Hardware Tab and platform focus remain unverified.",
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
    "Focus returns to the native trigger during retained exit. The replay delivers a queued text edit to the mounted editor, verifies that the query and selection stay unchanged, and selects successfully after reopening. Browser exit-time focus and physical keyboard delivery remain unverified.",
  ),
  ...residual(
    itemPath,
    [genericVirtualClick],
    "An unhighlighted native item ignores the generic detail-zero host click and still accepts an explicit accessibility activation. OS-generated virtual clicks and assistive-technology delivery remain unverified.",
  ),
  ...residual(
    itemPath,
    [heldItems[7]],
    "A mounted Android API 35 window delivers the trigger press and held mouse movement with hover highlighting disabled. Releasing on two selects it and gives it input focus. ArrowDown reaches three without changing the selection. Installed Fabric, physical mouse and keyboard delivery, iOS focus, and browser DOM event delivery remain open. See android-focus-scope/select-focus.md.",
  ),
  ...residual(
    itemPath,
    [heldItems[10]],
    "The renderer replays a compatibility click delivered to the option under the opening pointer. Stock Android sends its click to the common ancestor and Pressability ends at the trigger, so the browser's option-targeted click synthesis remains open.",
  ),
  ...residual(
    triggerPath,
    [heldTrigger[0]],
    "Releases immediately on the trigger at (150,120), then delivers the stale release at (10,10) to a separate background host. Hardware and compatibility mouse event delivery remain unverified.",
  ),
  ...residual(
    triggerPath,
    [heldTrigger[3]],
    "Delivers the (500,500) release to the public popup in a separate native portal destination. A later background release and a stale release on an option cannot cancel or select. Browser Shadow DOM retargeting and hardware hit testing remain unverified.",
  ),
  ...residual(
    filterPath,
    [heldFilter],
    "Replays the held mouse release on Germany and verifies selection while the filter input retains fixture focus. Hardware pointer and focus delivery remain unverified.",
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
    "Activation of the native accessibility host opens the popup, moves focus to the filter and exposes the first option's ID. Delivery from platform assistive technology remains unverified.",
  ),
  ...residual(
    filterPath,
    filteredFocus,
    "Replays a printable key at the native list or option, verifies the input focus request and committed query, and checks the original results where asserted. Actual screen-reader keyboard routing remains unverified.",
  ),
  ...residual(
    filterPath,
    [filteredTab],
    "Checks both original modal values, the filter input's requested focus, and dismissal after forwarding Tab and replaying the input's blur at the native popup. The following editor receives a fixture focus command and retains it. Physical Tab traversal and focus-event bubbling remain unverified.",
  ),
  ...residual(
    rootPath,
    [rootHighlight[4]],
    "Checks the highlighted host during a retained native ending phase and replayed mouse movement. Browser CSS timing and physical pointer delivery remain unverified.",
  ),
  ...residual(
    screenReaderPath,
    [screenReader[0]],
    "Checks the original nonzero-pressure pointer payload, input focus request and absent highlight. Physical mouse dispatch and focus remain unverified.",
  ),
  ...residual(
    screenReaderPath,
    [screenReader[1]],
    "Checks an unhighlighted option's native accessibility activation payload, selection callback and dismissal. Actual screen-reader cursor delivery remains unverified.",
  ),
  ...residual(filterPath, [filterViewport[0]], viewportLayout),
  ...residual(
    filterPath,
    [filterListClass],
    "Checks the resolved className on the native ScrollView while measured scroll makes the up arrow visible. The second generated CSS class and browser scrollbar styling remain browser-specific.",
  ),
  ...residual(
    rootPath,
    replacedOptions,
    "Verifies the original replacement transactions, expanded state, zero scroll offset and first visible option with native measurements. React Native Modal attaches a fresh ScrollView. Physical viewport geometry and the browser layout remain unverified.",
  ),
  ...residual(
    rootPath,
    [alignedHover],
    "Verifies measured native popup geometry and ScrollView commands at both edges, then checks that ArrowUp still reveals its focus target. Physical mouse movement, platform focus and browser geometry remain unverified.",
  ),
  {
    file: `src/${rootPath}`,
    line: 7358,
    title: alignedGrowth,
    remaining:
      "The mounted Android window dispatches the 25 ArrowDown presses through the packed Select scope, focuses each highlighted option, and measures the stock popup growing from 220 to 300 to 400 points. Items 0 and 9 are fully visible together, and offset 380 fully reveals Item 25. The iPhone relay matched the sizes and offset. Installed hardware delivery and OS item focus on iOS remain open.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "select-aligned-growth-window.native.test.tsx",
      receipt: "android-focus-scope/select-arrow-edges-and-aligned-growth-observations.json",
      scene: "aligned-growth",
    },
  },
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
  ...residual(
    rootPath,
    [rootEmbedded[0]],
    "Checks an actual native PortalHost destination and its press callback. Document hit testing with HTML portals remains browser-specific.",
  ),
  ...residual(
    rootPath,
    [rootEmbedded[1]],
    "Checks the original value and close callback sequence in nested native popovers. Physical item overlap and hit testing remain unverified.",
  ),
  ...residual(
    rootPath,
    heldNested,
    "Checks measured native alignment, the held release or trigger cancellation, and dismissal of the remaining Popover after one delivered backdrop press. Physical pointer routing and dismissal via the browser document remain unverified.",
  ),
  ...residual(rootPath, rootForm.slice(2, 5), readOnly).slice(1),
  ...residual(rootPath, [rootForm[5], rootForm[6], rootForm[14]], formData),
  ...residual(
    rootPath,
    [rootForm[7]],
    "Checks the root's native ID and the label-to-trigger relationship. The HTML label for attribute remains browser-specific.",
  ),
  ...residual(rootPath, rootForm.slice(11, 14), labelFocus),
  ...residual(
    rootPath,
    [serializeEmptyMultiple],
    "Checks that native Form submits a named empty array for the original empty multiple selection. The nameless hidden HTML input and its empty string value remain browser-specific.",
  ),
];

for (const [file, titles] of Object.entries(keyboardCases)) {
  behaviorResiduals.push(
    ...titles.map((title) => ({
      file: `src/${file}`,
      title,
      remaining:
        "Checks the requested native focus host, public highlight state or callback sequence after renderer replay. Physical keyboard or mouse delivery and platform focus remain unverified.",
    })),
  );
}

const triggerReleaseContracts = {
  "ignores disjoint releases before the opening contact reaches the background": 1,
  "honors a veto and consumes the release without requesting another close": 1,
  "disarms a %s background release before a later direct release": 3,
  "preserves direct trigger cancel and its native event": 1,
  "lets the direct item release select with its original event before portal bubble": 1,
  "closes against delayed bounds using the original background release": 1,
  "discards asynchronous bounds after %s": 3,
};
const nativeContracts = {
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

module.exports = {
  dedicatedCases,
  behaviorResiduals,
  keyboardCases,
  storeBehavior,
  nativeContracts,
};
