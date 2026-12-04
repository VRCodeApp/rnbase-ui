const ts = require("typescript-js");
const { callName, findAll } = require("#upstream");
const { numberFieldSelectionEdits } = require("#number-field-source");

function replace(node, text) {
  return [node.getStart(), node.getEnd(), text];
}

function importFixture(source, text) {
  const start = source.statements[0].getStart();
  return [start, start, `${text}\n`];
}

function numberFieldInputEdits(source, file, wanted) {
  const selection = numberFieldSelectionEdits(source, wanted);
  const keyHandlers = findAll(
    source,
    (node) =>
      ts.isJsxAttribute(node) &&
      node.name.getText() === "onKeyDown" &&
      node.parent.parent.tagName.getText() === "NumberField.Input",
  ).map((node) => replace(node.name, "onKeyPress"));
  return [
    ...keyHandlers,
    ...selection.edits,
    ...numberFieldTextEdits(source, file, wanted, selection.handled),
  ];
}

function numberFieldTextEdits(_source, _file, wanted, handled) {
  const edits = [];
  for (const test of wanted) {
    const calls = findAll(test, ts.isCallExpression);
    const hasInput = findAll(test, ts.isVariableDeclaration).some(({ name }) =>
      ts.isIdentifier(name)
        ? name.text === "input"
        : ts.isObjectBindingPattern(name) &&
          name.elements.some((entry) => entry.name.getText() === "input"),
    );
    for (const node of calls) {
      if (handled?.has(node)) continue;
      const name = callName(node.expression);
      const [argument] = node.arguments;
      if (
        name === "user.keyboard" &&
        hasInput &&
        (ts.isIdentifier(argument) ||
          (ts.isStringLiteralLike(argument) && !/[[\]{}]/.test(argument.text)))
      ) {
        edits.push(
          replace(
            node,
            `user.type(input, ${argument.getText()}, { skipPress: true, skipBlur: true })`,
          ),
        );
      }
      if (
        name === "user.clear" &&
        ts.isAwaitExpression(node.parent) &&
        node.arguments.length === 1
      ) {
        edits.push(replace(node, `nativeChangeText(${argument.getText()}, "")`));
      }
      if (
        test.arguments[0].text ===
          "should apply default formatting after external change during typing" &&
        name === "user.click" &&
        ts.isAwaitExpression(node.parent)
      ) {
        const start = node.parent.getStart();
        edits.push([start, start, 'await nativeFocusEvent(input, "blur");\n']);
      }
      if (
        name !== "act" ||
        !argument ||
        !ts.isArrowFunction(argument) ||
        !ts.isBlock(argument.body)
      )
        continue;
      const events = argument.body.statements.map((statement) =>
        ts.isExpressionStatement(statement) && ts.isCallExpression(statement.expression)
          ? statement.expression
          : null,
      );
      if (
        events.length === 1 &&
        events[0] &&
        callName(events[0].expression) === "setProps" &&
        ts.isAwaitExpression(node.parent)
      ) {
        edits.push(replace(node, events[0].getText()));
        continue;
      }
      if (
        events.length < 2 ||
        !events.every(
          (event) =>
            event &&
            !event.arguments.length &&
            /^(input\.focus|input\.blur)$/.test(callName(event.expression)),
        )
      )
        continue;
      edits.push(
        replace(
          ts.isAwaitExpression(node.parent) ? node.parent : node,
          events
            .map((event) => `await nativeFocusEvent(input, "${event.expression.name.text}")`)
            .join(";\n"),
        ),
      );
    }
    for (const node of findAll(test, ts.isPropertyAccessExpression)) {
      if (
        node.name.text === "value" &&
        ts.isParenthesizedExpression(node.expression) &&
        ts.isAsExpression(node.expression.expression) &&
        node.expression.expression.expression.getText() === "input"
      ) {
        edits.push(replace(node, "input.props.value"));
      }
    }
  }
  return edits;
}

// Leave the selected private cases intact. The generator resolves their original
// imports to the built native modules while the public cases keep their fixtures.
const privateControlTitles = {
  "number-field/utils/parse.test.ts": [
    "NumberField parse › getNumberLocaleDetails › returns the number locale details",
  ],
  "slider/utils/getPushedThumbValues.test.ts": [
    "getPushedThumbValues › allows fractional minimum distances",
    "getPushedThumbValues › restores pushed thumbs towards their initial value when space allows",
  ],
  "slider/utils/resolveThumbCollision.test.ts": [
    "resolveThumbCollision › uses current values when a controlled range grows during a swap interaction",
    "resolveThumbCollision › returns a scalar when the live values shrink to one item during an interaction",
  ],
};

function publicControlVectors(file, wanted) {
  const privateTitles = (privateControlTitles[file] ?? []).map((name) => name.split(" › ").at(-1));
  return Array.from(wanted).filter((test) => !privateTitles.includes(test.arguments[0].text));
}

function numberParseEdits(source, file, wanted) {
  const tests = publicControlVectors(file, wanted);
  const findTest = (prefix) => tests.find((test) => test.arguments[0].text.startsWith(prefix));
  const roundTrip = findTest("reads back formatted values");
  const akan = findTest("strips a label that contains a shorter label");
  const arabic = findTest("parses a number with Arabic numerals");
  const custom = new Set([roundTrip, akan, arabic]);
  const edits = controlVectorEdits(
    source,
    file,
    tests.filter((test) => !custom.has(test)),
    {
      parseNumber: "readNumberFieldValue",
      isNumeralChar: "canReadNumberFieldDigit",
    },
  );
  for (const test of tests) {
    if (isCallOf(test.expression, "it.skipIf")) edits.push(replace(test.expression, "it"));
    // Run the pinned private predicate assertion alongside the mounted input check for each digit.
    for (const assertion of findAll(test.arguments[1], ts.isExpressionStatement)) {
      if (findAll(assertion, (node) => isCallOf(node, "isNumeralChar")).length) {
        edits.push([assertion.getStart(), assertion.getStart(), assertion.getText() + "\n"]);
      }
    }
  }
  if (arabic) {
    const callback = arabic.arguments[1];
    const [skip] = callback.body.statements;
    const [parse] = findAll(callback, (node) => isCallOf(node, "parseNumber"));
    if (skip.getText() !== "skip();" || !parse)
      throw new Error(`Expected the Arabic fixture in ${file}`);
    edits.push(
      [callback.getStart(), callback.getStart(), "async "],
      replace(callback.parameters[0], ""),
      replace(skip, ""),
      replace(parse.expression, "await readNumberFieldValue"),
    );
  }
  if (roundTrip || akan) {
    edits.push(
      importFixture(source, 'import { readNumberFieldValues } from "../controls-fixture.jsx";'),
    );
  }
  if (akan) {
    const callback = akan.arguments[1];
    const [parse] = findAll(callback, (node) => isCallOf(node, "parseNumber"));
    const map = parse.parent.parent;
    if (!ts.isCallExpression(map) || map.expression.name?.text !== "map") {
      throw new Error(`Expected the Akan formatter vectors in ${file}`);
    }
    edits.push(
      [callback.getStart(), callback.getStart(), "async "],
      replace(
        map,
        `await readNumberFieldValues(${map.expression.getText()}((value) => ${parse.arguments[0].getText()}), ${parse.arguments[1].getText()}, ${parse.arguments[2].getText()})`,
      ),
    );
  }
  if (!roundTrip) return edits;
  const loops = findAll(
    roundTrip,
    (node) =>
      ts.isCallExpression(node) &&
      /^(FORMATS|VALUES|inputs)\.forEach$/.test(callName(node.expression)),
  );
  if (loops.length !== 3) throw new Error(`Expected three formatter round-trip loops in ${file}`);
  const [formats, values, inputs] = loops;
  const callback = roundTrip.arguments[1];
  const formatStart = values.getStart();
  const formatEnd = values.parent.getEnd();
  const check = inputs.arguments[0];
  const parse = findAll(
    check,
    (node) => ts.isCallExpression(node) && callName(node.expression) === "parseNumber",
  );
  if (parse.length !== 1) throw new Error(`Expected one formatter round-trip assertion in ${file}`);

  edits.push(
    [callback.getStart(), callback.getStart(), "async "],
    [callback.getEnd(), callback.getEnd(), ", 90_000"],
    replace(formats.expression, "await forEachControlVector"),
    [formats.arguments[0].getStart(), formats.arguments[0].getStart(), "FORMATS, async "],
    [formatStart, formatStart, "const checks = [];\n"],
    replace(inputs, "checks.push(...inputs)"),
    [
      formatEnd,
      formatEnd,
      `
      const parsedValues = await readNumberFieldValues(checks.map(([text]) => text), locale, format);
      checks.forEach(([input, number], index) => ${check.body.getText().replace(parse[0].getText(), "parsedValues[index]")});`,
    ],
  );
  return edits;
}

