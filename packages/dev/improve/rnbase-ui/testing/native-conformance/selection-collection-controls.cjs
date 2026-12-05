const ts = require("typescript-js");
const { join } = require("node:path");
const { callName, findAll, isTest, readSource, testName, upstreamReact } = require("#upstream");
const { selectedNames } = require("#behavior-planning");
const { collectionControlsEdits } = require("#collection-controls-source");
const {
  toolbarFocusResiduals,
  toolbarOverlayKeyboard,
  toolbarPointerCases,
  toolbarSelectedEntry,
} = require("#toolbar-focus-coverage");

const behaviorCases = {
  "toolbar/root/ToolbarRoot.test.tsx": {
    importReplacements: {
      "./ToolbarRootContext": "#private-toolbar-root-context",
    },
    portable: true,
  },
  "toolbar/group/ToolbarGroup.test.tsx": {
    portable: true,
    omitDeclarations: ["testCompositeContext", "testToolbarContext"],
  },
  "toolbar/button/ToolbarButton.test.tsx": {
    portable: true,
    omitDeclarations: ["testCompositeContext", "testToolbarContext"],
    except: [
      "<Toolbar.Button /> › prop: disabled › uses the disabled attribute when focusableWhenDisabled is false",
      "<Toolbar.Button /> › rendering other Base UI components › Switch › renders a switch",
    ],
  },
  "toolbar/separator/ToolbarSeparator.test.tsx": { portable: true },
  "accordion/header/AccordionHeader.test.tsx": { portable: true },
  "accordion/panel/AccordionPanel.test.tsx": {
    only: ["<Accordion.Panel /> › passes root keepMounted to closed panels"],
    textHostQueries: { PANEL_CONTENT: { role: "region", includeHiddenElements: true } },
  },
  "accordion/trigger/AccordionTrigger.test.tsx": {
    portable: true,
    textHostQueries: { Panel: "region" },
    except: ["<Accordion.Trigger /> › renders the disabled attribute when disabled"],
  },
  "accordion/item/AccordionItem.test.tsx": {
    lowerBrowserGuards: true,
    only: [
      "<Accordion.Item /> › throws when rendered outside an Accordion.Root",
      "<Accordion.Item /> › state › does not report hidden=true after the item has started opening",
    ],
  },
  "accordion/root/AccordionRoot.test.tsx": {
    portable: true,
    suites: ["<Accordion.Root /> › ARIA attributes", "<Accordion.Root /> › prop: disabled"],
    textHostQueries: { PANEL_CONTENT_1: "region" },
    include: [
      "<Accordion.Root /> › BaseUIChangeEventDetails › onOpenChange cancel() prevents opening while uncontrolled",
      "<Accordion.Root /> › BaseUIChangeEventDetails › onValueChange cancel() prevents opening while uncontrolled",
      "<Accordion.Root /> › BaseUIChangeEventDetails › onOpenChange cancel() prevents onValueChange while controlled",
      "<Accordion.Root /> › BaseUIChangeEventDetails › onValueChange cancel() prevents opening while controlled",
      "<Accordion.Root /> › BaseUIChangeEventDetails › onValueChange cancel() prevents opening while multiple",
      "<Accordion.Root /> › BaseUIChangeEventDetails › onValueChange cancel() prevents closing while multiple",
      "<Accordion.Root /> › BaseUIChangeEventDetails › keeps an array item value intact while multiple",
    ],
  },
  "collapsible/root/CollapsibleRoot.test.tsx": {
    portable: true,
    suites: ["<Collapsible.Root /> › open state"],
    lowerBrowserGuards: true,
    textHostQueries: { PANEL_CONTENT: { testID: "panel" } },
    sourceEdits(_source, _path, wanted) {
      return [...wanted].flatMap((test) =>
        findAll(
          test,
          (node) =>
            ts.isJsxOpeningElement(node) &&
            callName(node.tagName) === "Collapsible.Panel" &&
            !node.attributes.properties.some(
              (property) =>
                ts.isJsxAttribute(property) &&
                ts.isIdentifier(property.name) &&
                property.name.text === "data-testid",
            ),
        ).map(({ attributes }) => [attributes.end, attributes.end, ' data-testid="panel"']),
      );
    },
    include: [
      "<Collapsible.Root /> › ARIA attributes › sets ARIA attributes",
      "<Collapsible.Root /> › ARIA attributes › references manual panel id in trigger aria-controls",
      "<Collapsible.Root /> › ARIA attributes › unregisters and restores the generated panel id when the panel remounts",
      "<Collapsible.Root /> › collapsible status › disabled status",
      "<Collapsible.Root /> › collapsible status › does not toggle or call onOpenChange when clicked while disabled",
      "<Collapsible.Root /> › BaseUIChangeEventDetails › eventDetails.cancel() prevents opening while uncontrolled",
      "<Collapsible.Root /> › BaseUIChangeEventDetails › eventDetails.cancel() prevents closing while uncontrolled",
      "<Collapsible.Root /> › open state › controlled trigger presses request open and close state changes",
      "<Collapsible.Root /> › open state › does not change controlled open state without an external update",
    ],
  },
  "collapsible/trigger/CollapsibleTrigger.test.tsx": {
    portable: true,
    except: ["<Collapsible.Trigger /> › renders the disabled attribute when disabled"],
  },
  "toggle-group/ToggleGroup.test.tsx": {
    portable: true,
  },
  "tabs/root/TabsRoot.test.tsx": {
    portable: true,
    nativeTabStops: true,
    omitSetup: ["beforeEach"],
  },
  "tabs/indicator/TabsIndicator.test.tsx": {
    portable: true,
    sourceEdits(source) {
      const fixtures = findAll(
        source,
        (node) =>
          ts.isJsxSelfClosingElement(node) &&
          callName(node.tagName) === "Tabs.Indicator" &&
          node.attributes.properties.some(
            (property) =>
              ts.isJsxAttribute(property) &&
              ts.isIdentifier(property.name) &&
              property.name.text === "render" &&
              property.initializer &&
              ts.isJsxExpression(property.initializer) &&
              property.initializer.expression &&
              ts.isIdentifier(property.initializer.expression) &&
              property.initializer.expression.text === "renderIndicator",
          ),
      );
      if (fixtures.length !== 1)
        throw new Error("Expected one Tabs.Indicator render fixture for native testID forwarding");
      const [{ attributes }] = fixtures;
      return [[attributes.end, attributes.end, ' data-testid="bubble"']];
    },
  },
  "tabs/list/TabsList.test.tsx": { portable: true },
  "tabs/panel/TabsPanel.test.tsx": { portable: true },
  "tabs/tab/TabsTab.test.tsx": { portable: true },
};

const accordionRootFile = "accordion/root/AccordionRoot.test.tsx";
const accordionHydration =
  "<Accordion.Root /> › ARIA attributes › preserves generated part associations during hydration";
const behaviorResiduals = [
  {
    file: `src/${accordionRootFile}`,
    title: accordionHydration,
    remaining:
      "The server render checks the initial association through the native trigger and panel render props. The upstream second half hydrates that tree with ReactDOM. React Native 0.88.1 Fabric creates a non-dehydrated root.",
  },
];

