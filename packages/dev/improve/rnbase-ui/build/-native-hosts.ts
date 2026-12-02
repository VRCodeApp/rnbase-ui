import { dirname, join, resolve } from "node:path";
import ts from "typescript-js";
import { relativeSpecifier } from "#files";

const adapterModule = "rn-host";
const resolverModule = "internals/resolveNativeHostType";
const resolverName = "resolveNativeHostType";
const intrinsicName = /^[a-z][\w$-]*$/;

export function lowerNativeHostFactories(
  checker: ts.TypeChecker,
  dist: string,
): ts.TransformerFactory<ts.SourceFile> {
  return (context) => (file) => {
    if (
      file.fileName === join(dist, "rn-host.native.tsx") ||
      file.fileName === join(dist, "rn-host.tsx")
    ) {
      return file;
    }

    const { factory } = context;
    let resolverAlias: string | undefined;
    const visit: ts.Visitor = (node) => {
      const updated = ts.visitEachChild(node, visit, context);
      if (!ts.isCallExpression(node) || !ts.isCallExpression(updated)) return updated;
      const type = reactFactoryType(node, checker);
      if (!type || ts.isSpreadElement(type)) return updated;
      const value = unwrap(type);
      if (ts.isStringLiteralLike(value) && !intrinsicName.test(value.text)) return updated;

      const imported = importedValue(
        ts.isCallExpression(value) ? value.expression : value,
        checker,
      );
      if (imported?.name === "Fragment" && isReactModule(imported.module)) return updated;
      if (ts.isCallExpression(value) && imported?.module.startsWith(".")) {
        const target = resolve(dirname(file.fileName), imported.module);
        if (
          (imported.name === "host" && target === join(dist, adapterModule)) ||
          (imported.name === resolverName && target === join(dist, resolverModule))
        ) {
          return updated;
        }
      }

      resolverAlias ??= unusedIdentifier(file, resolverName);
      const [arg, ...rest] = updated.arguments;
      return factory.updateCallExpression(updated, updated.expression, updated.typeArguments, [
        factory.createCallExpression(factory.createIdentifier(resolverAlias), undefined, [arg]),
        ...rest,
      ]);
    };

    const updated = ts.visitEachChild(file, visit, context);
    if (!resolverAlias) return updated;

    const resolverImport = factory.createImportDeclaration(
      undefined,
      factory.createImportClause(
        false,
        undefined,
        factory.createNamedImports([
          factory.createImportSpecifier(
            false,
            resolverAlias === resolverName ? undefined : factory.createIdentifier(resolverName),
            factory.createIdentifier(resolverAlias),
          ),
        ]),
      ),
      factory.createStringLiteral(relativeSpecifier(file.fileName, join(dist, resolverModule))),
    );
    // Imports belong after the directive prologue, including `use client`.
    const firstStatement = updated.statements.findIndex(
      (statement) =>
        !ts.isExpressionStatement(statement) || !ts.isStringLiteral(statement.expression),
    );
    return factory.updateSourceFile(updated, [
      ...updated.statements.slice(0, firstStatement),
      resolverImport,
      ...updated.statements.slice(firstStatement),
    ]);
  };
}

export function findNativeIntrinsicHosts(files: string[]) {
  const program = ts.createProgram(files, {
    allowJs: true,
    noLib: true,
    noResolve: true,
    types: [],
  });
  const checker = program.getTypeChecker();
  const findings: string[] = [];
  for (const file of program.getSourceFiles()) {
    visit(file);

    function visit(node: ts.Node) {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        if (ts.isIdentifier(node.tagName)) report(node.tagName, node.tagName.text);
      } else if (ts.isCallExpression(node)) {
        const type = reactFactoryType(node, checker);
        if (type) checkType(type);
      }
      ts.forEachChild(node, visit);
    }

    function checkType(type: ts.Expression) {
      const value = unwrap(type);
      if (ts.isStringLiteralLike(value)) {
        report(value, value.text);
      } else if (ts.isConditionalExpression(value)) {
        checkType(value.whenTrue);
        checkType(value.whenFalse);
      } else if (ts.isBinaryExpression(value)) {
        const operator = value.operatorToken.kind;
        if (
          operator === ts.SyntaxKind.BarBarToken ||
          operator === ts.SyntaxKind.QuestionQuestionToken
        ) {
          checkType(value.left);
          checkType(value.right);
        } else if (
          operator === ts.SyntaxKind.AmpersandAmpersandToken ||
          operator === ts.SyntaxKind.CommaToken
        ) {
          checkType(value.right);
        }
      }
    }

    function report(node: ts.Node, name: string) {
      if (intrinsicName.test(name)) {
        const { line, character } = file.getLineAndCharacterOfPosition(node.getStart(file));
        findings.push(`${file.fileName}:${line + 1}:${character + 1} ${name}`);
      }
    }
  }
  return findings;
}

function unwrap(expression: ts.Expression): ts.Expression {
  while (
    ts.isParenthesizedExpression(expression) ||
    ts.isAsExpression(expression) ||
    ts.isNonNullExpression(expression) ||
    ts.isSatisfiesExpression(expression)
  ) {
    expression = expression.expression;
  }
  return expression;
}

function reactFactoryType(call: ts.CallExpression, checker: ts.TypeChecker) {
  const value = importedValue(call.expression, checker);
  switch (value?.module) {
    case "react":
      return value.name === "createElement" ? call.arguments[0] : undefined;
    case "react/jsx-runtime":
      return value.name === "jsx" || value.name === "jsxs" ? call.arguments[0] : undefined;
    case "react/jsx-dev-runtime":
      return value.name === "jsxDEV" ? call.arguments[0] : undefined;
  }
}

function isReactModule(module: string) {
  return module === "react" || module === "react/jsx-runtime" || module === "react/jsx-dev-runtime";
}

function importedValue(expression: ts.Expression, checker: ts.TypeChecker) {
  let value = unwrap(expression);
  if (ts.isBinaryExpression(value) && value.operatorToken.kind === ts.SyntaxKind.CommaToken) {
    value = unwrap(value.right);
  }
  let member: string | undefined;
  if (ts.isPropertyAccessExpression(value)) {
    member = value.name.text;
    value = unwrap(value.expression);
  } else if (
    ts.isElementAccessExpression(value) &&
    ts.isStringLiteralLike(value.argumentExpression)
  ) {
    member = value.argumentExpression.text;
    value = unwrap(value.expression);
  }
  if (!ts.isIdentifier(value)) return;

  const declaration = checker.getSymbolAtLocation(value)?.declarations?.[0];
  if (!declaration) return;
  const name = ts.isImportSpecifier(declaration)
    ? member === undefined && (declaration.propertyName ?? declaration.name).text
    : ts.isImportClause(declaration) || ts.isNamespaceImport(declaration)
      ? member
      : undefined;
  if (!name) return;
  const specifier = ts.findAncestor(declaration.parent, ts.isImportDeclaration)?.moduleSpecifier;
  if (specifier && ts.isStringLiteral(specifier)) return { module: specifier.text, name };
}

function unusedIdentifier(file: ts.SourceFile, base: string) {
  const names = new Set<string>();
  collect(file);
  let alias = base;
  for (let suffix = 2; names.has(alias); suffix += 1) alias = `${base}_${suffix}`;
  return alias;

  function collect(node: ts.Node) {
    if (ts.isIdentifier(node)) names.add(node.text);
    ts.forEachChild(node, collect);
  }
}
