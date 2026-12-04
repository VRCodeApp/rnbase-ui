const focusDismiss = require("#private-focus-dismiss-selection");
const tabbable = require("#tabbable-selection");
const ts = require("typescript-js");
const { callName, exactParameterTitles, findAll } = require("#upstream");

const pathPrefix = "utils/popups/";
// The generated fixture is one level below the selection files.
const nativeModule = (path) => `../../../../../../../npm/@rnbase-ui/react/dist/native/${path}`;
const popupModule = (path) => nativeModule(`${pathPrefix}${path}`);

function replace(node, text) {
  return [node.getStart(), node.getEnd(), text];
}

function calls(source, name) {
  return findAll(source, (node) => ts.isCallExpression(node) && callName(node.expression) === name);
}

function editHostInputs(source) {
  return findAll(
    source,
    (node) => ts.isCallExpression(node) && callName(node.expression) === "document.createElement",
  ).map((node) => replace(node, "{}"));
}

function storeEdits(source) {
  const connectedButton = source.statements.find(
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === "createConnectedButton",
  );
  if (!connectedButton) throw new Error("Review the connected trigger fixture in store.test.ts");
  const hostInputs = editHostInputs(source).filter(
    (edit) => edit[0] >= connectedButton.end || edit[1] <= connectedButton.pos,
  );
  const eventInputs = findAll(source, ts.isNewExpression).flatMap((node) => {
    const name = callName(node.expression);
    if (name === "DOMRect") {
      return [replace(node, "({ x: 0, y: 0, width: 0, height: 0 })")];
    }
    if (name === "KeyboardEvent" || name === "PointerEvent") {
      return [replace(node.expression, "Event")];
    }
    if (name === "MouseEvent") {
      const [type, options] = node.arguments;
      return [
        replace(
          node,
          `Object.assign(new Event(${type.getText()}), ${options?.getText() ?? "{ detail: 0 }"})`,
        ),
      ];
    }
    return [];
  });

  return [
    ...hostInputs,
    ...eventInputs,
    replace(
      connectedButton,
      // Fabric exposes isConnected on host refs. These unit tests supply the host state as input.
      "function createConnectedButton() { return { isConnected: true }; }",
    ),
  ];
}

const publicHandles = {
  "../../alert-dialog/handle": ["AlertDialog", "alert-dialog"],
  "../../dialog/store/DialogHandle": ["Dialog", "dialog"],
  "../../menu/store/MenuHandle": ["Menu", "menu"],
  "../../popover/store/PopoverHandle": ["Popover", "popover"],
  "../../preview-card/store/PreviewCardHandle": ["PreviewCard", "preview-card"],
  "../../tooltip/store/TooltipHandle": ["Tooltip", "tooltip"],
};

function handleEdits(source) {
  const baseCleanup = calls(source, "vi.useRealTimers");
  if (baseCleanup.length !== 1) throw new Error("Review the handle timer cleanup");
  return [
    [0, 0, 'import { resetAnimationFrameScheduler } from "@rnbase-ui/utils/useAnimationFrame";\n'],
    ...editHostInputs(source),
    ...source.statements.filter(ts.isImportDeclaration).flatMap((statement) => {
      const handle = publicHandles[statement.moduleSpecifier.text];
      if (!handle || statement.importClause.isTypeOnly) return [];
      const [namespace, path] = handle;
      return [
        replace(
          statement,
          `import { ${namespace} } from "@rnbase-ui/react/${path}";\nconst create${namespace}Handle = ${namespace}.createHandle;`,
        ),
      ];
    }),
    // Jest 29's modern timers schedule requestAnimationFrame on a 16 ms boundary.
    ...calls(source, "vi.advanceTimersToNextFrame").map((node) =>
      replace(node, "vi.advanceTimersByTime(16)"),
    ),
    // Discard any overlap frame left by a case whose subject is store attachment.
    replace(baseCleanup[0], "resetAnimationFrameScheduler(); vi.useRealTimers()"),
  ];
}

function renderEdits(source, _path, wanted) {
  const edits = editHostInputs(source);
  for (const test of wanted) {
    const callback = test.arguments[1];
    const renderCalls = [...calls(callback, "render"), ...calls(callback, "rerender")].filter(
      (node) => !ts.isAwaitExpression(node.parent),
    );
    if (!renderCalls.length) continue;
    if (!callback.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword)) {
      edits.push([callback.getStart(), callback.getStart(), "async "]);
    }
    for (const node of renderCalls) {
      edits.push([node.getStart(), node.getStart(), "await "]);
      const element = node.arguments[0];
      if (element && ts.isArrayLiteralExpression(element)) {
        edits.push([element.getStart(), element.getStart(), "<React.Fragment>{"]);
        edits.push([element.getEnd(), element.getEnd(), "}</React.Fragment>"]);
      }
    }
  }
  return edits;
}