const disclosureKeyResult =
  "In an Android Activity, Tab from the preceding button reached the trigger. Enter and Space each emitted one click on release. Passing those events to the packed component opened and closed its panel. On iPhone with Full Keyboard Access the trigger held UIKit focus after Tab. Enter and Space left it closed. Stock UIKit delivered some Return phases to the controller without a button action. Space delivered neither a window press phase nor a primary action with the Activate binding enabled. Installed Android key delivery and physical Apple keyboard behavior remain open.";
const disclosureKeyboardResiduals = {
  "<Accordion.Root /> › keyboard interactions › key: $key toggles the Accordion open state with $triggerKind triggers":
    disclosureKeyResult,
  "<Accordion.Root /> › keyboard activation timing › opens and closes on Space keyup when rendering $triggerKind triggers":
    "Both stock Android trigger variants emitted zero clicks on Space down and one on release. Each packed item reported true, then false exactly once. Both iPhone variants held UIKit focus and responded to touch. Space produced zero changes and did not reach the stock UIKit window as a press while bound to Activate. Backgrounding during a held Space produced no activation. System keyup and press cancellation on iPhone remain unverified. Installed Android key delivery remains open.",
  "<Collapsible.Root /> › keyboard interactions › key: $key should toggle the Collapsible":
    disclosureKeyResult,
};

// Mounted Android results and packed Fabric replay in android-focus-scope/composite-focus.md.
const compositeWindowResiduals = {
  "<Tabs.List /> › prop: loopFocus › does not wrap focus past the first tab when `loopFocus` is false":
    "A mounted Android window keeps focus on the first tab through Left down and up. The packed Fabric replay issues no focus command, and enabling loopFocus reaches the last tab. Installed Fabric key and focus transport remains open.",
  "<Tabs.List /> › prop: loopFocus › does not wrap focus past the last tab when `loopFocus` is false":
    "A mounted Android window keeps focus on the last tab through Right down and up. The packed Fabric replay issues no focus command, and enabling loopFocus reaches the first tab. Installed Fabric key and focus transport remains open.",
  "<Tabs.List /> › keyboard navigation › moves focus to a tab disabled with the `disabled` prop":
    "The packed Fabric replay requests focus through the shipped disabled-focus registration. The mounted Android window focuses the disabled tab, emits its stock RN focus event and keeps that focus on release. Without the registration the stock View refuses focus. Installed Fabric transport and mount batching remain open.",
  "<Tabs.List /> › keyboard navigation › skips a natively disabled tab in a single keypress":
    "A mounted Android window reaches the last tab on Right and the first tab on Left by applying the packed Fabric focus commands. Enabling the custom middle host lets Right reach it. Installed Fabric transport and the intrinsic HTML disabled button remain open.",
  "<ToggleGroup /> › prop: multiple transitions › preserves selection and roving focus when %s":
    "Stock Android Tab and Right reach the second Toggle. Mouse clicks and both multiple updates preserve the original native hosts and the expected pressed values in standalone ToggleGroup and Toolbar.Group. The final Left focuses the original first Toggle. The literal HTML data-multiple and aria-pressed attributes, installed Fabric transport, physical input and iOS focus remain open.",
  "<ToggleGroup /> › keyboard interactions › $direction, orientation: $orientation moves focus with arrow keys":
    "A mounted Android API 35 window replays native Tab entry, both wrapping directions and both ignored cross-axis arrows in all four DirectionProvider layouts. Packed Fabric verifies the registered focus command and each native focus target. Literal HTML tabindex, installed Fabric transport, physical keyboard delivery and iOS traversal remain open.",
  "<ToggleGroup /> › keyboard interactions › Home key moves focus to the first item":
    "Mounted Android Tab enters on One and two Right presses reach Three. Hardware Home moves focus from Three and then from Two back to One, with a single named down and up per press. The packed Fabric replay checks both focus requests and callbacks. HTML tabindex and installed Fabric transport remain open.",
  "<ToggleGroup /> › keyboard interactions › End key moves focus to the last item":
    "Mounted Android Tab enters on One. Hardware End moves focus from One and then from Two to Three, with a single named down and up per press. The packed Fabric replay checks both focus requests and callbacks. HTML tabindex and installed Fabric transport remain open.",
};
const tabsRootTitle = "<Tabs.Root />";
const tabsArrowSuite = `${tabsRootTitle} › keyboard navigation when focus is on a tab › when focus is on a tab element in a $name tablist`;
const tabsArrowResult =
  "A mounted Android window dispatches the hardware key through ReactSurfaceView. Packed Fabric verifies focus on the expected tab, selected state, and the original native event in one Tabs.List callback in LTR, RTL and vertical layouts. Installed Fabric transport and iOS hardware delivery remain open.";
const tabsHighlightSuite = `${tabsRootTitle} › highlight synchronization on external value change relative to focus`;
Object.assign(compositeWindowResiduals, {
  [`${tabsArrowSuite} › modifier keys › does not move focus when modifier key: $modifierKey is pressed`]:
    "Mounted Android Tab enters the list. All four modifiers and both arrows preserve system focus and the selected tab in all three layouts. Packed Fabric receives the original modifier and arrow events. Installed Fabric transport and iOS key delivery remain open.",
  [`${tabsRootTitle} › prop: onValueChange › keeps a roving focus entry point when a controlled selected tab is removed`]:
    "Mounted Android Tab enters on the first remaining tab after controlled removal. Right moves focus to the second; forward Tab exits and reverse Tab returns there. Both tabs remain unselected and the packed component emits no change. HTML tabindex values, installed Fabric transport and iOS traversal remain open.",
  [`${tabsHighlightSuite} › keeps controlled async activation and focus aligned with activateOnFocus=%s`]:
    "Mounted Android focus visits the disabled tab and proceeds to the third. Packed Fabric accepts the same focus event for automatic activation; manual activation waits for Android's Enter click. The controlled update selects the third tab and keeps its focus in both modes. Installed Fabric transport and iOS hardware delivery remain open.",
  [`${tabsHighlightSuite} › when focus is inside the tablist, highlight stays put on external change and arrow keys continue from the focused tab`]:
    "Packed Fabric keeps the first tab as the focus stop while the external value selects the third. The mounted Android replay follows Right from the first to the second. The third stays selected. HTML tabindex values, installed Fabric transport and iOS hardware delivery remain open.",
  [`${tabsRootTitle} › nested tabs › keeps a nested root independent from the one hosting its panel`]:
    "The mounted Android replay applies Right and Enter to the inner Tabs.List. Packed Fabric selects its second tab and preserves the outer selection. A click on the outer second tab removes the inner root. Installed Fabric transport and iOS hardware delivery remain open.",
  ...Object.fromEntries(
    ["Popover", "Dialog"].map((popup) => [
      `${tabsRootTitle} › popups › works inside ${popup}`,
      `The packed renderer opens ${popup} through its public trigger and replays the mounted Android arrow and focus events on its Tabs.List. Automatic entry focus in the installed popup, installed Fabric transport and iOS hardware delivery remain open.`,
    ]),
  ),
});
for (const [direction, item, boundary] of [
  ["previous", "last", "first"],
  ["next", "first", "last"],
]) {
  const suite = `${tabsArrowSuite} › $${direction}ItemKey`;
  for (const [activate, activation] of [
    ["false", "without activating it"],
    ["true", "while activating it"],
  ]) {
    const mode = `${suite} › with \`activateOnFocus = ${activate}\``;
    compositeWindowResiduals[
      `${mode} › moves focus to the ${item} tab ${activation} if focus is on the ${boundary} tab`
    ] = tabsArrowResult;
    compositeWindowResiduals[`${mode} › moves focus to the ${direction} tab ${activation}`] =
      tabsArrowResult;
  }
  for (const mode of ["", " › with `activateOnFocus = false`"]) {
    compositeWindowResiduals[
      `${suite}${mode} › moves focus to a disabled tab without activating it`
    ] =
      `The registered stock Android View receives and holds focus while the tab remains disabled and unselected.${direction === "next" ? " A second Android key replay advances from that disabled host to the third tab." : ""} Packed Fabric replays the stock focus events and emits no value change. Installed Fabric transport and iOS hardware delivery remain open.`;
  }
}
for (const [key, endpoint] of [
  ["Home", "first"],
  ["End", "last"],
]) {
  const suite = `<Tabs.Root /> › keyboard navigation when focus is on a tab › when focus is on a tab regardless of orientation › ${key}`;
  compositeWindowResiduals[
    `${suite} › when \`activateOnFocus = false\`, moves focus to the ${endpoint} tab without activating it`
  ] =
    `Mounted Android ${key} moves focus to the ${endpoint} tab on keydown and keeps it there on release. Packed Fabric verifies one prevented Tabs.List handler call and zero value changes. Installed Fabric transport remains open.`;
  compositeWindowResiduals[
    `${suite} › when \`activateOnFocus = true\`, moves focus to the ${endpoint} tab while activating it`
  ] =
    `Mounted Android ${key} moves focus to the ${endpoint} tab on keydown and keeps it there on release. Packed Fabric verifies one prevented Tabs.List handler call and one endpoint value change. Installed Fabric transport remains open.`;
  compositeWindowResiduals[
    `${suite} › when \`activateOnFocus = $activateOnFocus\`, moves focus to a disabled tab without activating it`
  ] =
    `Mounted Android ${key} focuses the disabled ${endpoint} tab through its registration and keeps it there on release. Packed Fabric verifies one prevented Tabs.List handler call and zero value changes in both activation modes. Installed Fabric transport and mount batching remain open.`;
}

