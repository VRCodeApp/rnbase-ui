const ts = require("typescript-js");
const {
  callName,
  findAll,
  isWebEnvironmentGuard,
  lineOf,
  suiteNames,
  testName,
} = require("#upstream");

const domGlobals = new Set([
  "window",
  "document",
  "HTMLElement",
  "HTMLInputElement",
  "MouseEvent",
  "KeyboardEvent",
  "PointerEvent",
  "TouchEvent",
  "MutationObserver",
  "ResizeObserver",
  "IntersectionObserver",
  "requestAnimationFrame",
  "getComputedStyle",
  "CSS",
  "visualViewport",
]);
const nativeTags = new Set(["button", "div", "h2", "span"]);
const nativeMatchers = new Set([
  "toBe",
  "toBeBusy",
  "toBeChecked",
  "toBeCloseTo",
  "toBeCollapsed",
  "toBeDefined",
  "toBeDisabled",
  "toBeEmptyDOMElement",
  "toBeEmptyElement",
  "toBeEnabled",
  "toBeExpanded",
  "toBeFalsy",
  "toBeGreaterThan",
  "toBeGreaterThanOrEqual",
  "toBeInTheDocument",
  "toBeInstanceOf",
  "toBeLessThan",
  "toBeLessThanOrEqual",
  "toBeNaN",
  "toBeNull",
  "toBeOnTheScreen",
  "toBePartiallyChecked",
  "toBeSelected",
  "toBeTruthy",
  "toBeTypeOf",
  "toBeUndefined",
  "toBeVisible",
  "toContain",
  "toContainElement",
  "toContainEqual",
  "toEqual",
  "toErrorDev",
  "toHaveAccessibilityValue",
  "toHaveAccessibleName",
  "toHaveAttribute",
  "toHaveBeenCalled",
  "toHaveBeenCalledExactlyOnceWith",
  "toHaveBeenCalledOnce",
  "toHaveBeenCalledTimes",
  "toHaveBeenCalledWith",
  "toHaveBeenLastCalledWith",
  "toHaveBeenNthCalledWith",
  "toHaveDisplayValue",
  "toHaveLength",
  "toHaveProperty",
  "toHaveStyle",
  "toHaveTextContent",
  "toHaveValue",
  "toMatch",
  "toMatchObject",
  "toStrictEqual",
  "toThrow",
]);
const nativeAttributes = new Set([
  "aria-busy",
  "aria-checked",
  "aria-controls",
  "aria-disabled",
  "aria-expanded",
  "aria-hidden",
  "aria-invalid",
  "aria-label",
  "aria-labelledby",
  "aria-pressed",
  "aria-selected",
  "aria-valuemax",
  "aria-valuemin",
  "aria-valuenow",
  "aria-valuetext",
  "disabled",
  "hidden",
  "id",
  "role",
]);
const domSelectors = new Set([
  "querySelector",
  "querySelectorAll",
  "closest",
  "getElementById",
  "getElementsByTagName",
  "getElementsByClassName",
  "hasAttribute",
  "setAttribute",
  "removeAttribute",
]);
const domGeometry = new Set([
  "getBoundingClientRect",
  "getClientRects",
  "offsetWidth",
  "offsetHeight",
  "offsetLeft",
  "offsetTop",
  "scrollWidth",
  "scrollHeight",
  "clientWidth",
  "clientHeight",
]);
const domForm = new Set([
  "checkValidity",
  "reportValidity",
  "requestSubmit",
  "setCustomValidity",
  "validationMessage",
  "validity",
  "formData",
  "getFormData",
  "createFormDataSpy",
]);
const domFocus = new Set([
  "activeElement",
  "setSelectionRange",
  "selectionStart",
  "selectionEnd",
  "toHaveFocus",
  "focusVisible",
  "tabIndex",
]);
const webInteractions = new Set([
  "dblClick",
  "hover",
  "unhover",
  "tab",
  "keyboard",
  "paste",
  "copy",
  "cut",
  "upload",
  "mouseDown",
  "mouseMove",
  "mouseUp",
  "pointerDown",
  "pointerMove",
  "pointerUp",
  "contextMenu",
  "dragEnd",
  "dragStart",
  "wheel",
  "keyDown",
  "keyUp",
  "keyPress",
  "pasteText",
  "firePointer",
  "pressWithScreenReader",
  "pressWithTouch",
  "resetBrowserPointer",
  "moveMouse",
  "enterWithMouse",
]);
const nativeFireEvents = new Set(["click", "change", "focus", "blur", "load", "error"]);
const fixtureCache = new WeakMap();