function isCallOf(node, name) {
  return ts.isCallExpression(node) && callName(node.expression) === name;
}

function numberValidationEdits(source, file, wanted) {
  const helper = source.statements.find(
    (node) =>
      ts.isVariableStatement(node) &&
      node.declarationList.declarations.some(
        (entry) => entry.name.getText() === "toValidatedNumber",
      ),
  );
  if (!helper) throw new Error(`Missing validation adapter in ${file}`);
  return [
    replace(helper, ""),
    ...controlVectorEdits(source, file, wanted, {
      toValidatedNumber: "readValidatedNumber",
      removeFloatingPointErrors: "readRoundedNumber",
    }),
  ];
}

function otpVectorEdits(source, file, wanted) {
  return controlVectorEdits(source, file, wanted, {
    stripOTPWhitespace: "stripNativeOTPWhitespace",
    normalizeOTPValue: "readNormalizedOTP",
    replaceOTPValue: "readReplacedOTP",
    removeOTPCharacter: "readRemovedOTP",
  });
}

function otpFieldEdits(source, _file, wanted) {
  const edits = formButtonEdits(source);
  for (const test of wanted) {
    for (const node of findAll(test, ts.isCallExpression)) {
      const name = callName(node.expression);
      if (
        name === "pasteText" &&
        node.arguments.length === 2 &&
        ts.isExpressionStatement(node.parent)
      ) {
        edits.push(
          replace(
            node,
            `await nativeChangeText(${node.arguments.map((arg) => arg.getText()).join(", ")})`,
          ),
        );
      }
      if (
        !ts.isPropertyAccessExpression(node.expression) ||
        node.expression.name.text !== "toHaveAttribute"
      )
        continue;
      const [attribute, expected] = node.arguments;
      const target = node.expression.expression.getText();
      if (attribute?.text === "autocomplete") {
        edits.push(replace(node, `${target}.toHaveProp("autoComplete", ${expected.getText()})`));
      }
      if (attribute?.text === "readonly" && !expected) {
        edits.push(replace(node, `${target}.toHaveProp("editable", false)`));
      }
      if (attribute?.text === "type" && expected?.text === "tel") {
        edits.push(replace(node, `${target}.toHaveProp("secureTextEntry", false)`));
      }
    }
  }
  return edits;
}

function scrollCornerEdits(source, _file, wanted) {
  const edits = [
    importFixture(source, 'import { setNativeViewportMetrics } from "../controls-fixture.jsx";'),
  ];
  for (const test of wanted) {
    const properties = findAll(test, ts.isJsxAttribute);
    const viewportRef = properties.find(
      (node) =>
        node.name.getText() === "ref" && node.initializer?.getText() === "{mockViewportMetrics}",
    );
    const render = findAll(test, ts.isCallExpression).find(
      (node) => callName(node.expression) === "render" && ts.isAwaitExpression(node.parent),
    );
    if (!viewportRef || !render) throw new Error(`Missing corner test setup: ${test.getText()}`);
    const end = render.parent.parent.getEnd();
    edits.push(replace(viewportRef, 'testID="viewport"'), [
      end,
      end,
      "\nawait setNativeViewportMetrics({ width: 100, height: 100, contentWidth: 1000, contentHeight: 1000 });",
    ]);
  }
  return edits;
}

function sliderVectorEdits(source, file, wanted) {
  const operations = {
    "slider/utils/getPushedThumbValues.test.ts": { getPushedThumbValues: "readPushedSliderValues" },
    "slider/utils/getSliderValue.test.ts": { getSliderValue: "readSliderInput" },
    "slider/utils/resolveThumbCollision.test.ts": { resolveThumbCollision: "readSliderCollision" },
    "slider/utils/roundValueToStep.test.ts": { roundValueToStep: "readRoundedSliderValue" },
  };
  return controlVectorEdits(source, file, publicControlVectors(file, wanted), operations[file]);
}

function controlVectorEdits(source, file, wanted, operations) {
  const edits = [
    importFixture(
      source,
      `import { ${[...Object.values(operations), "forEachControlVector"].join(", ")} } from "../controls-fixture.jsx";`,
    ),
  ];
  const asyncCallbacks = new Set();
  const vectorLoops = new Set();
  function requireAsync(callback, testCallback) {
    asyncCallbacks.add(callback);
    if (callback === testCallback) return;
    const loop = callback.parent;
    if (
      !ts.isArrowFunction(callback) ||
      !ts.isCallExpression(loop) ||
      !ts.isPropertyAccessExpression(loop.expression) ||
      loop.expression.name.text !== "forEach" ||
      loop.arguments.length !== 1
    ) {
      throw new Error(`Adapt nested control vector in ${file}: ${callback.getText()}`);
    }
    vectorLoops.add(loop);
    let enclosing = loop.parent;
    while (enclosing && !ts.isFunctionLike(enclosing)) enclosing = enclosing.parent;
    requireAsync(enclosing, testCallback);
  }

  for (const test of wanted) {
    const callback = test.arguments[1];
    const calls = findAll(
      callback.body,
      (node) => ts.isCallExpression(node) && Object.hasOwn(operations, callName(node.expression)),
    );
    if (
      !calls.length ||
      callback.parameters.some(
        (node) =>
          ts.isObjectBindingPattern(node.name) &&
          node.name.elements.some((binding) => binding.name.getText() === "skip"),
      )
    ) {
      throw new Error(`Expected an executable control vector in ${file}: ${test.getText()}`);
    }
    for (const call of calls) {
      let parent = call.parent;
      while (parent && !ts.isFunctionLike(parent)) parent = parent.parent;
      requireAsync(parent, callback);
      edits.push(replace(call.expression, `await ${operations[callName(call.expression)]}`));
    }
  }
  for (const loop of vectorLoops) {
    const values = loop.expression.expression.getText();
    edits.push(replace(loop.expression, `await forEachControlVector`));
    const start = loop.expression.getEnd() + 1;
    edits.push([start, start, `${values}, `]);
  }
  for (const callback of asyncCallbacks) {
    if (callback.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword))
      continue;
    const start = callback.getStart();
    edits.push([start, start, "async "]);
  }
  return edits;
}