function register(path, predicates, options = {}) {
  const source = readSource(join(upstreamReact, "src", path));
  const tests = findAll(source, isTest);
  const prior = behaviorCases[path];
  const saved = prior ? selectedNames(tests, prior, source) : [];
  const newTests = tests.filter((test) =>
    predicates.some((pattern) => pattern.test(testName(test))),
  );
  const added = newTests.map(testName);
  if (added.length === 0) throw new Error(`No reviewed cases found in ${path}`);
  const adapt = collectionControlsEdits(options);
  const editExtra = options.sourceEdits;
  behaviorCases[path] = {
    ...prior,
    nativeClicks: true,
    nativeTabStops: true,
    lowerBrowserGuards: true,
    ...options,
    only: [...new Set([...saved, ...added])],
    sourceEdits(upstream, filename, wanted) {
      const newCases = new Set([...wanted].filter((test) => added.includes(testName(test))));
      return [
        ...(prior?.sourceEdits?.(upstream, filename, wanted) ?? []),
        ...adapt(upstream, filename, newCases),
        ...(editExtra?.(upstream, filename, newCases) ?? []),
      ];
    },
  };
  const selected = new Set(selectedNames(tests, behaviorCases[path], source));
  for (const title of new Set(added.filter((name) => selected.has(name)))) {
    const overlay = toolbarOverlayKeyboard.find(
      (entry) => entry.file === `src/${path}` && entry.title === title,
    );
    if (overlay) {
      behaviorResiduals.push(overlay);
      continue;
    }
    const matching = newTests.filter((node) => testName(node) === title);
    const remaining = [];
    if (
      options.keyboard &&
      // Both Tabs.Tab key variants now check focus, native selection and cancellation
      // on the original public refs in the mounted tabs-pointer-window fixture.
      title !==
        "<Tabs.Tab /> › keyboard activation › activates the focused tab with %s when `activateOnFocus` is false" &&
      (matching.some((node) => node.getText(source).includes(".toHaveFocus()")) ||
        title.includes("focusableWhenDisabled") ||
        title.includes("toolbar items can"))
    ) {
      remaining.push(
        disclosureKeyboardResiduals[title] ??
          compositeWindowResiduals[title] ??
          toolbarFocusResiduals[title] ??
          "The native renderer exercises key dispatch and the composite highlight. System focus delivery and tab traversal require a device.",
      );
    }
    if (
      path === "toolbar/button/ToolbarButton.test.tsx" &&
      /(?:(?:Switch|Select) › disabled state|Switch › handles interactions)$/.test(title)
    ) {
      remaining.push(
        "The intrinsic HTML button warning applies to the web component. This case checks disabled interaction, native accessibility state and focus eligibility.",
      );
    }
    if (
      path === "collapsible/panel/CollapsiblePanel.test.tsx" &&
      /unmounts a panel that mounts after/.test(title)
    ) {
      remaining.push(
        "The native case follows the ending state through close completion and host removal. CSS transition timing and animation frames are browser-specific.",
      );
    }
    if (remaining.length)
      behaviorResiduals.push({ file: `src/${path}`, title, remaining: remaining.join(" ") });
  }
}

register(
  "accordion/root/AccordionRoot.test.tsx",
  [
    /› (uncontrolled|controlled) › open state$/,
    /› prop: (?:defaultValue|value) › custom item value$/,
    /› prop: multiple › (?:multiple items can|when false)/,
    /› prop: onValueChange › (?:custom item value|`multiple` is false)$/,
    /› prop: disabled › does not toggle or fire callbacks/,
    /toggles the Accordion open state with \$triggerKind triggers$/,
    /opens and closes on Space keyup when rendering \$triggerKind triggers$/,
  ],
  {
    keyboard: true,
    textHostQueries: {
      PANEL_CONTENT_1: { role: "region", includeHiddenElements: true },
      PANEL_CONTENT_2: { role: "region", includeHiddenElements: true },
    },
  },
);

register("accordion/trigger/AccordionTrigger.test.tsx", [/keeps a non-native trigger tabbable$/], {
  nativeTabStops: false,
});

register(
  "collapsible/root/CollapsibleRoot.test.tsx",
  [/calls onOpenChange with eventDetails$/, /should toggle the Collapsible$/],
  { keyboard: true },
);

register(
  "collapsible/panel/CollapsiblePanel.test.tsx",
  [
    /› prop: keepMounted ›/,
    /unmounts a panel that mounts after the close has already entered the ending phase$/,
  ],
  {
    retainedPanel: true,
    refPanel: true,
    textHostQueries: {
      PANEL_CONTENT: { testID: "collection-control-panel", includeHiddenElements: true },
    },
    omitDeclarations: ["fireBeforeMatch", "waitForAnimationFrame"],
  },
);

