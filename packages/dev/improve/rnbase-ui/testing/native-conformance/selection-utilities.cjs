const swipeDismiss = require("#swipe-dismiss-coverage");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const ts = require("typescript-js");
const { callName, findAll, testName, upstreamReact } = require("#upstream");
const { temporalBehaviorCases } = require("#temporal-cases");

const pinnedExports = JSON.parse(readFileSync(join(upstreamReact, "package.json"), "utf8")).exports;
const nativeExports = JSON.parse(
  readFileSync(require.resolve("@rnbase-ui/react/package.json"), "utf8"),
).exports;

const composite = "internals/composite";
const internalTest = (name) => `internals/${name}.test.ts`;
const publicInternal = (entry, replacements = {}) => ({
  importReplacements: { [`./${entry}`]: `@rnbase-ui/react/internals/${entry}`, ...replacements },
});

function replace(node, text) {
  return [node.getStart(), node.end, text];
}

function calls(source, name) {
  return findAll(
    source,
    (node) =>
      ts.isCallExpression(node) &&
      !ts.isCallExpression(node.expression) &&
      callName(node.expression) === name,
  );
}

function unique(nodes, description) {
  if (nodes.length !== 1)
    throw new Error(`Expected one upstream ${description}, found ${nodes.length}`);
  return nodes[0];
}

function awaitCall(node) {
  const start = node.getStart();
  return [start, start, "await "];
}

function lowerReact19Guard(source, call) {
  const guard = unique(calls(source, `${call}.skipIf`), `${call} React version guard`);
  const [condition] = guard.arguments;
  if (
    !ts.isBinaryExpression(condition) ||
    callName(condition.left) !== "reactMajor" ||
    condition.operatorToken.kind !== ts.SyntaxKind.LessThanToken ||
    !ts.isNumericLiteral(condition.right) ||
    condition.right.text !== "19"
  ) {
    throw new Error(`Review the React 19 guard in ${source.fileName}`);
  }
  return replace(guard, call);
}

function lazyLabelResolverEdits(source) {
  const versionImport = unique(
    source.statements.filter(
      (statement) =>
        ts.isImportDeclaration(statement) &&
        statement.moduleSpecifier.text === "@mui/internal-test-utils",
    ),
    "label resolver React version import",
  );
  return [lowerReact19Guard(source, "it"), replace(versionImport, "")];
}

function registeredLabelEdits(source) {
  const attributes = (name) =>
    findAll(source, (node) => ts.isJsxAttribute(node) && node.name.getText() === name);
  const labels = attributes("aria-labelledby");
  const absentIds = attributes("id").filter(
    (node) =>
      node.initializer &&
      ts.isJsxExpression(node.initializer) &&
      node.initializer.expression?.getText() === "undefined",
  );
  if (labels.length !== 2 || absentIds.length !== 2) {
    throw new Error("Review the registered label host and render inputs");
  }
  return [
    ...labels.map((label) => replace(label.name, "accessibilityLabelledBy")),
    // The hook reads the own id of an unmounted render element before native host translation.
    ...absentIds.map((id) => replace(id, "{...{ id: undefined }}")),
  ];
}

function itemRegistryEdits(source) {
  const test = unique(
    calls(source, "it").filter(
      ({ arguments: [title] }) =>
        title &&
        ts.isStringLiteral(title) &&
        title.text === "publishes every registration under StrictMode double effects",
    ),
    "StrictMode registry case",
  );
  const render = unique(calls(test, "render"), "StrictMode registry render");
  const update = unique(calls(test, "setProps"), "StrictMode registry update");
  const binding = unique(
    findAll(test, (node) => ts.isBindingElement(node) && node.name.getText() === "setProps"),
    "StrictMode registry update binding",
  );
  const effect = unique(calls(test, "useIsoLayoutEffect"), "StrictMode registry layout effect");
  const callback = effect.arguments[0];
  const body = test.arguments[1].body;
  const setup = binding.parent.parent.parent.parent;
  if (
    !ts.isArrowFunction(callback) ||
    !ts.isCallExpression(callback.body) ||
    !ts.isBlock(body) ||
    !ts.isVariableStatement(setup)
  ) {
    throw new Error("Review the StrictMode registry effect fixture");
  }
  return [
    replace(
      render.arguments[0],
      `<React.StrictMode>${render.arguments[0].getText()}</React.StrictMode>`,
    ),
    replace(binding.name, "rerender"),
    replace(
      update,
      `rerender(<React.StrictMode><App {...${update.arguments[0].getText()}} /></React.StrictMode>)`,
    ),
    [body.getStart() + 1, body.getStart() + 1, "\nconst firstItemEffects = [];\n"],
    replace(
      callback,
      `() => {
      if (id === 'a') firstItemEffects.push('register');
      const unregister = ${callback.body.getText()};
      return () => {
        if (id === 'a') firstItemEffects.push('unregister');
        unregister();
      };
    }`,
    ),
    [
      setup.end,
      setup.end,
      "\nexpect(firstItemEffects).toEqual(['register', 'unregister', 'register']);",
    ],
  ];
}

const nativeUtility = (path) => `../node_modules/@rnbase-ui/react/dist/native/${path}`;
const formatLocaleFile = "utils/useFormatLocale.test.tsx";
const formatLocaleClient =
  "useFormatLocale › returns the runtime locale on the first client-only render";
const formatLocaleServer = "useFormatLocale › returns $name";
const formatLocaleServerTitles = [
  "useFormatLocale › returns en-US until hydrated without a locale",
  "useFormatLocale › returns the passed locale while hydrating",
];
const isHydratingFile = "utils/useIsHydrating.test.tsx";
const isHydratingClient = "useIsHydrating › returns false for client-only mounts";
const isHydratingServer =
  "useIsHydrating › returns true before hydration for server-rendered markup";
const nativePrivateCases = {
  "utils/scrollEdges.test.ts": {
    importReplacements: { "./scrollEdges": nativeUtility("utils/scrollEdges.js") },
  },
  "internals/resolveRenderedAriaLabel.test.tsx": {
    importReplacements: {
      "./resolveRenderedAriaLabel": nativeUtility("internals/resolveRenderedAriaLabel.js"),
    },
    sourceEdits: lazyLabelResolverEdits,
  },
  "internals/resolvePopupLabel.test.tsx": {
    importReplacements: { "./resolvePopupLabel": nativeUtility("internals/resolvePopupLabel.js") },
    sourceEdits: lazyLabelResolverEdits,
  },
  "internals/useItemRegistry.test.tsx": {
    importReplacements: {
      "./useItemRegistry": nativeUtility("internals/useItemRegistry.js"),
      "@base-ui/utils/useIsoLayoutEffect": "@rnbase-ui/utils/useIsoLayoutEffect",
    },
    sourceEdits: itemRegistryEdits,
  },
  "utils/useRegisteredLabelId.test.tsx": {
    importReplacements: {
      "./useRegisteredLabelId": nativeUtility("utils/useRegisteredLabelId.js"),
    },
    sourceEdits: registeredLabelEdits,
  },
  [formatLocaleFile]: {
    only: [formatLocaleClient],
    importReplacements: { "./useFormatLocale": nativeUtility("utils/useFormatLocale.js") },
  },
  [isHydratingFile]: {
    only: [isHydratingClient],
    importReplacements: { "./useIsHydrating": nativeUtility("utils/useIsHydrating.js") },
  },
};

for (const selection of Object.values(nativePrivateCases)) {
  selection.coverageScope = "native-internal";
  selection.exactParameterTitles ??= (_node, title) => [title];
}

function useValueChangedEdits(_source, _file, wanted) {
  const test = unique([...wanted], "useValueChanged case");
  const callback = test.arguments[1];
  if (!ts.isArrowFunction(callback)) throw new Error("Review the useValueChanged callback");
  const start = callback.getStart();
  return [
    [start, start, "async "],
    ...[...calls(callback, "render"), ...calls(callback, "rerender")].map(awaitCall),
  ];
}

function resolveRenderedIdEdits(source) {
  const ids = findAll(
    source,
    (node) =>
      ts.isJsxAttribute(node) &&
      node.name.getText() === "id" &&
      ts.isJsxSelfClosingElement(node.parent.parent) &&
      node.parent.parent.tagName.getText() === "div" &&
      node.initializer &&
      (ts.isStringLiteral(node.initializer) ||
        (ts.isJsxExpression(node.initializer) &&
          node.initializer.expression &&
          callName(node.initializer.expression) === "undefined")),
  );
  // The resolver reads the input React element's `id`, before host mapping to `nativeID`.
  const preserveIds = ids.map((attribute) => {
    const value = ts.isStringLiteral(attribute.initializer)
      ? JSON.stringify(attribute.initializer.text)
      : attribute.initializer.expression.getText();
    return replace(attribute, `{...{ id: ${value} }}`);
  });
  return [lowerReact19Guard(source, "it"), ...preserveIds];
}

const buttonFocus = "param: focusableWhenDisabled";
const buttonEvents = "event handlers";
const nativeButtonBehaviorCases = [
  [
    19,
    "non-native button › keyboard interactions › can be activated with $key key",
    "API 35 Tab gives the stock View Window focus. Enter clicks once on down and Space clicks once on up. The original span, browser Tab order and installed key transport remain separate.",
  ],
  ...[
    [
      120,
      "allows disabled buttons to be focused",
      "The disabled stock View accepts an imperative input-focus request and reports one focus callback while its accessibility node stays disabled. An intrinsic HTML button and installed focus delivery remain separate.",
    ],
    [
      136,
      "force overrides disabled attribute when put in a composite",
      "A composite overrides the incoming disabled host prop on both the original and replacement Views. Each accepts native focus and keeps disabled accessibility semantics. The literal HTML disabled attribute and installed Fabric ref timing remain separate.",
    ],
    [
      170,
      "prevents interactions except focus and blur",
      "Enter, Space and a delivered touch cause zero consumer key or click callbacks. Android blurs on contact when it enters touch mode. The separate keyboard-only control confirms one blur on Tab exit. The original browser keeps focus across the disabled click.",
    ],
  ].map(([line, title, remaining]) => [line, `${buttonFocus} › ${title}`, remaining]),
  ...[
    [
      282,
      "key: Space fires keyup then click on non-composite buttons",
      "The focused stock View calls keydown once, then keyup and one click in order. Browser focus on a span and installed delivery remain separate.",
    ],
    [
      311,
      "key: Space fires keydown then click on composite buttons",
      "Explicit composite mode calls keydown then one click and calls keyup once with no second click. The HTML span focus assertion and installed keyboard delivery remain separate.",
    ],
    [
      345,
      "key: Space fires keydown then click on composite links",
      "The href-bearing native host issues one click at Space down. The original uses an HTML anchor with a fragment href and asserts DOM focus and click count.",
    ],
    [
      368,
      "does not click composite links when Space is prevented for text navigation",
      "The focused menuitem calls its Space keydown consumer and emits no activation command or click after default prevention. Browser anchor defaults and text navigation remain separate.",
    ],
    [
      390,
      "does not click composite gridcells when Space is prevented",
      "The RN cell receives both phases and issues no activation after the Space down veto. The DOM gridcell role and focus assertion remain browser-specific.",
    ],
    [
      412,
      "clicks composite switches when Space is prevented",
      "The RN switch role still activates once on prevented Space down. The original checks the focused state and click count of a div with switch role.",
    ],
    [
      434,
      "key: Space fires keydown then click on native composite buttons",
      "A stock View in the explicit native composite mode calls keydown then click and receives one keyup. The intrinsic HTML button's built-in default action and DOM focus remain separate.",
    ],
    [
      463,
      "does not fire duplicate clicks for Space on native composite buttons",
      "The linked Android route produces one click on down and none on release. The unregistered stock route can add a release click. The intrinsic HTML button and installed transport remain separate.",
    ],
    [
      483,
      "fires a single click for nested non-native composite buttons",
      "Two hook instances compose props on the same focused View. Space and Enter each issue one command and click. The upstream same-host span focus and installed delivery remain separate.",
    ],
    [
      565,
      "does not click composite buttons when keydown calls preventBaseUIHandler",
      "The down consumer's Base UI veto blocks commands and clicks through both Space phases. The original non-native HTML host uses browser focus.",
    ],
    [
      597,
      "does not click non-composite buttons when keydown/keyup calls preventBaseUIHandler",
      "Both complete gestures yield zero clicks when their handlers veto. A separate release-only case starts with an accepted Space down and confirms that the keyup veto alone prevents activation. The DOM focus assertion remains separate.",
    ],
    [
      635,
      "key: Enter does not click non-native buttons when keydown calls preventDefault",
      "The down consumer prevents the linked Enter activation before an Android click is issued. The browser non-native button focus and default-action implementation remain separate.",
    ],
    [
      662,
      "key: Space does not click non-native buttons when keyup calls preventDefault",
      "Space down arms the focused native View and the keyup consumer cancels the click. The HTML default-action assertion is exercised by the browser.",
    ],
    [
      689,
      "key: Space fires keydown then click when in composite root context",
      "The real CompositeRoot context supplies the keydown activation rule with no explicit composite prop. Browser span focus and installed delivery remain separate.",
    ],
    [
      725,
      "key: Space fires keydown then click on native buttons in composite root context",
      "The native path inherits composite Space timing and emits one scoped activation. Intrinsic HTML button behavior and DOM focus remain separate.",
    ],
    [
      756,
      "`composite=false` keeps keyup activation inside composite root context",
      "An explicit non-composite option defeats the inherited keydown timing. The focused View emits one click after keyup, and browser span focus remains separate.",
    ],
    [
      787,
      "key: Enter fires keydown then click on non-native buttons",
      "The focused View calls keydown before the single linked Enter click. The unregistered Android route can click on release instead, and the original span uses browser focus.",
    ],
  ].map(([line, title, remaining]) => [line, `${buttonEvents} › ${title}`, remaining]),
];
const nativeButtonBehaviorTitles = nativeButtonBehaviorCases.map(([, title]) => title);
const buttonActivationVariants = ["Enter", "Space"];

