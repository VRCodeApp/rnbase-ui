const { writeFileSync, readFileSync } = require("node:fs");
const { join } = require("node:path");
const ts = require("typescript-js");
const { dedicatedSelection, selectedNames } = require("#behavior-planning");
const { generateTemporalSupport } = require("#temporal-cases");
const {
  arrayLiteralOf,
  callName,
  conformanceCalls,
  findAll,
  fixtureName,
  generatedName,
  isTest,
  isWebEnvironmentGuard,
  nativeConditionalBranch,
  readSource,
  sharedHelpers,
  suiteNames,
  testFiles,
  testName,
  upstreamReact,
  upstreamPath,
} = require("#upstream");
const { behaviorCases, dedicatedCases } = require("#selection");
const { apiFixtureDisposition } = require("#api-selection");
const { createApiFixtureCompiler } = require("#api-registration");
const { adaptApiFixtureSource } = require("#api-fixture-source");
const { privateListApiImport } = require("#selection-private-list");

const publicExports = Object.keys(
  JSON.parse(readFileSync(require.resolve("@rnbase-ui/react/package.json"), "utf8")).exports,
);
const rnTags = new Map([
  ["div", "View"],
  ["span", "Text"],
  ["h2", "Text"],
  ["button", "Pressable"],
]);
const matcherNames = new Map([
  ["toHaveValue", "toHaveDisplayValue"],
  ["toBeEmptyDOMElement", "toBeEmptyElement"],
  ["toBeInTheDocument", "toBeOnTheScreen"],
]);
const nativeRoles = new Map([
  ["listbox", "list"],
  ["menuitemcheckbox", "checkbox"],
  ["menuitemradio", "radio"],
]);
// These roles are attached to native layout hosts that keep descendants individually accessible.
const structuralRoles = new Set([
  "dialog",
  "alertdialog",
  "group",
  "listbox",
  "tablist",
  "tabpanel",
  "textbox",
]);
const printer = ts.createPrinter();

function replaceModule(statement, path, bindings = statement.importClause) {
  return printer.printNode(
    ts.EmitHint.Unspecified,
    ts.factory.updateImportDeclaration(
      statement,
      statement.modifiers,
      bindings,
      ts.factory.createStringLiteral(path),
      statement.attributes,
    ),
    statement.getSourceFile(),
  );
}

function nativeImport(statement) {
  const path = statement.moduleSpecifier.text;
  const root = "@base-ui/react";
  if (path !== root && !path.startsWith(`${root}/`)) {
    return undefined;
  }
  const subpath = `.${path.slice(root.length)}`;
  if (!publicExports.includes(subpath)) {
    return undefined;
  }
  return replaceModule(statement, `@rnbase-ui/react${path.slice(root.length)}`);
}

function initializer(expression, name) {
  if (!expression || !ts.isObjectLiteralExpression(expression)) return undefined;
  return expression.properties.find(
    (prop) => ts.isPropertyAssignment(prop) && prop.name.getText() === name,
  )?.initializer;
}

function queriedHost(expression) {
  while (
    ts.isAwaitExpression(expression) ||
    ts.isAsExpression(expression) ||
    ts.isNonNullExpression(expression) ||
    ts.isParenthesizedExpression(expression)
  ) {
    expression = expression.expression;
  }
  if (!ts.isCallExpression(expression)) return false;
  const name = callName(expression.expression) ?? "";
  return (
    name === "queryNativeRole" ||
    name === "queryNativeTextHost" ||
    /^screen\.(get|query|find)(All)?By(Role|TestId|Text)$/.test(name)
  );
}

function componentRenderElement(node) {
  const element = ts.isJsxOpeningElement(node) ? node.parent : node;
  return (
    ts.isJsxExpression(element.parent) &&
    ts.isJsxAttribute(element.parent.parent) &&
    ts.isIdentifier(element.parent.parent.name) &&
    element.parent.parent.name.text === "render"
  );
}

