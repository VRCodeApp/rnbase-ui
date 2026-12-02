const ts = require("typescript-js");
const { join } = require("node:path");
const { callName, findAll, isTest, readSource, testName, upstreamReact } = require("#upstream");
const { selectedNames } = require("#behavior-planning");
const { collectionControlsEdits } = require("#collection-controls-source");

const behaviorCases = {
  "toolbar/root/ToolbarRoot.test.tsx": {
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

const behaviorResiduals = [];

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
    const matching = newTests.filter((node) => testName(node) === title);
    const remaining = [];
    if (
      options.keyboard &&
      (matching.some((node) => node.getText(source).includes(".toHaveFocus()")) ||
        title.includes("focusableWhenDisabled") ||
        title.includes("toolbar items can"))
    ) {
      remaining.push(
        "The native renderer exercises key dispatch and the composite highlight. System focus delivery and tab traversal require a device.",
      );
    }
    if (
      path === "toolbar/button/ToolbarButton.test.tsx" &&
      /(?:Switch|Select) › disabled state$/.test(title)
    ) {
      remaining.push(
        "The intrinsic HTML button warning applies to the web component. This case checks disabled interaction, native accessibility state and focus eligibility.",
      );
    }
    if (
      path === "collapsible/panel/CollapsiblePanel.test.tsx" &&
      /unmounts a panel that mounts after|finishes closing when the render function/.test(title)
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
    /finishes closing when the render function removes the panel element$/,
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
    /› keyboard navigation ›/,
    /toolbar items can be focused when disabled by default$/,
    /toolbar items can individually disable focusableWhenDisabled$/,
    /keeps an enabled item with focusableWhenDisabled=\{false\} navigable$/,
    /skips a disabled Toolbar.Input with focusableWhenDisabled=\{false\}$/,
  ],
  { keyboard: true, textHostQueries: { Link: "link" } },
);

register("toolbar/separator/ToolbarSeparator.test.tsx", [
  /uses a %s separator in a %s toolbar$/,
  /allows its orientation to be overridden$/,
]);

register(
  "toolbar/button/ToolbarButton.test.tsx",
  [
    /› prop: disabled › disables the button$/,
    /› (Switch|Menu|Select|Dialog|Popover|Toggle and ToggleGroup) › disabled state$/,
    /› (?:Dialog|Popover|Toggle and ToggleGroup) › handles interactions$/,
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
const dedicatedCases = {
  [indicatorFile]: {
    "tabs-indicator.native.test.tsx": indicatorNativeCases.map(indicatorTitle),
  },
  "accordion/root/AccordionRoot.test.tsx": {
    "disclosure.native.test.tsx": [
      "<Accordion.Root /> › BaseUIChangeEventDetails › onValueChange cancel() prevents closing while uncontrolled",
    ],
  },
};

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

const htmlButtonGaps = {
  "accordion/trigger/AccordionTrigger.test.tsx": [
    "<Accordion.Trigger /> › renders the disabled attribute when disabled",
  ],
  "collapsible/trigger/CollapsibleTrigger.test.tsx": [
    "<Collapsible.Trigger /> › renders the disabled attribute when disabled",
  ],
  "toolbar/button/ToolbarButton.test.tsx": [
    "<Toolbar.Button /> › prop: disabled › uses the disabled attribute when focusableWhenDisabled is false",
    "<Toolbar.Button /> › rendering other Base UI components › Switch › renders a switch",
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
    "toolbar-trigger-activation.native.test.tsx": {
      "opens an enabled %s Menu trigger on ArrowDown": 2,
      "opens an enabled %s Select trigger on ArrowDown": 2,
    },
  },
  behaviorResiduals: [
    ...behaviorResiduals,
    ...indicatorNativeCases.map((title) => ({
      file: `src/${indicatorFile}`,
      title: indicatorTitle(title),
      remaining: title.includes("translate longhand")
        ? "CSS percentage translate longhand and styling variables. Native transform percentages and public position and size are exercised."
        : "Computed CSS custom properties. Native runs assert the same position and dimensions through indicator state and layout props.",
    })),
  ],
  behaviorGaps: [
    ...browserGaps(
      hiddenUntilFoundGaps,
      "HTML hidden=until-found and browser find-in-page behavior",
    ),
    ...browserGaps(
      htmlButtonGaps,
      "HTML button disabled attribute distinction or intrinsic-tag warning",
    ),
    ...browserSuiteGaps(
      "tabs/indicator/TabsIndicator.test.tsx",
      [
        "<Tabs.Indicator /> › pre-hydration rendering ›",
        "<Tabs.Indicator /> › pre-hydration script execution ›",
      ],
      "Browser HTML hydration and inline indicator script execution",
    ),
    ...browserGaps(
      {
        [indicatorFile]: [
          "overlays the active tab when an ancestor uses the rotate longhand",
          "overlays the active tab when an ancestor uses a flipping scale longhand",
          "follows the active tab when it uses the translate longhand",
        ].map(indicatorTitle),
      },
      "CSS standalone transform properties and computed styles. React Native represents these transformations in its transform array.",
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
