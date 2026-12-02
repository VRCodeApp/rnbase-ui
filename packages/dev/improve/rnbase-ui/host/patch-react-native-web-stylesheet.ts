import ts from "typescript-js";

type Edit = { node: ts.Node; replacement: string };

const marker = "data-rnbase-ui-stylesheet";

export function patchReactNativeWebStylesheet(source: string): string {
  const file = ts.createSourceFile("createCSSStyleSheet.js", source, ts.ScriptTarget.Latest);
  const lookup: Edit[] = [];
  const setAttribute: Edit[] = [];

  function visit(node: ts.Node): void {
    if (ts.isCallExpression(node)) {
      const { expression, arguments: args } = node;
      if (ts.isPropertyAccessExpression(expression) && ts.isIdentifier(expression.expression)) {
        const receiver = expression.expression.text;
        const method = expression.name.text;
        if (
          receiver === "root" &&
          method === "getElementById" &&
          args.length === 1 &&
          ts.isIdentifier(args[0]) &&
          args[0].text === "id"
        ) {
          lookup.push({
            node,
            replacement: `${node.getText(file)} ?? Array.from(root.querySelectorAll('style[${marker}]')).find(style => style.getAttribute('${marker}') === id)`,
          });
        }
        if (
          receiver === "element" &&
          method === "setAttribute" &&
          args.length === 2 &&
          ts.isStringLiteral(args[0]) &&
          args[0].text === "id" &&
          ts.isIdentifier(args[1]) &&
          args[1].text === "id"
        ) {
          setAttribute.push({ node: args[0], replacement: JSON.stringify(marker) });
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(file);
  if (lookup.length !== 1 || setAttribute.length !== 1) {
    throw new Error("Unexpected React Native Web stylesheet implementation");
  }

  const edits = [...lookup, ...setAttribute].sort(
    (a, b) => b.node.getStart(file) - a.node.getStart(file),
  );
  return edits.reduce(
    (result, { node, replacement }) =>
      result.slice(0, node.getStart(file)) + replacement + result.slice(node.end),
    source,
  );
}