register(
  "tabs/root/TabsRoot.test.tsx",
  [
    /puts the selected child in tab order$/,
    /sets (?:the )?aria-(?:labelledby|controls) (?:attribute )?on/,
    /should support values of different types$/,
    /should call onValueChange when clicking$/,
    /should (?:not )?call onValueChange if an unactive tab gets focused$/,
    /keeps a roving focus entry point when a controlled selected tab is removed$/,
    /(?:does not add|adds the proper) aria-orientation/,
    /› activation direction ›/,
    /› nested tabs ›/,
    /› popups › works inside/,
    /› keyboard navigation when focus is on a tab ›/,
    /keeps controlled async activation and focus aligned/,
    /when focus is inside the tablist, highlight stays put/,
  ],
  {
    keyboard: true,
    browserContext: true,
    textHostQueries: {
      "Inner panel 1": "tabpanel",
      "Inner panel 2": "tabpanel",
      "Outer panel 2": "tabpanel",
    },
  },
);

register(
  "tabs/list/TabsList.test.tsx",
  [
    /sets the aria-selected attribute on the active tab$/,
    /› prop: loopFocus ›/,
    /moves focus to a tab disabled with the `disabled` prop$/,
    /skips a natively disabled tab in a single keypress$/,
    /can fall back to a tab that is focusable when disabled$/,
    /keeps the tab stop on the selected tab when focus is inside the list$/,
    /keeps tracking a successor through subsequent removals$/,
    /moves the tab stop off a hidden successor/,
  ],
  {
    keyboard: true,
    textHostQueries: { "Tab 0": "tab", "Tab 1": "tab", "Tab 2": "tab", "Tab 3": "tab" },
  },
);

register("tabs/indicator/TabsIndicator.test.tsx", [/should not render when no tab is active$/]);
register(
  "tabs/tab/TabsTab.test.tsx",
  [
    /› keyboard activation ›/,
    /renders as an anchor and toggles selection/,
    /exposes tab activation direction through the render prop$/,
    /settles when the rendered component recreates its merged ref$/,
  ],
  { keyboard: true },
);

register(
  "toggle-group/ToggleGroup.test.tsx",
  [
    /› uncontrolled › pressed state$/,
    /does not render aria-orientation on role="group"$/,
    /› prop: multiple transitions ›/,
    /› keyboard interactions ›/,
    /fires when the \$key is pressed$/,
  ],
  { keyboard: true, browserContext: true },
);

register(
  "toolbar/root/ToolbarRoot.test.tsx",
  [
    /› context › allows optional consumers both outside and inside a toolbar$/,
    /› keyboard navigation ›/,
    /toolbar items can be focused when disabled by default$/,
    /toolbar items can individually disable focusableWhenDisabled$/,
    /keeps an enabled item with focusableWhenDisabled=\{false\} navigable$/,
    /skips a disabled Toolbar.Input with focusableWhenDisabled=\{false\}$/,
    /moves the initial tab stop off a disabled/,
  ],
  { keyboard: true, textHostQueries: { Link: "link" } },
);

register("toolbar/link/ToolbarLink.test.tsx", [/renders an anchor$/], {
  omitDeclarations: ["testCompositeContext", "testToolbarContext"],
});

register("toolbar/separator/ToolbarSeparator.test.tsx", [
  /uses a %s separator in a %s toolbar$/,
  /allows its orientation to be overridden$/,
]);

register(
  "toolbar/button/ToolbarButton.test.tsx",
  [
    /› prop: disabled › disables the button$/,
    /› (Switch|Menu|Select|Dialog|Popover|Toggle and ToggleGroup) › disabled state$/,
    /› (?:Switch|Dialog|Popover|Toggle and ToggleGroup) › handles interactions$/,
    /› (?:Menu|Select|Popover) › renders a .* trigger$/,
    /› Toggle and ToggleGroup › (?:navigates|skips|supports|disables)/,
  ],
  { keyboard: true },
);

register(
  "toolbar/input/ToolbarInput.test.tsx",
  [
    /respects caret and selection boundaries in horizontal %s toolbars$/,
    /does not block vertical roving focus when disabled$/,
    /› rendering NumberField ›/,
  ],
  {
    keyboard: true,
    textInputValueNames: ["input"],
    omitDeclarations: ["testCompositeContext", "testToolbarContext"],
    importReplacements: { "../../internals/composite/composite": "#collection-controls-fixture" },
  },
);

const indicatorFile = "tabs/indicator/TabsIndicator.test.tsx";
const indicatorTitle = (title) => `<Tabs.Indicator /> › rendering › ${title}`;
const indicatorScriptTitle = (title) =>
  `<Tabs.Indicator /> › pre-hydration script execution › ${title}`;