function numberRootEdits(_source, _file, wanted) {
  const edits = [];
  for (const test of wanted) {
    const title = test.arguments[0].text;
    for (const node of findAll(test, ts.isCallExpression)) {
      const [target, text] = node.arguments;
      if (title === "rejects invalid pasted characters without changing the value contract") {
        const name = callName(node.expression);
        if (name === "input.select") edits.push(replace(node.parent, ""));
        if (name === "pasteText") {
          edits.push(
            replace(node, `await nativeChangeText(${target.getText()}, ${text.getText()})`),
          );
        }
      }
      if (
        !ts.isPropertyAccessExpression(node.expression) ||
        node.expression.name.text !== "toHaveAttribute"
      )
        continue;
      const receiver = node.expression.expression;
      if (title === "should mark the input as readOnly" && target?.text === "readonly") {
        edits.push(replace(node, `${receiver.getText()}.toHaveProp("editable", false)`));
      }
      if (
        !/^(disables the input|does not disable the input) when disabled=/.test(title) ||
        target?.text !== "disabled"
      )
        continue;
      const negated = ts.isPropertyAccessExpression(receiver) && receiver.name.text === "not";
      edits.push(
        replace(
          node,
          `${(negated ? receiver.expression : receiver).getText()}.${negated ? "toBeEnabled" : "toBeDisabled"}()`,
        ),
      );
    }
  }
  return edits;
}

function numberIOSKeyboardEdits(source, _file, wanted) {
  const edits = [];
  for (const statement of source.statements) {
    if (
      ts.isExpressionStatement(statement) &&
      ts.isCallExpression(statement.expression) &&
      callName(statement.expression.expression) === "vi.mock" &&
      statement.expression.arguments[0]?.text === "@base-ui/utils/platform"
    ) {
      // The native Jest preset already supplies iOS through React Native's Platform module.
      edits.push(replace(statement, ""));
    }
  }
  for (const test of wanted) {
    for (const call of findAll(test, ts.isCallExpression)) {
      if (
        !ts.isPropertyAccessExpression(call.expression) ||
        call.expression.name.text !== "toHaveAttribute" ||
        call.arguments[0]?.text !== "inputmode"
      )
        continue;
      edits.push(
        replace(
          call,
          `${call.expression.expression.getText()}.toHaveProp("inputMode", ${call.arguments[1].getText()})`,
        ),
      );
    }
  }
  return edits;
}

function formButtonEdits(source) {
  const edits = [];
  for (const node of findAll(source, ts.isJsxElement)) {
    const { openingElement, closingElement } = node;
    if (openingElement.tagName.getText() !== "button") continue;
    const attributes = openingElement.attributes.properties;
    const type = attributes.find(
      (attr) => ts.isJsxAttribute(attr) && attr.name.getText() === "type",
    );
    if (!["submit", "reset"].includes(type?.initializer?.getText().slice(1, -1))) {
      if (type || attributes.length > 0) continue;
      let parent = node.parent;
      while (
        parent &&
        !(ts.isJsxElement(parent) && parent.openingElement.tagName.getText() === "Form")
      ) {
        parent = parent.parent;
      }
      if (!parent) continue;
    }
    edits.push(
      replace(openingElement.tagName, type ? "NativeFormButton" : 'NativeFormButton type="submit"'),
      replace(closingElement.tagName, "NativeFormButton"),
    );
  }
  return edits.length
    ? [
        importFixture(
          source,
          'import { Button as NativeFormButton } from "@rnbase-ui/react/button";',
        ),
        ...edits,
      ]
    : [];
}

function fieldClockEdits(source) {
  const edits = [];
  for (const node of findAll(source, ts.isCallExpression)) {
    switch (callName(node.expression)) {
      case "clock.withFakeTimers":
        edits.push(
          replace(
            node.parent,
            "beforeEach(() => jest.useFakeTimers()); afterEach(() => jest.useRealTimers());",
          ),
        );
        break;
      case "clock.tick":
        edits.push(
          replace(
            node,
            `await act(async () => { jest.advanceTimersByTime(${node.arguments[0].getText()}); })`,
          ),
        );
        break;
      case "fireEvent.click":
        if (ts.isExpressionStatement(node.parent) && node.arguments.length === 1) {
          edits.push(replace(node, `await fireEvent.press(${node.arguments[0].getText()})`));
        }
        break;
    }
  }
  return edits;
}

function radioGroupRoleEdits(source) {
  const edits = [];
  for (const node of findAll(source, ts.isCallExpression)) {
    const name = callName(node.expression);
    const [role] = node.arguments;
    if (
      name?.startsWith("screen.") &&
      name.endsWith("ByRole") &&
      role &&
      ts.isStringLiteral(role) &&
      role.text === "radiogroup"
    ) {
      edits.push(
        replace(
          node,
          `queryNativeRole("${name.slice(7)}", "radiogroup"${node.arguments
            .slice(1)
            .map((arg) => `, ${arg.getText()}`)
            .join("")})`,
        ),
      );
    }
  }
  return edits;
}

function fieldRootEdits(source) {
  return [...fieldClockEdits(source), ...radioGroupRoleEdits(source)];
}

function fieldRootFormEdits(source, _file, wanted) {
  const edits = [...fieldRootEdits(source), ...formButtonEdits(source)];
  for (const test of wanted) {
    const title = test.arguments[0].text;
    if (title === "unmounted fields are excluded from the validate fn") {
      for (const node of findAll(test, ts.isJsxSelfClosingElement)) {
        if (node.tagName.getText() === "input") {
          edits.push(
            replace(node, "<Checkbox.Root checked={checked} onCheckedChange={setChecked} />"),
          );
        }
      }
    }
    for (const node of findAll(test, ts.isCallExpression)) {
      if (
        title === "treats $label result as valid" &&
        node.expression.getText() === "expect(control).toHaveProperty" &&
        node.arguments[0]?.text === "validationMessage"
      ) {
        edits.push(replace(node, 'expectNativeAttribute(control, "data-valid", false, "")'));
      }
      if (
        title === "should apply [data-field] style hooks to field components" &&
        callName(node.expression) === "act" &&
        node.arguments[0]?.getText().includes("control.value = 'value'")
      ) {
        edits.push(
          replace(
            node,
            'await nativeFocusEvent(control, "focus");\nawait nativeChangeText(control, "value");\nawait nativeFocusEvent(control, "blur")',
          ),
        );
      }
    }
  }
  return edits;
}

function fieldValidityEdits(source, _file, wanted) {
  const edits = [
    ...formButtonEdits(source),
    importFixture(source, 'import { waitFor } from "@testing-library/react-native";'),
  ];
  const settled =
    "await waitFor(() => expect(handleValidity.mock.lastCall?.[0].transitionStatus).toBeUndefined());\n";
  for (const test of wanted) {
    if (test.arguments[0].text.startsWith("should correctly pass errors")) {
      const end = test.arguments[1].body.getEnd() - 1;
      edits.push([end, end, settled]);
    }
    for (const node of findAll(test, ts.isCallExpression)) {
      if (
        !ts.isPropertyAccessExpression(node.expression) ||
        node.expression.name.text !== "toHaveProperty" ||
        node.arguments[0]?.text !== "transitionStatus"
      )
        continue;
      const end = node.parent.getEnd();
      edits.push([end, end, `\n${settled}`]);
    }
  }
  return edits;
}