function runtimeNodes(root) {
  const nodes = [];
  function visit(node) {
    if (ts.isTypeNode(node) || ts.isImportDeclaration(node)) return;
    nodes.push(node);
    node.forEachChild(visit);
  }
  visit(root);
  return nodes;
}

function fixtureBindings(source) {
  let bindings = fixtureCache.get(source);
  if (bindings) return bindings;
  bindings = new Map();
  for (const node of findAll(
    source,
    (node) =>
      (ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node)) &&
      node.name &&
      ts.isIdentifier(node.name),
  )) {
    if (ts.isVariableDeclaration(node) && !node.initializer) continue;
    let scope = node.parent;
    while (scope && !ts.isBlock(scope) && !ts.isSourceFile(scope)) scope = scope.parent;
    if (!scope) continue;
    const candidates = bindings.get(node.name.text) ?? [];
    candidates.push({ node, scope });
    bindings.set(node.name.text, candidates);
  }
  fixtureCache.set(source, bindings);
  return bindings;
}

function* caseNodes(test, source) {
  const bindings = fixtureBindings(source);
  const queue = [test];
  const seen = new Set(queue);
  for (const region of queue) {
    for (const node of runtimeNodes(region)) {
      yield node;
      if (
        !ts.isIdentifier(node) ||
        (ts.isPropertyAccessExpression(node.parent) && node.parent.name === node)
      )
        continue;
      let closest;
      for (const candidate of bindings.get(node.text) ?? []) {
        if (
          candidate.scope.pos <= node.pos &&
          node.end <= candidate.scope.end &&
          (!closest || candidate.scope.pos >= closest.scope.pos)
        )
          closest = candidate;
      }
      if (
        closest &&
        !seen.has(closest.node) &&
        !(closest.node.pos >= region.pos && closest.node.end <= region.end)
      ) {
        queue.push(closest.node);
        seen.add(closest.node);
      }
    }
  }
}

function property(object, name) {
  if (!object || !ts.isObjectLiteralExpression(object)) return undefined;
  return object.properties.find(
    (entry) => ts.isPropertyAssignment(entry) && entry.name.getText() === name,
  )?.initializer;
}

function inMatcher(node) {
  let expression = node.expression;
  while (ts.isPropertyAccessExpression(expression)) expression = expression.expression;
  return ts.isCallExpression(expression) && callName(expression.expression) === "expect";
}

function standaloneAct(node) {
  let parent = node.parent;
  if (
    ts.isExpressionStatement(parent) &&
    ts.isBlock(parent.parent) &&
    parent.parent.statements.length === 1
  )
    parent = parent.parent.parent;
  return (
    ts.isArrowFunction(parent) &&
    ts.isCallExpression(parent.parent) &&
    callName(parent.parent.expression) === "act"
  );
}

function supportsAsyncLowering(node) {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (ts.isFunctionLike(parent)) {
      return parent.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword);
    }
  }
  return false;
}