const indicatorScriptCases = {
  "positions the indicator once a hidden streamed segment becomes visible":
    "A fresh native mount stays hidden through an empty relative measurement and reveals when a deferred positive measurement supplies its geometry. Streamed HTML markup, inline script execution, ResizeObserver delivery and Fabric layout on reveal remain unverified by this fixture.",
  "does not resurrect the indicator when the captured tab is no longer active":
    "The native indicator ignores deferred results after the selected value has no matching tab, including an obsolete result delivered after reselecting the same host. Browser data-active attributes, inline script execution, ResizeObserver delivery and Fabric callback ordering remain unverified by this fixture.",
  "stops once hydration has revealed the indicator":
    "A placement for the newly selected native tab survives obsolete success and failure callbacks. A later valid resize still updates the placement. Browser hydration ownership, inline script execution, ResizeObserver disconnection and Fabric callback ordering remain unverified by this fixture.",
  "keeps observing until the active tab is fully measurable":
    "A nonzero-width, zero-height native measurement keeps the indicator hidden. The next complete measurement after a tab layout event reveals it. Browser markup, inline script execution, ResizeObserver delivery and Fabric layout remain unverified by this fixture.",
};
const indicatorNativeCases = [
  "should set CSS variables corresponding to the active tab",
  "should update the position and movement variables when the active tab changes",
  "should update the position variables when the tab list is resized",
  "follows the active tab when it has its own transform translation",
  "follows the active tab when the translate longhand uses percentages",
  "updates position when a different tab resizes",
  "keeps observing a tab whose rendered element type changes",
  "updates position when a new tab is inserted and then resized",
  "updates all indicators when a different tab resizes",
  "perf: single tab resize does not fan out excessive indicator rerenders",
];
const indicatorMeasurementCases = [
  "should account for scroll and border when the tab list is transformed",
  "accounts for a scrolled container between the tab list and the active tab",
  "overlays the active tab when an ancestor has a 2D rotation",
  "overlays the active tab when an ancestor has a size-preserving flip",
  "sets transformed offsets relative to the tab list when the list is not the offset parent",
  "overlays the active tab when an ancestor uses the rotate longhand",
  "overlays the active tab when an ancestor uses a flipping scale longhand",
  "overlays the active tab when an ancestor has a 3D rotation (#4837)",
  "follows the active tab when it uses the translate longhand",
  "falls back to offset positions when the tab list is scaled to zero",
];
// Native device checkpoints and the exact upstream declarations are paired in testing/device/tabs.
const indicatorResiduals = {
  "should set CSS variables corresponding to the active tab":
    "The iPhone Fabric replay verifies all four offsets, both dimensions and the rendered indicator frames in horizontal and vertical lists. Computed CSS custom properties remain browser-only.",
  "should update the position and movement variables when the active tab changes":
    "iPhone touch and controlled value changes move both indicator frames. The fixture checks physical direction in both axes and horizontal RTL. Computed CSS custom properties remain browser-only.",
  "should update the position variables when the tab list is resized":
    "Resizing the public list changes the active tab's measured dimensions on each axis and both indicators follow. Computed CSS custom properties remain browser-only.",
  "should account for scroll and border when the tab list is transformed":
    "The bordered native ScrollView list under an ancestor scale scrolls on both axes. Its indicator overlaps the selected tab and retains all four content-relative offsets. Computed CSS custom properties remain browser-only.",
  "sets transformed offsets relative to the tab list when the list is not the offset parent":
    "The device fixture measures a rotated, offset static list and a distinct indicator containing block. Computed CSS custom properties remain browser-only.",
  "overlays the active tab when an ancestor uses the rotate longhand":
    "The iPhone Fabric indicator remains visible and matches all four active tab edges within one point under a native 40-degree ancestor rotation. Browser CSS rotate longhand and the HTML hidden attribute remain browser-specific. Physical-device verification remains open.",
  "overlays the active tab when an ancestor uses a flipping scale longhand":
    "The iPhone Fabric indicator remains visible and matches all four active tab edges within one point under a native horizontal ancestor flip. Browser CSS scale longhand and the HTML hidden attribute remain browser-specific. Physical-device verification remains open.",
  "follows the active tab when it uses the translate longhand":
    "The iPhone Fabric indicator matches all four active tab edges within one point after a native 12-point horizontal and 4-point vertical tab translation. Browser CSS translate longhand remains browser-specific. Physical-device verification remains open.",
  "follows the active tab when the translate longhand uses percentages":
    "Fabric resolves 50% horizontal and 25% vertical translations against the tab dimensions and both indicator frames follow. CSS percentage translate longhand remains browser-only.",
  "updates position when a different tab resizes":
    "On both axes the selected tab and both indicators move after an inactive sibling resizes. Computed CSS custom properties remain browser-only.",
  "keeps observing a tab whose rendered element type changes":
    "The device replay confirms a different inactive native host and observes its later resize moving both indicators. The exact HTML anchor tag and computed CSS custom properties remain browser-only.",
  "falls back to offset positions when the tab list is scaled to zero":
    "The Fabric replay confirms collapsed viewport frames with the original finite native offsets and dimensions. Computed CSS custom properties and the HTML hidden attribute remain browser-only.",
  "updates position when a new tab is inserted and then resized":
    "Physical native layout changes after insertion and again after resizing the inserted tab on each axis. Computed CSS custom properties remain browser-only.",
  "updates all indicators when a different tab resizes":
    "The two measured Fabric indicator frames match the active tab after an inactive sibling resizes on each axis. Computed CSS custom properties remain browser-only.",
  "perf: single tab resize does not fan out excessive indicator rerenders":
    "The 100-tab native replay checks indicator render counts and frame alignment after resizing one inactive tab. Computed CSS custom properties remain browser-only.",
};
const toolbarInteractionCases = {
  "toolbar/button/ToolbarButton.test.tsx": [
    "<Toolbar.Button /> › prop: nativeButton › custom element: dispatches real clicks from Space keyboard activation",
    "<Toolbar.Button /> › prop: nativeButton › custom element: dispatches real clicks from Enter keyboard activation",
    "<Toolbar.Button /> › prop: disabled › allows hover handlers while blocking activation",
    "<Toolbar.Button /> › rendering other Base UI components › Dialog › prevents composite keydowns from escaping",
    "<Toolbar.Button /> › rendering other Base UI components › AlertDialog › handles interactions",
    "<Toolbar.Button /> › rendering other Base UI components › AlertDialog › prevents composite keydowns from escaping",
    "<Toolbar.Button /> › rendering other Base UI components › Menu › handles interactions",
    "<Toolbar.Button /> › rendering other Base UI components › Select › handles interactions",
  ],
  "toolbar/input/ToolbarInput.test.tsx": [
    "<Toolbar.Input /> › pointer interactions › does not steal focus while disabled and becomes pointer-focusable when enabled",
    "<Toolbar.Input /> › keyboard navigation › orientation: $orientation",
    "<Toolbar.Input /> › disabled › does not trap keyboard focus when disabled",
  ],
};
const toolbarDialogCases = [
  [669, "Dialog", "prevents composite keydowns from escaping", "dialog-arrow"],
  [703, "AlertDialog", "handles interactions", "alert-return"],
  [745, "AlertDialog", "prevents composite keydowns from escaping", "alert-arrow"],
].map(([line, component, test, scenario]) => ({
  line,
  title: `<Toolbar.Button /> › rendering other Base UI components › ${component} › ${test}`,
  platformEvidence: {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "popover-toolbar-window.native.test.tsx",
    scenarios: [scenario],
    receipt: "android-focus-scope/toolbar-dialog-focus.md",
    browserBoundary:
      "The mounted Android Window replay measures native focus and trigger identity under stock defaults, generic keys alone, pointer dispatch alone, and imperative focus profiles. Installed Fabric delivery and browser DOM focus remain outside this replay.",
  },
}));
const toolbarListPopupCases = [
  [
    336,
    "Menu",
    "menu-336",
    "The Android window focuses Menu items 1, 2, 3, and 2 in the same popup, records one trigger click and one open and close request, and restores the original trigger. Browser role queries and installed input remain outside the replay.",
  ],
  [
    472,
    "Select",
    "select-472",
    "The Android window opens the native list on a, moves to b, records one item-press value change, hides the popup, and restores the original trigger. The DOM listbox query and installed input remain outside the replay.",
  ],
].map(([line, component, scenario, remaining]) => ({
  line,
  title: `<Toolbar.Button /> › rendering other Base UI components › ${component} › handles interactions`,
  remaining,
  platformEvidence: {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "popover-toolbar-window.native.test.tsx",
    scenarios: [scenario],
    receipt: "android-focus-scope/toolbar-list-popup-focus.md",
  },
}));
const mountedToolbarCases = new Map(
  [
    ...toolbarSelectedEntry,
    ...toolbarDialogCases,
    ...toolbarListPopupCases,
    ...toolbarPointerCases,
  ].map((entry) => [entry.title, entry]),
);
const toolbarHostCases = {
  "toolbar/button/ToolbarButton.test.tsx": {
    "<Toolbar.Button /> › prop: disabled › uses the disabled attribute when focusableWhenDisabled is false":
      "The stock native button exposes disabled state, suppresses presses, and changes focusability with focusableWhenDisabled. The HTML disabled and aria-disabled attribute distinction remains browser-specific.",
    "<Toolbar.Button /> › rendering other Base UI components › Switch › renders a switch":
      "The Toolbar button's test ID resolves to the native switch role when it renders Switch.Root. The intrinsic HTML button warning remains browser-specific.",
  },
  "toolbar/input/ToolbarInput.test.tsx": {
    "<Toolbar.Input /> › pointer interactions › prevents click default actions while disabled":
      "The stock TextInput is noneditable and suppresses press delivery while disabled. Its registered pointer handler vetoes the default, and enabling restores press delivery. The HTML checkbox toggle remains browser-specific.",
  },
};
const tabsPointerCallbacks = [
  "<Tabs.Root /> › prop: onValueChange › when `activateOnFocus = true` should call onValueChange on pointerdown",
  "<Tabs.Root /> › prop: onValueChange › should not call onValueChange on non-main button clicks",
];
const tabsInteractionCases = {
  "tabs/list/TabsList.test.tsx": ["<Tabs.List /> › can be named via `aria-labelledby`"],
  "tabs/panel/TabsPanel.test.tsx": [
    "<Tabs.Panel /> › Suspense integration › renders a panel that suspends when opened with the boundary outside the root",
  ],
  "tabs/root/TabsRoot.test.tsx": tabsPointerCallbacks,
  "tabs/tab/TabsTab.test.tsx": [
    "does not activate a disabled tab that is pressed and focused",
    "does not activate a tab focused by a held secondary-button press",
    "activates on focus again once a secondary-button press has ended",
    "activates on focus again once a secondary-button press is cancelled",
  ].map((title) => `<Tabs.Tab /> › pointer interaction › ${title}`),
};
const disabledDisclosureTraversal =
  "On the Android API 35 Activity, Tab and Shift+Tab skip the disabled custom View trigger between two enabled Buttons. Enabling it without replacing the host restores both stops and a primary click toggles its panel. Disabling it again removes both stops. Android keeps the accessible View focusable but excludes the disabled host from this traversal. The HTML disabled, aria-disabled and tabindex assertions and installed input delivery remain outside the replay.";