function fieldControlEdits(_source, _file, wanted) {
  const edits = [];
  for (const test of wanted) {
    if (
      test.arguments[0].text === "avoids rerendering for uncontrolled input changes" ||
      test.arguments[0].text === "renders once per keystroke for controlled input changes"
    ) {
      for (const element of findAll(test, ts.isJsxSelfClosingElement)) {
        if (element.tagName.getText() === "input") {
          edits.push(replace(element.tagName, "TextInput"));
        }
      }
    }
    if (test.arguments[0].text !== "validates when Enter is pressed outside a form") continue;
    for (const call of findAll(test, ts.isCallExpression)) {
      if (callName(call.expression) !== "fireEvent.keyDown") continue;
      const control = call.arguments[0].getText();
      edits.push(
        replace(
          call,
          `await fireEvent(${control}, "submitEditing", { nativeEvent: { text: ${control}.props.value ?? ${control}.props.defaultValue } })`,
        ),
      );
    }
  }
  return edits;
}

function radioGroupEdits(source, file, wanted) {
  const edits = [...fieldRootEdits(source), ...controlFormEdits(source, file, wanted)];
  for (const test of wanted) {
    if (
      !test.arguments[0].text.includes("inputRef") ||
      test.arguments[0].text === "validates when inputRef is a function"
    )
      continue;
    const attributes = findAll(test, ts.isJsxAttribute);
    const radioValues = attributes.filter(
      (node) =>
        node.name.getText() === "value" &&
        node.parent.parent.tagName.getText() === "Radio.Root" &&
        ts.isStringLiteral(node.initializer),
    );
    const bindings = new Map();
    for (const node of radioValues) {
      const props = node.parent.properties;
      const testId = props.find(
        (prop) => ts.isJsxAttribute(prop) && prop.name.getText() === "data-testid",
      );
      if (testId?.initializer?.text) bindings.set(testId.initializer.text, node.initializer.text);
      const end = node.getEnd();
      edits.push([end, end, ` ref={radioHosts.ref(${node.initializer.getText()})}`]);
    }
    const start = test.arguments[1].body.getStart() + 1;
    edits.push([start, start, "const radioHosts = trackRadioHosts();\n"]);
    for (const node of findAll(test, ts.isPropertyAccessExpression)) {
      if (node.name.text === "nextElementSibling") {
        const target = node.expression;
        const locator = ts.isCallExpression(target)
          ? target
          : findAll(test, ts.isVariableDeclaration).find(
              ({ name }) => name.getText() === target.getText(),
            )?.initializer;
        const id = locator?.arguments?.[0]?.text;
        if (!bindings.has(id)) throw new Error(`Missing native radio host for ${node.getText()}`);
        edits.push(replace(node, `radioHosts.get(${JSON.stringify(bindings.get(id))})`));
      }
      if (node.name.text === "value" && node.expression.getText() === "inputRef.current") {
        edits.push(replace(node, "radioHosts.value(inputRef.current)"));
      }
    }
    for (const node of findAll(test, ts.isCallExpression)) {
      if (!ts.isPropertyAccessExpression(node.expression)) continue;
      const matcher = node.expression.name.text;
      const expectation = node.expression.expression;
      if (!ts.isCallExpression(expectation) || callName(expectation.expression) !== "expect")
        continue;
      const actual = expectation.arguments[0].getText();
      const expected = node.arguments[0]?.getText();
      if (matcher === "toHaveAttribute" && node.arguments[0]?.text === "value") {
        const value = node.arguments[1].getText();
        edits.push(replace(node, `expect(${actual} === radioHosts.get(${value})).toBe(true)`));
      } else if (
        matcher === "toBe" &&
        (actual.includes("Ref.current") || actual.includes("RefSpy.mock.lastCall")) &&
        /^(input[A-Z]?|null)$/.test(expected)
      ) {
        edits.push(replace(node, `expect(${actual} === ${expected}).toBe(true)`));
      } else if (matcher === "toHaveBeenLastCalledWith" && actual === "newRef") {
        edits.push(replace(node, `expect(newRef.mock.lastCall?.[0] === ${expected}).toBe(true)`));
      } else if (matcher === "toEqual" && actual.includes("Array.from(bindings")) {
        edits.push(
          replace(
            node,
            `expect(${actual}.map((host) => radioHosts.value(host))).toEqual(${expected}.map((host) => radioHosts.value(host)))`,
          ),
        );
      }
    }
  }
  return [
    importFixture(source, 'import { trackRadioHosts } from "../controls-fixture.jsx";'),
    ...edits,
  ];
}

function numberRootFormEdits(source, file, wanted) {
  return [
    ...numberRootEdits(source, file, wanted),
    ...controlFormEdits(source, file, wanted),
    ...numberSubmissionEdits(wanted),
  ];
}

function numberSubmissionEdits(wanted) {
  const edits = [];
  const numericSubmissions = new Set([
    "should include the input value in the form submission",
    "should not include formatting in the submitted value",
    "submits to an external form when `form` is provided",
    "only validates the form specified by `form`",
  ]);
  for (const test of wanted) {
    const title = test.arguments[0].text;
    if (!numericSubmissions.has(title)) continue;
    const callback = test.arguments[1];
    if (callback.parameters[0]?.getText() === "{ skip }") {
      edits.push(replace(callback.parameters[0], ""));
      for (const statement of callback.body.statements) {
        if (ts.isIfStatement(statement) && statement.expression.getText() === "isJSDOM") {
          edits.push(replace(statement, ""));
        }
      }
    }
    for (const node of findAll(test, ts.isVariableDeclaration)) {
      if (node.name.getText() === "fieldValue") {
        edits.push(replace(node.initializer, "undefined"));
      }
    }
    for (const node of findAll(
      test,
      (node) => ts.isJsxOpeningElement(node) || ts.isJsxClosingElement(node),
    )) {
      if (node.tagName.getText() === "form") edits.push(replace(node.tagName, "Form"));
    }
    for (const node of findAll(test, ts.isCallExpression)) {
      const name = callName(node.expression);
      const expression = node.expression.getText();
      if (title === "only validates the form specified by `form`") {
        if (
          name === "vi.fn" &&
          node.arguments[0]?.getText().includes("new FormData(event.currentTarget)")
        ) {
          edits.push(replace(node, "vi.fn()"));
        }
        if (expression === "expect(onExternalSubmit).toHaveReturnedWith") {
          edits.push(
            replace(
              node,
              "expect(onExternalSubmit).toHaveBeenCalledWith({ quantity: 12 }, expect.anything())",
            ),
          );
        }
      }
      if (name === "act" && node.arguments[0]?.body?.getText().endsWith(".click()")) {
        const target = node.arguments[0].body.expression.expression.getText();
        edits.push(replace(node, `nativePress(${target})`));
      }
      if (expression === "expect(fieldValue).toBe") {
        const [value] = node.arguments;
        edits.push(replace(value, value.text === "" ? "null" : value.text));
      }
    }
    if (title === "only validates the form specified by `form`") {
      for (const node of findAll(test, ts.isJsxAttribute)) {
        if (node.getText() === "onSubmit={onExternalSubmit}")
          edits.push(replace(node.name, "onFormSubmit"));
      }
    }
  }
  return edits;
}

function sliderFormEdits(source, file, wanted) {
  return [...sliderEdits(source, file, wanted), ...formButtonEdits(source)];
}