function nativeButtonWindowEvidence(scene) {
  return {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "use-button-window.native.test.tsx",
    receipt: "android-focus-scope/use-button.md",
    scene,
  };
}

function nativeButtonWindowContracts() {
  const stock = process.env.RNBASE_USE_BUTTON_STOCK === "1";
  const generic = stock || process.env.RNBASE_USE_BUTTON_GENERIC === "1";
  const legacy = process.env.RNBASE_USE_BUTTON_LEGACY === "1";
  const filter = new RegExp(process.env.RNBASE_USE_BUTTON_FILTER ?? ".");
  const ids = [
    ...nativeButtonBehaviorCases.flatMap(([line]) =>
      line === 19 ? buttonActivationVariants.map((key) => `19-${key}`) : [String(line)],
    ),
    "597-up-only",
    "repeat-composite",
    "repeat-standalone",
    "stock-pressable",
    "press-click-identity",
    "press-veto",
    "disabled-tab-exit",
  ];
  if (generic && !stock) {
    ids.push(
      "public-custom-repeat",
      "public-stock-release",
      "early-scope-repeat",
      "ancestor-veto-with-repeat",
      "callback-veto-with-repeat",
      "focus-moves-between-key-phases",
      "focus-returns-before-release",
      "focused-descendant-keeps-generic-events",
    );
  }
  if (!stock && (!legacy || generic)) {
    ids.push("507-submit", "507-veto-submit", "536-reset", "536-veto-reset", "536-ordinary");
  }
  if (legacy) ids.push("legacy-custom-ordinary-key");
  return Object.fromEntries(
    ids.filter((id) => filter.test(id)).map((id) => [`Android useButton ${id}`, 1]),
  );
}

function useButtonEdits(_source, _file, wanted) {
  const edits = [
    [
      0,
      0,
      'import { NativeButtonHost, nativeButtonFocus, nativeButtonBlur, nativeButtonKey, nativeButtonKeyGesture, hasButtonFixtureFocus } from "#utility-button-fixture";\n',
    ],
  ];
  for (const test of wanted) {
    if (nativeButtonBehaviorTitles.includes(testName(test).slice("useButton › ".length))) {
      edits.push(...nativeButtonBehaviorEdits(test));
    }
    for (const call of calls(test, "expect.toHaveProperty")) {
      if (call.arguments[0]?.text !== "tabIndex") continue;
      edits.push(replace(call.expression.name, "toHaveProp"));
    }
    for (const call of calls(test, "expect.toHaveAttribute")) {
      if (call.arguments[0]?.text !== "data-testid") continue;
      edits.push(replace(call.expression.name, "toHaveProp"));
    }
    // The upstream fixture does not pass the merged ref to the host.
    edits.push(...calls(test, "useMergedRefs").map((call) => replace(call.parent, "")));
  }
  return edits;
}

function nativeButtonBehaviorEdits(test) {
  const edits = [];
  for (const jsx of findAll(test, ts.isJsxSelfClosingElement)) {
    const tag = callName(jsx.tagName);
    if (["a", "button", "div", "span"].includes(tag)) {
      edits.push(replace(jsx.tagName, `NativeButtonHost tag="${tag}"`));
    }
  }
  for (const call of calls(test, "focusElement")) {
    edits.push(replace(call.expression, "nativeButtonFocus"));
  }
  for (const call of calls(test, "expect.toHaveFocus")) {
    const [target] = call.expression.expression.arguments;
    edits.push(replace(call, `expect(hasButtonFixtureFocus(${target.getText()})).toBe(true)`));
  }
  for (const call of calls(test, "expect.not.toBe")) {
    const [active] = call.expression.expression.expression.arguments;
    if (callName(active) === "document.activeElement") {
      edits.push(
        replace(call, `expect(hasButtonFixtureFocus(${call.arguments[0].getText()})).toBe(false)`),
      );
    }
  }
  const keypresses = calls(test, "user.keyboard");
  for (const [index, keyboard] of keypresses.entries()) {
    const query = unique(calls(test, "screen.getByRole"), "keyboard target");
    if (!ts.isVariableDeclaration(query.parent) || !ts.isIdentifier(query.parent.name)) {
      throw new Error("Review the native keyboard target binding");
    }
    const target = query.parent.name.text;
    const [gesture] = keyboard.arguments;
    if (ts.isStringLiteral(gesture)) {
      const key = /^\[(Tab|Enter|Space)\]$/.exec(gesture.text)?.[1];
      if (!key) throw new Error("Review the upstream keyboard gesture");
      if (key === "Tab") {
        edits.push(
          replace(keyboard, `${index === 0 ? "nativeButtonFocus" : "nativeButtonBlur"}(${target})`),
        );
      } else {
        edits.push(replace(keyboard, `nativeButtonKeyGesture(${target}, "${key}")`));
      }
    } else if (
      ts.isTemplateExpression(gesture) &&
      gesture.templateSpans.length === 1 &&
      gesture.head.text === "[" &&
      gesture.templateSpans[0].literal.text === "]"
    ) {
      edits.push(
        replace(
          keyboard,
          `nativeButtonKeyGesture(${target}, ${gesture.templateSpans[0].expression.getText()})`,
        ),
      );
    } else {
      throw new Error("Review the upstream keyboard gesture expression");
    }
  }
  for (const phase of ["keyDown", "keyUp"]) {
    for (const call of calls(test, `fireEvent.${phase}`)) {
      const [element, fields] = call.arguments;
      edits.push(
        replace(
          call,
          `await nativeButtonKey(${element.getText()}, "${phase}", ${fields.getText()})`,
        ),
      );
    }
  }
  for (const call of calls(test, "screen.getByRole")) {
    if (call.arguments[0]?.text === "gridcell") edits.push(replace(call.arguments[0], '"cell"'));
  }
  if (testName(test).includes("force overrides disabled attribute")) {
    const props = unique(calls(test, "getButtonProps"), "disabled composite props");
    const returned = ts.findAncestor(props, ts.isReturnStatement);
    if (!returned || !ts.isJsxSpreadAttribute(props.parent)) {
      throw new Error("Review the upstream disabled composite fixture");
    }
    const start = returned.getStart();
    edits.push(
      [
        start,
        start,
        `const buttonProps = ${props.getText()};\nexpect(buttonProps.disabled).toBe(false);\n`,
      ],
      replace(props, "buttonProps"),
    );
  }
  if (
    testName(test).includes("fires keydown then click") ||
    testName(test).includes("fires keyup then click")
  ) {
    const callback = test.arguments[1];
    if (!ts.isArrowFunction(callback) || !ts.isBlock(callback.body)) {
      throw new Error("Review the upstream button order test");
    }
    const handler = testName(test).includes("fires keyup") ? "handleKeyUp" : "handleKeyDown";
    const handlerDeclared = findAll(
      callback,
      (node) => ts.isVariableDeclaration(node) && callName(node.name) === handler,
    ).length;
    if (handlerDeclared) {
      const end = callback.body.end - 1;
      edits.push([
        end,
        end,
        `expect(handleClick.mock.invocationCallOrder[0]).toBeGreaterThan(${handler}.mock.invocationCallOrder[0]);\n`,
      ]);
    }
  }
  return edits;
}