function storeUtilsEdits(source, path, wanted) {
  const browserId = findAll(
    source,
    (node) =>
      ts.isExpressionStatement(node) && node.getText() === "popupElement.id = 'explicit-popup-id';",
  );
  if (browserId.length !== 1) throw new Error("Review the explicit popup id input");
  const nativeIdInput = findAll(
    source,
    (node) => ts.isShorthandPropertyAssignment(node) && node.name.text === "popupElement",
  );
  if (nativeIdInput.length !== 1) throw new Error("Review the popup id store update");
  const refOnlyTrigger = source.text.indexOf("function RefOnlyTrigger({ id, store }");
  const localRef = findAll(
    source,
    (node) =>
      ts.isVariableStatement(node) &&
      node.getText() === "const elementRef = React.useRef<HTMLButtonElement | null>(null);",
  );
  if (refOnlyTrigger === -1 || localRef.length !== 1) {
    throw new Error("Review the ref-only trigger fixture");
  }
  const refInputs = [...wanted].flatMap((test) => {
    const [query] = calls(test, "screen.getByTestId");
    if (!query) return [];
    const callback = test.arguments[1];
    const start = callback.body.getStart() + 1;
    const tags = findAll(
      callback,
      (node) => ts.isJsxSelfClosingElement(node) && node.tagName.getText() === "RefOnlyTrigger",
    );
    return [
      [start, start, "\nconst elementRef = React.createRef();"],
      ...tags.map((tag) => [tag.tagName.end, tag.tagName.end, " elementRef={elementRef}"]),
      replace(query, "elementRef.current"),
      [
        query.parent.parent.parent.end,
        query.parent.parent.parent.end,
        "\nexpect(element).not.toBeNull();",
      ],
    ];
  });
  const paramStart = refOnlyTrigger + "function RefOnlyTrigger".length;
  const params = "({ id, store }: { id: string | undefined; store: TestPopupStore })";
  if (source.text.slice(paramStart, paramStart + params.length) !== params) {
    throw new Error("Review the ref-only trigger parameters");
  }
  return [
    ...renderEdits(source, path, wanted),
    ...refInputs,
    [paramStart, paramStart + params.length, "({ id, store, elementRef })"],
    replace(localRef[0], ""),
    replace(browserId[0], ""),
    replace(nativeIdInput[0], "popupElement, renderedPopupId: 'explicit-popup-id'"),
  ];
}

function floatingEdits(source, path, wanted) {
  const rectangle = findAll(
    source,
    (node) => ts.isNewExpression(node) && callName(node.expression) === "DOMRect",
  );
  if (rectangle.length !== 1) throw new Error("Review the virtual positioning reference");
  const [x, y, width, height] = rectangle[0].arguments.map((node) => node.getText());
  return [
    ...renderEdits(source, path, wanted),
    ...["document.body.append", "referenceElement.remove", "positionerElement.remove"].flatMap(
      (name) => calls(source, name).map((node) => replace(node.parent, "")),
    ),
    replace(rectangle[0], `({ x: ${x}, y: ${y}, width: ${width}, height: ${height} })`),
  ];
}

function viewportEdits(source) {
  const measurement = calls(source, "calculateRelativePosition");
  if (measurement.length !== 1) throw new Error("Review the viewport geometry assertion");
  const test = findAll(
    source,
    (node) =>
      ts.isArrowFunction(node) && node.pos < measurement[0].pos && node.end >= measurement[0].end,
  ).at(-1);
  if (!test) throw new Error("Review the viewport geometry case");
  return [
    [0, 0, 'import { measureViewportTriggerOffset } from "../popup-store-fixture.jsx";\n'],
    [test.getStart(), test.getStart(), "async "],
    replace(measurement[0], "await measureViewportTriggerOffset(from, to)"),
  ];
}

const layoutEffect = { "@base-ui/utils/useIsoLayoutEffect": "@rnbase-ui/utils/useIsoLayoutEffect" };
const popupStoreFixtureImports = {
  ...layoutEffect,
  "@testing-library/react": "@testing-library/react-native",
  "../../../test/popupStoreTestUtils": "../popup-store-fixture.jsx",
};