function dependencyFor(node, options) {
  if (ts.isIdentifier(node)) {
    if (domGlobals.has(node.text)) return ["browser API", node.text];
    if (domGeometry.has(node.text)) return ["DOM geometry", node.text];
    if (domForm.has(node.text) || node.text === "FormData")
      return ["HTML form and serialization", node.text];
    if (
      domFocus.has(node.text) &&
      !(
        options.nativeTabStops &&
        node.text === "tabIndex" &&
        ts.isPropertyAccessExpression(node.parent) &&
        node.parent.name === node
      )
    ) {
      return ["DOM focus or selection", node.text];
    }
    if (webInteractions.has(node.text) && !ts.isPropertyAccessExpression(node.parent)) {
      return ["browser gesture or key input", node.text];
    }
    if (
      [
        "ReactDOM",
        "ReactDOMServer",
        "renderToString",
        "hydrate",
        "hydrateRoot",
        "renderToStaticMarkup",
      ].includes(node.text)
    ) {
      return ["web SSR and hydration", node.text];
    }
    if (node.text === "isJSDOM" && !options.lowerBrowserGuards)
      return ["web environment guard", node.text];
    if (/^use\w+Context$/.test(node.text)) return ["private implementation", node.text];
  }
  if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
    const tag = node.tagName.getText();
    if (/^[a-z][\w-]*$/.test(tag) && !nativeTags.has(tag)) return ["browser fixture", `<${tag}>`];
    if (
      tag === "button" &&
      node.attributes.properties.some(
        (attribute) =>
          ts.isJsxAttribute(attribute) &&
          attribute.name.getText() === "type" &&
          attribute.initializer &&
          ts.isStringLiteral(attribute.initializer) &&
          attribute.initializer.text === "submit",
      )
    )
      return ["HTML form and serialization", "<button type=submit>"];
  }
  if (
    ts.isPropertyAccessExpression(node) &&
    node.name.text === "id" &&
    ts.isElementAccessExpression(node.expression)
  )
    return ["native host lookup", "id of an indexed host"];
  if (
    ts.isCallExpression(node) &&
    ts.isIdentifier(node.expression) &&
    node.expression.text === "fireEvent"
  )
    return ["custom event payload", "fireEvent"];
  if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression))
    return undefined;
  const { expression: receiver, name } = node.expression;
  const method = name.text;
  const receiverName = callName(receiver);
  const [argument] = node.arguments;
  if (domSelectors.has(method)) {
    const label = argument && ts.isStringLiteral(argument) ? argument.text : "";
    return [
      /\b(form|input|textarea|select)\b/.test(label)
        ? "HTML form and serialization"
        : "DOM selectors",
      method,
    ];
  }
  if (method === "toHaveClass") return ["DOM classes", method];
  if (method === "toHaveComputedStyle" || method === "toHaveInlineStyle")
    return ["computed CSS", method];
  if (options.nativeKeyPress && receiverName === "fireEvent" && method === "keyDown") {
    if (node.arguments.length !== 2 || !property(node.arguments[1], "key")) {
      return ["custom event payload", method];
    }
    return supportsAsyncLowering(node) ? undefined : ["async native event dispatch", method];
  }
  if (
    method === "toErrorDev" &&
    argument &&
    ts.isStringLiteral(argument) &&
    /^Received NaN for the .* attribute$/.test(argument.text)
  ) {
    return ["React DOM host diagnostics", argument.text];
  }
  if (webInteractions.has(method)) return ["browser gesture or key input", method];
  if (receiverName === "fireEvent" && !nativeFireEvents.has(method))
    return ["custom event payload", method];
  if ((receiverName === "fireEvent" || receiverName === "user") && !supportsAsyncLowering(node))
    return ["async native event dispatch", method];
  if (
    receiverName === "user" &&
    method === "type" &&
    (!options.preserveTypingFocus || node.arguments.length !== 2)
  ) {
    return ["native text input", "typing without implicit blur"];
  }
  if (method === "pointer") {
    const keys = property(argument, "keys");
    if (
      !keys ||
      !ts.isStringLiteral(keys) ||
      keys.text !== "[MouseLeft]" ||
      !property(argument, "target") ||
      argument.properties.length !== 2
    ) {
      return ["browser gesture or key input", "pointer sequence"];
    }
  }
  if (
    ["focus", "blur"].includes(method) &&
    (!options.nativeTextFocus || (receiverName !== "fireEvent" && !standaloneAct(node)))
  ) {
    return ["DOM focus or selection", method];
  }
  if (
    ["click", "focus", "blur"].includes(method) &&
    receiverName === "fireEvent" &&
    node.arguments.length !== 1
  )
    return ["custom event payload", method];
  if (
    method === "change" &&
    receiverName === "fireEvent" &&
    (!property(property(node.arguments[1], "target"), "value") ||
      node.arguments[1].properties.length !== 1 ||
      property(node.arguments[1], "target").properties.length !== 1)
  )
    return ["custom event payload", method];
  if (
    ["load", "error"].includes(method) &&
    receiverName === "fireEvent" &&
    node.arguments.length !== 1
  )
    return ["custom event payload", method];
  if (method === "click" && !["user", "fireEvent"].includes(receiverName) && !options.nativeClicks)
    return ["imperative DOM activation", method];
  if (
    ["toHaveAttribute", "getAttribute"].includes(method) &&
    argument &&
    ts.isStringLiteral(argument) &&
    !nativeAttributes.has(argument.text) &&
    !(options.nativeTabStops && method === "toHaveAttribute" && argument.text === "tabindex") &&
    !argument.text.startsWith("data-")
  )
    return ["browser attribute", argument.text];
  if (
    method === "toHaveAttribute" &&
    ts.isCallExpression(receiver) &&
    receiver.arguments.some((part) => {
      if (
        !ts.isCallExpression(part) ||
        !/^screen\.(get|query|find)ByText$/.test(callName(part.expression) ?? "")
      )
        return false;
      const [text] = part.arguments;
      return !(
        text &&
        (ts.isIdentifier(text) || ts.isStringLiteral(text)) &&
        Object.hasOwn(options.textHostQueries ?? {}, text.text)
      );
    }) &&
    argument &&
    ts.isStringLiteral(argument) &&
    argument.text.startsWith("data-")
  ) {
    return ["native host lookup", "testID needed on the containing host"];
  }
  if (/^to[A-Z]/.test(method) && inMatcher(node) && !nativeMatchers.has(method)) {
    return ["unhandled matcher", method];
  }
  return undefined;
}