function formSubmitEdits(source, _file, wanted) {
  const edits = controlFormEdits(source, _file, wanted);
  for (const test of wanted) {
    if (test.arguments[0].text !== "runs when the form is submitted") continue;
    const start = test.arguments[1].body.getStart() + 1;
    edits.push([start, start, "const onSubmit = vi.fn();\n"]);
    for (const node of findAll(test, ts.isJsxOpeningElement)) {
      if (node.tagName.getText() !== "Form") continue;
      const start = node.tagName.getEnd();
      edits.push([start, start, " onSubmit={onSubmit}"]);
    }
    for (const node of findAll(test, ts.isCallExpression)) {
      if (callName(node.expression) !== "fireEvent.click") continue;
      edits.push(
        replace(
          node.parent,
          `
        let prevented = false;
        const submitEvent = {
          nativeEvent: {},
          preventDefault() { prevented = true; },
          isDefaultPrevented() { return prevented; },
        };
        await fireEvent(${node.arguments[0].getText()}, "press", submitEvent);`,
        ),
      );
    }
    for (const node of findAll(test, ts.isPropertyAccessExpression)) {
      if (
        node.name.text === "defaultPrevented" &&
        node.expression.getText().endsWith(".eventDetails.event")
      ) {
        const assertion = node.parent.parent.parent.parent;
        edits.push(
          replace(
            assertion,
            `expect(${node.expression.getText()}).toBe(onSubmit.mock.lastCall?.[0].nativeEvent);\nexpect(prevented).toBe(true);`,
          ),
        );
      }
    }
  }
  return edits;
}

function formDataCallbackEdits(scope) {
  const edits = [];
  for (const attribute of findAll(scope, ts.isJsxAttribute)) {
    if (attribute.name.getText() !== "onSubmit") continue;
    const callback = attribute.initializer?.expression;
    if (!callback || !ts.isArrowFunction(callback) || !ts.isBlock(callback.body)) continue;
    const data = callback.body.statements.find((statement) =>
      statement.getText().startsWith("const formData = new FormData(event.currentTarget)"),
    );
    if (!data) continue;
    edits.push(replace(attribute.name, "onFormSubmit"));
    edits.push(replace(callback.parameters[0], "values"));
    edits.push(replace(data, ""));
    for (const statement of callback.body.statements) {
      if (statement.getText().startsWith("event.preventDefault()")) {
        edits.push(replace(statement, ""));
      }
    }
    for (const getter of findAll(callback.body, ts.isCallExpression)) {
      if (!["formData.get", "formData.getAll"].includes(callName(getter.expression))) continue;
      const [key] = getter.arguments;
      const expression = getter.parent;
      const assertion = ts.isAsExpression(expression) ? expression : getter;
      edits.push(replace(assertion, `values[${key.getText()}]`));
    }
  }
  return edits;
}

function controlFormEdits(source, file, wanted) {
  const edits = formButtonEdits(source);
  let usesModal = false;
  let usesFieldset = false;
  let usesLayoutSubmit = false;
  if (file.endsWith("form/Form.test.tsx")) edits.push(...formDataCallbackEdits(source));
  for (const test of wanted) {
    const title = test.arguments[0].text;
    let typedText = "";
    if (!file.endsWith("form/Form.test.tsx")) edits.push(...formDataCallbackEdits(test));
    for (const node of findAll(test, ts.isJsxElement)) {
      const { openingElement, closingElement } = node;
      if (openingElement.tagName.getText() !== "fieldset") continue;
      usesFieldset = true;
      edits.push(
        replace(openingElement.tagName, "NativeFieldset.Root"),
        replace(closingElement.tagName, "NativeFieldset.Root"),
      );
    }
    for (const node of findAll(test, ts.isJsxSelfClosingElement)) {
      if (node.tagName.getText() === "form" && file.includes("checkbox-group")) {
        edits.push(replace(node.tagName, "Form"));
      }
    }
    for (const node of findAll(test, ts.isVariableStatement)) {
      if (node.getText().startsWith("const portalContainer = document.createElement(")) {
        edits.push(replace(node, ""));
      }
      if (
        title.startsWith("updates duplicate-value") &&
        node.getText().startsWith("const formRef =")
      ) {
        usesLayoutSubmit = true;
        edits.push(replace(node, ""));
      }
      if (
        title ===
          "blocks submit and focuses the first invalid field across custom and native validation" &&
        node.getText().startsWith("const select = vi.spyOn(HTMLInputElement.prototype")
      ) {
        edits.push(replace(node, ""));
      }
      if (
        file.endsWith("radio-group/RadioGroup.test.tsx") &&
        node.getText().startsWith("const form = screen.getByTestId('form') as HTMLFormElement")
      ) {
        edits.push(replace(node, ""));
      }
    }
    for (const node of findAll(test, ts.isCallExpression)) {
      const name = callName(node.expression);
      if (
        title ===
          "blocks submit and focuses the first invalid field across custom and native validation" &&
        (name === "select.mockRestore" ||
          node.expression.getText() === "expect(select).toHaveBeenCalledTimes")
      ) {
        edits.push(replace(node.parent, ""));
      }
      if (
        file.endsWith("radio-group/RadioGroup.test.tsx") &&
        ts.isExpressionStatement(node.parent) &&
        node.getText().startsWith("expect(new FormData(form)")
      ) {
        const expected = node.arguments[0]?.getText();
        const fieldsetTest = title.includes("ancestor fieldset");
        if (title.startsWith("includes a selected radio again") && expected === "null") {
          edits.push(
            replace(
              node.parent,
              'await nativePress(screen.getByText("Submit"));\nexpect(handleSubmit.mock.lastCall?.[0]).toEqual({ test: null });\nhandleSubmit.mockClear();',
            ),
          );
        } else if (fieldsetTest && expected === "[]") {
          edits.push(
            replace(
              node.parent,
              'await nativePress(screen.getByText("Submit"));\nexpect(handleSubmit.mock.lastCall?.[0]).toEqual({});\nhandleSubmit.mockClear();',
            ),
          );
        } else if (expected === "null" && !title.includes("portaled")) {
          edits.push(replace(node.parent, 'expect(screen.getByTestId("item-a")).toBeDisabled();'));
        } else {
          edits.push(replace(node.parent, ""));
        }
      }
      if (
        title.startsWith("excludes a radio disabled through an ancestor") &&
        node.expression.getText() === "expect(handleSubmit.mock.calls[0][0]).toEqual"
      ) {
        edits.push(replace(node.arguments[0], "{}"));
      }
      if (name === "ReactDOM.createPortal" && node.arguments[1]?.getText() === "portalContainer") {
        usesModal = true;
        const [children] = node.arguments;
        edits.push(
          [node.getStart(), children.getStart(), "<NativeModal visible>"],
          [children.getEnd(), node.getEnd(), "</NativeModal>"],
        );
      }
      if (name === "document.body.append" || name === "portalContainer.remove") {
        edits.push(replace(node.parent, ""));
      }
      if (
        title.startsWith("updates duplicate-value") &&
        node.expression.getText() === "formRef.current?.requestSubmit"
      ) {
        edits.push(replace(node, 'pressSubmitFromLayout(screen.getByTestId("layout-submit"))'));
      }
      if (title.startsWith("updates duplicate-value") && name === "useIsoLayoutEffect") {
        edits.push(replace(node.expression, "React.useLayoutEffect"));
      }
      if (
        title.startsWith("updates duplicate-value") &&
        name === "fireEvent.click" &&
        node.arguments[0]?.getText() === "screen.getByText('Trim')"
      ) {
        const before = node.parent.getStart();
        edits.push([
          before,
          before,
          'await nativePress(screen.getByTestId("layout-submit"));\nexpect(handleSubmit.mock.lastCall?.[0]).toEqual({ items: ["one", "two"] });\nhandleSubmit.mockClear();\n',
        ]);
        const after = node.parent.getEnd();
        edits.push([after, after, "\nexpect(handleSubmit).toHaveBeenCalledTimes(1);"]);
      }
      if (
        title ===
          "does not run field validation on change for onBlur mode when invalid prop is true" &&
        name === "user.tab"
      ) {
        edits.push(replace(node, 'nativeFocusEvent(input, "blur")'));
      }
      if (file.endsWith("form/Form.test.tsx") && name === "user.keyboard") {
        const [key] = node.arguments;
        typedText = key.text === "{Backspace}" ? typedText.slice(0, -1) : typedText + key.text;
        edits.push(replace(node, `nativeChangeText(input, ${JSON.stringify(typedText)})`));
      }
    }
    if (title.startsWith("updates duplicate-value")) {
      for (const tag of findAll(test, ts.isJsxOpeningElement)) {
        if (tag.tagName.getText() !== "Form") continue;
        const attribute = tag.attributes.properties.find(
          (attr) => attr.getText() === "ref={formRef}",
        );
        edits.push(replace(attribute, ""));
        edits.push([
          tag.getEnd(),
          tag.getEnd(),
          '\n<NativeFormButton type="submit" testID="layout-submit">Submit</NativeFormButton>\n',
        ]);
      }
    }
  }
  if (usesModal)
    edits.push(importFixture(source, 'import { Modal as NativeModal } from "react-native";'));
  if (usesFieldset)
    edits.push(
      importFixture(
        source,
        'import { Fieldset as NativeFieldset } from "@rnbase-ui/react/fieldset";',
      ),
    );
  if (usesLayoutSubmit)
    edits.push(
      importFixture(source, 'import { pressSubmitFromLayout } from "../controls-fixture.jsx";'),
    );
  edits.push(...formFocusEdits(source, file, wanted));
  return edits;
}