const registryCases = [
  "descendants returns the descendants and $name",
  "descendants in a deep tree $name",
  "descendants includes open descendants behind contextless intermediary nodes",
  "ancestors returns an array of ancestors",
  "getNode returns the node with the given id",
  "lists every node, including one whose parent is in another tree",
  "hasBlockingChild is true for an open descendant that does not let the dismissal bubble",
  "hasBlockingChild ignores closed descendants and treats an unset flag as blocking",
  "hasBlockingChild finds an open blocking descendant below a closed child",
  "hasBlockingChild ignores a blocking node in a sibling subtree",
];

const behaviorCases = {
  [`${pathPrefix}store.test.ts`]: {
    sourceEdits: storeEdits,
    importReplacements: {
      "./store": popupModule("store.native.js"),
      "../../internals/createBaseUIEventDetails": nativeModule(
        "internals/createBaseUIEventDetails.js",
      ),
    },
  },
  [`${pathPrefix}popupHandle.test.ts`]: {
    sourceEdits: handleEdits,
    importReplacements: {
      "./popupHandle": popupModule("popupHandle.native.js"),
      "./popupTriggerMap": popupModule("popupTriggerMap.js"),
    },
  },
  [`${pathPrefix}popupTriggerMap.test.ts`]: {
    lowerBrowserGuards: true,
    sourceEdits: editHostInputs,
    importReplacements: { "./popupTriggerMap": popupModule("popupTriggerMap.js") },
  },
  [`${pathPrefix}popupStateMapping.test.ts`]: {
    importReplacements: { "./popupStateMapping": popupModule("popupStateMapping.js") },
  },
  [`${pathPrefix}popupStoreUtils.test.tsx`]: {
    sourceEdits: storeUtilsEdits,
    importReplacements: {
      ...popupStoreFixtureImports,
      "./popupStoreUtils": popupModule("popupStoreUtils.js"),
      "./popupTriggerMap": popupModule("popupTriggerMap.js"),
    },
  },
  [`${pathPrefix}popupRoot.test.tsx`]: {
    sourceEdits: renderEdits,
    importReplacements: {
      ...popupStoreFixtureImports,
      "./popupRoot": popupModule("popupRoot.native.js"),
      "./store": popupModule("store.native.js"),
    },
  },
  [`${pathPrefix}tree/PopupTreeRegistry.test.ts`]: {
    only: registryCases.map((title) => `PopupTreeRegistry › ${title}`),
    importReplacements: { "./PopupTreeRegistry": popupModule("tree/PopupTreeRegistry.js") },
  },
  [`${pathPrefix}tree/PopupTree.test.tsx`]: {
    sourceEdits(source) {
      const text = findAll(
        source,
        (node) => ts.isReturnStatement(node) && node.getText() === "return props.label;",
      );
      if (text.length !== 1) throw new Error("Review the PopupTree text fixture");
      return [replace(text[0], "return <Text>{props.label}</Text>;")];
    },
    importReplacements: {
      "./PopupTree": popupModule("tree/PopupTree.js"),
      "./PopupTreeRegistry": popupModule("tree/PopupTreeRegistry.js"),
    },
  },
  [`${pathPrefix}floating-root/useFloatingRootStore.test.tsx`]: {
    sourceEdits: editHostInputs,
    importReplacements: {
      "./useFloatingRootStore": popupModule("floating-root/useFloatingRootStore.js"),
      "../tree/PopupTree": popupModule("tree/PopupTree.js"),
      "../tree/PopupTreeRegistry": popupModule("tree/PopupTreeRegistry.js"),
    },
  },
  [`${pathPrefix}viewport/usePopupViewport.test.tsx`]: {
    sourceEdits: viewportEdits,
    omitDeclarations: ["createElementWithRect"],
    importReplacements: {
      "./usePopupViewport": popupModule("viewport/usePopupViewport.native.js"),
    },
  },
  [`${pathPrefix}positioning/useFloating.test.tsx`]: {
    sourceEdits: floatingEdits,
    importReplacements: {
      "./useFloating": popupModule("positioning/useFloating.native.js"),
      "../popupTriggerMap": popupModule("popupTriggerMap.js"),
      "../floating-root/FloatingRootStore": popupModule("floating-root/FloatingRootStore.js"),
    },
  },
  [`${pathPrefix}event.test.ts`]: {
    // Jest already uses the Node environment, so platform.env.jsdom is false.
    omitSetup: ["vi.mock"],
    importReplacements: {
      "./event": popupModule("event.js"),
      "@base-ui/utils/platform": "@rnbase-ui/utils/platform",
    },
  },
};