function rewriteNativeSyntax({
  behavior = false,
  mergeProps = false,
  nativeClicks = false,
  nativeKeyPress = false,
  nativeTabStops = false,
  nativeTextFocus = false,
  preserveTypingFocus = false,
  textHostQueries = {},
  textInputValueNames = [],
  lowerBrowserGuards = false,
} = {}) {
  return (context) => {
    const factory = context.factory;
    const queriedBindings = new Map();
    function call(name, args) {
      return factory.createCallExpression(factory.createIdentifier(name), undefined, args);
    }

    function awaited(original, replacement) {
      return ts.isAwaitExpression(original.parent)
        ? replacement
        : factory.createAwaitExpression(replacement);
    }

    function rewriteBehavior(node) {
      const nativeBranch = lowerBrowserGuards ? nativeConditionalBranch(node) : undefined;
      if (nativeBranch) return ts.visitNode(nativeBranch, visit);
      if (ts.isPropertyAccessExpression(node)) {
        if (nativeTabStops && node.name.text === "tabIndex") {
          return call("nativeTabStop", [ts.visitNode(node.expression, visit)]);
        }
        if (
          node.name.text === "value" &&
          ts.isIdentifier(node.expression) &&
          textInputValueNames.includes(node.expression.text)
        ) {
          return factory.createPropertyAccessExpression(
            factory.createPropertyAccessExpression(node.expression, "props"),
            "value",
          );
        }
        if (
          node.name.text === "firstElementChild" &&
          ts.isIdentifier(node.expression) &&
          node.expression.text === "container"
        ) {
          return factory.createElementAccessExpression(
            factory.createPropertyAccessExpression(node.expression, "children"),
            factory.createNumericLiteral(0),
          );
        }
        if (
          node.name.text === "id" &&
          (queriedHost(node.expression) ||
            (ts.isIdentifier(node.expression) &&
              queriedBindings
                .get(node.expression.text)
                ?.some((scope) => scope.pos <= node.pos && node.end <= scope.end)))
        ) {
          const textQuery =
            ts.isCallExpression(node.expression) &&
            callName(node.expression.expression)?.endsWith("ByText");
          return call("nativeHostId", [
            ts.visitNode(node.expression, visit),
            ...(textQuery ? [factory.createTrue()] : []),
          ]);
        }
        if (node.name.text === "textContent") {
          return call("nativeText", [ts.visitNode(node.expression, visit)]);
        }
        if (
          node.name.text === "width" &&
          ts.isPropertyAccessExpression(node.expression) &&
          node.expression.name.text === "style"
        ) {
          return call("nativeStyle", [
            ts.visitNode(node.expression.expression, visit),
            factory.createStringLiteral("width"),
          ]);
        }
      }
      if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) {
        return undefined;
      }
      const { expression: receiver, name } = node.expression;
      const receiverName = callName(receiver);
      const queryText = node.arguments[0];
      if (
        receiverName === "screen" &&
        /^(get|query|find)ByText$/.test(name.text) &&
        queryText &&
        (ts.isIdentifier(queryText) || ts.isStringLiteral(queryText)) &&
        Object.hasOwn(textHostQueries, queryText.text)
      ) {
        const target = textHostQueries[queryText.text];
        const selector = typeof target === "string" ? { role: target } : target;
        return call("queryNativeTextHost", [
          factory.createStringLiteral(name.text),
          factory.createObjectLiteralExpression(
            Object.entries(selector).map(([key, value]) =>
              factory.createPropertyAssignment(
                key,
                typeof value === "string"
                  ? factory.createStringLiteral(value)
                  : value
                    ? factory.createTrue()
                    : factory.createFalse(),
              ),
            ),
          ),
          ...ts.visitNodes(node.arguments, visit),
        ]);
      }
      if (
        nativeTabStops &&
        name.text === "toHaveProperty" &&
        node.arguments.length === 2 &&
        ts.isStringLiteral(node.arguments[0]) &&
        node.arguments[0].text === "tabIndex" &&
        ts.isNumericLiteral(node.arguments[1]) &&
        node.arguments[1].text === "0"
      ) {
        return factory.updateCallExpression(node, ts.visitNode(node.expression, visit), undefined, [
          factory.createStringLiteral("data-composite-highlighted"),
          factory.createStringLiteral(""),
        ]);
      }
      if (name.text === "for" && ["describe", "it", "test"].includes(receiverName)) {
        const table = arrayLiteralOf(node.arguments[0], node.getSourceFile());
        if (!table || !table.elements.every(ts.isObjectLiteralExpression)) {
          throw new Error(`Adapt the Vitest .for table explicitly: ${node.getText()}`);
        }
        return factory.updateCallExpression(
          node,
          factory.updatePropertyAccessExpression(node.expression, receiver, "each"),
          node.typeArguments,
          ts.visitNodes(node.arguments, visit),
        );
      }
      if (
        lowerBrowserGuards &&
        name.text === "skipIf" &&
        node.arguments.length === 1 &&
        isWebEnvironmentGuard(node.arguments[0])
      ) {
        return ts.visitNode(receiver, visit);
      }
      if (/^(get|query|find)(All)?ByRole$/.test(name.text)) {
        const [role, options, waitOptions] = node.arguments;
        const nativeOptions =
          options && ts.isObjectLiteralExpression(options)
            ? factory.updateObjectLiteralExpression(
                options,
                options.properties.map((prop) =>
                  ts.isPropertyAssignment(prop) && prop.name.getText() === "hidden"
                    ? factory.updatePropertyAssignment(
                        prop,
                        factory.createIdentifier("includeHiddenElements"),
                        prop.initializer,
                      )
                    : ts.visitNode(prop, visit),
                ),
              )
            : options;
        if (
          receiverName === "screen" &&
          ts.isStringLiteral(role) &&
          structuralRoles.has(role.text)
        ) {
          if (
            nativeOptions &&
            (!ts.isObjectLiteralExpression(nativeOptions) ||
              nativeOptions.properties.some(
                (prop) =>
                  !ts.isPropertyAssignment(prop) ||
                  !(ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name)) ||
                  !["name", "includeHiddenElements"].includes(prop.name.text),
              ))
          ) {
            throw new Error(`Adapt native role query options explicitly: ${node.getText()}`);
          }
          return call("queryNativeRole", [
            factory.createStringLiteral(name.text),
            factory.createStringLiteral(nativeRoles.get(role.text) ?? role.text),
            ...(nativeOptions ? [nativeOptions] : []),
            ...(waitOptions ? [waitOptions] : []),
          ]);
        }
        const nativeRole = ts.isStringLiteral(role) && nativeRoles.get(role.text);
        if (nativeRole || nativeOptions)
          return factory.updateCallExpression(node, node.expression, undefined, [
            nativeRole ? factory.createStringLiteral(nativeRole) : role,
            ...(nativeOptions ? [nativeOptions] : []),
            ...(waitOptions ? [waitOptions] : []),
          ]);
      }
      if (/^(get|query|find)(All)?ByTestId$/.test(name.text) && node.arguments.length === 1) {
        return factory.updateCallExpression(node, node.expression, undefined, [
          node.arguments[0],
          factory.createObjectLiteralExpression([
            factory.createPropertyAssignment("includeHiddenElements", factory.createTrue()),
          ]),
        ]);
      }
      if (name.text === "getAttribute") {
        return factory.createBinaryExpression(
          call("nativeAttribute", [ts.visitNode(receiver, visit), ...node.arguments]),
          ts.SyntaxKind.QuestionQuestionToken,
          factory.createNull(),
        );
      }
      if (name.text === "pointer" && receiverName === "user") {
        const [gesture] = node.arguments;
        const target = initializer(gesture, "target");
        const keys = initializer(gesture, "keys");
        if (
          !target ||
          !keys ||
          !ts.isStringLiteral(keys) ||
          keys.text !== "[MouseLeft]" ||
          gesture.properties.length !== 2
        ) {
          throw new Error(`Adapt the pointer sequence explicitly: ${node.getText()}`);
        }
        return awaited(node, call("nativePress", [ts.visitNode(target, visit)]));
      }
      if (name.text === "change" && receiverName === "fireEvent") {
        const [element, event] = node.arguments;
        const value = initializer(initializer(event, "target"), "value");
        if (!value) {
          throw new Error(`Adapt the input change explicitly: ${node.getText()}`);
        }
        return awaited(
          node,
          call("nativeChangeText", [ts.visitNode(element, visit), ts.visitNode(value, visit)]),
        );
      }
      if (nativeKeyPress && receiverName === "fireEvent" && name.text === "keyDown") {
        const [element, fields] = node.arguments;
        if (node.arguments.length !== 2 || !initializer(fields, "key")) {
          throw new Error(`Adapt the keyboard event explicitly: ${node.getText()}`);
        }
        return awaited(
          node,
          call("nativeKeyPress", [ts.visitNode(element, visit), ts.visitNode(fields, visit)]),
        );
      }
      if (
        nativeTextFocus &&
        receiverName === "fireEvent" &&
        ["focus", "blur"].includes(name.text)
      ) {
        const [element, fields] = node.arguments;
        const noRelatedTarget =
          node.arguments.length === 2 &&
          ts.isObjectLiteralExpression(fields) &&
          fields.properties.length === 1 &&
          initializer(fields, "relatedTarget")?.kind === ts.SyntaxKind.NullKeyword;
        if (node.arguments.length !== 1 && !noRelatedTarget) {
          throw new Error(`Adapt the focus event explicitly: ${node.getText()}`);
        }
        return awaited(
          node,
          call("nativeFocusEvent", [
            ts.visitNode(element, visit),
            factory.createStringLiteral(name.text),
            ...(noRelatedTarget ? [fields] : []),
          ]),
        );
      }
      if (
        receiverName === "fireEvent" &&
        ["load", "error"].includes(name.text) &&
        node.arguments.length === 1
      ) {
        return awaited(
          node,
          call("nativeImageEvent", [
            ts.visitNode(node.arguments[0], visit),
            factory.createStringLiteral(name.text),
          ]),
        );
      }
      if (name.text === "click" && receiverName === "user") {
        const press = factory.updatePropertyAccessExpression(node.expression, receiver, "press");
        const event = factory.updateCallExpression(
          node,
          press,
          undefined,
          ts.visitNodes(node.arguments, visit),
        );
        return awaited(node, event);
      }
      if (
        preserveTypingFocus &&
        name.text === "type" &&
        receiverName === "user" &&
        node.arguments.length === 2
      ) {
        return awaited(
          node,
          factory.updateCallExpression(node, node.expression, undefined, [
            ...ts.visitNodes(node.arguments, visit),
            factory.createObjectLiteralExpression([
              factory.createPropertyAssignment("skipBlur", factory.createTrue()),
            ]),
          ]),
        );
      }
      if (name.text === "click" && receiverName === "fireEvent") {
        if (node.arguments.length !== 1) {
          throw new Error(`Adapt custom click event explicitly: ${node.getText()}`);
        }
        const press = call("nativePress", [ts.visitNode(node.arguments[0], visit)]);
        return awaited(node, press);
      }
      if (nativeClicks && name.text === "click" && node.arguments.length === 0) {
        const press = call("nativePress", [ts.visitNode(receiver, visit)]);
        return awaited(node, press);
      }
      const nativeMatcher = matcherNames.get(name.text);
      if (nativeMatcher) {
        const matcher = factory.updatePropertyAccessExpression(
          node.expression,
          ts.visitNode(receiver, visit),
          nativeMatcher,
        );
        return factory.updateCallExpression(
          node,
          matcher,
          undefined,
          ts.visitNodes(node.arguments, visit),
        );
      }
      if (name.text === "toHaveBeenCalledOnce") {
        return factory.createCallExpression(
          factory.updatePropertyAccessExpression(
            node.expression,
            receiver,
            "toHaveBeenCalledTimes",
          ),
          undefined,
          [factory.createNumericLiteral(1)],
        );
      }
      if (name.text === "toHaveBeenCalledExactlyOnceWith") {
        const matcher = (property, args) =>
          factory.createCallExpression(
            factory.updatePropertyAccessExpression(node.expression, receiver, property),
            undefined,
            args,
          );
        return factory.createCommaListExpression([
          matcher("toHaveBeenCalledTimes", [factory.createNumericLiteral(1)]),
          matcher("toHaveBeenCalledWith", ts.visitNodes(node.arguments, visit)),
        ]);
      }
      if (name.text === "toBeTypeOf") {
        const negated = ts.isPropertyAccessExpression(receiver) && receiver.name.text === "not";
        const expectation = negated ? receiver.expression : receiver;
        if (!ts.isCallExpression(expectation) || callName(expectation.expression) !== "expect") {
          throw new Error(`Unsupported upstream matcher: ${node.getText()}`);
        }
        const value = factory.createTypeOfExpression(ts.visitNode(expectation.arguments[0], visit));
        const assertion = call("expect", [value]);
        return factory.createCallExpression(
          factory.createPropertyAccessExpression(
            negated ? factory.createPropertyAccessExpression(assertion, "not") : assertion,
            "toBe",
          ),
          undefined,
          ts.visitNodes(node.arguments, visit),
        );
      }
      if (
        name.text === "toErrorDev" &&
        ts.isCallExpression(receiver) &&
        callName(receiver.expression) === "expect"
      ) {
        return call("expectLoggedError", [
          ts.visitNode(receiver.arguments[0], visit),
          ...node.arguments,
        ]);
      }
      if (name.text === "toHaveAttribute") {
        const negated = ts.isPropertyAccessExpression(receiver) && receiver.name.text === "not";
        const expectation = negated ? receiver.expression : receiver;
        if (!ts.isCallExpression(expectation) || callName(expectation.expression) !== "expect") {
          throw new Error(`Unsupported upstream matcher: ${node.getText()}`);
        }
        const target = ts.visitNode(expectation.arguments[0], visit);
        const [attribute, expected] = node.arguments;
        if (
          nativeTabStops &&
          ts.isStringLiteral(attribute) &&
          attribute.text === "tabindex" &&
          expected &&
          ts.isStringLiteral(expected) &&
          ["0", "-1"].includes(expected.text)
        ) {
          const assertion = call("expect", [call("nativeTabStop", [target])]);
          return factory.createCallExpression(
            factory.createPropertyAccessExpression(
              negated ? factory.createPropertyAccessExpression(assertion, "not") : assertion,
              "toBe",
            ),
            undefined,
            [
              expected.text === "0"
                ? factory.createNumericLiteral(0)
                : factory.createPrefixUnaryExpression(
                    ts.SyntaxKind.MinusToken,
                    factory.createNumericLiteral(1),
                  ),
            ],
          );
        }
        return call("expectNativeAttribute", [
          target,
          attribute,
          negated ? factory.createTrue() : factory.createFalse(),
          ...(expected ? [ts.visitNode(expected, visit)] : []),
        ]);
      }
      if (
        name.text === "toBe" &&
        node.arguments.length === 1 &&
        ts.isStringLiteral(node.arguments[0]) &&
        node.arguments[0].text === "" &&
        ts.isCallExpression(receiver) &&
        callName(receiver.expression) === "expect"
      ) {
        const target = ts.visitNode(receiver.arguments[0], visit);
        if (ts.isCallExpression(target) && callName(target.expression) === "nativeStyle") {
          return factory.createCallExpression(
            factory.createPropertyAccessExpression(call("expect", [target]), "toBeUndefined"),
            undefined,
            [],
          );
        }
      }
      return undefined;
    }

    function visit(node) {
      if (
        behavior &&
        nativeTextFocus &&
        ts.isCallExpression(node) &&
        callName(node.expression) === "act" &&
        node.arguments.length === 1
      ) {
        const callback = node.arguments[0];
        if (ts.isArrowFunction(callback)) {
          let expression = callback.body;
          if (
            ts.isBlock(expression) &&
            expression.statements.length === 1 &&
            ts.isExpressionStatement(expression.statements[0])
          ) {
            expression = expression.statements[0].expression;
          }
          if (
            ts.isCallExpression(expression) &&
            expression.arguments.length === 0 &&
            ts.isPropertyAccessExpression(expression.expression) &&
            ["focus", "blur"].includes(expression.expression.name.text)
          ) {
            return awaited(
              node,
              call("nativeFocusEvent", [
                ts.visitNode(expression.expression.expression, visit),
                factory.createStringLiteral(expression.expression.name.text),
              ]),
            );
          }
        }
      }
      if (
        behavior &&
        nativeClicks &&
        ts.isCallExpression(node) &&
        callName(node.expression) === "act" &&
        node.arguments.length === 1
      ) {
        const callback = node.arguments[0];
        if (
          ts.isArrowFunction(callback) &&
          ts.isBlock(callback.body) &&
          callback.body.statements.length === 1
        ) {
          const [statement] = callback.body.statements;
          if (
            ts.isExpressionStatement(statement) &&
            ts.isCallExpression(statement.expression) &&
            ts.isPropertyAccessExpression(statement.expression.expression) &&
            statement.expression.expression.name.text === "click" &&
            statement.expression.arguments.length === 0
          ) {
            return call("nativePress", [
              ts.visitNode(statement.expression.expression.expression, visit),
            ]);
          }
        }
      }
      if (
        behavior &&
        ts.isCallExpression(node) &&
        callName(node.expression) === "unmount" &&
        ts.isExpressionStatement(node.parent)
      ) {
        return factory.createAwaitExpression(node);
      }
      if (
        behavior &&
        ts.isCallExpression(node) &&
        callName(node.expression) === "act" &&
        ts.isExpressionStatement(node.parent) &&
        inAsyncFunction(node)
      ) {
        return factory.createAwaitExpression(ts.visitEachChild(node, visit, context));
      }
      if (
        ts.isJsxAttribute(node) &&
        ts.isIdentifier(node.name) &&
        node.name.text === "data-testid"
      ) {
        return context.factory.updateJsxAttribute(
          node,
          context.factory.createIdentifier("testID"),
          node.initializer,
        );
      }
      if (
        behavior &&
        ts.isJsxAttribute(node) &&
        ts.isIdentifier(node.name) &&
        node.name.text === "id" &&
        (ts.isJsxOpeningElement(node.parent.parent) ||
          ts.isJsxSelfClosingElement(node.parent.parent)) &&
        ts.isIdentifier(node.parent.parent.tagName) &&
        rnTags.has(node.parent.parent.tagName.text) &&
        !componentRenderElement(node.parent.parent)
      ) {
        return factory.updateJsxAttribute(
          node,
          factory.createIdentifier("nativeID"),
          ts.visitNode(node.initializer, visit),
        );
      }
      if (
        (ts.isJsxSelfClosingElement(node) ||
          ts.isJsxOpeningElement(node) ||
          ts.isJsxClosingElement(node)) &&
        ts.isIdentifier(node.tagName) &&
        rnTags.has(node.tagName.text)
      ) {
        const nativeTag = context.factory.createIdentifier(rnTags.get(node.tagName.text));
        if (ts.isJsxClosingElement(node)) {
          return context.factory.updateJsxClosingElement(node, nativeTag);
        }
        let attributes = ts.visitNode(node.attributes, visit);
        if (
          node.tagName.text === "h2" &&
          !attributes.properties.some(
            (attribute) =>
              ts.isJsxAttribute(attribute) &&
              ts.isIdentifier(attribute.name) &&
              attribute.name.text === "role",
          )
        ) {
          attributes = factory.updateJsxAttributes(attributes, [
            factory.createJsxAttribute(
              factory.createIdentifier("role"),
              factory.createStringLiteral("heading"),
            ),
            ...attributes.properties,
          ]);
        }
        return ts.isJsxSelfClosingElement(node)
          ? context.factory.updateJsxSelfClosingElement(
              node,
              nativeTag,
              node.typeArguments,
              attributes,
            )
          : context.factory.updateJsxOpeningElement(
              node,
              nativeTag,
              node.typeArguments,
              attributes,
            );
      }
      if (
        behavior &&
        ts.isJsxElement(node) &&
        ts.isIdentifier(node.openingElement.tagName) &&
        node.openingElement.tagName.text === "button"
      ) {
        const { openingElement, children } = node;
        const pressable = factory.createIdentifier("Pressable");
        const text = factory.createIdentifier("Text");
        const attributes = openingElement.attributes.properties.flatMap((attribute) => {
          if (!ts.isJsxAttribute(attribute) || !ts.isIdentifier(attribute.name)) return [attribute];
          if (attribute.name.text === "type") return [];
          return [
            attribute.name.text === "onClick"
              ? factory.updateJsxAttribute(
                  attribute,
                  factory.createIdentifier("onPress"),
                  attribute.initializer,
                )
              : ts.visitNode(attribute, visit),
          ];
        });
        return factory.createJsxElement(
          factory.createJsxOpeningElement(
            pressable,
            undefined,
            factory.createJsxAttributes([
              factory.createJsxAttribute(
                factory.createIdentifier("accessibilityRole"),
                factory.createStringLiteral("button"),
              ),
              ...attributes,
            ]),
          ),
          [
            factory.createJsxElement(
              factory.createJsxOpeningElement(text, undefined, factory.createJsxAttributes([])),
              ts.visitNodes(children, visit),
              factory.createJsxClosingElement(text),
            ),
          ],
          factory.createJsxClosingElement(pressable),
        );
      }
      if (
        behavior &&
        ts.isJsxElement(node) &&
        ts.isIdentifier(node.openingElement.tagName) &&
        node.openingElement.tagName.text === "div"
      ) {
        const children = ts.visitNodes(node.children, (child) => {
          if (!ts.isJsxText(child) || !child.text.trim()) return ts.visitNode(child, visit);
          const text = factory.createIdentifier("Text");
          return factory.createJsxElement(
            factory.createJsxOpeningElement(text, undefined, factory.createJsxAttributes([])),
            [child],
            factory.createJsxClosingElement(text),
          );
        });
        return factory.updateJsxElement(
          node,
          ts.visitNode(node.openingElement, visit),
          children,
          ts.visitNode(node.closingElement, visit),
        );
      }
      if (
        mergeProps &&
        ts.isNewExpression(node) &&
        /^(MouseEvent|KeyboardEvent|Event)$/.test(callName(node.expression) ?? "")
      ) {
        // The pure utility receives a React synthetic event. RN supplies a plain native
        // payload instead of a DOM Event instance. Keep the arguments and call order.
        return context.factory.createObjectLiteralExpression([
          context.factory.createPropertyAssignment("type", node.arguments[0]),
        ]);
      }
      if (
        mergeProps &&
        ts.isCallExpression(node) &&
        callName(node.expression) === "expect" &&
        ts.isPropertyAccessExpression(node.arguments[0]) &&
        node.arguments[0].name.text === "style"
      ) {
        return context.factory.updateCallExpression(node, node.expression, node.typeArguments, [
          context.factory.createCallExpression(
            context.factory.createPropertyAccessExpression(
              context.factory.createIdentifier("StyleSheet"),
              "flatten",
            ),
            undefined,
            node.arguments,
          ),
        ]);
      }
      if (behavior) {
        const replacement = rewriteBehavior(node);
        if (replacement) return replacement;
      }
      return ts.visitEachChild(node, visit, context);
    }
    return (node) => {
      if (behavior) {
        for (const declaration of findAll(node, ts.isVariableDeclaration)) {
          if (!declaration.initializer || !queriedHost(declaration.initializer)) continue;
          let scope = declaration.parent;
          while (!ts.isBlock(scope) && !ts.isSourceFile(scope)) scope = scope.parent;
          const { name } = declaration;
          const bindings = ts.isIdentifier(name)
            ? [name]
            : ts.isArrayBindingPattern(name)
              ? name.elements
                  .filter(ts.isBindingElement)
                  .map((entry) => entry.name)
                  .filter(ts.isIdentifier)
              : [];
          for (const binding of bindings) {
            const scopes = queriedBindings.get(binding.text) ?? [];
            scopes.push(scope);
            queriedBindings.set(binding.text, scopes);
          }
        }
      }
      return ts.visitNode(node, visit);
    };
  };
}