function choiceRootEdits(source, file, wanted) {
  const edits = controlFormEdits(source, file, wanted);
  for (const test of wanted) {
    const title = test.arguments[0].text;
    if (title === "preserves Field validation props through canceled changes, submit, and reset") {
      const start = test.arguments[1].body.getStart() + 1;
      const end = test.arguments[1].body.getEnd() - 1;
      edits.push(
        [start, start, "const changes = vi.fn(); const onReset = vi.fn();\n"],
        [
          end,
          end,
          '\nexpect(switchElement).toHaveProp("accessibilityHint", "Choose a setting");\n',
        ],
      );
      for (const attribute of findAll(test, ts.isJsxAttribute)) {
        if (attribute.name.getText() === "onSubmit") {
          edits.push([attribute.getEnd(), attribute.getEnd(), " onReset={onReset}"]);
        }
        if (attribute.name.getText() !== "onCheckedChange") continue;
        const callback = attribute.initializer.expression;
        edits.push(replace(callback.parameters[0], "value"));
        const end = callback.body.getEnd() - 1;
        edits.push([end, end, "\nchanges(value, details);\n"]);
      }
    }
    for (const node of findAll(test, ts.isCallExpression)) {
      const name = callName(node.expression);
      if (
        title === "preserves Field validation props through canceled changes, submit, and reset" &&
        name === "user.click"
      ) {
        const target = node.arguments[0].getText();
        if (target.includes("name: 'Reset'")) {
          const statement = node.parent.parent;
          edits.push(
            [
              statement.getStart(),
              statement.getStart(),
              "expect(onReset).not.toHaveBeenCalled();\n",
            ],
            [
              statement.getEnd(),
              statement.getEnd(),
              "\nexpect(onReset).toHaveBeenCalledTimes(1);\nexpect(submitSpy).toHaveBeenCalledTimes(1);\nexpect(changes).toHaveBeenCalledTimes(2);\n",
            ],
          );
        }
        if (target === "switchElement") {
          const end = node.parent.parent.getEnd();
          edits.push([
            end,
            end,
            '\nexpect(changes).toHaveBeenLastCalledWith(true, expect.objectContaining({ reason: "none", isCanceled: cancelChanges }));\n',
          ]);
        }
      }
      if (
        /focused checkbox (becomes disabled|unmounts)$/.test(title) &&
        name === "act" &&
        node.arguments[0]?.getText().includes(".focus()")
      ) {
        const focus = node.arguments[0].body.statements[0].expression;
        edits.push(
          replace(
            node,
            `await nativeFocusEvent(${focus.expression.expression.getText()}, "focus")`,
          ),
        );
      }
      if (title === "does not acquire the field focused state when focused programmatically") {
        if (name === "act" && node.arguments[0]?.getText().includes("radio.focus()")) {
          edits.push(replace(node, 'await nativeFocusEvent(radio, "focus")'));
        }
        if (node.expression.getText() === "expect(radio).toHaveFocus") {
          edits.push(replace(node, "expect(radio).toBeDisabled()"));
        }
      }
      if (
        title === "Field.Description" &&
        node.expression.getText() === "expect(internalInput).toHaveAttribute"
      ) {
        edits.push(replace(node.parent, ""));
      }
      if (
        title === "should not have the `disabled` attribute when `disabled` is not set" &&
        node.expression.getText().endsWith(".not.toHaveAttribute")
      ) {
        edits.push(replace(node, "expect(screen.getByRole('switch')).toBeEnabled()"));
      }
    }
    edits.push(...choiceSubmissionEdits(test));
  }
  return edits;
}

function choiceSubmissionEdits(test) {
  const calls = findAll(test, ts.isCallExpression);
  const data = calls.find((node) => callName(node.expression) === "createFormDataSpy");
  if (!data || !ts.isIdentifier(data.parent.name) || data.parent.name.text !== "submitSpy") {
    return [];
  }
  const field = data.arguments[0].getText();
  const edits = [replace(data, "vi.fn()")];
  for (const node of findAll(
    test,
    (node) => ts.isJsxOpeningElement(node) || ts.isJsxClosingElement(node),
  )) {
    if (node.tagName.getText() === "form") edits.push(replace(node.tagName, "Form"));
  }
  for (const node of findAll(test, ts.isJsxAttribute)) {
    if (node.getText() === "onSubmit={submitSpy}") edits.push(replace(node.name, "onFormSubmit"));
  }
  const title = test.arguments[0].text;
  for (const node of calls) {
    if (node.expression.getText() !== "expect(submitSpy.mock.results.at(-1)?.value).toBe") continue;
    const expected = node.arguments[0].getText();
    const isChecked = ["'on'", "'yes'", "'test-value'"].includes(expected);
    const value = title.includes("when disabled") ? "undefined" : String(isChecked);
    edits.push(replace(node, `expect(submitSpy.mock.lastCall?.[0][${field}]).toBe(${value})`));
  }
  return edits;
}

