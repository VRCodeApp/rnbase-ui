import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  files,
  readManifest,
  selectExport,
  upstream,
  upstreamReact,
} from "@-/dev.improve.rnbase-ui.testing.web";
import { webRequire } from "#stage";

export function verifyConsumer({ directory, artifact }) {
  const manifest = readManifest(artifact);
  const upstreamExports = Object.keys(readManifest(upstreamReact).exports);
  const subpaths = [
    ...new Set([...upstreamExports, ...Object.keys(manifest.exports), "./host", "./package.json"]),
  ];
  const scenarios = [
    { mode: "import", conditions: [], runtime: true },
    { mode: "import", conditions: ["types"] },
    { mode: "import", conditions: ["browser"], runtime: true },
    { mode: "import", conditions: ["browser", "types"] },
    { mode: "import", conditions: ["react-native"] },
    { mode: "import", conditions: ["react-native", "types"] },
  ];
  if (manifest.exports["."].require) {
    scenarios.push(
      { mode: "require", conditions: [], runtime: true },
      { mode: "require", conditions: ["types"] },
    );
  }
  const probeFile = join(directory, "verify-exports.mjs");
  for (const { mode, conditions, runtime = false } of scenarios) {
    const active = new Set([mode, "node", "node-addons", "module-sync", ...conditions]);
    const entries = subpaths.map((subpath) => {
      const entry = selectExport(manifest.exports[subpath], active);
      if (!entry) throw new Error(`Missing packed export ${subpath} (${conditions.join(", ")}).`);
      return [`@rnbase-ui/react${subpath.slice(1)}`, join(artifact, entry)];
    });
    const probe = `
      import assert from 'node:assert/strict';
      import { realpathSync, statSync } from 'node:fs';
      import { createRequire } from 'node:module';
      import { fileURLToPath } from 'node:url';
      const localRequire = createRequire(import.meta.url);
      for (const [name, expected] of ${JSON.stringify(entries)}) {
        const resolved = ${mode === "require" ? "localRequire.resolve(name)" : "fileURLToPath(import.meta.resolve(name))"};
        assert.equal(realpathSync(resolved), realpathSync(expected), name);
        assert.ok(statSync(expected).isFile(), name);
        if (${runtime} && !name.endsWith('/package.json')) ${mode === "require" ? "localRequire(name)" : "await import(name)"};
      }
    `;
    writeFileSync(probeFile, probe);
    execFileSync(
      process.execPath,
      [...conditions.map((condition) => `--conditions=${condition}`), probeFile],
      { cwd: directory, stdio: "inherit" },
    );
    console.log(
      `Consumer resolved ${entries.length} packed subpaths via ${mode} with ${conditions.join(", ") || "default"} conditions.`,
    );
  }

  const alias = join(directory, "node_modules/@base-ui/react");
  mkdirSync(dirname(alias), { recursive: true });
  symlinkSync(artifact, alias, "junction");
  const source = join(upstream, "test/public-types");
  const fixtures = join(directory, "public-types");
  cpSync(source, fixtures, {
    recursive: true,
    filter: (path) => path !== join(source, "node_modules"),
  });
  const compilerPackage = dirname(webRequire.resolve("typescript/package.json"));
  const compiler = readManifest(compilerPackage);
  const config = join(directory, "tsconfig.public.json");
  writeFileSync(
    config,
    JSON.stringify({
      extends: join(fixtures, "tsconfig.json"),
      compilerOptions: { customConditions: ["browser"] },
    }),
  );
  execFileSync(
    process.execPath,
    [join(compilerPackage, compiler.bin.tsc), "-p", config, "--pretty", "false"],
    {
      cwd: directory,
      stdio: "inherit",
    },
  );
  console.log(
    `TypeScript ${compiler.version} compiled ${files(fixtures, "**/*.{ts,tsx}").length} unchanged public type files from the installed package.`,
  );
}