for (const selection of Object.values(behaviorCases)) {
  selection.coverageScope = "native-internal";
  selection.exactParameterTitles = exactParameterTitles;
}

const hidePath = "positioning/hideMiddleware.test.ts";
const hideThresholds = "hideMiddleware › matches Floating UI hide() for reference overflow %#";
const hideUnmeasured = "hideMiddleware › treats an all-zero reference rect as hidden";
const hideCases = [hideThresholds, hideUnmeasured];

const elementPath = "element.test.ts";
const elementCases = [
  "isEventTargetWithin › returns false for an outside target when the event lacks composedPath",
  "isEventTargetWithin › returns true for a light-DOM child when the event lacks composedPath",
];

const guardPath = "useTriggerFocusGuards.test.tsx";
const triggerGuardEscapeFixture = "trigger-guards-escape-tab.native.test.tsx";
const triggerGuardEscapeTitle =
  "moves focus after the trigger when tabbing forward from the popup during its exit animation";
const triggerGuardEscape = `useTriggerFocusGuards › $name › ${triggerGuardEscapeTitle}`;
const triggerGuardFamilies = ["Menu", "Popover"];

const browserOnlySuites = {
  "element.test.ts":
    "This case needs a ShadowRoot whose inner target is outside the ordinary containment tree. Fabric host ancestry covers the separate child and outside-target cases.",
  [guardPath]:
    "Checks document Tab guards and browser focus traversal. Native portals use native focus and host ancestry.",
};

const inlineRectPath = "inlineRect.test.ts";
const inlineFocusCase = "inlineRect › clears stored coords on focus";
const measuredInlineCases = [
  "creates inline middleware rects from the hovered line",
  "uses the edge-aligned rect for left placements",
  "uses the edge-aligned rect for right placements",
].map((title) => `inlineRect › ${title}`);

const nativeInlineCases = {
  "inlineRect › stores undefined when the trigger does not wrap":
    "After a closed trigger becomes one measured line, a pointer move clears its previous sample. If the text wraps again before opening, the original enter at (5,25) anchors the popup to line 1. DOM rectangles and physical pointer and layout delivery remain open.",
  "inlineRect › updates stored coords on mouse move while closed":
    "A native pointer move to (5,25) while closed is retained and selects line 1 when the pending hover opens. DOM mouse-event storage and physical text hit testing remain unverified.",
  "inlineRect › does not update stored coords on mouse move while open":
    "A delivered RN pointer move to (5,25) preserves the stored point (1,1) and the open popup's line 0 anchor. DOM mouse-event dispatch remains outside this fixture.",
  "inlineRect › does not update stored coords on mouse enter while open":
    "A delivered RN pointer enter at (5,25) preserves the stored point (1,1) and the open popup's line 0 anchor. DOM mouse-event dispatch remains outside this fixture.",
  "inlineRect › updates stored coords from a native mouse event while open":
    "With the public popup open, the ordinary pointer move preserves line 0. Calling the same native setter used by the trigger with that event replaces its saved point with (5,25) and index 1 on the identical stock host. Browser MouseEvent and physical pointer delivery remain outside the renderer replay.",
  "inlineRect › reuses the captured line index if client coordinates become stale":
    "Captures line 0 at (100,5) on pointer entry. When the lines move down 100 points before the delayed open, the popup anchors at (80,100,40,10) and follows the same line on later layout. Physical text hit testing and the DOM middleware reset remain open.",
  "inlineRect › uses the fallback rect for disjoint two-line rects when coords miss":
    "The native anchor uses the combined (0,0,120,30) rectangle after a delivered (200,200) miss. The renderer chooses the event recipient and supplies the line metrics. DOM getClientRects, hardware hit testing and the middleware reset remain unverified.",
  "inlineRect › does not create inline rects when the reference does not wrap":
    "Single-line Text metrics use the measured native host, including an inset line that differs from the host. Adding a second line selects the inset anchor. The web middleware's empty result remains outside this fixture.",
  "inlineRect › does not run when the reference has no client rects":
    "Absent RN Text metrics leave the measured host as the native anchor without a viewport hit test. The DOM method-existence guard remains browser-only.",
  "inlineRect › does not reset when the inline rect matches the current reference rect":
    "Adding a matching line rect keeps the measured anchor stable without publishing another native placement. Changing its width publishes new geometry. The browser middleware's empty reset response remains outside this fixture.",
  "inlineRect › ignores stored coords from a different element":
    "Switching the open native popup to a second trigger ignores the first anchor's stored (100,5) and line 0. The second trigger supplies the (0,100,60,30) fallback. The middleware's DOM identity check remains outside this fixture.",
  "inlineRect › accepts stored coords from a virtual reference context element":
    "The public native Positioner uses the first virtual fragment at (80,0,40,10) after hovering its context trigger at (100,5). Moving the virtual lines preserves that index. A different mounted trigger uses the placement edge, and a single fragment uses the supplied bounding rectangle. The browser middleware reset and physical pointer hit testing remain unverified.",
  "inlineRect › converts client-space inline rects through the positioning platform":
    "Stock Text layout is supplied in RN-local coordinates. Measuring the trigger window at +500 vertically yields the same (140,800,40,30) anchor and native popup placement. The DOM virtual rect conversion callback and its call count remain browser-only.",
};

