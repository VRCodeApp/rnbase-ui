import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { compileWebVariant } from "@-/dev.improve.rnbase-ui.build";
import { webDigest } from "@-/dev.improve.rnbase-ui.integration-testing";
import { linkPackedDependencies } from "#stage";

export async function compileVariant(directory, state) {
  assert.equal(state.profile, "compiler");
  const artifact = mkdtempSync(join(directory, "compiled-"));
  linkPackedDependencies(state.artifact, artifact);
  const require = createRequire(join(directory, "package.json"));
  const { transformSync } = await import(pathToFileURL(require.resolve("@babel/core")).href);
  const { default: reactCompiler } = await import(
    pathToFileURL(require.resolve("babel-plugin-react-compiler")).href
  );
  // Base UI's CI enables infer mode and targets its lowest React peer (17).
  const options = {
    target: "17",
    compilationMode: "infer",
    enableReanimatedCheck: false,
    panicThreshold: "none",
  };
  const transformed = compileWebVariant(state.artifact, artifact, (source, filename) => {
    const result = transformSync(source, {
      filename,
      configFile: false,
      babelrc: false,
      parserOpts: {
        plugins: filename.endsWith(".tsx")
          ? ["typescript", "jsx"]
          : filename.endsWith(".ts")
            ? ["typescript"]
            : ["jsx"],
      },
      plugins: [[reactCompiler, options]],
    });
    return result.code.includes('from "react-compiler-runtime"') ? result.code + "\n" : undefined;
  });
  assert.ok(transformed.length, "The React Compiler did not transform any generated source files.");
  const compiledWeb = join(artifact, "dist/web");
  for (const file of transformed) {
    assert.match(
      readFileSync(join(compiledWeb, file), "utf8"),
      /from ["']react-compiler-runtime["']/,
    );
  }
  const digest = webDigest(compiledWeb);
  assert.notEqual(digest, state.webDigest);
  const compiler = { artifact, webDigest: digest, options, transformed };
  writeFileSync(join(directory, "matrix.json"), JSON.stringify({ ...state, compiler }, null, 2));
  console.log(
    `React Compiler ${state.versions["babel-plugin-react-compiler"]} transformed ${transformed.length} generated source files.\nCompiled web artifact SHA-256: ${digest}`,
  );
}
