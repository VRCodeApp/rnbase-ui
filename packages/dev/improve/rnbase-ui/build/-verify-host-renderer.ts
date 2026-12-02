import ts from "typescript-js";

function named(node: ts.Node | undefined, name: string) {
  return node !== undefined && ts.isIdentifier(node) && node.text === name;
}

export function verifyHostRenderer(source: string) {
  const module = ts.createSourceFile("useRenderElement.tsx", source, ts.ScriptTarget.ESNext);
  const mergedRefsImport = module.statements.some(
    (node) =>
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier) &&
      node.moduleSpecifier.text === "../@base-ui-utils/useMergedRefs" &&
      !!node.importClause?.namedBindings &&
      ts.isNamedImports(node.importClause.namedBindings) &&
      node.importClause.namedBindings.elements.some(
        (binding) => binding.name.text === "useMergedRefs",
      ),
  );
  const renderTag = module.statements.find(
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === "renderTag",
  );
  let rendersHostButton = false;
  let rendersHostTag = false;
  if (renderTag && ts.isFunctionDeclaration(renderTag) && renderTag.body) {
    visit(renderTag.body);
  }

  function visit(node: ts.Node) {
    if (ts.isFunctionLike(node)) return;
    if (ts.isReturnStatement(node) && node.expression) {
      let expression = node.expression;
      while (ts.isParenthesizedExpression(expression)) expression = expression.expression;
      if (ts.isJsxSelfClosingElement(expression) || ts.isJsxElement(expression)) {
        const opening = ts.isJsxElement(expression) ? expression.openingElement : expression;
        rendersHostButton ||=
          named(opening.tagName, "RNHost_button") &&
          opening.attributes.properties.some((attribute) => {
            if (!ts.isJsxAttribute(attribute) || !named(attribute.name, "type")) return false;
            const initializer = attribute.initializer;
            const value =
              initializer && ts.isJsxExpression(initializer) ? initializer.expression : initializer;
            return value !== undefined && ts.isStringLiteral(value) && value.text === "button";
          });
      }
      if (ts.isCallExpression(expression) && ts.isPropertyAccessExpression(expression.expression)) {
        const callee = expression.expression;
        const [tag, props] = expression.arguments;
        rendersHostTag ||=
          named(callee.expression, "React") &&
          named(callee.name, "createElement") &&
          !!tag &&
          ts.isCallExpression(tag) &&
          named(tag.expression, "host") &&
          named(tag.arguments[0], "Tag") &&
          named(props, "props");
      }
    }
    ts.forEachChild(node, visit);
  }

  if (!mergedRefsImport || !rendersHostButton || !rendersHostTag) {
    const missing = [
      !mergedRefsImport && "local useMergedRefs import",
      !rendersHostButton && "native host button return",
      !rendersHostTag && "dynamic host tag return",
    ].filter(Boolean);
    throw new Error(
      `The JSSG pass did not generate the expected renderer code (${missing.join(", ")})`,
    );
  }
}