const disclosureTriggerWindowEvidence = {
  "accordion/trigger/AccordionTrigger.test.tsx": { line: 53, scene: "accordion-view" },
  "collapsible/trigger/CollapsibleTrigger.test.tsx": { line: 65, scene: "collapsible-view" },
};
const disclosureCases = {
  "accordion/root/AccordionRoot.test.tsx": {
    "<Accordion.Root /> › BaseUIChangeEventDetails › onValueChange cancel() prevents closing while uncontrolled":
      null,
    "<Accordion.Root /> › prop: onValueChange › default item value": null,
    "<Accordion.Root /> › allows onMouseUp to call preventBaseUIHandler on the trigger":
      "A mounted Android Activity hit-tests the packed trigger and delivers stock primary mouse input to Fabric. With pointer events enabled the caller can veto onPointerUp without throwing. The press and public click run once on the responder release, and the later compatibility click reaches stock capture without a second activation. The default Android pointer flag emits only the responder contact. The original onMouseUp and standalone DOM MouseEvent, installed Android transport, and iOS mouse input remain outside the replay in android-drawer-text-selection/accordion-mouse-release.md.",
  },
  "accordion/trigger/AccordionTrigger.test.tsx": {
    "<Accordion.Trigger /> › renders the disabled attribute when disabled": null,
    "<Accordion.Trigger /> › removes a disabled non-native trigger from the tab order":
      disabledDisclosureTraversal,
  },
  "accordion/panel/AccordionPanel.test.tsx": {
    "<Accordion.Panel /> › CSS transitions › keeps the closing panel visible until its exit transition completes when switching items":
      "The packed renderer and iPhone 17e Fabric replay retain the original panel through its measured and painted 300 ms Animated exit while the second opens, then hide the same kept-mounted host. CSS transition discovery, the pixel-valued height variable and the literal HTML hidden attribute are browser-only residuals.",
  },
  "collapsible/root/CollapsibleRoot.test.tsx": {
    "<Collapsible.Root /> › state callbacks › passes state to className and style callbacks":
      "Native callbacks see the open and closed state and apply their opacity to each host. DOM class membership has no equivalent on a core React Native host.",
    "<Collapsible.Root /> › keyboard interactions › key: $key does not toggle or call onOpenChange when disabled":
      "A mounted Android window skipped the disabled trigger on Tab and activated the following button on Enter and Space release. The packed Collapsible stayed closed with zero callbacks. On iPhone the disabled trigger kept UIKit focus after Tab and remained closed through keys and touch. Installed Android key delivery remains open.",
  },
  "collapsible/trigger/CollapsibleTrigger.test.tsx": {
    "<Collapsible.Trigger /> › renders the disabled attribute when disabled": null,
    "<Collapsible.Trigger /> › removes a disabled non-native trigger from the tab order":
      disabledDisclosureTraversal,
  },
  "collapsible/panel/CollapsiblePanel.test.tsx": {
    "<Collapsible.Panel /> › CSS transitions › applies data-starting-style while opening": null,
    "<Collapsible.Panel /> › CSS transitions › restores a measured height before applying closing transition styles":
      "Native onLayout supplies numeric height and Animated retains that starting height, progresses, and unmounts on completion. The consumer configures the animation; the renderer does not measure Yoga layout or serialize the browser CSS variable.",
    "<Collapsible.Panel /> › CSS transitions › unmounts a zero-size panel without waiting for unrelated transitions":
      null,
    "<Collapsible.Panel /> › CSS transitions › finishes closing when the render function removes the panel element":
      null,
    "<Collapsible.Panel /> › CSS transitions › preserves inline alignment styles while measuring an opening panel":
      "The mounted native panel preserves the consumer's center alignment through the starting state, onLayout delivery and the next frame. The iPhone replay measures the child offset with center and flex-start. The original CSS transition/keyframe warning and temporary initial !important priority remain browser-specific.",
    "<Collapsible.Panel /> › CSS transitions › keeps exit transitions working after a close is interrupted by reopening":
      null,
    "<Collapsible.Panel /> › CSS transitions › keeps the measured size when an open animation finishes during a close commit":
      "A running native Animated entrance completes during the child's close layout effect. The same public host starts its retained exit at the width and height supplied by onLayout. The iPhone measures the retained size when the entrance completes during the exit hold. The original CSS height variable and document-timeline animation identity remain browser-specific.",
    "<Collapsible.Panel /> › CSS transitions › does not restart the entrance transition when a close animation finishes after reopening":
      null,
    "<Collapsible.Panel /> › CSS animations › does not run the mount animation when initially open":
      null,
    "<Collapsible.Panel /> › CSS animations › animates on reopen after an initially open panel is removed by the render function":
      null,
    "<Collapsible.Panel /> › CSS animations › still animates on close and reopen after being initially open":
      null,
    "<Collapsible.Panel /> › CSS animations › still animates on reopen after being initially open when only open keyframes are defined":
      null,
    "<Collapsible.Panel /> › CSS animations › restores measured dimensions before applying a closing keyframe animation":
      "Native onLayout supplies numeric height and one Animated sequence starts from that height, moves, and closes the panel. Native has no CSS-variable serialization or DOM animation list, and the renderer does not measure Yoga layout.",
  },
};
const inlineServerRemaining =
  "The open native server render supplies the inline height style and a fresh mount stays idle. A later exit and reopen exercise retention and the consumer's 100 ms linear entrance. The original checks the HTML inline animationName override and preserved animationDuration of 100ms. Browser hydration and device paint remain outside this replay.";
const classTransitionRemaining =
  "The consumer's class token selects a native Animated height transition and Activity reveals the same open host without replaying it. The CSS height variable, transitionrun events, and device paint remain outside this replay.";
const classKeyframeRemaining =
  "The consumer's class token selects a native Animated height sequence and Activity reveals the same open host without replaying it. CSS selector application, the browser animation list, and device paint remain outside this replay.";
const inlineActivityRemaining =
  "The public inline native style carries the Animated height updates from the user's open. Activity reveals the same open host without another entrance. The CSS inline keyframe declaration, browser animation list, and device paint remain outside this replay.";
