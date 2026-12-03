const ts = require("typescript-js");
const { callName, findAll } = require("#upstream");

function selectScrollTitleVariants(node, title) {
  if (node.arguments[0]?.text !== "$name") return undefined;
  const table = node.expression.arguments?.[0];
  if (!table || !ts.isArrayLiteralExpression(table)) {
    throw new Error("Expected literal Select.ScrollArrow cases");
  }
  return table.elements.map((row) => {
    const name = row.properties?.find((property) => property.name?.text === "name");
    if (!name?.initializer || !ts.isStringLiteralLike(name.initializer)) {
      throw new Error("Expected a literal Select.ScrollArrow case name");
    }
    return title.replace(/\$name$/, () => name.initializer.text);
  });
}

function selectScrollSource(source) {
  const edits = [
    [
      0,
      0,
      `import {
    stubNativeSelectScroller, stubNativeSelectItem, reportNativeSelectScroller,
    nativeSelectScrollPointer, advanceNativeSelectScrollTimers,
  } from "#select-scroll-fixture";
  jest.unmock("react-native/Libraries/Components/ScrollView/ScrollView");
  jest.mock("react-native/Libraries/ReactNative/RendererProxy", () => ({
    ...jest.requireActual("react-native/Libraries/ReactNative/RendererProxy"),
    dispatchCommand: jest.fn(),
  }));
`,
    ],
  ];
  const replace = (node, value) => edits.push([node.getStart(source), node.end, value]);
  const nativeDefinitions = new Map([
    ["stubScroller", "const stubScroller = stubNativeSelectScroller;"],
    ["stubItem", "const stubItem = stubNativeSelectItem;"],
    ["advanceTimers", "const advanceTimers = advanceNativeSelectScrollTimers;"],
    [
      "collapseArrows",
      `function collapseArrows() {
      return { downArrow: screen.getByTestId("down"), upArrow: screen.getByTestId("up") };
    }`,
    ],
  ]);
  for (const definition of findAll(source, ts.isFunctionDeclaration)) {
    const name = definition.name?.text;
    if (nativeDefinitions.has(name)) {
      replace(definition, nativeDefinitions.get(name));
      continue;
    }
    if (name === "renderScrollableSelect" || name === "renderPopupScroller") {
      const scrollPart = name === "renderScrollableSelect" ? "Select.List" : "Select.Popup";
      const [node] = findAll(
        definition,
        (part) => ts.isJsxOpeningElement(part) && part.tagName.getText(source) === scrollPart,
      );
      edits.push([node.tagName.end, node.tagName.end, ' data-testid="select-scroller"']);
      const [result] = definition.body.statements.filter(ts.isReturnStatement);
      edits.push([
        result.getStart(source),
        result.getStart(source),
        "await reportNativeSelectScroller();\n",
      ]);
    }
  }
  for (const call of findAll(source, ts.isCallExpression)) {
    const name = callName(call.expression);
    if (name === "fireEvent.mouseMove" || name === "fireEvent.mouseLeave") {
      const action = name === "fireEvent.mouseMove" ? "pointerMove" : "pointerLeave";
      const args = call.arguments.map((arg) => arg.getText(source));
      args.splice(1, 0, JSON.stringify(action));
      const helper =
        ts.isFunctionDeclaration(call.parent.parent?.parent) &&
        call.parent.parent.parent.name?.text === "hoverArrow";
      replace(
        call,
        `${helper ? "return " : "await "}nativeSelectScrollPointer(${args.join(", ")})`,
      );
    } else if (name === "hoverArrow" || name === "advanceTimers") {
      if (ts.isArrowFunction(call.parent)) {
        const assertion = call.parent.parent.parent.parent.parent;
        replace(assertion, `await expect(${call.getText(source)}).resolves.toBeUndefined()`);
      } else {
        replace(call, `await ${call.getText(source)}`);
      }
    }
  }
  return edits;
}

module.exports = { selectScrollSource, selectScrollTitleVariants };
