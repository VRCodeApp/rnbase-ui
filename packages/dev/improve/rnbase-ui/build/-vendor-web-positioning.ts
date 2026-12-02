import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import ts from "typescript-js";

type FloatingPackage = { name: string; version: string; license: string };

export const webPositioning = "@floating-ui/react-dom";

export function vendorWebPositioning(dist: string, manifest: string) {
  const resolve = createRequire(manifest).resolve;
  const reactDom = resolve(`${webPositioning}/package.json`);
  const dom = createRequire(reactDom).resolve("@floating-ui/dom/package.json");
  const releases = [
    { manifest: reactDom, name: "react-dom", version: "2.1.9" },
    { manifest: dom, name: "dom", version: "1.8.0" },
  ];
  const notices = releases.map((release) => {
    const { name, version, license }: FloatingPackage = JSON.parse(
      readFileSync(release.manifest, "utf8"),
    );
    if (name !== `@floating-ui/${release.name}` || version !== release.version) {
      throw new Error(
        `Expected @floating-ui/${release.name}@${release.version}, got ${name}@${version}`,
      );
    }
    const directory = dirname(release.manifest);
    const library = join(directory, "dist", `floating-ui.${release.name}`);
    for (const [tree, sourceExtension, outputExtension, domExtension] of [
      ["web", ".mjs", ".js", ".js"],
      ["web-cjs", ".umd.js", ".cjs", ".cjs"],
      ["types/web", ".d.ts", ".d.ts", ".js"],
    ]) {
      const target = join(dist, tree, "@floating-ui", release.name + outputExtension);
      mkdirSync(dirname(target), { recursive: true });
      const source = library + sourceExtension;
      if (release.name === "dom") {
        cpSync(source, target);
      } else {
        writeFileSync(
          target,
          localizeDomImports(source, readFileSync(source, "utf8"), domExtension),
        );
      }
    }
    return `${name}@${version} (${license})\n\n${readFileSync(join(directory, "LICENSE"), "utf8").trim()}`;
  });
  for (const tree of ["web", "web-cjs"]) {
    writeFileSync(
      join(dist, tree, "@floating-ui/THIRD-PARTY-NOTICES.txt"),
      [
        "Modification: resolve @floating-ui/dom from the adjacent vendored module.",
        ...notices,
      ].join("\n\n") + "\n",
    );
  }
}

export function localizeDomImports(filename: string, code: string, extension: string) {
  const source = ts.createSourceFile(filename, code, ts.ScriptTarget.Latest, true);
  const edits: { start: number; end: number }[] = [];
  visit(source);
  if (!edits.length) {
    throw new Error(`Could not locate the Floating UI DOM import in ${filename}`);
  }
  let localized = code;
  for (const { start, end } of edits.sort((a, b) => b.start - a.start)) {
    localized = localized.slice(0, start) + `./dom${extension}` + localized.slice(end);
  }
  return localized;

  function record(node: ts.Node | undefined) {
    if (node && ts.isStringLiteral(node) && node.text === "@floating-ui/dom") {
      // Replace only the contents of the literal, preserving quotes and line endings.
      edits.push({ start: node.getStart(source) + 1, end: node.end - 1 });
    }
  }

  function visit(node: ts.Node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      record(node.moduleSpecifier);
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      record(node.argument.literal);
    } else if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const [argument] = node.arguments;
      if (node.expression.text === "require" && node.arguments.length === 1) {
        record(argument);
      } else if (
        node.expression.text === "define" &&
        argument &&
        ts.isArrayLiteralExpression(argument)
      ) {
        for (const dependency of argument.elements) record(dependency);
      }
    }
    ts.forEachChild(node, visit);
  }
}
