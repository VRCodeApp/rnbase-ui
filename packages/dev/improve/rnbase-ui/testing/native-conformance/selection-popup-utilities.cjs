const focusDismiss = require("#private-focus-dismiss-selection");
const ts = require("typescript-js");
const { arrayLiteralOf, callName, findAll } = require("#upstream");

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

function literalLabel(node) {
  if (node && ts.isStringLiteralLike(node)) return node.text;
  if (node && ts.isArrayLiteralExpression(node) && node.elements.every(ts.isStringLiteralLike)) {
    return `[${node.elements.map((value) => JSON.stringify(value.text)).join(", ")}]`;
  }
  const text = node?.getText();
  if (text && /^(null|undefined|-?\d+(\.\d+)?)$/.test(text)) return text;
  throw new Error(`Review the popup utility parameter label ${text}`);
}

// Derive each expected Jest label from the pinned literal table. A renamed, repeated, or
// missing row must be visible to the inventory audit even when the run count is unchanged.
function exactParameterTitles(node, title, source) {
  if (callName(node.expression) !== "it.each") return undefined;
  const table = arrayLiteralOf(node.expression.arguments[0], source);
  if (!table) throw new Error(`Review the popup utility parameter table for ${title}`);
  return table.elements.map((row) => {
    if (ts.isArrayLiteralExpression(row)) {
      return title.replace("%s", () => literalLabel(row.elements[0]));
    }
    return title.replace(/\$([\w.]+)/g, (_placeholder, key) => {
      const value = key.split(".").reduce((object, property) => {
        if (!object || !ts.isObjectLiteralExpression(object)) return undefined;
        return object.properties.find((entry) => entry.name?.getText() === property)?.initializer;
      }, row);
      return literalLabel(value);
    });
  });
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

const browserOnlySuites = {
  "element.test.ts":
    "Checks composed paths and Shadow DOM in isEventTargetWithin. Native dismissal uses the native overlay ownership and responder path.",
  "positioning/hideMiddleware.test.ts":
    "The native layout engine does not execute the browser Floating UI hide middleware.",
  "useTriggerFocusGuards.test.tsx":
    "Checks document Tab guards and browser focus traversal. Native portals use native focus and host ancestry.",
};

const inlineRectPath = "inlineRect.test.ts";
const inlineFocusCase = "inlineRect › clears stored coords on focus";
const measuredInlineCases = [
  "creates inline middleware rects from the hovered line",
  "uses the edge-aligned rect for left placements",
  "uses the edge-aligned rect for right placements",
].map((title) => `inlineRect › ${title}`);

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
const registryRemoval = "PopupTreeRegistry › leaves a removed node out of its queries";

const dedicatedCases = {
  ...focusDismiss.dedicatedCases,
  [`${pathPrefix}${delayGroupPath}`]: {
    "private-floating-delay-group.native.test.tsx": delayGroupCases,
  },
  [`${pathPrefix}${registryPath}`]: {
    "private-popup-tree-registry.native.test.tsx": [registryRemoval],
  },
  [`${pathPrefix}${inlineRectPath}`]: {
    "preview-card-geometry.native.test.tsx": [inlineFocusCase, ...measuredInlineCases],
  },
  [`${pathPrefix}${safePolygonPath}`]: {
    "preview-card-hover-intent.native.test.tsx": measuredSafePolygonCases,
  },
};

const behaviorResiduals = [
  ...focusDismiss.behaviorResiduals,
  {
    file: `src/${pathPrefix}${delayGroupPath}`,
    title: "FloatingDelayGroup › does not re-render unrelated consumers",
    remaining:
      "Checks the same handoff and the unchanged unrelated consumer with native commit counts of 12, 8, and 3. The pinned browser positioning fixture records 11, 7, and 3.",
  },
  {
    file: `src/${pathPrefix}${registryPath}`,
    title: registryRemoval,
    remaining:
      "Checks all six registry results against rendered native parent and child hosts. The renderer supplies host containment from its tree because the Jest View ref does not expose Fabric's native ancestry implementation.",
  },
  ...measuredInlineCases.map((title) => ({
    file: `src/${pathPrefix}${inlineRectPath}`,
    title,
    remaining:
      "Native Preview Card invokes the same line-selection geometry and verifies measured placement. The browser Floating UI middleware reset and platform rect conversion are web-specific.",
  })),
  ...safePolygonCases.map(([title, remaining]) => ({
    file: `src/${pathPrefix}${safePolygonPath}`,
    title: `safePolygon › ${title}`,
    remaining,
  })),
];

const hoverIntent = "Preview Card native hover intent";
const nativeContracts = {
  ...focusDismiss.nativeContracts,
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
  const focusDismissResult = focusDismiss.disposition(file, title);
  if (focusDismissResult) return focusDismissResult;
  const path = file.slice(`src/${pathPrefix}`.length);
  if (
    (path === delayGroupPath && delayGroupCases.includes(title)) ||
    (path === registryPath && title === registryRemoval)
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
  if (Object.hasOwn(browserOnlySuites, path)) {
    return { status: "browser-only", reason: browserOnlySuites[path] };
  }
  if (path === inlineRectPath) {
    if (title === inlineFocusCase || measuredInlineCases.includes(title)) {
      return { coverageScope: "native-internal" };
    }
    return {
      status: "browser-only",
      reason:
        "Uses DOM client rects, browser mouse handlers, or directly invokes the web middleware. Native Preview Card uses React Native text line metrics and the shared line geometry.",
    };
  }
  if (path === "tree/PopupTreeRegistry.test.ts") {
    if (title.startsWith("PopupTreeRegistry › hasBlockingChild ")) {
      return {
        status: "browser-only",
        reason:
          "Exercises the registry's browser Escape and outside-press bubble flags. Native overlays dispatch through their own layer registry. Native Preview Card tests cover an open descendant receiving Escape first and a kept-mounted closed descendant leaving Escape with its parent.",
      };
    }
    if (title.startsWith("PopupTreeRegistry › descendantContains ")) {
      return {
        status: "browser-only",
        reason:
          "Exercises browser DOM containment and optional inclusion of closed nodes or triggers. Native Preview Card tests cover an open descendant's reported host through both direct and contextless ancestry, using native target identity and ancestry.",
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