const safePolygonPath = "interactions/safePolygon.test.ts";
const safePolygonCases = [
  [
    "does not close when a nested child is open",
    "Exercises an open nested Preview Card in the native popup tree with delivered pointer movement. OS delivery across the trigger, popup and nested hosts remains unverified.",
  ],
  [
    "does not close when an open nested child is behind a contextless intermediary node",
    "Exercises traversal across the native registry's contextless node. OS delivery while crossing into the nested popup remains unverified.",
  ],
  [
    "closes after intent timeout when no nested child is open",
    "Exercises the pinned movement and 40 ms timeout with a kept-mounted closed child. Physical pointer delivery and timing remain unverified.",
  ],
  [
    "keeps open while moving through the trough on %s placement",
    "Exercises each pinned placement and trough point using delivered native host events and viewport measurements. Physical movement between hosts and dwelling in the trough remain unverified.",
  ],
  [
    "closes when moving away from corridor on %s placement",
    "Exercises all four pinned movement points and verifies closure before the renderer clock advances. Physical coordinate delivery and routing across the host remain unverified.",
  ],
  [
    "resets traversal state for a new handler invocation",
    "Exercises landing and a new native hover gesture. The web assertion also supplies a DOM target to two handlers created by the same factory, while native creates a new corridor for each gesture.",
  ],
];
const measuredSafePolygonCases = safePolygonCases.map(([title]) => `safePolygon › ${title}`);

const delayGroupPath = "delay-group/FloatingDelayGroup.test.tsx";
const delayGroupCases = [
  "groups delays correctly",
  "timeoutMs",
  "resets the instant phase after Strict Mode replays the lifecycle effects",
  "keeps the active context when an inactive consumer unmounts",
  "keeps the timeout active when the last closed consumer unmounts",
  "does not re-render unrelated consumers",
].map((title) => `FloatingDelayGroup › ${title}`);
const registryPath = "tree/PopupTreeRegistry.test.ts";
const registryHostCases = [
  "leaves a removed node out of its queries",
  "descendantContains checks open descendants, or all of them with includeClosed",
  "descendantContains checks a descendant's trigger with includeTriggers",
  "descendantContains checks a closed descendant's trigger only with includeClosed",
].map((title) => `PopupTreeRegistry › ${title}`);

const finalFocusCase =
  "preserves the tab destination after the exit transition with finalFocus as a %s and trigger tabIndex=%s";
const guardFinalFocus = `useTriggerFocusGuards › $name › tabbing %s › ${finalFocusCase}`;
const noNeighborCase =
  "returns focus to the trigger when no outside element is tabbable and trigger tabIndex=%s";
const guardNoNeighbor = `useTriggerFocusGuards › $name › tabbing %s › ${noNeighborCase}`;
const noNeighborRows = ["Menu", "Popover"].flatMap((family) =>
  ["forward", "backward"].flatMap((direction) =>
    [0, -1].map(
      (index) =>
        `useTriggerFocusGuards › ${family} › tabbing ${direction} › ${noNeighborCase.replace("%s", String(index))}`,
    ),
  ),
);
const guardCurrentOrderCase =
  "uses the current tab order when an adjacent control is %s during close";