function checkboxParentEdits(_source, _file, wanted) {
  const edits = [];
  for (const test of wanted) {
    const title = test.arguments[0].text;
    for (const node of findAll(test, ts.isCallExpression)) {
      if (
        title === "should update the values array when a child checkbox is clicked" &&
        callName(node.expression) === "checkboxes.forEach"
      ) {
        edits.push(
          replace(
            node,
            "for (const checkbox of checkboxes) {\nif (checkbox !== checkboxA) await nativePress(checkbox);\n}",
          ),
        );
      }
      if (
        title === "does not select a child without an identifying value" &&
        node.expression.getText() === "expect(noValue.nextElementSibling).toHaveAttribute"
      ) {
        edits.push(replace(node, 'expect(nativeHostId(noValue)).toBe("standalone")'));
      }
    }
  }
  return edits;
}

function formFocusEdits(source, file, wanted) {
  const edits = [];
  const observed = new Set();
  const trackedTags = new Set([
    "Checkbox.Root",
    "Field.Control",
    "NumberFieldBase.Input",
    "Radio.Root",
  ]);
  for (const test of wanted) {
    if (
      test.arguments[0].text ===
      "does not acquire the field focused state when focused programmatically"
    )
      continue;
    const matchers = findAll(
      test,
      (node) =>
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === "toHaveFocus",
    );
    if (!matchers.length) continue;
    const title = test.arguments[0].text;
    for (const matcher of matchers) {
      const receiver = matcher.expression.expression;
      const negated = ts.isPropertyAccessExpression(receiver) && receiver.name.text === "not";
      const target = (negated ? receiver.expression : receiver).arguments[0];
      const id =
        target.getText() === "checkboxes[1]"
          ? '"checkbox-two"'
          : `${target.getText()}.props.testID`;
      edits.push(replace(matcher, `formFocus.expect(${id}, ${!negated})`));
    }
    for (const query of findAll(test, ts.isCallExpression)) {
      if (
        callName(query.expression) === "screen.getAllByTestId" &&
        query.arguments[0]?.text === "checkbox"
      ) {
        edits.push(
          replace(
            query,
            '[screen.getByTestId("checkbox-one"), screen.getByTestId("checkbox-two")]',
          ),
        );
      }
    }
    for (const tag of findAll(
      test,
      (node) => ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node),
    )) {
      observed.add(tag);
    }
    if (/^focuses the first invalid field only|^does not swap focus immediately/.test(title)) {
      const submits = findAll(test, ts.isCallExpression).filter(
        (node) =>
          callName(node.expression) === "user.click" && node.arguments[0]?.getText() === "submit",
      );
      for (const submit of submits) {
        const start = submit.parent.getStart();
        edits.push([start, start, "formFocus.calls.mockClear();\n"]);
      }
      for (const tag of findAll(source, ts.isJsxSelfClosingElement)) {
        if (/data-testid="(name|age)"/.test(tag.getText())) observed.add(tag);
      }
    }
  }
  if (!edits.length) return edits;
  for (const tag of observed) {
    const type = tag.tagName.getText();
    if (!trackedTags.has(type)) continue;
    const attributes = tag.attributes.properties;
    const testId = attributes.find(
      (attr) => ts.isJsxAttribute(attr) && attr.name.getText() === "data-testid",
    );
    const value = attributes.find(
      (attr) => ts.isJsxAttribute(attr) && attr.name.getText() === "value",
    )?.initializer?.text;
    let key = testId?.initializer?.text;
    let extra = "";
    if (key === "checkbox") {
      key = `checkbox-${value}`;
      edits.push(replace(testId.initializer, JSON.stringify(key)));
    }
    if (!key && testId?.initializer && ts.isJsxExpression(testId.initializer)) {
      const start = tag.tagName.getEnd();
      edits.push([
        start,
        start,
        ` ref={formFocus.ref(${testId.initializer.expression.getText()})}`,
      ]);
      continue;
    }
    if (!key && type === "Checkbox.Root" && value === "one" && file.includes("checkbox-group")) {
      key = "first-checkbox";
      extra = ' data-testid="first-checkbox"';
    }
    if (!key) continue;
    const start = tag.tagName.getEnd();
    edits.push([start, start, `${extra} ref={formFocus.ref(${JSON.stringify(key)})}`]);
  }
  return [
    importFixture(
      source,
      'import { trackFormFocus } from "../controls-fixture.jsx";\nlet formFocus;\nbeforeEach(() => { formFocus = trackFormFocus(); });',
    ),
    ...edits,
  ];
}

function sliderEdits(source, file, wanted) {
  const edits = [];
  const keyImport = source.statements.find(
    (node) =>
      ts.isImportDeclaration(node) &&
      node.moduleSpecifier.text === "../../internals/composite/composite",
  );
  if (keyImport) {
    edits.push(
      replace(
        keyImport,
        'const ARROW_RIGHT = "ArrowRight", ARROW_LEFT = "ArrowLeft", ARROW_UP = "ArrowUp", ARROW_DOWN = "ArrowDown", HOME = "Home", END = "End";',
      ),
    );
  }
  for (const node of findAll(source, ts.isCallExpression)) {
    const name = callName(node.expression) ?? "";
    const [first, second] = node.arguments;
    if (name.endsWith("ByRole") && first && ts.isStringLiteral(first) && first.text === "slider") {
      edits.push(replace(first, '"adjustable"'));
    }
    if (name === "fireEvent.keyDown" && ts.isExpressionStatement(node.parent) && second) {
      edits.push(
        replace(
          node,
          `await fireEvent(${first.getText()}, "keyDown", {
        nativeEvent: ${second.getText()},
        preventDefault() {},
        stopPropagation() {},
      })`,
        ),
      );
    }
  }
  return [
    ...edits,
    ...sliderGestureEdits(source, file, wanted),
    ...sliderAccessibilityEdits(source, file, wanted),
    ...sliderRangeStateEdits(wanted),
    ...renderedLabelEdits(source, file, wanted),
  ];
}

function sliderRangeStateEdits(wanted) {
  const edits = [];
  for (const test of wanted) {
    const title = test.arguments[0].text;
    for (const call of findAll(test, ts.isCallExpression)) {
      const name = callName(call.expression);
      const [attribute] = call.arguments;
      if (
        /^sets the (min|max) attribute on the input$/.test(title) &&
        name?.endsWith(".toHaveAttribute") &&
        /^(min|max)$/.test(attribute?.text)
      ) {
        edits.push(replace(attribute, `"aria-value${attribute.text}"`));
      }
      if (
        title === "clamps range values that fall outside the min and max bounds" &&
        name === "thumb.getAttribute" &&
        attribute?.text === "aria-valuenow"
      ) {
        edits.push(replace(call, 'String(nativeAttribute(thumb, "aria-valuenow"))'));
      }
      if (
        title === "should set default aria-valuetext on range slider thumbs" &&
        name?.endsWith(".querySelector") &&
        attribute?.text === "input"
      ) {
        edits.push(replace(call, call.expression.expression.getText()));
      }
    }
  }
  return edits;
}

const sliderAccessibilityChanges = new Set([
  "array value",
  "provides the change reason for input events",
  "should update aria-valuenow",
  "handles change events",
]);