const disclosurePanelMotionCases = {
  "accordion/panel/AccordionPanel.test.tsx": [
    [
      55,
      "<Accordion.Panel /> › server-side rendering › suppresses the initial keyframe animation from inline styles when rendered open",
      inlineServerRemaining,
    ],
    [
      209,
      "<Accordion.Panel /> › React.Activity › does not replay open keyframe animations from inline styles when revealing a panel opened by the user",
      "The packed renderer and iPhone 17e Fabric replay verify a user-opened panel on the same host, zero bounds while Activity hides it, and full-height layout and paint on reveal without another entrance. The original inline CSS keyframes and DOM getAnimations list remain browser-only.",
    ],
  ],
  "collapsible/panel/CollapsiblePanel.test.tsx": [
    [
      873,
      "<Collapsible.Panel /> › server-side rendering › suppresses the initial keyframe animation when rendered open",
      "The open native server render forwards the class token and a fresh mount stays idle. The class-aware native host animates a later reopen after a retained exit. The original checks the HTML animationName override for a CSS class rule. Browser hydration and device paint remain outside this replay.",
    ],
    [
      904,
      "<Collapsible.Panel /> › server-side rendering › suppresses the initial keyframe animation from inline styles when rendered open",
      inlineServerRemaining,
    ],
    [
      943,
      "<Collapsible.Panel /> › React.Activity › does not replay open transitions when revealing an initially open panel",
      classTransitionRemaining,
    ],
    [
      1006,
      "<Collapsible.Panel /> › React.Activity › does not replay open transitions when revealing a panel opened by the user",
      classTransitionRemaining,
    ],
    [
      1080,
      "<Collapsible.Panel /> › React.Activity › does not replay open keyframe animations when revealing an initially open panel",
      classKeyframeRemaining,
    ],
    [
      1140,
      "<Collapsible.Panel /> › React.Activity › does not replay open keyframe animations when revealing a panel opened by the user",
      classKeyframeRemaining,
    ],
    [
      1207,
      "<Collapsible.Panel /> › React.Activity › does not replay open keyframe animations from inline styles when revealing a panel opened by the user",
      inlineActivityRemaining,
    ],
  ],
};
const tabsPanelAnimations = [
  "<Tabs.Panel /> › animations › triggers enter animation via data-starting-style when mounting",
  "<Tabs.Panel /> › animations › applies data-ending-style before unmount",
];
const dedicatedCases = {
  ...Object.fromEntries(
    Object.entries(toolbarInteractionCases).map(([file, titles]) => [
      file,
      {
        "toolbar-interactions.native.test.tsx": titles.map(
          (title) => mountedToolbarCases.get(title) ?? title,
        ),
        "toolbar-host-semantics.native.test.tsx": Object.keys(toolbarHostCases[file]).map(
          (title) => mountedToolbarCases.get(title) ?? title,
        ),
      },
    ]),
  ),
  ...Object.fromEntries(
    Object.entries(tabsInteractionCases).map(([file, titles]) => [
      file,
      { "tabs-interactions.native.test.tsx": titles },
    ]),
  ),
  [indicatorFile]: {
    "tabs-indicator.native.test.tsx": [
      ...[...indicatorNativeCases, ...indicatorMeasurementCases].map(indicatorTitle),
      ...Object.keys(indicatorScriptCases).map(indicatorScriptTitle),
    ],
  },
  ...Object.fromEntries(
    Object.entries(disclosureCases).map(([file, titles]) => [
      file,
      {
        "disclosure.native.test.tsx": [
          ...Object.keys(titles),
          ...(disclosurePanelMotionCases[file] ?? []).map(([line, title]) => ({
            line,
            title,
            parameterTitles: () => [title],
          })),
        ],
      },
    ]),
  ),
};
dedicatedCases["tabs/panel/TabsPanel.test.tsx"]["component-presence-animation.native.test.tsx"] =
  tabsPanelAnimations;
dedicatedCases[accordionRootFile]["native-server-boundaries.native.test.tsx"] = [
  accordionHydration,
];

const hiddenUntilFoundGaps = {
  "accordion/root/AccordionRoot.test.tsx": [
    "<Accordion.Root /> › warns when hiddenUntilFound overrides keepMounted={false}",
  ],
  "accordion/panel/AccordionPanel.test.tsx": [
    "<Accordion.Panel /> › warns when a panel enables hiddenUntilFound and disables keepMounted",
    "<Accordion.Panel /> › passes root hiddenUntilFound to closed panels and allows panel overrides",
  ],
  "collapsible/panel/CollapsiblePanel.test.tsx": [
    "<Collapsible.Panel /> › warns when hiddenUntilFound overrides keepMounted={false}",
  ],
};

function browserGaps(byFile, reason) {
  return Object.entries(byFile).flatMap(([file, titles]) =>
    titles.map((title) => ({
      file: `src/${file}`,
      title,
      status: "browser-only",
      reason,
    })),
  );
}

function browserSuiteGaps(file, suites, reason) {
  const source = readSource(join(upstreamReact, "src", file));
  const tests = findAll(source, isTest);
  const selected = new Set(selectedNames(tests, behaviorCases[file], source));
  for (const titles of Object.values(dedicatedCases[file] ?? {})) {
    for (const entry of titles) selected.add(typeof entry === "string" ? entry : entry.title);
  }
  return browserGaps(
    {
      [file]: tests
        .map(testName)
        .filter((title) => !selected.has(title) && suites.some((suite) => title.startsWith(suite))),
    },
    reason,
  );
}