const guardCurrentOrder = `useTriggerFocusGuards › $name › tabbing %s › ${guardCurrentOrderCase}`;
const currentOrderRows = ["Menu", "Popover"].flatMap((family) =>
  ["forward", "backward"].flatMap((direction) =>
    ["disabled", "tabIndex", "hidden", "removed", "inserted", "reordered"].map(
      (change) =>
        `useTriggerFocusGuards › ${family} › tabbing ${direction} › ${guardCurrentOrderCase.replace("%s", change)}`,
    ),
  ),
);
const finalFocusRows = ["Menu", "Popover"].flatMap((family) =>
  ["forward", "backward"].flatMap((direction) =>
    [0, -1].flatMap((index) =>
      ["ref", "function"].map(
        (kind) =>
          `useTriggerFocusGuards › ${family} › tabbing ${direction} › ${finalFocusCase.replace("%s", kind).replace("%s", String(index))}`,
      ),
    ),
  ),
);
const guardModalCase = "preserves the surrounding modal dialog focus trap";
const guardModal = `useTriggerFocusGuards › $name › tabbing %s › ${guardModalCase}`;
const guardModalRows = ["Menu", "Popover"].flatMap((family) =>
  ["forward", "backward"].map(
    (direction) => `useTriggerFocusGuards › ${family} › tabbing ${direction} › ${guardModalCase}`,
  ),
);

const dedicatedCases = {
  ...focusDismiss.dedicatedCases,
  ...tabbable.dedicatedCases,
  [`${pathPrefix}${guardPath}`]: {
    "menu-tab-no-neighbor.native.test.tsx": [
      {
        title: guardNoNeighbor,
        line: 239,
        nativeTitle: `useTriggerFocusGuards › Menu › tabbing forward › ${noNeighborCase}`,
        parameterTitles: () => noNeighborRows,
      },
    ],
    "controlled-trigger-order.native.test.tsx": [
      {
        title: guardCurrentOrder,
        line: 157,
        parameterTitles: () => currentOrderRows,
      },
    ],
    "menu-tab-exit-focus.native.test.tsx": [
      {
        title: guardFinalFocus,
        line: 106,
        parameterTitles: () => finalFocusRows,
      },
    ],
    [triggerGuardEscapeFixture]: [
      {
        title: triggerGuardEscape,
        line: 68,
        nativeTitle: triggerGuardEscape.replace("$name", "%s"),
        parameterTitles: () =>
          triggerGuardFamilies.map((family) => triggerGuardEscape.replace("$name", family)),
      },
    ],
    "trigger-focus-dialog.native.test.tsx": [
      {
        title: guardModal,
        line: 207,
        parameterTitles: () => guardModalRows,
      },
    ],
  },
  [`${pathPrefix}${elementPath}`]: { "popup-target-ancestry.native.test.tsx": elementCases },
  [`${pathPrefix}${hidePath}`]: {
    "anchor-positioning.native.test.tsx": hideCases,
  },
  [`${pathPrefix}${delayGroupPath}`]: {
    "private-floating-delay-group.native.test.tsx": delayGroupCases,
  },
  [`${pathPrefix}${registryPath}`]: {
    "private-popup-tree-registry.native.test.tsx": registryHostCases,
  },
  [`${pathPrefix}${inlineRectPath}`]: {
    "preview-card-geometry.native.test.tsx": [inlineFocusCase, ...measuredInlineCases],
    "preview-card-inline-rect.native.test.tsx": Object.keys(nativeInlineCases),
  },
  [`${pathPrefix}${safePolygonPath}`]: {
    "preview-card-hover-intent.native.test.tsx": measuredSafePolygonCases,
  },
};