function useRenderElementEdits(source, _file, wanted) {
  const component = unique(
    findAll(source, (node) => ts.isFunctionExpression(node) && node.name?.text === "TestComponent"),
    "render element fixture",
  );
  const style = unique(
    findAll(
      component,
      (node) =>
        ts.isPropertyAssignment(node) &&
        node.name.getText() === "padding" &&
        ts.isStringLiteral(node.initializer) &&
        node.initializer.text === "10px",
    ),
    "fixture padding",
  );
  const empty = [
    ...calls(source, "expect.toBeNull").filter(
      (call) => assertionTarget(call) === "container.firstElementChild",
    ),
    ...calls(source, "expect.toBe").filter(
      (call) => assertionTarget(call) === "container.innerHTML" && call.arguments[0]?.text === "",
    ),
  ];
  const edits = [
    [0, 0, 'import { fireEvent, screen } from "@testing-library/react-native";\n'],
    replace(
      unique(
        source.statements.filter(
          (node) =>
            ts.isImportDeclaration(node) && node.moduleSpecifier.text === "@base-ui/utils/empty",
        ),
        "frozen empty state fixture",
      ),
      "const EMPTY_OBJECT = Object.freeze({});",
    ),
    lowerReact19Guard(source, "describe"),
    lowerReact19Guard(source, "it"),
    replace(style.initializer, "10"),
    ...empty.map((call) => replace(call, "expect(container.children).toEqual([])")),
  ];
  const nativeStyleNames = { color: "opacity", fontSize: "marginTop" };
  const nativeStyleValues = new Map([
    ["10px", "10"],
    ["16px", "16"],
    ["rgb(255,0,0)", "0.75"],
    ["rgb(0,255,0)", "0.25"],
    ["rgb(255, 0, 0)", "0.75"],
    ["rgb(0, 255, 0)", "0.25"],
    ["rgb(0, 0, 0)", "0.25"],
    ["red", "0.75"],
  ]);
  const eventProps = { onMouseDown: "onPointerDown", onContextMenu: "onAccessibilityEscape" };
  for (const node of findAll(source, ts.isJsxAttribute)) {
    if (Object.hasOwn(eventProps, node.name.getText())) {
      edits.push(replace(node.name, eventProps[node.name.getText()]));
    }
  }
  const rerenderId = unique(
    findAll(
      source,
      (node) =>
        ts.isPropertyAssignment(node) &&
        node.name.getText() === "id" &&
        ts.isStringLiteral(node.initializer) &&
        node.initializer.text === "rerender-target",
    ),
    "rerender fixture id",
  );
  edits.push(replace(rerenderId.name, "testID"));
  for (const test of wanted) {
    for (const call of findAll(
      test,
      (node) =>
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        ["getAttribute", "toHaveAttribute"].includes(node.expression.name.text),
    )) {
      if (call.arguments[0]?.text === "data-testid") {
        edits.push(replace(call.arguments[0], '"testID"'));
      }
    }
    for (const call of calls(test, "document.getElementById")) {
      edits.push(replace(call.expression, "screen.queryByTestId"));
    }
    const events = findAll(
      test,
      (node) =>
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === "dispatchEvent",
    );
    for (const event of events) {
      const [payload] = event.arguments;
      if (!ts.isNewExpression(payload) || !ts.isStringLiteral(payload.arguments[0])) {
        throw new Error("Review the upstream render element event fixture");
      }
      const kind = { click: "press", mousedown: "pointerDown", contextmenu: "accessibilityEscape" }[
        payload.arguments[0].text
      ];
      if (!kind) throw new Error("Review the upstream render element event type");
      const host = event.expression.expression.getText();
      const dispatch =
        kind === "press"
          ? `fireEvent.press(${host})`
          : `fireEvent(${host}, "${kind}", { nativeEvent: {} })`;
      if (ts.isArrowFunction(event.parent)) {
        const expected = unique(calls(test, "expect.not.toThrow"), "preventable event assertion");
        edits.push(replace(expected, `await expect(${dispatch}).resolves.toBeUndefined()`));
      } else {
        edits.push(replace(event, `await ${dispatch}`));
      }
    }
    for (const call of [...calls(test, "expect.toBe"), ...calls(test, "expect.toContain")]) {
      const [actual] = call.expression.expression.arguments;
      const [expected] = call.arguments;
      if (
        ts.isCallExpression(actual) &&
        callName(actual.expression)?.endsWith(".getAttribute") &&
        actual.arguments[0]?.text === "style"
      ) {
        const host = actual.expression.expression.getText();
        const style = expected.text.includes("color")
          ? "{ padding: 10, opacity: 0.75 }"
          : "{ padding: 10 }";
        edits.push(replace(call, `expect(${host}).toHaveStyle(${style})`));
      } else if (
        ts.isPropertyAccessExpression(actual) &&
        ts.isPropertyAccessExpression(actual.expression) &&
        actual.expression.name.text === "style" &&
        nativeStyleValues.has(expected.text)
      ) {
        const property = nativeStyleNames[actual.name.text] ?? actual.name.text;
        edits.push(
          replace(
            call,
            `expect(${actual.expression.expression.getText()}).toHaveStyle({ ${property}: ${nativeStyleValues.get(expected.text)} })`,
          ),
        );
      } else if (ts.isPropertyAccessExpression(actual) && actual.name.text === "className") {
        edits.push(replace(actual, `${actual.expression.getText()}.props.className`));
      } else if (ts.isPropertyAccessExpression(actual) && actual.name.text === "tagName") {
        edits.push(
          replace(actual, `${actual.expression.getText()}.type`),
          replace(expected, '"Text"'),
        );
      } else if (
        ts.isPropertyAccessExpression(actual) &&
        actual.name.text === "current" &&
        ((ts.isIdentifier(expected) && /[Ee]lement$/.test(expected.text)) ||
          (ts.isCallExpression(expected) &&
            callName(expected.expression) === "document.getElementById"))
      ) {
        // RN's renderer exposes a native component ref and separate query instance.
        const host = ts.isCallExpression(expected)
          ? `screen.queryByTestId(${expected.arguments[0].getText()})`
          : expected.getText();
        edits.push(
          replace(
            call,
            `expect(${actual.getText()}?.props).toEqual(expect.objectContaining(Object.fromEntries(Object.entries(${host}.props).filter(([, value]) => value !== undefined))))`,
          ),
        );
      }
    }
    for (const call of calls(test, "expect.toBeInstanceOf")) {
      if (call.arguments[0]?.text === "HTMLDivElement")
        edits.push(replace(call.arguments[0], "View"));
    }
    for (const property of findAll(test, ts.isPropertyAssignment)) {
      if (
        ts.isConditionalExpression(property.initializer) &&
        ts.isStringLiteral(property.initializer.whenTrue) &&
        ts.isStringLiteral(property.initializer.whenFalse) &&
        nativeStyleValues.has(property.initializer.whenTrue.text) &&
        nativeStyleValues.has(property.initializer.whenFalse.text)
      ) {
        const { whenTrue, whenFalse } = property.initializer;
        edits.push(
          replace(property.name, nativeStyleNames[property.name.getText()]),
          replace(whenTrue, nativeStyleValues.get(whenTrue.text)),
          replace(whenFalse, nativeStyleValues.get(whenFalse.text)),
        );
        continue;
      }
      if (
        !ts.isStringLiteral(property.initializer) ||
        !nativeStyleValues.has(property.initializer.text)
      )
        continue;
      const name = nativeStyleNames[property.name.getText()];
      if (name) edits.push(replace(property.name, name));
      edits.push(replace(property.initializer, nativeStyleValues.get(property.initializer.text)));
    }
    for (const property of findAll(test, ts.isPropertyAssignment)) {
      if (
        ts.isStringLiteral(property.name) &&
        property.name.text === "data-testid" &&
        property.initializer.text === "custom"
      ) {
        edits.push(replace(property.name, "testID"));
      }
    }
  }
  return edits;
}

function assertionTarget(call) {
  const expectation = call.expression.expression;
  if (ts.isCallExpression(expectation) && expectation.arguments[0]) {
    return callName(expectation.arguments[0]);
  }
}

