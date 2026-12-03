#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { command, packArtifacts, prepareConsumer } from "#packed-consumer";
import {
  projectReactSpecs,
  withoutExpectedErrors,
  type ProjectedReactSpecs,
} from "#native-react-type-specs";

const workspace = fileURLToPath(new URL("../../../../../../", import.meta.url));
// Use the same compiler and pinned inference semantics as the web fixtures.
const require = createRequire(import.meta.url);
const compilerManifest = require.resolve("typescript/package.json");
const { version, bin } = JSON.parse(readFileSync(compilerManifest, "utf8")) as {
  version: string;
  bin: { tsc: string };
};
assert.match(version, /^7\./, "The pinned web fixtures use TypeScript 7.");
const compiler = join(dirname(compilerManifest), bin.tsc);
const scratch = realpathSync(mkdtempSync(join(tmpdir(), "rnbase-ui-native-react-types-")));

try {
  const upstreamPath = "repos/com/github/mui/base-ui";
  const gitlink = command("git", ["ls-files", "--stage", "--", upstreamPath], workspace);
  const revision = /^160000 ([a-f0-9]+) 0\t/.exec(gitlink)?.[1];
  assert.ok(revision, "The Base UI gitlink must be in the workspace index.");
  const upstream = join(workspace, upstreamPath);
  assert.equal(command("git", ["rev-parse", "HEAD"], upstream).trim(), revision);

  const consumer = prepareConsumer(scratch, packArtifacts(scratch), "native");
  const specs = projectReactSpecs(upstream, revision, consumer);
  console.log(
    `Base UI ${revision}, TypeScript ${version}, ${specs.adapted} fixtures with native edits beyond import projection.`,
  );
  const verifyNodeNext = verify(specs, consumer, "nodenext", "nodenext");
  const verifyBundler = verify(specs, consumer, "preserve", "bundler");
  withoutExpectedErrors(specs);
  verifyNodeNext();
  verifyBundler();
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

function verify(
  specs: ProjectedReactSpecs,
  consumer: string,
  module: string,
  moduleResolution: string,
) {
  const options = {
    module,
    moduleResolution,
    target: "ES2023",
    lib: ["ES2023"],
    types: ["react"],
    jsx: "react-jsx",
    customConditions: ["react-native"],
    strict: true,
    noEmit: true,
    skipLibCheck: false,
  };
  const config = join(consumer, "tsconfig.react-specs.json");
  function compile(files: string[], flags: string[] = [], compilerOptions = options) {
    writeFileSync(config, JSON.stringify({ files, compilerOptions }));
    const { error, stdout, stderr, signal, status } = spawnSync(
      process.execPath,
      [compiler, "-p", config, "--pretty", "false", ...flags],
      { cwd: consumer, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
    );
    if (error) throw error;
    if (signal || stderr || (status !== 0 && status !== 1)) {
      throw new Error(`Compiler exited with ${signal ?? status}\n${stdout}${stderr}`);
    }
    const lines = stdout.trimEnd().split("\n");
    const diagnostics = (stdout.match(/^.*error TS\d+:.*(?:\n +[^\n]*)*/gm) ?? []).sort();
    assert.equal(status, diagnostics.length > 0 ? 1 : 0, stdout);
    return {
      status,
      diagnostics,
      declarations: lines.filter((line) => line.startsWith("/") && /\.d\.[cm]?ts$/.test(line)),
      resolutions: lines.flatMap((line) => {
        const match =
          /^======== Module name '(@rnbase-ui\/(react|utils)(?:\/[^']*)?)' was successfully resolved to '([^']+)'/.exec(
            line,
          );
        return match ? [{ specifier: match[1], pkg: match[2], path: realpathSync(match[3]) }] : [];
      }),
    };
  }

  const baseline = join(consumer, "native-react-baseline.ts");
  writeFileSync(baseline, 'export type { ViewProps, TextInputProps } from "react-native";\n');
  const baselineDiagnostics = compile([baseline]).diagnostics;
  for (const diagnostic of baselineDiagnostics) {
    assert.match(diagnostic, /\/react-native\/types_generated\//);
  }
  const program = compile([baseline, ...specs.files], ["--listFiles", "--traceResolution"]);
  const exclusions = new Set(baselineDiagnostics);
  assert.deepEqual(
    program.diagnostics.filter((diagnostic) => exclusions.has(diagnostic)),
    baselineDiagnostics,
  );
  const errors = program.diagnostics.filter((diagnostic) => !exclusions.has(diagnostic));
  if (errors.length > 0) throw new Error(errors.join("\n"));

  const installed = Object.fromEntries(
    ["react", "utils"].map((name) => {
      const root = realpathSync(join(consumer, "node_modules/@rnbase-ui", name));
      const { exports } = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
        exports: Record<string, { "react-native"?: { types: string } }>;
      };
      return [name, { root, exports }];
    }),
  );
  const verified = new Set<string>();
  for (const { specifier, pkg, path } of program.resolutions) {
    const { root, exports } = installed[pkg];
    const entry = "." + specifier.slice(`@rnbase-ui/${pkg}`.length);
    const types = exports[entry]?.["react-native"]?.types;
    assert.ok(types, `Missing a native export for ${specifier}`);
    assert.match(relative(root, path), /^dist\/types\/native\//);
    assert.equal(path, join(root, types), specifier);
    verified.add(specifier);
  }
  for (const specifier of specs.imports) assert.ok(verified.has(specifier), specifier);
  assert.ok(program.declarations.some((file) => file.endsWith("/lib.es2023.d.ts")));
  for (const fileName of program.declarations) {
    assert.doesNotMatch(
      fileName,
      /\/lib\.dom(?:\.|$)|\/node_modules\/(?:@floating-ui\/(?:dom|react-dom)\/|@types\/react-dom\/)|\/floating-ui\.utils\.dom\.d\./,
    );
    for (const { root } of Object.values(installed)) {
      if (fileName.startsWith(root + "/")) {
        assert.match(relative(root, fileName), /^dist\/types\/native\//);
      }
    }
  }

  console.log(
    `Native React types (${moduleResolution}): ${specs.colocated} colocated, ${specs.public} public, ${specs.imports.size} native fixture imports, ${baselineDiagnostics.length} React Native baseline diagnostics.`,
  );

  const control = join(consumer, "native-react-control.tsx");
  const expectModule = "./" + relative(consumer, specs.expectType).replace(/\.ts$/, ".js");
  writeFileSync(
    control,
    [
      'import { createRef } from "react";',
      'import { Button } from "@rnbase-ui/react/button";',
      `import { expectType } from ${JSON.stringify(expectModule)};`,
      "document.createElement('button');",
      "export const invalidRef = <Button ref={createRef<number>()} />;",
      "expectType<string, number>(42);",
    ].join("\n") + "\n",
  );

  const wrongCondition = compile([control], ["--traceResolution"], {
    ...options,
    customConditions: ["browser"],
  });
  const webButton = wrongCondition.resolutions.find(
    ({ specifier }) => specifier === "@rnbase-ui/react/button",
  );
  assert.ok(webButton, "The browser control must resolve Button.");
  assert.match(relative(installed.react.root, webButton.path), /^dist\/types\/web\//);

  return () => {
    const result = compile([baseline, control, ...specs.files]);
    assert.equal(result.status, 1, "Compiler controls must fail.");
    const expected = new Set(
      [...specs.negatives].flatMap(([file, lines]) =>
        lines.map((line) => `${relative(consumer, file)}:${line}`),
      ),
    );
    const reached = new Set<string>();
    const nativeControlCodes = new Map([
      [4, 2584],
      [5, 2322],
      [6, 2345],
    ]);
    for (const diagnostic of result.diagnostics) {
      if (exclusions.has(diagnostic)) continue;
      const match = /^(.*)\((\d+),\d+\): error TS(\d+):/.exec(diagnostic);
      assert.ok(match, diagnostic);
      const [, file, line, code] = match;
      if (file === relative(consumer, control)) {
        assert.equal(Number(code), nativeControlCodes.get(Number(line)), diagnostic);
        nativeControlCodes.delete(Number(line));
      } else {
        const location = `${file}:${line}`;
        assert.ok(expected.has(location), diagnostic);
        reached.add(location);
      }
    }
    assert.deepEqual(reached, expected);
    assert.equal(nativeControlCodes.size, 0);
    console.log(
      `Native React controls (${moduleResolution}): ${reached.size} pinned negative assertions, DOM global, wrong ref, equality helper, and browser condition.`,
    );
  };
}