const behaviorResiduals = [
  {
    file: `src/${pathPrefix}${guardPath}`,
    line: 239,
    title: guardNoNeighbor,
    remaining:
      "All eight rows close and leave focus on the trigger when Android has no outside destination. The mounted manager sends forward Menu Tab from its item, forward Popover Tab from its focusable child, and backward Tab from either trigger. The packed public receivers close once and keep focus after unmount for both trigger tab indices. Automatic opening focus, installed Fabric delivery, iOS hardware Tab, and the browser guards and tabindex attribute remain open.",
  },
  {
    file: `src/${pathPrefix}${guardPath}`,
    line: 207,
    title: guardModal,
    remaining:
      "Menu forward splits the Android destination event and accepted focus command across the JVM and renderer. Popover forward pairs the JVM's ordinary Tab traversal with a delivered focus transition. Menu backward and Popover backward use the relevant native registration to wrap Shift+Tab inside the parent, then the renderer delivers the resulting focus transition. Each JVM route stays in a separate modal window. Automatic opening focus, physical Fabric delivery, app-hosted modal traversal, iOS and DOM guards remain open.",
  },
  {
    file: `src/${pathPrefix}${guardPath}`,
    line: 157,
    title: guardCurrentOrder,
    remaining:
      "For Menu and Popover in both directions, the public renderer accepts the mounted Android JVM key payload and records the controlled commit and its native command. The JVM applies the committed order and props to stock Android views and measures focus after the command and popup removal. Physical Fabric delivery and browser DOM guards remain open.",
  },
  {
    file: `src/${pathPrefix}${guardPath}`,
    line: 106,
    title: guardFinalFocus,
    remaining:
      "All 16 Menu and Popover variations retain the destination through a 200 ms native Animated exit with a finalFocus ref or callback and either trigger tabIndex. Forward Menu delivers the registered Android Tab event. Popover receives unconsumed Tab events before the renderer delivers the focus transitions. Backward Menu delivers the focus transition from the trigger to the preceding button. OS destination selection in this fixture, automatic native opening focus, the DOM guards and tabindex attribute, and CSS transition timing remain open.",
  },
  ...focusDismiss.behaviorResiduals,
  ...tabbable.behaviorResiduals,
  {
    file: `src/${pathPrefix}${guardPath}`,
    title: triggerGuardEscape,
    line: 68,
    remaining:
      "The packed public Menu and Popover renderer cases exercise pointer opening, focus events, and the same popup host retained by the animation-completion path. Android JVM key dispatch on stock React hosts checks the following control holds actual focus during exit and after removal. The renderer supplies the resulting native focus event. Browser focus guards and CSS animation, installed Android Fabric delivery, iOS hardware traversal, and platform animation integration remain unverified.",
  },
  {
    file: `src/${pathPrefix}${hidePath}`,
    title: hideThresholds,
    remaining:
      "All five original overflow vectors run through the packed native positioning engine and its referenceHidden result. The original compares the two browser middleware results and asserts both detectOverflow calls and their reference context argument.",
  },
  {
    file: `src/${pathPrefix}${hidePath}`,
    title: hideUnmeasured,
    remaining:
      "With the original all-zero window measurement and four overflows of −1, the native positioner marks the missing host anchor hidden. An explicit virtual origin remains a valid point. The direct comparison of Floating UI React DOM hide with the upstream custom middleware remains browser-specific.",
  },
  {
    file: `src/${pathPrefix}${delayGroupPath}`,
    title: "FloatingDelayGroup › does not re-render unrelated consumers",
    remaining:
      "Checks the same handoff and the unchanged unrelated consumer with native commit counts of 12, 8, and 3. The pinned browser positioning fixture records 11, 7, and 3.",
  },
  ...registryHostCases.map((title) => ({
    file: `src/${pathPrefix}${registryPath}`,
    title,
    remaining:
      "The packed registry queries mounted View and Pressable hosts. Where a Jest ref lacks contains(), the fixture supplies ancestry from the rendered host tree. Platform containment remains a separate assertion.",
  })),
  ...measuredInlineCases.map((title) => ({
    file: `src/${pathPrefix}${inlineRectPath}`,
    title,
    remaining:
      "Native Preview Card invokes the same line-selection geometry and verifies measured placement. The browser Floating UI middleware reset and platform rect conversion are web-specific.",
  })),
  ...Object.entries(nativeInlineCases).map(([title, remaining]) => ({
    file: `src/${pathPrefix}${inlineRectPath}`,
    title,
    remaining,
  })),
  ...safePolygonCases.map(([title, remaining]) => ({
    file: `src/${pathPrefix}${safePolygonPath}`,
    title: `safePolygon › ${title}`,
    remaining,
  })),
];