function inAsyncFunction(node) {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (ts.isFunctionLike(parent)) {
      return parent.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword);
    }
  }
  return false;
}

function writeModule(directory, kind, original, input, options) {
  const output = ts.transpileModule(input, {
    fileName: original + ".tsx",
    compilerOptions: {
      jsx: ts.JsxEmit.Preserve,
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
    transformers: { before: [rewriteNativeSyntax(options)] },
    reportDiagnostics: true,
  });
  if (output.diagnostics.length) {
    throw new Error(
      ts.formatDiagnosticsWithColorAndContext(output.diagnostics, {
        getCanonicalFileName: (file) => file,
        getCurrentDirectory: () => upstreamReact,
        getNewLine: () => "\n",
      }),
    );
  }
  writeFileSync(
    join(directory, generatedName(original, kind)),
    'import { Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";\n' +
      (options?.behavior
        ? 'import { expectLoggedError, expectNativeAttribute, nativeAttribute, nativeAttributeValue, nativeChangeText, nativeFocusEvent, nativeHostId, nativeImageEvent, nativeKeyPress, nativePress, nativeStyle, nativeTabStop, nativeText, queryNativeRole, queryNativeTextHost } from "#fixture";\n'
        : "") +
      output.outputText,
  );
}

function sourceFile(path) {
  return readSource(join(upstreamReact, "src", path));
}

function generateBehavior(directory, path, selection) {
  const source = sourceFile(path);
  const cases = findAll(source, isTest);
  const selected = selectedNames(cases, selection, source);
  if (!selected.length) throw new Error(`No upstream behavior cases selected in ${path}`);
  for (const suite of selection.suites ?? []) {
    if (!cases.some((node) => suiteNames(node).join(" › ") === suite)) {
      throw new Error(`No upstream behavior suite in ${path} › ${suite}`);
    }
  }
  for (const name of [...selected, ...(selection.except ?? [])]) {
    if (cases.filter((node) => testName(node) === name).length !== 1) {
      throw new Error(`Expected a unique upstream case: ${path} › ${name}`);
    }
  }
  const wanted = new Set(cases.filter((node) => selected.includes(testName(node))));
  const edits = [...(selection.sourceEdits?.(source, path, wanted) ?? [])];
  for (const [start, end, replacement] of edits) {
    if (
      !Number.isInteger(start) ||
      !Number.isInteger(end) ||
      start < 0 ||
      end < start ||
      end > source.text.length ||
      typeof replacement !== "string"
    ) {
      throw new Error(`Invalid scoped source edit in ${path}: [${start}, ${end}]`);
    }
  }
  for (const node of findAll(
    source,
    (node) =>
      ts.isCallExpression(node) &&
      /^describe(?:\.|$)/.test(callName(node.expression) ?? "") &&
      node.arguments.length >= 2 &&
      ts.isStringLiteralLike(node.arguments[0]) &&
      ts.isExpressionStatement(node.parent),
  )) {
    if (!findAll(node, (child) => wanted.has(child)).length) {
      edits.push([node.parent.getStart(), node.parent.getEnd(), ""]);
    }
  }
  for (const node of cases) {
    if (!wanted.has(node)) {
      edits.push([node.parent.getStart(), node.parent.getEnd(), ""]);
    }
  }
  for (const statement of source.statements.filter(ts.isImportDeclaration)) {
    const path = statement.moduleSpecifier.text;
    let replacement = nativeImport(statement);
    if (Object.hasOwn(selection.importReplacements ?? {}, path)) {
      replacement = replaceModule(statement, selection.importReplacements[path]);
    } else if (path === "vitest") {
      const clause = statement.importClause;
      const named = clause.namedBindings.elements.map((binding) =>
        binding.name.text !== "vi"
          ? binding
          : ts.factory.updateImportSpecifier(
              binding,
              false,
              ts.factory.createIdentifier("jest"),
              binding.name,
            ),
      );
      replacement = replaceModule(
        statement,
        "@jest/globals",
        ts.factory.updateImportClause(
          clause,
          clause.phaseModifier,
          clause.name,
          ts.factory.updateNamedImports(clause.namedBindings, named),
        ),
      );
    } else if (path === "@mui/internal-test-utils") {
      const clause = statement.importClause;
      const bindings = clause.namedBindings;
      const native = bindings.elements.filter((binding) => binding.name.text !== "flushMicrotasks");
      replacement = replaceModule(
        statement,
        "@testing-library/react-native",
        ts.factory.updateImportClause(
          clause,
          clause.phaseModifier,
          clause.name,
          ts.factory.updateNamedImports(bindings, native),
        ),
      );
      if (native.length !== bindings.elements.length) {
        replacement += '\nimport { flushMicrotasks } from "#fixture";';
      }
    } else if (path === "#test-utils") {
      replacement = 'import { renderFixture } from "#fixture";';
    } else if (path === "../toggle-group/ToggleGroup") {
      replacement = replaceModule(statement, "@rnbase-ui/react/toggle-group");
    } else if (path === "@base-ui/utils/useIsoLayoutEffect") {
      replacement = 'import { useLayoutEffect as useIsoLayoutEffect } from "react";';
    } else if (path === "@base-ui/utils/safeReact") {
      replacement = 'import * as SafeReact from "react";';
    } else if (path === "../../internals/reasons") {
      replacement = replaceModule(statement, "@rnbase-ui/react/internals/reasons");
    }
    if (replacement !== undefined) {
      edits.push([statement.getStart(), statement.getEnd(), replacement]);
    }
  }
  for (const node of findAll(source, ts.isVariableStatement)) {
    const declarations = node.declarationList.declarations.filter(
      (declaration) =>
        ts.isObjectBindingPattern(declaration.name) &&
        declaration.initializer &&
        ts.isCallExpression(declaration.initializer) &&
        callName(declaration.initializer.expression) === "createRenderer",
    );
    if (!declarations.length) continue;
    const bindings = declarations
      .flatMap((declaration) => declaration.name.elements)
      .filter(
        ({ propertyName, name }) =>
          ts.isIdentifier(name) && (propertyName ?? name).getText() === "render",
      );
    edits.push([
      node.getStart(),
      node.getEnd(),
      bindings.map(({ name }) => `const ${name.text} = renderFixture;`).join("\n"),
    ]);
  }
  const omittedSetup = new Set([...sharedHelpers, ...(selection.omitSetup ?? [])]);
  for (const node of findAll(
    source,
    (node) =>
      ts.isExpressionStatement(node) &&
      ts.isCallExpression(node.expression) &&
      omittedSetup.has(callName(node.expression.expression)),
  )) {
    edits.push([node.getStart(), node.getEnd(), ""]);
  }
  for (const node of conformanceCalls(source)) {
    edits.push([node.parent.getStart(), node.parent.getEnd(), ""]);
  }
  for (const node of findAll(source, (node) => {
    const omitted = selection.omitDeclarations ?? [];
    if (ts.isFunctionDeclaration(node)) return omitted.includes(node.name?.text);
    return (
      ts.isVariableStatement(node) &&
      node.declarationList.declarations.every(
        ({ name }) => ts.isIdentifier(name) && omitted.includes(name.text),
      )
    );
  })) {
    edits.push([node.getStart(), node.getEnd(), ""]);
  }
  let input = "";
  let cursor = 0;
  for (const [start, end, replacement] of edits.sort(
    ([a, aEnd], [b, bEnd]) => a - b || Number(b === bEnd) - Number(a === aEnd) || bEnd - aEnd,
  )) {
    if (end < cursor || (end === cursor && start < end)) continue;
    if (start < cursor) throw new Error(`Overlapping source edits in ${path}`);
    input += source.text.slice(cursor, start) + replacement;
    cursor = end;
  }
  input += source.text.slice(cursor);
  const mergeProps = path === "merge-props/mergeProps.test.ts";
  writeModule(directory, "behavior", path, input, {
    mergeProps,
    behavior: !mergeProps,
    nativeClicks: selection.nativeClicks,
    nativeKeyPress: selection.nativeKeyPress,
    nativeTabStops: selection.nativeTabStops,
    nativeTextFocus: selection.nativeTextFocus,
    preserveTypingFocus: selection.preserveTypingFocus,
    textHostQueries: selection.textHostQueries,
    textInputValueNames: selection.textInputValueNames,
    lowerBrowserGuards: selection.lowerBrowserGuards,
  });
}

function generateApi(directory, filename) {
  const source = adaptApiFixtureSource(readSource(filename));
  const file = upstreamPath(filename);
  const path = file.slice("src/".length);
  const calls = conformanceCalls(source)
    .map((node) => ({ node, disposition: apiFixtureDisposition(file, source, node) }))
    .filter(({ disposition }) => disposition.status === "generated-api");
  if (!calls.length) return;
  const compile = createApiFixtureCompiler(source);
  const imports = new Set();
  const suites = [];
  for (const { node, disposition } of calls) {
    const title = apiSuiteTitle(path, source, node);
    const registration = compile(node, title, disposition.observeClassName);
    for (const statement of registration.imports) {
      if (statement.moduleSpecifier.text === "react") {
        imports.add(statement.getText(source));
        continue;
      }
      const privateImport = privateListApiImport(
        file,
        fixtureName(node, source),
        statement.moduleSpecifier.text,
      );
      const replacement = privateImport
        ? replaceModule(statement, privateImport)
        : nativeImport(statement);
      if (!replacement) {
        throw new Error(
          `No public native import for API fixture: ${title} › ${statement.getText(source)}`,
        );
      }
      imports.add(replacement);
    }
    suites.push(registration.code);
  }
  writeModule(
    directory,
    "api",
    path,
    `
    import { renderFixture } from "#fixture";
    import { describeConformance } from "#api-fixture";
    ${[...imports].join("\n")}
    ${suites.join("\n")}
  `,
  );
}

function apiSuiteTitle(path, source, node) {
  return [path, ...suiteNames(node), fixtureName(node, source), "Base UI component API"].join(
    " › ",
  );
}

function generateApiSuites(directory, matchesFile = () => true) {
  for (const filename of testFiles(join(upstreamReact, "src"))) {
    const path = upstreamPath(filename).replace(/^src\//, "");
    if (!matchesFile(generatedName(path, "api"))) continue;
    generateApi(directory, filename);
  }
}

function generate(directory, matchesFile = () => true) {
  generateTemporalSupport(directory, matchesFile);
  for (const [path, selection] of Object.entries(behaviorCases)) {
    if (!matchesFile(generatedName(path, "behavior"))) continue;
    generateBehavior(directory, path, selection);
  }
  generateApiSuites(directory, matchesFile);
  for (const [path, mappings] of Object.entries(dedicatedCases)) {
    const source = sourceFile(path);
    const upstreamTests = findAll(source, isTest);
    for (const [file, titles] of Object.entries(mappings)) {
      if (!matchesFile(file)) continue;
      const nativeTests = findAll(readSource(join(__dirname, file)), isTest).map(testName);
      for (const entry of titles) {
        const { title, nativeTitle, matches } = dedicatedSelection(upstreamTests, source, entry);
        if (
          matches.length !== 1 ||
          nativeTests.filter((name) => name === nativeTitle).length !== 1
        ) {
          throw new Error(`Invalid dedicated mapping: ${path} › ${title} → ${file}`);
        }
      }
    }
  }
}

module.exports = { apiSuiteTitle, generate, generateApiSuites, selectedNames };
