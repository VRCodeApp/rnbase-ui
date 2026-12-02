import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import ts from "typescript-js";
import { relativeSpecifier } from "#files";

export function wrapNodeWeb(dist: string, entries: string[]) {
  const web = join(dist, "web");
  const commonjs = join(dist, "web-cjs");
  const commonjsTypes = join(dist, "types/web-cjs");
  cpSync(join(dist, "types/web"), commonjsTypes, { recursive: true });
  writeFileSync(join(commonjsTypes, "package.json"), '{"type":"commonjs"}\n');

  // Read the emitted ESM graph to get the exact value exports, including
  // transitive star exports and namespaces, without loading optional peers.
  const program = ts.createProgram(
    entries.map((entry) => join(web, entry)),
    {
      allowJs: true,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      noLib: true,
      types: [],
    },
  );
  const checker = program.getTypeChecker();
  for (const entry of entries) {
    const source = program.getSourceFile(join(web, entry));
    const symbol = source && checker.getSymbolAtLocation(source);
    if (!symbol) throw new Error(`Expected an emitted web module for ${entry}`);

    const facade = join(dist, "web-node", entry);
    const types = join(dist, "types/web-node", entry.replace(/\.js$/, ".d.ts"));
    const runtimeSpecifier = relativeSpecifier(
      facade,
      join(commonjs, entry.replace(/\.js$/, ".cjs")),
    );
    const typesSpecifier = relativeSpecifier(types, join(commonjsTypes, entry));
    const exports = checker.getExportsOfModule(symbol).map((binding) => binding.getName());
    const statements: string[] = [];
    for (const statement of source.statements) {
      if (!ts.isExpressionStatement(statement) || !ts.isStringLiteral(statement.expression)) break;
      statements.push(`${JSON.stringify(statement.expression.text)};`);
    }
    if (exports.length) {
      statements.push(`import * as commonjs from ${JSON.stringify(runtimeSpecifier)};`);
    } else {
      statements.push(`import ${JSON.stringify(runtimeSpecifier)};`, "export {};");
    }
    for (const [index, name] of exports.entries()) {
      const exportName = /^[\w$]+$/.test(name) ? name : JSON.stringify(name);
      const key = JSON.stringify(name);
      // Node may omit a re-export from its inferred CommonJS namespace.
      // Vitest can expose a CommonJS re-export getter only on that namespace.
      const value =
        name === "default"
          ? "commonjs.default?.default"
          : `Object.hasOwn(commonjs, ${key}) ? commonjs[${key}] : commonjs.default?.[${key}]`;
      statements.push(
        `const value${index} = ${value};`,
        `export { value${index} as ${exportName} };`,
      );
    }
    mkdirSync(dirname(facade), { recursive: true });
    mkdirSync(dirname(types), { recursive: true });
    writeFileSync(facade, statements.join("\n") + "\n");
    writeFileSync(
      types,
      `export * from ${JSON.stringify(typesSpecifier)};\n` +
        (exports.includes("default")
          ? `export { default } from ${JSON.stringify(typesSpecifier)};\n`
          : ""),
    );
  }
}

export function wrapBundledWebHost(dist: string) {
  const subpath = "@react-native-web/createElement";
  const commonjsHost = join(dist, "web-cjs", `${subpath}.cjs`);
  mkdirSync(dirname(commonjsHost), { recursive: true });
  const host = ts.transpileModule(readFileSync(join(dist, "web", `${subpath}.js`), "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  writeFileSync(commonjsHost, host.outputText);
  cpSync(
    join(dist, "web/@react-native-web/THIRD-PARTY-NOTICES.txt"),
    join(dist, "web-cjs/@react-native-web/THIRD-PARTY-NOTICES.txt"),
  );
}
