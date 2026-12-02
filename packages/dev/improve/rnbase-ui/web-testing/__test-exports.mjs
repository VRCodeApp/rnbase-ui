#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { globSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  findSource,
  generated,
  readManifest,
  requireWebFile,
  upstreamReact,
  webDist,
} from "#paths";

const reexport = /export\s+\*\s+from\s+['"]([^'"]+)['"]/;

const directory = mkdtempSync(join(tmpdir(), "rnbase-ui-web-pack-"));
try {
  const suppliedTarball = process.env.RNBASE_UI_TEST_TARBALL;
  if (!suppliedTarball) {
    requireWebFile(join(webDist, "index.js"), "the package root");
    // Pack the existing build so other lanes can keep using it through Vite.
    execFileSync(
      "npm",
      ["pack", "--ignore-scripts", "--loglevel=error", "--pack-destination", directory],
      {
        cwd: generated,
        stdio: "inherit",
      },
    );
  }
  const archives = suppliedTarball
    ? [resolve(suppliedTarball)]
    : globSync("*.tgz", { cwd: directory }).map((file) => join(directory, file));
  if (archives.length !== 1)
    throw new Error(`Expected one package archive, received ${archives.length}`);
  const unpacked = join(directory, "unpacked");
  mkdirSync(unpacked);
  execFileSync("tar", ["-xzf", archives[0], "-C", unpacked]);
  const packageRoot = join(unpacked, "package");
  const cases = packedCases(packageRoot);

  for (const { target, conditions } of [
    { target: "node", conditions: [] },
    { target: "commonjs", conditions: [] },
    { target: "commonjs", conditions: ["module"] },
    { target: "web", conditions: ["browser"] },
    { target: "web", conditions: ["module"] },
    { target: "native", conditions: ["react-native"] },
    { target: "native", conditions: ["react-native", "browser", "module"] },
    { target: "webTypes", conditions: ["browser", "types"] },
    { target: "webTypes", conditions: ["module", "types"] },
    { target: "nodeTypes", conditions: ["types"] },
    { target: "commonjsTypes", conditions: ["types"] },
    { target: "nativeTypes", conditions: ["react-native", "types"] },
  ]) {
    const entries = cases.map((entry) => [
      entry.specifier,
      entry[target],
      entry[`${target}Implementation`],
    ]);
    const probe = `
      import { existsSync, readFileSync } from "node:fs";
      import { createRequire } from "node:module";
      import { fileURLToPath } from "node:url";
      import { dirname, resolve } from "node:path";
      import assert from "node:assert/strict";
      const require = createRequire(import.meta.url);
      for (const [specifier, path, implementation] of ${JSON.stringify(entries)}) {
        const file = ${target.startsWith("commonjs") ? "require.resolve(specifier)" : "fileURLToPath(import.meta.resolve(specifier))"};
        assert.equal(file, resolve(path), specifier);
        assert.ok(existsSync(file), \`Missing packed file: \${file}\`);
        if (implementation) {
          const forward = readFileSync(file, "utf8").match(new RegExp(${JSON.stringify(reexport.source)}));
          assert.ok(forward, \`Missing native re-export: \${specifier}\`);
          const modulePath = resolve(dirname(file), forward[1]);
          const extension = file.endsWith(".d.ts") ? ".d.ts" : ".js";
          // The native entry is an extensionless Metro re-export when its target
          // permits platform suffixes. An explicit JS extension selects that file.
          const selected = modulePath.endsWith(".js")
            ? modulePath.slice(0, -3) + extension
            : [modulePath + ".native" + extension, modulePath + extension].find(existsSync);
          assert.equal(selected, resolve(implementation), specifier);
          assert.ok(existsSync(selected), \`Missing native implementation: \${selected}\`);
        }
      }
    `;
    execFileSync(
      process.execPath,
      [
        ...conditions.map((condition) => `--conditions=${condition}`),
        "--input-type=module",
        "-e",
        probe,
      ],
      { cwd: packageRoot, stdio: "inherit" },
    );
    console.log(
      `Verified ${entries.length} packed ${target} entry points with ${conditions.join(", ") || "default"} conditions.`,
    );
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}

function packedCases(packageRoot) {
  const upstreamExports = {
    ...readManifest(upstreamReact).exports,
    "./host": "./src/host/index.tsx",
  };
  const cases = Object.entries(upstreamExports).map(([subpath, original]) => {
    const stem = original.replace(/^\.\/src\//, "").replace(/\.tsx?$/, "");
    const nativeOverride = findSource(join(packageRoot, "dist", `${stem}.native`));
    const nativeStem = nativeOverride || subpath === "./host" ? `${stem}.native` : stem;
    return {
      specifier: `@rnbase-ui/react${subpath.slice(1)}`,
      web: `dist/web/${stem}.js`,
      node: `dist/web-node/${stem}.js`,
      commonjs: `dist/web-cjs/${stem}.cjs`,
      native: `dist/native/@exports/${stem}.js`,
      nativeImplementation: `dist/native/${nativeStem}.js`,
      webTypes: `dist/types/web/${stem}.d.ts`,
      nodeTypes: `dist/types/web-node/${stem}.d.ts`,
      commonjsTypes: `dist/types/web-cjs/${stem}.d.ts`,
      nativeTypes: `dist/types/native/@exports/${stem}.d.ts`,
      nativeTypesImplementation: `dist/types/native/${nativeStem}.d.ts`,
    };
  });
  cases.push({
    specifier: "@rnbase-ui/react/package.json",
    web: "package.json",
    node: "package.json",
    commonjs: "package.json",
    native: "package.json",
    webTypes: "package.json",
    nodeTypes: "package.json",
    commonjsTypes: "package.json",
    nativeTypes: "package.json",
  });
  return cases;
}