function behaviorDependencies(test, source, options = {}) {
  const byDependency = new Map();
  function add(dependency) {
    if (!dependency) return;
    const [kind, operation] = dependency;
    byDependency.set(kind, (byDependency.get(kind) ?? new Set()).add(operation));
  }
  const title = callName(test.expression);
  const callback = test.arguments[1];
  if (
    !/\.(each|for)$/.test(title ?? "") &&
    ts.isFunctionLike(callback) &&
    callback.parameters.length
  ) {
    add(["web test context", "case callback parameters"]);
  }
  for (const node of caseNodes(test, source)) add(dependencyFor(node, options));
  for (let parent = test; parent; parent = parent.parent) {
    if (
      ts.isCallExpression(parent) &&
      /^(?:it|test|describe)\.(?:skip|runIf)/.test(callName(parent.expression) ?? "")
    ) {
      const name = callName(parent.expression);
      const guard = ts.isCallExpression(parent.expression) ? parent.expression : parent;
      if (
        !options.lowerBrowserGuards ||
        !name.endsWith(".skipIf") ||
        !isWebEnvironmentGuard(guard.arguments[0])
      )
        add(["web environment guard", name]);
    }
  }
  return [...byDependency].map(([kind, operations]) => ({
    kind,
    operations: [...operations].sort((left, right) => left.localeCompare(right)),
  }));
}

function selectedNames(cases, selection, source) {
  if (Array.isArray(selection)) return selection;
  if (selection.only) return selection.only;
  const exclusions = selection.except ?? [];
  if (!selection.portable) return cases.map(testName).filter((name) => !exclusions.includes(name));
  const include = new Set(selection.include ?? []);
  for (const node of cases) {
    const title = testName(node);
    if (selection.suites && !selection.suites.includes(suiteNames(node).join(" › "))) continue;
    if (!exclusions.includes(title) && behaviorDependencies(node, source, selection).length === 0) {
      include.add(title);
    }
  }
  return [...include];
}

function dedicatedSelection(cases, source, entry) {
  const { title, line, nativeTitle = title } = typeof entry === "string" ? { title: entry } : entry;
  const matches = cases.filter(
    (test) => testName(test) === title && (line === undefined || lineOf(test, source) === line),
  );
  return { title, nativeTitle, matches };
}

module.exports = { behaviorDependencies, dedicatedSelection, selectedNames };