const hoverIntent = "Preview Card native hover intent";
const nativeContracts = {
  "preview-card-inline-rect.native.test.tsx": {
    "inlineRect › converts a root-relative pointer to window coordinates for a virtual reference": 1,
  },
  ...focusDismiss.nativeContracts,
  ...tabbable.nativeContracts,
  "menu-tab-no-neighbor.native.test.tsx": {
    "useTriggerFocusGuards › Menu › tabbing backward › leaves focus and the boundary in place when the consumer vetoes Tab": 1,
    "useTriggerFocusGuards › Popover › tabbing forward › leaves focus and the boundary in place when the consumer vetoes Tab": 1,
    "useTriggerFocusGuards › Popover › tabbing backward › leaves focus and the boundary in place when the consumer vetoes Tab": 1,
    "only the active nested popup accepts a boundary Tab": 1,
  },
  "menu-tab-exit-focus.native.test.tsx": {
    "useTriggerFocusGuards › Menu › uses the requested final focus on Escape": 1,
    "useTriggerFocusGuards › Popover › uses the requested final focus on Escape": 1,
  },
  [triggerGuardEscapeFixture]: Object.fromEntries(
    [
      "leaves a canceled Escape open and its normal keyboard binding armed",
      "still returns focus to the trigger after an immediate Escape close",
      "returns focus on exit completion when focus never left the popup",
      "preserves deliberate focus to an unrelated control through the held exit",
    ].map((title) => [`%s retained Escape controls › ${title}`, 2]),
  ),
  "private-floating-delay-group.native.test.tsx": {
    "native delay group inputs › uses updated close and open delays across the instant-phase timeout": 1,
  },
  "preview-card-hover-intent.native.test.tsx": Object.fromEntries(
    [
      "closes immediately for a pen leaving the measured corridor",
      "ignores touch and a different mouse pointer during an active corridor",
      "keeps a touch-opened card under its existing dismissal rules",
      "falls back to the leave timeout without valid viewport measurement",
      "honors a controlled veto without retrying a dismissed corridor",
      "holds a direct open descendant after the pointer enters its native host",
      "holds a contextless open descendant after the pointer enters its native host",
      "does not infer a descendant target from unrelated coordinates alone",
      "routes Escape to the open child before the parent across a contextless node",
      "lets Escape dismiss a parent with a kept-mounted closed child",
    ].map((title) => [`${hoverIntent} › ${title}`, 1]),
  ),
};

function popupUtilityDisposition(file, title) {
  if (!file.startsWith(`src/${pathPrefix}`)) return undefined;
  const scopedResult = focusDismiss.disposition(file, title) ?? tabbable.disposition(file, title);
  if (scopedResult) return scopedResult;
  const path = file.slice(`src/${pathPrefix}`.length);
  if (path === guardPath && title === guardModal) {
    return {
      coverageScope: "native-internal",
      exactNativeTitles: true,
      nativeTitleVariants: guardModalRows,
    };
  }
  if (path === guardPath && (title === guardFinalFocus || title === guardNoNeighbor)) {
    return {
      coverageScope: "native-internal",
      exactNativeTitles: true,
      nativeTitleVariants: title === guardFinalFocus ? finalFocusRows : noNeighborRows,
    };
  }
  if (path === guardPath && title === guardCurrentOrder) {
    return {
      coverageScope: "native-internal",
      exactNativeTitles: true,
      nativeTitleVariants: currentOrderRows,
    };
  }
  if (path === hidePath && hideCases.includes(title)) {
    return {
      coverageScope: "native-internal",
      exactNativeTitles: true,
      nativeTitleVariants:
        title === hideThresholds
          ? [0, 1, 2, 3, 4].map((index) => title.replace("%#", String(index)))
          : [title],
    };
  }
  if (
    (path === elementPath && elementCases.includes(title)) ||
    (path === delayGroupPath && delayGroupCases.includes(title)) ||
    (path === registryPath && registryHostCases.includes(title))
  ) {
    return {
      coverageScope: "native-internal",
      exactNativeTitles: true,
      nativeTitleVariants: [title],
    };
  }
  if (path === safePolygonPath && measuredSafePolygonCases.includes(title)) {
    return {
      coverageScope: "native-internal",
      exactNativeTitles: true,
      nativeTitleVariants: title.includes("%s")
        ? ["top", "bottom", "left", "right"].map((side) => title.replace("%s", side))
        : [title],
    };
  }
  if (path === guardPath && title === triggerGuardEscape) {
    return {
      coverageScope: "native-internal",
      exactNativeTitles: true,
      nativeTitleVariants: triggerGuardFamilies.map((family) =>
        triggerGuardEscape.replace("$name", family),
      ),
    };
  }
  if (Object.hasOwn(browserOnlySuites, path)) {
    return { status: "browser-only", reason: browserOnlySuites[path] };
  }
  if (path === inlineRectPath) {
    if (title === inlineFocusCase || measuredInlineCases.includes(title)) {
      return { coverageScope: "native-internal" };
    }
    if (Object.hasOwn(nativeInlineCases, title)) {
      return {
        coverageScope: "native-internal",
        exactNativeTitles: true,
        nativeTitleVariants: [title],
      };
    }
  }
  return undefined;
}

module.exports = {
  behaviorCases,
  dedicatedCases,
  behaviorResiduals,
  nativeContracts,
  popupUtilityDisposition,
};
