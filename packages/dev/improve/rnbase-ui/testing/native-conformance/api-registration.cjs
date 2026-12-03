const ts = require("typescript-js");
const { callName, conformanceOptions, fixtureName } = require("#upstream");

function namedRuntimeDependency(checker, node) {
  if (!ts.isIdentifier(node)) return undefined;
  const symbol = ts.isShorthandPropertyAssignment(node.parent)
    ? checker.getShorthandAssignmentValueSymbol(node.parent)
    : checker.getSymbolAtLocation(node);
  return symbol?.declarations?.[0];
}

function dependencyStatement(node) {
  for (let current = node; current.parent; current = current.parent) {
    if (ts.isStatement(current)) return current;
  }
  return undefined;
}

// Resolve bindings in the upstream lexical scopes before moving just the fixture into Jest.
// This retains helpers such as renderInPopup and their dependencies while leaving unrelated
// browser tests, mocks and setup in the upstream suite.
function fixtureChecker(source) {
  const compilerOptions = {
    noLib: true,
    noResolve: true,
    jsx: ts.JsxEmit.Preserve,
    target: ts.ScriptTarget.ES2022,
  };
  const host = ts.createCompilerHost(compilerOptions);
  host.getSourceFile = (file) => (file === source.fileName ? source : undefined);
  return ts
    .createProgram({ rootNames: [source.fileName], options: compilerOptions, host })
    .getTypeChecker();
}

function fixtureDependencies(source, checker, roots) {
  const imports = new Set();
  const declarations = new Map();
  const copied = new Set(roots);

  function visit(node) {
    if (ts.isTypeNode(node)) return;
    const dependency = namedRuntimeDependency(checker, node);
    const statement = dependency && dependencyStatement(dependency);
    if (
      statement &&
      statement.getSourceFile() === source &&
      !imports.has(statement) &&
      !declarations.has(statement) &&
      ![...copied].some((part) => part.pos <= statement.pos && part.end >= statement.end)
    ) {
      if (ts.isImportDeclaration(statement)) {
        imports.add(statement);
      } else if (
        [ts.isBindingElement, ts.isVariableDeclaration, ts.isFunctionDeclaration].some((guard) =>
          guard(dependency),
        ) &&
        (ts.isVariableStatement(statement) || ts.isFunctionDeclaration(statement))
      ) {
        const renderer =
          ts.isBindingElement(dependency) &&
          ts.isVariableDeclaration(dependency.parent.parent) &&
          dependency.parent.parent.initializer &&
          ts.isCallExpression(dependency.parent.parent.initializer) &&
          callName(dependency.parent.parent.initializer.expression) === "createRenderer";
        if (renderer) {
          const binding = (dependency.propertyName ?? dependency.name).getText(source);
          if (binding !== "render") {
            throw new Error(`Unsupported renderer binding in ${source.fileName}: ${binding}`);
          }
          declarations.set(statement, `const ${node.text} = renderFixture;`);
        } else {
          declarations.set(statement, statement.getText(source));
          copied.add(statement);
          visit(statement);
        }
      }
    }
    node.forEachChild(visit);
  }

  for (const root of roots) visit(root);
  return {
    imports,
    declarations: [...declarations].sort(([a], [b]) => a.pos - b.pos).map(([, code]) => code),
  };
}

const optionValidators = new Map([
  [
    "render",
    (option) =>
      ts.isMethodDeclaration(option) ||
      ts.isShorthandPropertyAssignment(option) ||
      ts.isPropertyAssignment(option),
  ],
  ["refInstanceof", ts.isPropertyAssignment],
  [
    "testRenderPropWith",
    (option) => ts.isPropertyAssignment(option) && ts.isStringLiteralLike(option.initializer),
  ],
  ...["button", "wrappingAllowed"].map((name) => [
    name,
    (option) =>
      ts.isPropertyAssignment(option) &&
      [ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword].includes(option.initializer.kind),
  ]),
]);

function apiOptions(node, title) {
  const options = conformanceOptions(node);
  if (!options.render || !options.refKind) {
    throw new Error(`Incomplete upstream conformance registration: ${title}`);
  }
  for (const option of options.render.parent.properties) {
    const name = option.name?.getText();
    if (!optionValidators.get(name)?.(option)) {
      throw new Error(`Unsupported conformance option in ${title}: ${option.getText()}`);
    }
  }
  return options;
}

function createApiFixtureCompiler(source) {
  const checker = fixtureChecker(source);
  return (node, title, observeClassName) =>
    compileApiRegistration(source, checker, node, title, observeClassName);
}

function compileApiRegistration(source, checker, node, title, observeClassName) {
  const fixture = fixtureName(node, source);
  const { render, ...nativeOptions } = apiOptions(node, title);
  const element = node.arguments[0];
  const { imports, declarations } = fixtureDependencies(source, checker, [element, render]);
  return {
    imports,
    code: `
      describe(${JSON.stringify(title)}, () => {
        ${declarations.join("\n")}
        describeConformance(${element.getText(source)}, () => ({
          ...${JSON.stringify({ ...nativeOptions, observeClassName })},
          ${render.getText(source)}
        }), ${JSON.stringify(fixture)});
      });
    `,
  };
}

module.exports = { createApiFixtureCompiler };