function compositeListEdits(source, _file, wanted) {
  const edits = [
    [
      0,
      0,
      'import { NativeListHost, nativeListRef, mergeFixtureRefs as mergeRefs } from "#utility-list-fixture";\n',
    ],
  ];
  const registeredHosts = new Set(
    findAll(
      source,
      (node) =>
        (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
        ["div", "span", "button"].includes(callName(node.tagName)) &&
        node.attributes.properties.some(
          (attribute) => ts.isJsxAttribute(attribute) && attribute.name.getText() === "ref",
        ),
    ),
  );
  for (const host of registeredHosts) {
    const kind = callName(host.tagName);
    edits.push(replace(host.tagName, "NativeListHost"));
    if (ts.isJsxOpeningElement(host)) {
      edits.push(replace(host.parent.closingElement.tagName, "NativeListHost"));
    }
    if (kind === "span" || kind === "button") {
      const type = host.attributes.properties.find(
        (attribute) => ts.isJsxAttribute(attribute) && attribute.name.getText() === "type",
      );
      const value = `fixtureHost="${kind === "span" ? "text" : "button"}"`;
      edits.push(
        type ? replace(type, value) : [host.attributes.end, host.attributes.end, ` ${value}`],
      );
    }
  }
  for (const test of wanted) {
    for (const query of calls(test, "screen.getByTestId")) {
      edits.push(
        [query.getStart(), query.getStart(), "nativeListRef("],
        [query.end, query.end, ")"],
      );
    }
    for (const call of calls(test, "expect.toHaveAttribute")) {
      const [attribute, value] = call.arguments;
      if (attribute.text === "data-inner-index" || attribute.text === "data-outer-index") {
        edits.push(replace(value, `Number(${value.getText()})`));
      }
    }
    for (const node of findAll(
      test,
      (part) =>
        ts.isPropertyAccessExpression(part) &&
        part.name.text === "initialIndex" &&
        ts.isPropertyAccessExpression(part.expression) &&
        part.expression.name.text === "dataset",
    )) {
      edits.push([node.expression.expression.end, node.end, '.props["data-initial-index"]']);
    }
    for (const click of calls(test, "screen.getByRole.click")) {
      edits.push(replace(click, `await nativePress(${click.expression.expression.getText()})`));
    }
    for (const unmount of calls(test, "unmount")) {
      if (ts.isArrowFunction(unmount.parent)) {
        const assertion = unique(
          calls(test, "expect.not.toThrow"),
          "orphan item cleanup assertion",
        );
        edits.push(replace(assertion, "await expect(unmount()).resolves.toBeUndefined()"));
      } else if (!ts.isAwaitExpression(unmount.parent)) {
        edits.push(awaitCall(unmount));
      }
    }
    for (const section of findAll(
      test,
      (node) =>
        (ts.isJsxOpeningElement(node) || ts.isJsxClosingElement(node)) &&
        callName(node.tagName) === "section",
    )) {
      edits.push(replace(section.tagName, "View"));
    }
    for (const render of calls(test, "render")) {
      const [element, options] = render.arguments;
      const strict =
        options &&
        ts.isObjectLiteralExpression(options) &&
        options.properties.some(
          (property) =>
            ts.isPropertyAssignment(property) &&
            property.name.getText() === "strict" &&
            property.initializer.kind === ts.SyntaxKind.TrueKeyword,
        );
      if (strict || testName(test).endsWith("guessed index is already correct")) {
        edits.push(
          [element.getStart(), element.getStart(), "<React.StrictMode>"],
          [element.end, element.end, "</React.StrictMode>"],
        );
      }
    }
    for (const call of calls(test, "document.createElement")) {
      if (call.arguments[0]?.text === "div") edits.push(replace(call, "Object.freeze({})"));
    }
  }
  return edits;
}

function compositeRootEdits(source, _file, wanted) {
  const item = unique(
    findAll(source, (node) => ts.isFunctionDeclaration(node) && node.name?.text === "IndexedItem"),
    "IndexedItem fixture",
  );
  const registration = unique(calls(item, "useCompositeListItem"), "indexed item registration");
  const [options] = registration.arguments;
  if (!ts.isObjectLiteralExpression(options)) throw new Error("Review the indexed item options");
  const properties = options.properties.map((node) => node.getText());
  properties.push("metadata: props.active ? { active: true } : undefined");
  const edits = [
    [
      0,
      0,
      'import { NativeCompositeItem, compositeKeyDown, hasCompositeFocus, nativeCompositeRef } from "#utility-composite-fixture";\n',
    ],
    replace(options, `{ ${properties.join(", ")} }`),
  ];
  for (const tag of findAll(
    source,
    (node) =>
      (ts.isJsxOpeningElement(node) ||
        ts.isJsxClosingElement(node) ||
        ts.isJsxSelfClosingElement(node)) &&
      callName(node.tagName) === "CompositeItem",
  )) {
    edits.push(replace(tag.tagName, "NativeCompositeItem"));
    const attributes = tag.attributes?.properties;
    if (!attributes) continue;
    const metadata = attributes.filter(ts.isJsxAttribute).flatMap((attribute) => {
      const name = attribute.name.getText();
      if (name === "data-composite-item-active") return ["active: true"];
      if (name === "aria-disabled" && attribute.initializer?.text === "true") {
        return ["disabled: true"];
      }
      if (
        name === "style" &&
        ts.isJsxExpression(attribute.initializer) &&
        ts.isObjectLiteralExpression(attribute.initializer.expression) &&
        attribute.initializer.expression.properties.some(
          (property) =>
            ts.isPropertyAssignment(property) &&
            property.name.getText() === "display" &&
            ts.isStringLiteral(property.initializer) &&
            property.initializer.text === "none",
        )
      ) {
        return ["hidden: true"];
      }
      return [];
    });
    if (
      metadata.length &&
      !attributes.some((attribute) => attribute.name?.getText() === "metadata")
    ) {
      edits.push([
        tag.attributes.end,
        tag.attributes.end,
        ` metadata={{ ${metadata.join(", ")} }}`,
      ]);
    }
  }
  for (const test of wanted) {
    for (const call of calls(test, "fireEvent.keyDown")) {
      edits.push(awaitCall(call), replace(call.expression, "compositeKeyDown"));
    }
    for (const call of calls(test, "act")) {
      const callback = call.arguments[0];
      if (!callback || !ts.isArrowFunction(callback)) continue;
      const focusCalls = findAll(
        callback,
        (node) =>
          ts.isCallExpression(node) &&
          ts.isPropertyAccessExpression(node.expression) &&
          node.expression.name.text === "focus" &&
          node.arguments.length === 0,
      );
      if (!focusCalls.length) continue;
      if (!ts.isAwaitExpression(call.parent)) edits.push(awaitCall(call));
      for (const focus of focusCalls) {
        const receiver = focus.expression.expression;
        edits.push(replace(receiver, `nativeCompositeRef(${receiver.getText()})`));
      }
    }
    for (const name of ["expect.toHaveFocus", "expect.not.toHaveFocus"]) {
      for (const call of calls(test, name)) {
        const negated = name.includes(".not.");
        const matcher = call.expression.expression;
        const expectation = negated ? matcher.expression : matcher;
        const [node] = expectation.arguments;
        edits.push(replace(call, `expect(hasCompositeFocus(${node.getText()})).toBe(${!negated})`));
      }
    }
    for (const call of calls(test, "expect.toBe")) {
      const [actual] = call.expression.expression.arguments;
      if (
        !ts.isElementAccessExpression(actual) ||
        callName(actual.expression) !== "elementsRef.current"
      )
        continue;
      const [expected] = call.arguments;
      edits.push(replace(expected, `nativeCompositeRef(${expected.getText()})`));
    }
    const sharedHostNavigation = testName(test).endsWith(
      "keeps outer metadata and focus navigation when items share a DOM node",
    );
    const groupedReorder = testName(test).endsWith(
      "updates the order of items when their containers are reordered",
    );
    for (const [index, keyboard] of calls(test, "user.keyboard").entries()) {
      const key = /^\{(Arrow\w+)\}$/.exec(keyboard.arguments[0]?.text)?.[1];
      if (!key) throw new Error("Review the composite keyboard fixture");
      const from = sharedHostNavigation
        ? ["first", "second"][index]
        : groupedReorder
          ? "itemB"
          : "item1";
      edits.push(replace(keyboard, `compositeKeyDown(${from}, { key: "${key}" })`));
    }
    if (testName(test).includes("only the inner item updates")) {
      const get = unique(calls(test, "undefined.get"), "shared host map lookup");
      edits.push(replace(get.arguments[0], "nativeCompositeRef(shared)"));
    }
    if (sharedHostNavigation) {
      const entry = unique(calls(test, "user.tab"), "shared host entry");
      edits.push(replace(entry, "act(() => nativeCompositeRef(first).focus())"));
    }
    if (testName(test).startsWith("nested Composite items")) {
      const render = unique(calls(test, "render"), "nested composite render");
      const [element] = render.arguments;
      edits.push(
        [element.getStart(), element.getStart(), "(strict ? <React.StrictMode>"],
        [
          element.end,
          element.end,
          `</React.StrictMode> : ${element.getText().replaceAll("CompositeItem", "NativeCompositeItem")})`,
        ],
      );
    }
  }
  return edits;
}

function useLabelEdits(source, _file, wanted) {
  const fixtures = findAll(
    source,
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === "TestControl",
  );
  const fixture = unique(fixtures, "public label fixture");
  const triggers = findAll(
    fixture,
    (node) =>
      ts.isJsxOpeningElement(node) &&
      ["Combobox.Trigger", "Select.Trigger"].includes(callName(node.tagName)),
  );
  if (triggers.length !== 2) throw new Error("Review the public label triggers");
  const edits = [
    [fixture.parameters.pos, fixture.parameters.pos, "{ focus }: { focus: () => void }"],
    ...triggers.map((tag) => [
      tag.attributes.end,
      tag.attributes.end,
      ' testID="label-trigger" ref={(node) => { if (node) Object.defineProperty(node, "focus", { configurable: true, value: focus }); }}',
    ]),
  ];
  const test = unique([...wanted], "public label focus case");
  const rendered = unique(
    findAll(
      test,
      (node) => ts.isJsxSelfClosingElement(node) && callName(node.tagName) === "TestControl",
    ),
    "public label fixture usage",
  );
  edits.push([rendered.attributes.end, rendered.attributes.end, " focus={focus}"]);
  const render = unique(calls(test, "render"), "public label render");
  const declaration = render.parent.parent.parent.parent;
  if (!ts.isVariableStatement(declaration))
    throw new Error("Review the public label render binding");
  edits.push([declaration.getStart(), declaration.getStart(), "const focus = jest.fn();\n"]);
  const role = unique(calls(test, "screen.getByRole"), "public label trigger query");
  edits.push(replace(role, 'screen.getByTestId("label-trigger")'));
  const focus = unique(calls(test, "expect.toHaveFocus"), "public label focus assertion");
  edits.push(replace(focus, "expect(focus).toHaveBeenCalledTimes(1)"));
  return edits;
}

const useRender = "use-render/useRender.test.tsx";
const useButton = "internals/use-button/useButton.test.tsx";
const useRenderElement = "internals/useRenderElement.test.tsx";
const renderElementClassCases = [
  "accepts className as function",
  "accepts className as function that returns undefined",
  "prop: render › merges className from render element and component props",
  "prop: render › merges className function with render element",
  "EMPTY_OBJECT mutation safety › does not throw when className is provided with minimal props",
].map((title) => `useRenderElement › ${title}`);
const compositeRoot = "internals/composite/root/CompositeRoot.test.tsx";
const compositeEditorTitle =
  "Composite › list › keeps native input behavior when the native target differs from the synthetic target";
const compositeEditorSuite = "utility-composite-editor.native.test.tsx";
const compositeList = "internals/composite/list/CompositeList.test.tsx";
const compositeListServer =
  "<CompositeList /> › server-side rendering › hydrates a server-rendered list without a mismatch under Strict Mode";
const compositeListMountedCases = new Map(
  [
    [
      "excludes items detached outside React from the registry",
      "One native commit removes a registered View and adds a sibling. Both the registry and published map drop the removed host. Imperative DOM removal that leaves a disconnected node registered until the next flush remains browser coverage.",
    ],
    [
      "skips detached items while verifying order after a move",
      "One native commit removes the middle View and reverses the surviving keyed hosts. The renderer supplies committed host order for sorting. The DOM observer's scan of a disconnected, still-registered node remains browser coverage.",
    ],
    [
      "updates indexes when grouped items reorder alongside unrelated mutations",
      "One native commit reorders mounted keyed View groups while adding an unregistered badge. The renderer supplies committed host order and both item refs stay attached. The imperative DOM moves and observer delivery remain browser coverage.",
    ],
    [
      "ignores mutations for unrelated leaf nodes",
      "Removing an unregistered native View leaves the published registry alone. Removing a registered sibling then publishes a change. Filtering unrelated DOM MutationObserver records remains browser coverage.",
    ],
  ].map(([title, remaining]) => [`<CompositeList /> › prop: elementsRef › ${title}`, remaining]),
);
const compositeListIndex = "internals/composite/listIndex.test.ts";
const compositeDisabledSuite = "utility-composite-disabled-indices.native.test.tsx";
const compositeVisibilityFallback =
  "uses CSS visibility fallbacks when checkVisibility is unavailable";
const compositeNativeDisabled =
  "always treats natively disabled elements as disabled, unlike aria-disabled ones";
const compositeAllowsDisabled =
  "Composite › prop: disabledIndices › allows navigating items disabled in the DOM when their index is excluded";
const filterClear = "filter-dropdown/clear/FilterDropdownClear.test.tsx";
const filterRoot = "filter-dropdown/root/FilterDropdownRoot.test.tsx";
const filterInputWebkit = "filter-dropdown/input/FilterDropdownInput.webkit.test.tsx";
const filterArrowTitle =
  "FilterDropdownInput (WebKit) › $name: passes focus through the popup when an arrow key returns to the input";
const nativeFilterArrow = (name) =>
  `native filter input focus › ${name} returns from the first item to the editor on ArrowUp`;
const useLabel = "internals/labelable-provider/useLabel.test.tsx";
const useLabelDestinationCases = [
  {
    line: 73,
    title:
      "useLabel › %s › focuses the trigger in its shadow root without opening the popup (outer matching ID: %s)",
    nativeTitle:
      "native useLabel › %s › focuses the host in the mounted destination without opening (outer matching ID: %s)",
    components: ["select", "combobox", "field"],
    parameterTitles: () =>
      ["Select.Label", "Combobox.Label", "Field.Label"].flatMap((component) =>
        [false, true].map(
          (duplicate) =>
            `native useLabel › ${component} › focuses the host in the mounted destination without opening (outer matching ID: ${duplicate})`,
        ),
      ),
    remaining:
      "Both native variants request focus on the trigger in a mounted destination without opening. ShadowRoot.activeElement, document.activeElement retargeting to the shadow host, and DOM lookup in the presence of a matching outer ID still require the browser.",
  },
  {
    line: 108,
    title: "useLabel › preserves native label activation inside a shadow root",
    nativeTitle:
      "native useLabel › focuses the stock text editor from its default Field.Label in a mounted destination",
    components: ["field"],
    remaining:
      "On iPhone, the default Field.Label in a mounted portal focuses the stock TextInput, which receives the next character. Canceling the label press keeps the outside editor focused. HTML label default activation and ShadowRoot.activeElement remain browser assertions.",
  },
  {
    line: 138,
    title: "useLabel › focuses a control in the light DOM from a label in a shadow root",
    nativeTitle:
      "native useLabel › focuses the inline Combobox trigger from a mounted portal without opening",
    components: ["combobox"],
    remaining:
      "The portaled Combobox label requests focus on the inline native trigger. A ReactDOM portal into ShadowRoot and focus in the light DOM still require the browser.",
  },
  {
    line: 165,
    title:
      "useLabel › focuses a control in an ancestor shadow root from a label in a nested shadow root",
    nativeTitle:
      "native useLabel › focuses the Combobox trigger in the outer destination from the nested portal without opening",
    components: ["combobox"],
    remaining:
      "The native label and trigger mount into separate nested PortalHosts. Resolving a control in an ancestor ShadowRoot and reading that root's activeElement still require the browser.",
  },
  {
    line: 198,
    title: "useLabel › does not throw when a label is clicked in a detached React root",
    nativeTitle:
      "native useLabel › focuses only the current Select trigger in an independent native render root",
    components: ["field", "select"],
    remaining:
      "In an independent native render root, pressing the label with and without a registered trigger completes and only the current trigger receives a focus request. A detached ReactDOM container, HTMLElement.click(), and the window error event remain browser-specific.",
  },
  {
    line: 232,
    title:
      "useLabel › does not focus the control when a composed click originates inside a nested button",
    nativeTitle: "native useLabel › dispatches a nested button press only to the button",
    components: ["field", "button"],
    remaining:
      "The stock native responder invokes the nested action alone. A MouseEvent crossing a ShadowRoot and the composed-path check for an interactive ancestor still require the browser.",
  },
];

const filterRootFocusCases = [
  { line: 53, title: "keeps focus on the input when the list or popup background is clicked" },
  {
    line: 75,
    title: "focuses the input when the pointer enters or the popup itself receives focus",
  },
  {
    line: 105,
    title: "does not focus a parent input when the pointer enters a portalled nested popup",
  },
  {
    line: 133,
    title: "does not focus a parent input when the pointer enters an inline nested popup",
  },
].map(({ line, title }) => ({
  line,
  title: `<FilterDropdown.Root /> › ${title}`,
  // The nested rows also run on the installed app, in its dispatchPointerEvents host.
  platformEvidence:
    line === 105 || line === 133
      ? {
          platform: "android-fabric-api-36",
          status: "passed",
          receipt: "../device/filter-popup-focus-android/receipt.json",
          scene: `root_${line}`,
        }
      : {
          platform: "android-jvm-api-35",
          status: "passed",
          nativeFile: "filter-popup-focus-window.native.test.tsx",
          pointerDispatch: line === 53 ? "both" : "enabled for hover",
          scene: String(line),
          receipt: "android-focus-scope/filter-popup-focus.md",
        },
}));

const behaviorCases = {
  ...temporalBehaviorCases,
  ...nativePrivateCases,
  "filter-dropdown/utils/getFilterKeyAction.test.ts": {
    importReplacements: {
      "./getFilterKeyAction":
        "../node_modules/@rnbase-ui/react/dist/native/filter-dropdown/utils/getFilterKeyAction.js",
    },
  },
  [internalTest("RequestQueue")]: {
    ...publicInternal("RequestQueue"),
    sourceEdits: (source) => [
      [0, 0, 'import { waitFor } from "@testing-library/react-native";\n'],
      replace(unique(calls(source, "vi.waitFor"), "queue waitFor").expression, "waitFor"),
    ],
  },
  ...Object.fromEntries(
    [
      "TimeoutManager",
      "filter",
      "getStateAttributesProps",
      "itemEquality",
      "resolveValueLabel",
    ].map((name) => [internalTest(name), publicInternal(name)]),
  ),
  [internalTest("stateAttributesMapping")]: publicInternal("stateAttributesMapping", {
    "./field-constants/constants": "@rnbase-ui/react/internals/field-constants",
  }),
  [useLabel]: {
    only: ["useLabel › %s › focuses the trigger without opening the popup in the document"],
    sourceEdits: useLabelEdits,
  },
  "internals/useValueChanged.test.tsx": {
    ...publicInternal("useValueChanged", {
      "@testing-library/react": "@testing-library/react-native",
    }),
    sourceEdits: useValueChangedEdits,
  },
  "internals/useTransitionStatus.test.tsx": {
    ...publicInternal("useTransitionStatus"),
    sourceEdits: (source) => {
      const spies = calls(source, "vi.spyOn").filter(
        ({ arguments: [object, property] }) =>
          object &&
          callName(object) === "AnimationFrame" &&
          property &&
          ts.isStringLiteral(property) &&
          property.text === "request",
      );
      if (spies.length !== 3) throw new Error("Review the upstream animation frame spies");
      return spies.map((spy) => replace(spy, 'vi.spyOn(globalThis, "requestAnimationFrame")'));
    },
  },
  "internals/resolveRenderedId.test.tsx": {
    ...publicInternal("resolveRenderedId", { "@mui/internal-test-utils": "react" }),
    sourceEdits: resolveRenderedIdEdits,
  },
  [useRender]: {
    only: [
      "converts state to data attributes automatically",
      "handles undefined values in state",
      "props override state-based data attributes",
      "converts boolean values in state to data attributes",
      "converts number values in state to data attributes",
      "supports custom stateAttributesMapping for kebab-case conversion",
    ].map((title) => `useRender › state to data attributes › ${title}`),
  },
  [useButton]: {
    only: [
      "non-native button › keyboard interactions › does not set a type prop",
      "param: tabIndex › returns tabIndex in getButtonProps when host component is BUTTON",
      "param: tabIndex › returns tabIndex in getButtonProps when host component is not BUTTON",
      "param: tabIndex › returns tabIndex in getButtonProps if it is explicitly provided",
      "arbitrary props › are passed to the host component",
      ...nativeButtonBehaviorTitles,
    ].map((title) => `useButton › ${title}`),
    importReplacements: {
      "./useButton": "@rnbase-ui/react/internals/use-button",
      "../composite/root/CompositeRoot": "@rnbase-ui/react/internals/composite",
    },
    omitDeclarations: ["focusElement"],
    exactParameterTitles: (_node, title) =>
      title.includes("$key")
        ? buttonActivationVariants.map((key) => title.replace("$key", key))
        : [title],
    sourceEdits: useButtonEdits,
  },
  [useRenderElement]: {
    ...publicInternal("useRenderElement", { "@mui/internal-test-utils": "react" }),
    only: [
      "does not resolve props when disabled",
      "prop: render › warns when render is passed a function with an uppercase name",
      "prop: render › warns when render is passed a function with an uppercase acronym prefix",
      "prop: render › does not warn when render is passed a lowercase callback",
      "prop: render › does not warn when render is passed a screaming snake case callback",
      "prop: render › does not warn when render is passed a callback with an inferred useCallback name",
      "prop: render › does not warn when render is passed as a React element",
      "prop: render › lazy-wrapped render element (Flight shape) › does not unwrap a pending element when disabled",
      "prop: render › lazy-wrapped render element (Flight shape) › reports a wrapper that unwraps to %s as an invalid render element",
      "prop: render › throws error for invalid render element in development",
      "accepts style as function",
      "accepts style as function that returns undefined",
      "makes single prop objects preventable",
      "makes multi-prop arrays preventable when the event handler is first",
      "makes obscure single-prop events preventable",
      "makes obscure multi-prop array events preventable when the event handler is first",
      "handles enabled toggles across rerenders",
      "updates merged refs and event handlers when ref shape changes across rerenders",
      "prop: render › accepts render as a function that receives props and state",
      "prop: render › accepts render as a React element and clones it with merged props",
      "prop: render › forwards ref to render element",
      "prop: render › merges style from render element and component props",
      "prop: render › merges style function with render element",
      "prop: render › handles lazy elements",
      "prop: render › lazy-wrapped render element (Flight shape) › merges props with the same precedence as a plain render element",
      "prop: render › lazy-wrapped render element (Flight shape) › attaches the render element ref",
      "prop: render › handles render element with existing ref",
      "EMPTY_OBJECT mutation safety › does not throw when style is provided with minimal props",
    ].map((title) => `useRenderElement › ${title}`),
    sourceEdits: useRenderElementEdits,
  },
  [compositeList]: {
    only: [
      "prop: elementsRef › cleans up refs on unmount",
      "prop: elementsRef › only publishes maps that are aligned with the element registry",
      "prop: elementsRef › does not register negative explicit indexes",
      "prop: elementsRef › keeps refs populated for items whose guessed index is already correct",
      "prop: elementsRef › registers explicitly indexed items in their index-addressed slots",
      "prop: elementsRef › gives every item sharing a node its index with $name",
      "prop: elementsRef › reserves explicit slots when assigning automatic indexes",
      "prop: elementsRef › does not consume an index guess for an explicitly indexed item",
      "prop: elementsRef › syncs replacement refs without publishing an unchanged map",
      "prop: elementsRef › registers a replacement render target",
      "prop: elementsRef › updates refs when an item mounts from a nested state update",
      "prop: elementsRef › updates refs when an item unmounts from a nested state update",
      "prop: elementsRef › keeps syncing refs after replacing items under Strict Mode",
      "prop: elementsRef › assigns correct guessed indexes during the first render",
      "prop: elementsRef › re-registers an item when its explicit index changes or is removed",
      "prop: elementsRef › resolves an automatic index when the equivalent explicit index is removed",
      "prop: elementsRef › does not detach item refs when an index shifts",
      "prop: elementsRef › updates the registry when a mounted item stops rendering an element",
      "prop: elementsRef › does not re-render an item whose index is unchanged when it has pending work",
      "prop: elementsRef › updates indexes when keyed groups reorder",
      "prop: elementsRef › observes reorders after the list grows from one item",
      "prop: labelsRef › drops label slots for items that unmount",
      "prop: labelsRef › updates the label of a mounted item",
      "prop: labelsRef › resolves each label source",
      "prop: onMapChange › publishes item metadata alongside the index",
      "Suspense integration › does not publish an empty registry when an outer boundary repeatedly suspends",
      "useCompositeList › lets a consumer provide the context itself",
      "subscribeMapChange › notifies subscribers before onMapChange",
      "CompositeListModel › lets an owner drive the list and items register without a provider",
      "CompositeListModel › publishes an empty list once and settles it on later flushes",
      "CompositeListModel › empties a replacement ref that arrives with content while the list is empty",
      "without a parent list › keeps items that are not wrapped in a list inert",
    ].map((title) => `<CompositeList /> › ${title}`),
    importReplacements: {
      "@base-ui/utils/useRefWithInit": "#utility-list-fixture",
      ...Object.fromEntries(
        ["CompositeList", "CompositeListContext", "CompositeListModel", "useCompositeListItem"].map(
          (name) => [`./${name}`, `@rnbase-ui/react/${composite}`],
        ),
      ),
    },
    sourceEdits: compositeListEdits,
  },
  [compositeRoot]: {
    platformEvidenceByLine: {
      1451: {
        platform: "android-jvm-api-35",
        status: "passed",
        nativeFile: "composite-mount-window.native.test.tsx",
        receipt: "android-focus-scope/composite-mount-focus.md",
        scenes: ["1451", "1451-strict"],
      },
    },
    only: [
      "Composite › list › does not add aria-orientation when orientation is set",
      "Composite › list › uses an active item explicit index as the initial highlighted index",
      "Composite › list › controlled mode",
      "Composite › list › uncontrolled mode",
      "Composite › list › sets default prevention to $prevented for $key with $orientation orientation",
      "Composite › list › Home and End keys › Home key moves focus to the first item",
      "Composite › list › Home and End keys › End key moves focus to the last item",
      "Composite › list › calls onLoop and uses its return value",
      "Composite › list › does not loop or call onLoop when loopFocus is disabled",
      "Composite › list › updates the order of items",
      "Composite › list › updates the order of items when their containers are reordered",
      "Composite › list › rtl › horizontal orientation",
      "Composite › list › rtl › both horizontal and vertical orientation",
      "Composite › prop: disabledIndices › moves the initial tab stop to the first enabled item when the default item is disabled",
      "Composite › prop: disabledIndices › keeps the initial tab stop when all items are disabled",
      "Composite › prop: disabledIndices › disables navigating item when their index is included",
      "Composite › item removal › keeps the tab stop on the highlighted item when an earlier item is removed",
      "Composite › item removal › moves the tab stop back into range when the highlighted item is removed",
      "Composite › item removal › moves the tab stop to the active item when the highlighted item is removed",
      "Composite › item removal › skips items that cannot hold the tab stop",
      "Composite › item removal › keeps the tab stop in range when no item can hold it",
      "Composite › prop: modifierKeys › prevents arrow key navigation when any modifier key is pressed by default",
      "Composite › prop: modifierKeys › specifies allowed modifier keys that do not prevent arrow key navigation when pressed",
      "Composite › grid › prevents default for grid navigation outside the configured orientation",
      "Composite › grid › uniform 1x1 items",
      "Composite › grid › calls onLoop while navigating through grid cells",
      "Composite › grid › calls onLoop when looping vertically between rows",
      "Composite › grid › stays on the current item when onLoop returns prevIndex",
      "Composite › grid › does not loop or call onLoop when loopFocus is disabled",
      "Composite › grid › skips disabled indices",
      "Composite › grid › packs items into earlier gaps when dense",
      "Composite › grid › rtl › horizontal orientation",
      "Composite › grid › rtl › both horizontal and vertical orientation",
      "Composite › grid › rtl › uses the forward edge when navigating from a spanning item",
      "nested Composite items (strict: %s) › keeps the outer registration when only the inner item updates",
      "nested Composite items (strict: %s) › keeps outer metadata and focus navigation when items share a DOM node",
    ],
    lowerBrowserGuards: true,
    nativeTabStops: true,
    importReplacements: {
      "../../../direction-provider": "@rnbase-ui/react/direction-provider",
      ...Object.fromEntries(
        [
          "../item/CompositeItem",
          "../list/useCompositeListItem",
          "./CompositeRoot",
          "./gridNavigation",
        ].map((path) => [path, `@rnbase-ui/react/${composite}`]),
      ),
    },
    sourceEdits: compositeRootEdits,
  },
};

const anchorPositioningFile = "internals/useAnchorPositioning.test.tsx";
const anchorShiftDefault = "useAnchorPositioning › uses the visual viewport for shift by default";
const anchorShiftConfigured = "useAnchorPositioning › uses the configured shift options";
const anchorShiftCases = [anchorShiftDefault, anchorShiftConfigured];
const anchorGeometryCases = [
  "locks a flipped alignment after the popup shrinks",
  "locks a flipped side after the popup shrinks",
  "centers an arrow that mounts after the popup is positioned",
  "positions against the new anchor when the arrow mounts as the anchor changes",
  "repositions when the arrow unmounts after the popup is positioned",
  "flips a capped popup to the larger side when it grows while open",
];

const buttonServerRole = "useButton › server-side rendering › should server-side render";
const buttonServerDisabled = "useButton › server-side rendering › adds disabled attribute";
const buttonFormSuite = "composite-form-space.native.test.tsx";
const buttonFormSubmit =
  "useButton › event handlers › key: Space preserves native submit semantics on composite buttons";
const buttonFormReset =
  "useButton › event handlers › key: Space preserves native reset semantics on composite buttons";
const buttonFormNativeSubmit = "submits the native Form once on composite Space keydown";
const buttonFormNativeReset =
  "dispatches one cancellable native Form reset on composite Space keydown";

const markOthersFile = "utils/popups/focus/markOthers.test.ts";
const modalSiblingFile = "modal-sibling-exposure.native.test.tsx";
const modalSiblingTitle = (title) => `native modal sibling exposure › ${title}`;
const lastModalTitle = "keeps the underlay hidden until the last modal closes";
const modalSiblingCases = [
  { line: 8, title: "single call" },
  { line: 23, title: "multiple calls" },
  { line: 55, title: "out of order cleanup" },
  {
    line: 116,
    title:
      "keeps aria-hidden until the last aria-hidden lock releases, alongside marker-only locks",
    nativeTitle: `${lastModalTitle} (%s closes first)`,
    variants: ["first", "second"].map((owner) => `${lastModalTitle} (${owner} closes first)`),
    remaining:
      "Two native modal portals share an underlay. Both release orders keep it hidden until the last modal closes. The browser row also acquires and releases a third marker-only lock and checks data-base-ui-inert at each step.",
  },
  {
    line: 152,
    title: "preserves externally owned aria-hidden during overlapping aria-hidden locks",
    nativeTitle: "preserves externally owned accessibility hiding during overlapping modals",
    remaining:
      "Both caller-owned native hiding props and their descendants survive overlapping modal releases. PortalHost applies its policy on a managed ancestor, so the browser's co-ownership of one aria-hidden attribute and two locks with identical keep targets remain browser coverage.",
  },
  {
    line: 214,
    title: "re-reads externally owned aria-hidden once every lock has released",
    nativeTitle: "honors caller-owned accessibility hiding across separate modal lifetimes",
    remaining:
      "Three native modal lifetimes surround changes to caller-owned hiding props. The browser reads the existing attribute on the same node that it mutates. Native accessibility combines the independent managed ancestor and caller props.",
  },
  {
    line: 236,
    title: "re-reads externally owned aria-hidden while an unrelated lock stays held",
    nativeTitle:
      "honors caller-owned accessibility hiding while a sibling destination holds a modal",
    remaining:
      "An explicit sibling destination holds an AlertDialog through two Dialog lifetimes. The primary sibling follows its caller-owned props while the second underlay remains hidden. A browser lock that lists the outside node among its keep targets and shared attribute counters remain browser coverage.",
  },
];

const markOthersBrowserGaps = new Map([
  [
    "multiple cleanups with differing controlAttribute",
    "Asserts independent cleanup for aria-hidden and data-base-ui-inert on the same elements. A native PortalHost has one accessibility exposure policy.",
  ],
  [
    "does not let mark-only overlap disturb control cleanup bookkeeping",
    "Mixes marker-only and ARIA-only locks on one element and releases the marker first. Native portals have no marker-only lock.",
  ],
  [
    "leaves live regions, their ancestors, and scripts exposed",
    "Traverses HTML live-region ancestors and excludes script elements. PortalHost manages entire sibling subtrees.",
  ],
  [
    'hides aria-live="off" regions regardless of case',
    "Uses a case-insensitive HTML attribute selector. Native accessibility live-region values and managed subtree hiding exercise different behavior.",
  ],
  [
    'keeps live regions nested in an aria-live="off" region exposed',
    "Traverses the HTML tree around a nested live region inside an off region. PortalHost applies its policy to a managed subtree as a whole.",
  ],
  [
    "does not recurse infinitely with target inside anchor in shadow root",
    "Exercises parentNode traversal from an HTML anchor through a ShadowRoot to its host.",
  ],
  [
    "uses shadow root host as avoid element when parent chain includes anchor",
    "Promotes an HTML anchor descendant to its ShadowRoot host as a keep target during DOM sibling traversal.",
  ],
]);

const dedicatedCases = {
  [markOthersFile]: {
    [modalSiblingFile]: modalSiblingCases.map(({ title, line, nativeTitle = title, variants }) => ({
      title,
      line,
      nativeTitle: modalSiblingTitle(nativeTitle),
      parameterTitles: () => (variants ?? [nativeTitle]).map(modalSiblingTitle),
    })),
  },
  [useLabel]: {
    "portaled-label-focus.native.test.tsx": useLabelDestinationCases.map(
      ({ line, title, nativeTitle, parameterTitles }) => ({
        line,
        title,
        nativeTitle,
        parameterTitles: parameterTitles ?? (() => [nativeTitle]),
      }),
    ),
  },
  [useButton]: {
    "use-button-server.native.test.tsx": [buttonServerRole, buttonServerDisabled],
    [buttonFormSuite]: [
      {
        line: 507,
        title: buttonFormSubmit,
        nativeTitle: buttonFormNativeSubmit,
        parameterTitles: () => [buttonFormNativeSubmit],
      },
      {
        line: 536,
        title: buttonFormReset,
        nativeTitle: buttonFormNativeReset,
        parameterTitles: () => [buttonFormNativeReset],
      },
    ],
  },
  [useRenderElement]: {
    "use-render-element-class-name.native.test.tsx": renderElementClassCases,
  },
  [formatLocaleFile]: {
    "native-server-boundaries.native.test.tsx": [formatLocaleServer],
  },
  [isHydratingFile]: {
    "native-server-boundaries.native.test.tsx": [isHydratingServer],
  },
  [anchorPositioningFile]: {
    "anchor-positioning.native.test.tsx": [
      anchorShiftDefault,
      {
        title: anchorShiftConfigured,
        nativeTitle: `${anchorShiftConfigured} (crossAxis $crossAxis)`,
      },
      ...[
        ...anchorGeometryCases,
        "leaves the alignment free when lazy flipping is side-only",
        "flips back to the preferred side without lazy flipping",
      ].map((title) => `useAnchorPositioning › ${title}`),
    ],
  },
  [compositeList]: {
    "utility-composite-list-registry.native.test.tsx": [
      compositeListServer,
      ...compositeListMountedCases.keys(),
    ],
  },
  [compositeRoot]: {
    [compositeEditorSuite]: [compositeEditorTitle],
    [compositeDisabledSuite]: [compositeAllowsDisabled],
    "utility-composite-mount-focus.native.test.tsx": [
      "Composite › tab stop › keeps the tab stop on an item focused $name",
      "Composite › tab stop › moves the tab stop to an item that mounts later with autoFocus",
    ],
  },
  [compositeListIndex]: {
    [compositeDisabledSuite]: [compositeNativeDisabled, compositeVisibilityFallback],
    "utility-composite-list-index.native.test.tsx": [
      "steps to the adjacent index",
      "wraps at either end when looping",
      "stays at either end without looping",
      "leaves the list at either end when escaping is allowed",
      "enters the list at the far end from outside it",
      "skips disabled indices",
    ].map((title) => `getNextListIndex › ${title}`),
  },
  "index.test.tsx": {
    "utility-exports.native.test.tsx": [
      "@base-ui/react › should resolve internals and auxiliary exports",
      "@base-ui/react › should have the correct root exports",
    ],
  },
  [useRender]: {
    "use-render.native.test.tsx": [
      "useRender › refs are handled as expected",
      "useRender › param: defaultTagName › renders div by default if no defaultTagName and no render params are provided",
      "useRender › param: defaultTagName › renders the element with the default tag with no render prop",
      "useRender › param: defaultTagName › is overwritten by the render prop",
      "useRender › render props does not overwrite className in a render function when unspecified",
      "useRender › state to data attributes › merges state-based data attributes with existing props",
      "useRender › state to data attributes › handles empty state",
      "useRender › state to data attributes › handles undefined state",
    ],
  },
  [filterClear]: {
    "utility-filter-dropdown.native.test.tsx": [
      "does not render when the filter value is empty",
      "clears the filter value and focuses the input when clicked",
      "does nothing when disabled",
      "ignores a click on a disabled non-native button",
    ].map((title) => `<FilterDropdown.Clear /> › ${title}`),
  },
  [filterInputWebkit]: {
    "utility-filter-dropdown.native.test.tsx": [
      {
        line: 68,
        title: filterArrowTitle,
        nativeTitle: nativeFilterArrow("%s"),
        parameterTitles: () => ["Select", "Menu"].map(nativeFilterArrow),
      },
    ],
  },
  [filterRoot]: {
    "utility-filter-dropdown.native.test.tsx": [
      ...filterRootFocusCases,
      ...[
        "prop: filter with null › clears a stale highlight when the item set changes",
        "prop: filter with null › keeps autoHighlight seeding the first item",
        "clears a stale highlight when items change with an empty query",
        "renders the expected markup and ARIA relationships",
        "updates relationships when id props change",
        "releases id overrides when their props are removed",
        "keeps the live region in sync with a changing Empty message",
      ].map((title) => `<FilterDropdown.Root /> › ${title}`),
    ],
  },
};

const nativeAnimationFile = "internals/useAnimationsFinished.test.tsx";
const nativeAnimationSuite = "native-animation-completion.native.test.tsx";
const nativeAnimationTitle = (title) => `native animation completion › ${title}`;
const nativeAnimationCases = new Map([
  [
    "useAnimationsFinished › ignores infinite animations when a finite animation completes via %s",
    {
      line: 81,
      declaration:
        "releases the owned finite exit on caller %s while an independent loop is running",
      titles: ["finish", "cancel"].map(
        (result) =>
          `releases the owned finite exit on caller ${result} while an independent loop is running`,
      ),
      remaining:
        "A stock Animated loop and a separately owned finite exit animate the same host. The exit owner signals completion on either result. Web Animations API filtering and rejected-promise rediscovery remain browser coverage.",
    },
  ],
  [
    "useAnimationsFinished › finishes when the element only has an animation with an infinite %s",
    {
      line: 111,
      declaration:
        "releases a host without an owned exit while an independent animation has infinite %s",
      titles: ["iteration count", "duration"].map(
        (timing) =>
          `releases a host without an owned exit while an independent animation has infinite ${timing}`,
      ),
      remaining:
        "The native host follows default removal while a stock Animated loop or a JS-driver timing with duration Infinity is active. Both run outside onExit. Detecting infinite animation metadata on an HTML element is browser coverage.",
    },
  ],
  [
    "useAnimationsFinished › waits for a replacement animation after an animation is canceled",
    {
      line: 131,
      titles: ["waits for an explicitly supplied replacement after stopping the old exit"],
      remaining:
        "Changing onExit stops the prior Animated timing, ignores its stop and stale completion, and retains the same host until the replacement finishes. Rediscovery of replacement animations after a rejected Web Animations API promise remains browser coverage.",
    },
  ],
  [
    "useAnimationsFinished › finishes when a canceled animation has no replacement",
    {
      line: 179,
      titles: [
        "uses fallback removal when the caller withdraws the canceled exit without replacing it",
      ],
      remaining:
        "The interrupted native animation remains pending while its owner keeps onExit registered. Withdrawing onExit restores default removal. The browser finds the empty animation list after cancellation on its own.",
    },
  ],
  [
    "useAnimationsFinished › batches opted-in callbacks that finish in the same microtask into a single commit",
    {
      line: 216,
      declaration: "opted-in exits $name",
      titles: ["opted-in exits remove both hosts in one React commit when delivered together"],
      remaining:
        "The stock Animated callbacks for public Checkbox and Radio indicators yield one observed React removal commit. A staggered control yields separate removals. Browser pre-paint flush and Fabric mounting and paint remain unverified.",
    },
  ],
  [
    "useAnimationsFinished › skips a callback whose signal aborts while the batch is flushing",
    {
      line: 282,
      titles: [
        "skips a queued completion when its animation owner is interrupted before the drain",
      ],
      remaining:
        "The native test cancels the queued owner's committed effect before the drain and checks the sibling callback still runs. Native animation ownership has no AbortSignal, so synchronous abort from within the running batch remains a browser assertion.",
    },
  ],
  [
    "useAnimationsFinished › commits each callback separately by default so later callbacks observe earlier updates",
    {
      line: 327,
      declaration: "native discovery $name",
      titles: [
        "native discovery commits a same-frame reopen before the sibling can remove its host",
      ],
      remaining:
        "Stock Animated completions advertised by two native hosts resolve in the same frame. The first commits its reopen before the next discovery completion can remove the original host. Callback order, cancellation and first-owner unmount are measured. Direct native animation callbacks and literal browser synchronous flush remain separate. Public retained Popover preserves the host in both orders and can report a close before the controlled reopen commits.",
    },
  ],
  [
    "useAnimationsFinished › elements checked in the same frame › waits for every animation of an element served by the root lookup",
    {
      line: 541,
      titles: ["waits for every finite child in a caller-owned Animated group"],
      remaining:
        "A caller-supplied Animated.parallel retains the host after the short child finishes and releases it on the long child's completion. Looking up all animations attached to a DOM element remains browser coverage.",
    },
  ],
  [
    "useAnimationsFinished › elements checked in the same frame › skips the callback of an aborted element that was looked up with others",
    {
      line: 660,
      titles: ["keeps sibling exits independent when a third animation owner unmounts"],
      remaining:
        "Unmounting the middle owner stops its exit without disturbing the two remaining public indicators. AbortSignal and selecting the other animations in a shared DOM lookup remain browser coverage.",
    },
  ],
]);

dedicatedCases[nativeAnimationFile] = {
  [nativeAnimationSuite]: Array.from(
    nativeAnimationCases,
    ([title, { line, declaration, titles }]) => ({
      title,
      line,
      nativeTitle: nativeAnimationTitle(declaration ?? titles[0]),
      parameterTitles: () => titles.map(nativeAnimationTitle),
    }),
  ),
};

const driftFile = "utils/getPseudoElementBounds.test.ts";
const driftTitle = "getPseudoElementBounds › allows up to 5px of mouse drift around element bounds";
dedicatedCases[driftFile] = { "select-trigger-release.native.test.tsx": [driftTitle] };

const liveRegionFile = "internals/useInitialLiveRegionTextMutation.test.tsx";
const liveRegionTitles = [
  "does nothing when its ref is not attached",
  "marks the text when the element appears after mount",
  "skips empty text nodes when finding the announcement text",
  "with fake timers › does not overwrite text that changes before the reset",
].map((title) => `useInitialLiveRegionTextMutation › ${title}`);
dedicatedCases[liveRegionFile] = {
  "utility-initial-live-region.native.test.tsx": liveRegionTitles,
};

const browserFiles = new Map([
  [
    "src/internals/composite/composite.test.ts",
    "CSS scroll margin, DOM offsets, and HTML element scrolling.",
  ],
  [
    "src/internals/useAnimationsFinished.test.tsx",
    "Web Animations API timelines, animation events, and document/shadow-root animation lookup.",
  ],
  ["src/utils/getCssDimensions.test.ts", "Computed CSS dimensions."],
  ["src/utils/getPseudoElementBounds.test.ts", "CSS pseudo-element layout and geometry."],
]);

const filterEntries = ["@rnbase-ui/react/menu", "@rnbase-ui/react/select"];

const compositeListBrowserGaps = new Map(
  [
    [
      "updates indexes when a leaf item moves outside React",
      "Uses an imperative DOM append on an already mounted leaf and waits for observer delivery. React-managed leaf moves are covered by the growth case and the combined move and removal case.",
    ],
    [
      "observes each shared mutation root once",
      "Spies on MutationObserver.observe to count subscriptions to the shared DOM ancestor.",
    ],
    [
      "keeps the observer when a re-registration leaves the order unchanged",
      "Checks reuse of the same MutationObserver subscription after relabeling, then delivers a later imperative DOM move. The mounted label update already has its own native mapping.",
    ],
    [
      "registers items that sit across a shadow boundary",
      "Registers a light DOM item and an item portalled into a ShadowRoot that has no observable common ancestor with the light DOM item.",
    ],
  ].map(([title, reason]) => [`<CompositeList /> › prop: elementsRef › ${title}`, reason]),
);

function utilityDisposition(file, title) {
  const swipe = swipeDismiss.utilityDisposition(file, title);
  if (swipe) return swipe;
  const path = file.replace(/^src\//, "");
  if (path === liveRegionFile && liveRegionTitles.includes(title)) {
    return {
      coverageScope: "native-internal",
      exactNativeTitles: true,
      nativeTitleVariants: [title],
    };
  }
  if (path === driftFile && title === driftTitle) {
    return {
      coverageScope: "native-internal",
      publicEntries: ["@rnbase-ui/react/select"],
      exactNativeTitles: true,
      nativeTitleVariants: [title],
    };
  }
  if (path === markOthersFile) {
    const reason = markOthersBrowserGaps.get(title);
    if (reason) return { status: "browser-only", reason };
    return {
      publicEntries: [
        "@rnbase-ui/react/host",
        "@rnbase-ui/react/dialog",
        "@rnbase-ui/react/alert-dialog",
      ],
    };
  }
  if (path === nativeAnimationFile && nativeAnimationCases.has(title)) {
    return { coverageScope: "native-internal" };
  }
  if (path === formatLocaleFile && title === formatLocaleServer) {
    return {
      coverageScope: "native-internal",
      exactNativeTitles: true,
      nativeTitleVariants: formatLocaleServerTitles,
    };
  }
  if (path === isHydratingFile && title === isHydratingServer) {
    return {
      coverageScope: "native-internal",
      exactNativeTitles: true,
      nativeTitleVariants: [title],
    };
  }
  if (
    (path === formatLocaleFile && title !== formatLocaleClient) ||
    (path === isHydratingFile && title !== isHydratingClient)
  ) {
    return {
      status: "browser-only",
      reason:
        "Requires server-rendered HTML and ReactDOM hydration. The native hook is mounted on the client.",
    };
  }
  if (Object.hasOwn(nativePrivateCases, path)) return { coverageScope: "native-internal" };
  const entry = file.replace(/^src\//, "").replace(/\.test\.[jt]sx?$/, "");
  const subpath = Object.keys(pinnedExports)
    .filter(
      (path) => path !== "." && (entry === path.slice(2) || entry.startsWith(`${path.slice(2)}/`)),
    )
    .sort((a, b) => b.length - a.length)[0];
  const publicEntry = subpath
    ? `@rnbase-ui/react/${subpath.slice(2)}`
    : file === "src/index.test.tsx"
      ? "@rnbase-ui/react"
      : undefined;
  if (subpath && !nativeExports[subpath]?.["react-native"]) {
    return {
      family: subpath.slice(2),
      publicEntry,
      status: "unported-behavior",
      reason: "The pinned package subpath has no React Native export condition.",
    };
  }
  const classified = publicEntry
    ? { family: subpath?.slice(2) ?? "package-exports", publicEntry }
    : file.startsWith("src/filter-dropdown/")
      ? { publicEntries: filterEntries }
      : {};
  if (path === filterInputWebkit && title === filterArrowTitle) return classified;
  if (
    (path === compositeListIndex &&
      [compositeNativeDisabled, compositeVisibilityFallback].includes(title)) ||
    (path === compositeRoot && [compositeAllowsDisabled, compositeEditorTitle].includes(title))
  ) {
    return { ...classified, coverageScope: "native-internal", exactNativeTitles: true };
  }
  if (path === compositeList) {
    if (title === compositeListServer || compositeListMountedCases.has(title)) {
      return { ...classified, exactNativeTitles: true };
    }
    const reason = compositeListBrowserGaps.get(title);
    if (reason) return { ...classified, status: "browser-only", reason };
  }
  const labelDestination =
    path === useLabel && useLabelDestinationCases.find((entry) => entry.title === title);
  if (labelDestination) {
    return {
      family: "internals/labelable-provider",
      publicEntries: labelDestination.components.map(
        (component) => `@rnbase-ui/react/${component}`,
      ),
    };
  }
  const browserReason =
    browserFiles.get(file) ??
    (title.includes("shadow root") || title.includes("shadow boundary")
      ? "Uses browser Shadow DOM and composed-tree events."
      : undefined);
  if (browserReason) return { ...classified, status: "browser-only", reason: browserReason };
  if (file === `src/${filterClear}` || file === `src/${filterRoot}`) {
    const nativeTitles =
      dedicatedCases[file.slice("src/".length)]["utility-filter-dropdown.native.test.tsx"];
    if (nativeTitles.some((entry) => (typeof entry === "string" ? entry : entry.title) === title))
      return { ...classified, publicEntry: "@rnbase-ui/react/menu" };
    return {
      ...classified,
      status: "unported-behavior",
      reason:
        "Requires a public Menu or Select FilterProvider fixture with equivalent native state and input observations.",
    };
  }
  if (file === "src/filter-dropdown/utils/getFilterKeyAction.test.ts") {
    return classified;
  }
  if (file === `src/${compositeListIndex}`) {
    if (title.includes("visibility")) {
      return {
        ...classified,
        status: "browser-only",
        reason: "Exercises HTML checkVisibility and computed CSS visibility.",
      };
    }
  }
  if (file === `src/${useButton}` && (title === buttonFormSubmit || title === buttonFormReset)) {
    return classified;
  }
  if (file === `src/${useButton}` && title.includes("dev warnings")) {
    return {
      ...classified,
      status: "browser-only",
      reason: "Tests warnings about matching a real HTML button tag.",
    };
  }
  if (file === `src/${anchorPositioningFile}`) {
    if (anchorShiftCases.includes(title)) {
      return {
        coverageScope: "native-internal",
        exactNativeTitles: true,
        nativeTitleVariants:
          title === anchorShiftConfigured
            ? [`${title} (crossAxis false)`, `${title} (crossAxis true)`]
            : [title],
      };
    }
    if (
      dedicatedCases[anchorPositioningFile]["anchor-positioning.native.test.tsx"].includes(title)
    ) {
      return {
        ...classified,
        reason:
          "The native renderer checks placement updates. The iOS Fabric replay measures the corresponding anchor, popup and arrow positions. See testing/device/anchor/README.md.",
      };
    }
    return {
      ...classified,
      status: "unported-behavior",
      reason:
        "Requires native anchor, popup, and arrow layout measurements with the original placement and resize sequence.",
    };
  }
  if (file === `src/${useRenderElement}` && renderElementClassCases.includes(title)) {
    return { ...classified, coverageScope: "native-internal" };
  }
  if (publicEntry) return classified;
  const reason = file.startsWith("test/")
    ? "Tests the upstream web harness itself."
    : file.startsWith("src/utils/popups/")
      ? "Private popup implementation. Its hook/state assertions have no exported subpath, and consumer conformance is tracked on the public overlay and collection fixtures."
      : "Private implementation with no pinned package export for the unit under test.";
  return { ...classified, status: "internal", reason };
}

const nativeContracts = {
  ...(process.env.RNBASE_COMPOSITE_MOUNT_EXCHANGE && {
    "composite-mount-window.native.test.tsx": Object.fromEntries(
      require("#composite-mount-cases").selected.map(({ title }) => [title, 1]),
    ),
  }),
  ...(process.env.RNBASE_USE_BUTTON_EXCHANGE && {
    "use-button-window.native.test.tsx": nativeButtonWindowContracts(),
  }),
  [compositeEditorSuite]: {
    "leaves arrow keys with an unregistered stock editor inside a toolbar": 1,
  },
  [buttonFormSuite]: {
    "lets consumers cancel composite keyboard activation and the submit action": 1,
    "restores the mounted uncontrolled text fields and preserves app-owned values": 1,
    "ignores disabled and consumer-cancelled reset activations": 1,
    "resets only the explicit owner and its associated text fields": 1,
    "discards validation still pending for the pre-reset edit": 1,
  },
  [compositeDisabledSuite]: {
    "updates disabled eligibility on the same host and clears registration on removal": 1,
    "Composite › prop: disabledIndices › skips a natively disabled stock control even when every index is allowed": 1,
  },
  "modal-sibling-fabric.native.test.tsx": {
    "commits managed modal hiding and preserves the caller's independent Fabric prop": 1,
  },
  [nativeAnimationSuite]: Object.fromEntries(
    [
      "restores an indicator's animated opacity when its retained exit is interrupted",
      "opted-in exits remove hosts in separate React commits when delivered in separate turns",
      "default callbacks run inline in a shared animation turn",
      "default callbacks preserve the reopened host when they arrive in separate turns",
      "completes a unique synchronous default animation inline exactly once",
      "finishes the sibling if the first completion unmounts its owner in the same root",
      "completes independent roots with batch mode false",
      "completes independent roots with batch mode true",
      "keeps the reopened public Field.Error host when sibling exits finish in the same frame",
      "reports public popup close completion with a same-frame reopen",
      "reports public popup close completion with a same-frame reopen after release",
      "reports public popup close completion with a reopen in an earlier turn",
      "reports public popup close completion with an accepted handle reopen",
      "reports public popup close completion with an accepted handle reopen after release",
      "reports public popup close completion with an ignored controlled reopen request",
      "reports public popup close completion with a canceled reopen request",
      "reports public popup close completion for a unique release",
      "releases retained Popovers independently across React roots",
      "keeps native animation discovery independent across roots",
      "finishes immediately for a native host without animation discovery",
      "native discovery releases a sibling completion if the first owner unmounts",
      "native discovery skips an aborted sibling without removing its host",
      "native discovery preserves the reopened host across separate frames",
      "native discovery finishes the close if its animation ends before the reopen",
    ].map((title) => [nativeAnimationTitle(title), 1]),
  ),
  "native-server-boundaries.native.test.tsx": {
    "native Progress label registration › associates the generated label ID after a native mount": 1,
  },
  "anchor-positioning.native.test.tsx": {
    "native point anchors › keeps a ContextMenu secondary press at the window origin anchored": 1,
    "useAnchorPositioning › resets its flipped placement when the positioner reopens": 1,
    "useAnchorPositioning › uses the new host layout after unmounting a flipped positioner": 1,
  },
  "utility-composite-grid.native.test.tsx": {
    "native CompositeRoot grid › reads the containing host display when deciding whether a grid item can take focus": 1,
    "native CompositeRoot grid › advances from index 0 to index 3 on a native ArrowDown payload": 1,
    "native CompositeRoot grid › skips hidden and disabled metadata while allowing focusable disabled items": 1,
    "native CompositeRoot grid › advances down from the bottom edge of a multi-row and multi-column item": 1,
    "native CompositeRoot grid › continues to honor an input's caret guard before grid navigation": 1,
  },
  "utility-exports.native.test.tsx": {
    "serializeValue › preserves strings, serializes values, and falls back for circular objects": 1,
  },
  "utility-filter-dropdown.native.test.tsx": {
    "<FilterDropdown.Root /> › discards the list press after pointer cancellation": 1,
    "<FilterDropdown.Root /> › discards the list press after focus on a different editor": 1,
    "native filter key delivery › moves a Select filter with a query onto the first matching item on ArrowDown": 1,
  },
};

const behaviorResiduals = [
  {
    file: `src/${compositeRoot}`,
    line: 158,
    title: compositeEditorTitle,
    remaining:
      "The Fabric renderer delivers a wrapper key bearing the mounted editor’s tag and checks that a sibling focus command is withheld at an interior caret offset. A mounted Android API 35 Window selects the full text on entry, moves the caret from 1 to 2 on stock ArrowRight, and lets Toolbar roving take over at the boundary. The disconnected HTML input and supplied DOM composedPath remain browser assertions. Installed Fabric transport remains unverified.",
  },
  ...[
    "The iOS announcement request is queued when the native Text appears. The DOM word joiner and assistive-service delivery are outside the renderer replay.",
    "The Android status label skips a trailing empty Text child. DOM TreeWalker traversal and mutation of the nonempty text node are browser assertions.",
    "The Android host keeps its updated text and label across first layout and the 200 ms checkpoint. Direct Text.nodeValue edits and marker rollback use the DOM.",
  ].map((remaining, index) => ({
    file: `src/${liveRegionFile}`,
    title: liveRegionTitles[index + 1],
    remaining,
  })),
  {
    file: `src/${compositeRoot}`,
    line: 996,
    title: compositeAllowsDisabled,
    remaining:
      "The Fabric renderer checks each highlighted index and host focus command, then delivers the matching focus event. The HTML span attribute and tabindex, OS focus traversal, and physical key delivery remain unverified.",
  },
  {
    file: `src/${driftFile}`,
    title: driftTitle,
    remaining:
      "The stock Select trigger accepts all four five-point releases and rejects all four six-point releases through its enclosing PortalHost using the original rectangle. Direct browser MouseEvent dispatch and platform hit testing remain separate.",
  },
  ...modalSiblingCases.flatMap(({ line, title, remaining }) =>
    remaining ? [{ file: `src/${markOthersFile}`, line, title, remaining }] : [],
  ),
  ...useLabelDestinationCases.map(({ line, title, remaining }) => ({
    file: `src/${useLabel}`,
    line,
    title,
    remaining,
  })),
  ...Array.from(nativeAnimationCases, ([title, { line, remaining }]) => ({
    file: `src/${nativeAnimationFile}`,
    line,
    title,
    remaining,
  })),
  {
    file: `src/${compositeList}`,
    line: 1294,
    title: compositeListServer,
    remaining:
      "React server Strict Mode emits index -1 on both items. A fresh native Strict Mode mount registers the actual hosts in source order at indexes 0 and 1. ReactDOM hydration of the same server tree and mismatch detection remain browser coverage.",
  },
  ...Array.from(compositeListMountedCases, ([title, remaining]) => ({
    file: `src/${compositeList}`,
    title,
    remaining,
  })),
  {
    file: `src/${useButton}`,
    title: buttonServerDisabled,
    remaining:
      "The packed server render emits the disabled native props and the mounted native button is disabled. The original reads the HTMLButtonElement disabled property on the server-rendered markup.",
  },
  {
    file: `src/${useButton}`,
    line: 507,
    title: buttonFormSubmit,
    remaining:
      "The focused Toolbar.Button calls keydown, click and its owning Form's submit callback in that order on API 35. The Form receives the actual submitter, and the click veto suppresses submission. The legacy route uses one stock release click. The original intrinsic HTML submit default action remains browser coverage.",
    platformEvidence: nativeButtonWindowEvidence("507-submit, 507-veto-submit"),
  },
  {
    file: `src/${useButton}`,
    line: 536,
    title: buttonFormReset,
    remaining:
      "The focused Toolbar.Button calls keydown, click and the owning Form's cancellable reset in order on API 35. The packed renderer checks that the veto preserves the edited field. The legacy route uses one stock release click. An intrinsic HTML form reset and its default restoration remain browser coverage.",
    platformEvidence: nativeButtonWindowEvidence("536-reset, 536-veto-reset, 536-ordinary"),
  },
  ...renderElementClassCases.map((title) => ({
    file: `src/${useRenderElement}`,
    title,
    remaining:
      "The packed native hook resolves and merges className into stock View props. HTML class attribute and class membership remain browser observations.",
  })),
  {
    file: `src/${formatLocaleFile}`,
    title: formatLocaleServer,
    remaining:
      "The native hook and public Progress value produce the expected server locale for both rows. The upstream hydration sequence reuses the server tree with ReactDOM. Fabric mounts a new native tree.",
  },
  ...nativeButtonBehaviorCases.map(([line, title, remaining]) => ({
    file: `src/${useButton}`,
    line,
    title: `useButton › ${title}`,
    remaining,
    platformEvidence: nativeButtonWindowEvidence(
      line === 19 ? "19-Enter, 19-Space" : line === 597 ? "597, 597-up-only" : String(line),
    ),
  })),
  {
    file: `src/${compositeListIndex}`,
    title: compositeVisibilityFallback,
    remaining:
      "Mounted Fabric hosts cover the visible, display:none and display:contents fallback checks. Browser CSS content-visibility and the browser visibility API remain specific to the original implementation.",
  },
  {
    file: `src/${compositeRoot}`,
    line: 260,
    title: "Composite › list › updates the order of items when their containers are reordered",
    remaining:
      "An API 35 Window receives the packed Fabric keyed-group order and retains each projected native group and item View. B is the only Tab stop, and real ArrowDown from B ends on A through the packed focus command. Browser MutationObserver timing, the literal tabindex attribute, and installed Fabric event delivery remain separate.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "composite-mount-window.native.test.tsx",
      receipt: "android-focus-scope/composite-mount-focus.md",
      scene: "260",
    },
  },
  {
    file: `src/${compositeRoot}`,
    line: 1079,
    title: "Composite › tab stop › keeps the tab stop on an item focused $name",
    remaining:
      "The API 35 Window focuses the same Second host through a mount-effect command on a stock View or the stock ReactEditText autoFocus attachment. Both retain their sole forward and reverse Tab stop across actual Window traversal. HTML button autoFocus, the literal tabindex attribute, and installed Fabric event delivery remain separate.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "composite-mount-window.native.test.tsx",
      receipt: "android-focus-scope/composite-mount-focus.md",
      scenes: ["1079-effect", "1079-auto"],
    },
  },
  {
    file: `src/${compositeRoot}`,
    line: 1105,
    title: "Composite › tab stop › moves the tab stop to an item that mounts later with autoFocus",
    remaining:
      "A later stock ReactEditText attachment focuses Second in the API 35 Window and replaces the surviving First View as the sole forward and reverse Tab stop. Hardware Tab exits and re-enters that same host. HTML button autoFocus, the literal tabindex attributes, and installed Fabric event delivery remain separate.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "composite-mount-window.native.test.tsx",
      receipt: "android-focus-scope/composite-mount-focus.md",
      scene: "1105",
    },
  },
];

behaviorResiduals.push(
  {
    file: `src/${filterInputWebkit}`,
    title: filterArrowTitle,
    remaining:
      "Both packed public inputs request editor focus, highlight the first item on ArrowDown and clear its active-descendant ID on ArrowUp. The same registered native editor accepts the next edit. Safari’s popup-to-input focusin sequence and the VoiceOver cursor require browser and assistive-technology observations.",
  },
  ...filterRootFocusCases
    .filter(({ line }) => line === 75)
    .map(({ line, title }) => ({
      file: `src/${filterRoot}`,
      line,
      title,
      remaining:
        "The mounted Android Window focuses the editor when the popup itself receives focus, and the installed app focuses it on mouse entry with React Native pointer dispatch enabled; see testing/device/filter-popup-focus-android. The popup-focus half is unproven on an installed app, where no focus call moved focus to the popup View. Without pointer dispatch, mouse entry delivers no event.",
    })),
);

module.exports = {
  behaviorCases,
  behaviorResiduals: [...behaviorResiduals, ...swipeDismiss.behaviorResiduals],
  dedicatedCases: { ...dedicatedCases, ...swipeDismiss.dedicatedCases },
  nativeContracts,
  utilityDisposition,
};