function sliderAccessibilityEdits(source, _file, wanted) {
  const edits = [];
  for (const test of wanted) {
    const title = test.arguments[0].text;
    if (!sliderAccessibilityChanges.has(title)) continue;
    for (const node of findAll(test, ts.isCallExpression)) {
      if (callName(node.expression) !== "fireEvent.change") continue;
      const [thumb, event] = node.arguments;
      if (
        node.arguments.length !== 2 ||
        !ts.isExpressionStatement(node.parent) ||
        !ts.isObjectLiteralExpression(event)
      )
        continue;
      const action = `await incrementNativeSlider(${thumb.getText()})`;
      let provenance;
      if (title === "array value") provenance = "handleValueCommitted";
      if (title === "provides the change reason for input events") provenance = "handleValueChange";
      edits.push(
        replace(
          node,
          provenance
            ? `${action};\nexpect(${provenance}.mock.lastCall?.[1].event).toMatchObject({ actionName: "increment" })`
            : action,
        ),
      );
    }
  }
  return edits.length
    ? [
        importFixture(source, 'import { incrementNativeSlider } from "../controls-fixture.jsx";'),
        ...edits,
      ]
    : edits;
}

function renderedLabelEdits(_source, _file, wanted) {
  const edits = [];
  for (const test of wanted) {
    for (const element of findAll(test, ts.isJsxSelfClosingElement)) {
      if (element.tagName.getText() === "p") edits.push(replace(element.tagName, "Text"));
      if (element.tagName.getText() === "label") edits.push(replace(element.tagName, "Pressable"));
    }
    if (!test.arguments[0].text.endsWith("with the id of the render element")) continue;
    for (const node of findAll(test, ts.isCallExpression)) {
      const [id, value] = node.arguments;
      if (
        id?.text !== "id" ||
        !ts.isPropertyAccessExpression(node.expression) ||
        node.expression.name.text !== "toHaveAttribute"
      )
        continue;
      const label = node.expression.expression.arguments[0].getText();
      edits.push(replace(node, `expect(nativeHostId(${label}, true)).toBe(${value.getText()})`));
    }
  }
  return edits;
}

function sliderThumbEdits(source, file, wanted) {
  const edits = sliderEdits(source, file, wanted);
  for (const node of findAll(source, ts.isCallExpression)) {
    if (
      callName(node.expression) !== "mergeRefs" ||
      node.arguments.map((arg) => arg.getText()).join(",") !== "forwardedRef,internalRef"
    )
      continue;
    edits.push(
      replace(
        node,
        `(host) => {
      internalRef.current = host;
      if (typeof forwardedRef === "function") return forwardedRef(host);
      if (forwardedRef) forwardedRef.current = host;
    }`,
      ),
    );
  }
  for (const test of wanted) {
    if (test.arguments[0].text !== "relies on DOM order before any thumb is used") continue;
    for (const node of findAll(test, ts.isPropertyAccessExpression)) {
      if (
        node.name.text === "zIndex" &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === "style"
      ) {
        edits.push(replace(node, `nativeStyle(${node.expression.expression.getText()}, "zIndex")`));
      }
    }
  }
  return edits;
}

function sliderGestureEdits(source, file, wanted) {
  const eventNames = {
    "fireEvent.pointerDown": "responderGrant",
    "fireEvent.pointerMove": "responderMove",
    "fireEvent.pointerUp": "responderRelease",
  };
  const edits = [];
  for (const test of wanted) {
    const calls = findAll(test, ts.isCallExpression);
    if (!calls.some((node) => Object.hasOwn(eventNames, callName(node.expression)))) continue;
    const callback = test.arguments[1];
    const start = callback.body.getStart() + 1;
    edits.push([start, start, "const gesture = createNativeSliderGesture();\n"]);
    const measuredCases = {
      "does not resurrect a removed thumb value when the range shrinks mid-drag": 50,
      "does not commit a stale value when the range shrinks mid-drag and the pressed thumb stays valid":
        null,
      "clears cached interaction state when the controlled range grows mid-drag": 80,
      "array value": null,
    };
    const title = test.arguments[0].text;
    const measureThumbs = Object.hasOwn(measuredCases, title);
    if (measureThumbs) {
      for (const thumb of findAll(
        test,
        (node) => ts.isJsxSelfClosingElement(node) && node.tagName.getText() === "Slider.Thumb",
      )) {
        const position = thumb.tagName.getEnd();
        edits.push([position, position, " style={{ width: 10, height: 10 }}"]);
      }
      if (measuredCases[title] !== null) {
        for (const value of findAll(
          test,
          (node) =>
            ts.isArrayLiteralExpression(node) &&
            node.elements.map((element) => element.getText()).join(",") === "10,20,100",
        )) {
          edits.push(replace(value.elements[2], String(measuredCases[title])));
        }
      }
    }
    for (const node of calls) {
      const name = callName(node.expression);
      if (Object.hasOwn(eventNames, name)) {
        if (!ts.isExpressionStatement(node.parent) || node.arguments.length !== 2) {
          throw new Error(`Adapt the Slider event explicitly in ${file}: ${node.getText()}`);
        }
        const before =
          measureThumbs && eventNames[name] === "responderGrant"
            ? "await gesture.layoutHorizontalThumbs();\n"
            : "";
        edits.push(
          replace(
            node,
            `${before}await gesture.dispatch("${eventNames[name]}", ${node.arguments[1].getText()})`,
          ),
        );
      }
      if (!name?.endsWith(".mockImplementation") && !name?.endsWith(".mockReturnValue")) continue;
      const spy = node.expression.expression;
      if (
        !ts.isCallExpression(spy) ||
        callName(spy.expression) !== "vi.spyOn" ||
        spy.arguments[1]?.text !== "getBoundingClientRect"
      )
        continue;
      const [target] = spy.arguments;
      const [geometry] = node.arguments;
      let layout = geometry.getText();
      if (name.endsWith(".mockImplementation")) {
        layout = ts.isArrowFunction(geometry) ? geometry.body.getText() : `${layout}()`;
      }
      layout = layout.replace(/^new DOMRect\(/, "sliderLayout(");
      edits.push(replace(node, `await gesture.layout(${target.getText()}, ${layout})`));
    }
  }
  if (!edits.length) return edits;
  const rectangleHelper = source.statements.find(
    (node) => ts.isImportDeclaration(node) && node.moduleSpecifier.text === "../utils/test-utils",
  );
  if (!rectangleHelper) throw new Error(`Missing slider test geometry import in ${file}`);
  edits.push(
    replace(rectangleHelper, ""),
    importFixture(
      source,
      'import { createNativeSliderGesture, horizontalSliderLayout as getHorizontalSliderRect, sliderLayout } from "../controls-fixture.jsx";',
    ),
  );
  for (const test of wanted) {
    for (const node of findAll(test, ts.isNewExpression)) {
      if (callName(node.expression) !== "DOMRect" || !ts.isPropertyAssignment(node.parent))
        continue;
      edits.push(
        replace(node, `sliderLayout(${node.arguments.map((arg) => arg.getText()).join(", ")})`),
      );
    }
  }
  return edits;
}

module.exports = {
  privateControlTitles,
  checkboxParentEdits,
  choiceRootEdits,
  controlFormEdits,
  fieldControlEdits,
  fieldRootEdits,
  fieldRootFormEdits,
  fieldValidityEdits,
  formButtonEdits,
  formSubmitEdits,
  numberFieldInputEdits,
  numberFieldTextEdits,
  numberIOSKeyboardEdits,
  numberParseEdits,
  numberRootEdits,
  numberRootFormEdits,
  numberValidationEdits,
  otpFieldEdits,
  otpVectorEdits,
  radioGroupEdits,
  renderedLabelEdits,
  scrollCornerEdits,
  sliderEdits,
  sliderFormEdits,
  sliderGestureEdits,
  sliderThumbEdits,
  sliderVectorEdits,
};