module.exports = {
  behaviorCases,
  dedicatedCases,
  nativeContracts: {
    ...(process.env.RNBASE_POPOVER_TOOLBAR_EXCHANGE && {
      "popover-toolbar-window.native.test.tsx": Object.fromEntries(
        [
          [
            "menu-mouse-veto-open",
            "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › canceling changes › stays closed when onOpenChange is canceled",
          ],
          [
            "select-mouse-veto-open",
            "honors one opening veto per Android mouse gesture on a filterable Select",
          ],
          ["210", "does not relay composite keys from the popup to the toolbar"],
          ["242", "keeps composite keys working inside the popup content"],
          ["242-touch", "keeps the Popover editor unfocused after a finger opens it"],
        ]
          .filter(([id]) => new RegExp(process.env.RNBASE_POPOVER_TOOLBAR_FILTER ?? ".").test(id))
          .map(([, title]) => [title, 1]),
      ),
    }),
    "tabs-roving-window.native.test.tsx": {
      ...Object.fromEntries(
        [
          ...["ltr", "rtl", "vertical"].flatMap((orientation) => [
            ...[1331, 1365, 1399, 1429, 1464, 1500, 1531, 1565, 1599, 1639, 1674, 1710].map(
              (line) => `${line}-${orientation}`,
            ),
            ...["Shift", "Control", "Alt", "Meta"].map(
              (modifier) => `1750-${modifier}-${orientation}`,
            ),
            `no-wrap-first-${orientation}`,
            `no-wrap-last-${orientation}`,
          ]),
          "1166-removal",
          "2386-nested",
          "2443-popover",
          "2487-dialog",
          "2530-automatic",
          "2530-manual",
          "2609-external-value",
          "selected-entry",
        ].map((id) => [`Android Tabs roving focus: ${id}`, 1]),
      ),
      ...Object.fromEntries(
        [
          "413-ltr-horizontal",
          "413-ltr-vertical",
          "413-rtl-horizontal",
          "413-rtl-vertical",
          "caller-cancellation-and-tab-exit",
          "outside-spatial-focus",
        ].map((id) => [`Android ToggleGroup roving focus: ${id}`, 1]),
      ),
    },
    "composite-focus-window.native.test.tsx": {
      "mounted Android composite focus: tabs-first": 1,
      "mounted Android composite focus: tabs-last": 1,
      "mounted Android composite focus: tabs-disabled": 1,
      "mounted Android composite focus: tabs-skip": 1,
      "mounted Android composite focus: toggle-home": 1,
      "mounted Android composite focus: toggle-end": 1,
      "mounted Android composite focus: tabs-wrap-control": 1,
      "mounted Android composite focus: tabs-enabled-control": 1,
      ...Object.fromEntries(
        ["home", "end"].flatMap((key) =>
          ["manual", "automatic", "disabled-manual", "disabled-automatic"].map((mode) => [
            `mounted Android composite focus: tabs-${key}-${mode}`,
            1,
          ]),
        ),
      ),
      "a Tabs.List with a View render override tracks only its current tabs": 1,
    },
    "disclosure-keyboard-fabric.native.test.tsx": {
      "routes the stock Android activation click to the %s disclosure or the next button": 4,
    },
    "tabs-indicator.native.test.tsx": {
      [indicatorTitle(
        "refreshes the opposite edge when clearing a translation shrinks the native overflow",
      )]: 1,
      [indicatorScriptTitle(
        "leaves native server output unmeasured and emits no pre-hydration script",
      )]: 1,
    },
    "toolbar-trigger-activation.native.test.tsx": {
      "opens an enabled %s Menu trigger on ArrowDown": 2,
      "opens an enabled %s Select trigger on ArrowDown": 2,
    },
  },
  behaviorResiduals: [
    ...tabsPanelAnimations.map((title) => ({
      file: "src/tabs/panel/TabsPanel.test.tsx",
      title,
      remaining:
        "The mounted native panel animates through its entry or exit and preserves the host until completion. Browser stylesheet discovery, transition events and physical paint remain open.",
    })),
    ...behaviorResiduals,
    ...Object.entries(toolbarHostCases).flatMap(([file, titles]) =>
      Object.entries(titles)
        .filter(([title]) => !mountedToolbarCases.has(title))
        .map(([title, remaining]) => ({ file: `src/${file}`, title, remaining })),
    ),
    ...toolbarPointerCases,
    {
      file: "src/tabs/tab/TabsTab.test.tsx",
      title:
        "<Tabs.Tab /> › prop: nativeButton › renders as an anchor and toggles selection when `nativeButton` is false",
      remaining:
        "The native fixture renders the supplied link hosts and verifies selection after pressing one. The HTML anchor tag identity is browser-specific.",
    },
    ...toolbarListPopupCases.map(({ line, title, remaining }) => ({
      file: "src/toolbar/button/ToolbarButton.test.tsx",
      line,
      title,
      remaining,
    })),
    ...Object.entries(toolbarInteractionCases).flatMap(([file, titles]) =>
      titles
        .filter((title) => !mountedToolbarCases.has(title))
        .map((title) => ({
          file: `src/${file}`,
          title,
          remaining: title.includes("dispatches real clicks")
            ? "Both native press callbacks run once. HTML click capture and bubbling and OS keyboard action delivery remain outside the renderer."
            : / › (?:Dialog|AlertDialog|Menu|Select) › /.test(title)
              ? "Checks native focus requests, activation and key delivery. System focus transfer and restoration need an emulator run."
              : "The renderer exercises native handler delivery and state. Real mouse targeting and focus arbitration need a mouse on a device or emulator.",
        })),
    ),
    ...Object.entries(tabsInteractionCases).flatMap(([file, titles]) =>
      titles
        .filter(
          (title) =>
            file !== "tabs/panel/TabsPanel.test.tsx" && !tabsPointerCallbacks.includes(title),
        )
        .map((title) => ({
          file: `src/${file}`,
          title,
          remaining:
            file === "tabs/list/TabsList.test.tsx"
              ? "The label reference resolves to an existing nativeID in the renderer. Confirm the name announced by the platform accessibility service."
              : "A mounted Android API 35 window sends the stock mouse phases through packed public Tabs. The replay observes native focus and the selected tab after each phase. Installed Fabric transport and physical mouse input remain unverified. See android-focus-scope/tabs-pointer.md.",
        })),
    ),
    ...Object.entries(disclosureCases).flatMap(([file, titles]) =>
      Object.entries(titles).flatMap(([title, remaining]) => {
        if (!remaining) return [];
        const windowEvidence = disclosureTriggerWindowEvidence[file];
        return [
          {
            file: `src/${file}`,
            title,
            remaining,
            ...(remaining === disabledDisclosureTraversal && {
              line: windowEvidence.line,
              platformEvidence: {
                platform: "android-jvm-api-35",
                status: "passed",
                nativeFile: "disclosure-trigger-window.native.test.tsx",
                receipt: "android-focus-scope/disclosure-trigger-traversal.md",
                scene: windowEvidence.scene,
              },
            }),
          },
        ];
      }),
    ),
    ...Object.entries(disclosurePanelMotionCases).flatMap(([file, cases]) =>
      cases.map(([, title, remaining]) => ({ file: `src/${file}`, title, remaining })),
    ),
    ...Object.entries(indicatorResiduals).map(([title, remaining]) => ({
      file: `src/${indicatorFile}`,
      title: indicatorTitle(title),
      remaining,
    })),
    ...Object.entries(indicatorScriptCases).map(([title, remaining]) => ({
      file: `src/${indicatorFile}`,
      title: indicatorScriptTitle(title),
      remaining,
    })),
  ],
  behaviorGaps: [
    ...browserGaps(
      {
        "tabs/tab/TabsTab.test.tsx": [
          "<Tabs.Tab /> › prop: nativeButton › renders a react-router Link",
        ],
      },
      "The pinned react-router Link renders an HTML anchor and this fixture queries its href attribute.",
    ),
    ...browserGaps(
      hiddenUntilFoundGaps,
      "HTML hidden=until-found and browser find-in-page behavior",
    ),
    ...browserSuiteGaps(
      "tabs/indicator/TabsIndicator.test.tsx",
      [
        "<Tabs.Indicator /> › pre-hydration rendering ›",
        "<Tabs.Indicator /> › pre-hydration script execution ›",
      ],
      "Browser HTML hydration and inline indicator script execution",
    ),
    ...browserSuiteGaps(
      "collapsible/panel/CollapsiblePanel.test.tsx",
      [
        "<Collapsible.Panel /> › interrupted beforematch opens ›",
        "<Collapsible.Panel /> › prop: hiddenUntilFound ›",
      ],
      "Browser beforematch dispatch and hidden=until-found reveal",
    ).filter(
      ({ title }) => !title.startsWith("<Collapsible.Panel /> › prop: hiddenUntilFound › warns"),
    ),
    ...browserSuiteGaps(
      "collapsible/panel/CollapsiblePanel.test.tsx",
      [
        "<Collapsible.Panel /> › CSS transitions ›",
        "<Collapsible.Panel /> › CSS animations ›",
        "<Collapsible.Panel /> › React.Activity ›",
      ],
      "CSS transition/keyframe timing and browser animation events. Native panel retention and unmount are exercised separately.",
    ),
  ],
};
