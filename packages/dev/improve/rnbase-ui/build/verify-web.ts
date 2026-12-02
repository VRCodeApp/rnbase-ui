import { readFileSync, statSync } from "node:fs";
import { isAbsolute, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript-js";
import { sourceFiles } from "#files";

export function verifyWebImports(web: string) {
  for (const file of sourceFiles(web)) {
    const module = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.ESNext);
    const url = pathToFileURL(file);
    const importer = relative(web, file);
    visit(module);

    function visit(node: ts.Node) {
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
        check(node.moduleSpecifier);
      }
      if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        check(node.arguments[0]);
      }
      ts.forEachChild(node, visit);
    }

    function check(node: ts.Expression | undefined) {
      if (!node || !ts.isStringLiteralLike(node)) return;
      const specifier = node.text;
      if (/\.native(?:[./]|$)/.test(specifier.split(/[?#]/, 1)[0])) {
        throw new Error(`Generated web module ${importer} imports native code: ${specifier}`);
      }
      if (!/^\.\.?\//.test(specifier)) return;

      const target = fileURLToPath(new URL(specifier, url));
      const path = relative(web, target);
      if (path === ".." || path.startsWith(`..${sep}`) || isAbsolute(path)) {
        throw new Error(
          `Generated web module ${importer} imports outside the web tree: ${specifier}`,
        );
      }
      if (!statSync(target, { throwIfNoEntry: false })?.isFile()) {
        throw new Error(`Generated web module ${importer} has an unresolved import: ${specifier}`);
      }
    }
  }
}
