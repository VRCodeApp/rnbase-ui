import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { getDefaultConfig } from "@react-native/metro-config";
import Metro from "metro";
import { compile } from "#compile";
import { findNativeIntrinsicHosts } from "#native-hosts";
import { isOptionalAdapter, packArtifacts, prepareConsumer } from "#packed-consumer";

const tooling = fileURLToPath(new URL("./", import.meta.url));

await test("lowers imported React factories in native output and detects unlowered intrinsic hosts", () => {
  const stage = mkdtempSync(join(tooling, "rnbase-native-factories-"));
  const fixture = `"use client";
import React, { createElement as h } from "react";
import { jsx as render } from "react/jsx-runtime";
import * as Dev from "react/jsx-dev-runtime";
import { View } from "react-native";
const resolveNativeHostType = "collision";
export function example(Tag, useText, document) {
  return [React.createElement("div"), h(Tag, null, "child"),
    render(useText ? "span" : View, {}, "key"), (0, Dev.jsxDEV)("ul", {}, "key", false),
    React.createElement("RCTView"), h(React.Fragment), document.createElement("div")];
}
export function shadowed(h) { return h("li"); }
`;
  try {
    const shared = join(stage, "shared.ts");
    const overlay = join(stage, "overlay.native.tsx");
    writeFileSync(shared, fixture);
    writeFileSync(overlay, fixture);
    writeFileSync(
      join(stage, "rn-host.native.tsx"),
      'import * as React from "react"; export const node = React.createElement("span");',
    );
    compile(stage, ["web", "native"]);

    const nativeFiles = [join(stage, "native/shared.js"), join(stage, "native/overlay.native.js")];
    for (const file of nativeFiles) {
      const code = readFileSync(file, "utf8");
      assert.match(code, /^"use client";/);
      assert.match(code, /import \{ resolveNativeHostType as resolveNativeHostType_2 \}/);
      assert.match(code, /React\.createElement\(resolveNativeHostType_2\("div"\)\)/);
      assert.match(code, /h\(resolveNativeHostType_2\(Tag\), null, "child"\)/);
      assert.match(
        code,
        /render\(resolveNativeHostType_2\(useText \? "span" : View\), \{\}, "key"\)/,
      );
      assert.match(code, /Dev\.jsxDEV\)\(resolveNativeHostType_2\("ul"\), \{\}, "key", false\)/);
      assert.match(code, /React\.createElement\("RCTView"\), h\(React\.Fragment\)/);
      assert.match(code, /document\.createElement\("div"\)/);
      assert.match(code, /function shadowed\(h\) \{ return h\("li"\); \}/);
    }
    assert.deepEqual(findNativeIntrinsicHosts(nativeFiles), []);
    assert.match(
      readFileSync(join(stage, "native/rn-host.native.js"), "utf8"),
      /React\.createElement\("span"\)/,
    );

    const web = join(stage, "web/shared.js");
    const tags = findNativeIntrinsicHosts([web]).map((finding) => finding.split(" ").at(-1));
    assert.deepEqual(tags, ["div", "span", "ul"]);
    assert.match(readFileSync(web, "utf8"), /React\.createElement\("div"\)/);
  } finally {
    rmSync(stage, { force: true, recursive: true });
  }
});

await test("Metro bundles the packed native exports without DOM dependencies", async () => {
  const scratch = realpathSync(mkdtempSync(join(tmpdir(), "rnbase-metro-")));
  try {
    const archive = packArtifacts(scratch);
    for (const profile of ["native", "native-adapters"] as const) {
      const consumer = prepareConsumer(scratch, archive, profile);
      await verifyNativeGraph(consumer, profile === "native-adapters");
    }
  } finally {
    rmSync(scratch, { force: true, recursive: true });
  }
});

async function verifyNativeGraph(consumer: string, adapters: boolean) {
  const resolve = createRequire(join(consumer, "package.json")).resolve;
  const installed = dirname(resolve("@rnbase-ui/react/package.json"));
  const entry = join(consumer, "index.js");
  const entrypoints = ["react", "utils"].flatMap((pkg) => {
    const manifest = resolve(`@rnbase-ui/${pkg}/package.json`);
    const {
      exports,
    }: { exports: Record<string, null | string | { "react-native": { default: string } }> } =
      JSON.parse(readFileSync(manifest, "utf8"));
    return Object.entries(exports).flatMap(([name, branch]) =>
      !branch || typeof branch === "string" || isOptionalAdapter(name) !== adapters
        ? []
        : [
            {
              name: `@rnbase-ui/${pkg}${name.slice(1)}`,
              target: join(dirname(manifest), branch["react-native"].default),
            },
          ],
    );
  });
  writeFileSync(entry, entrypoints.map(({ name }) => `import ${JSON.stringify(name)};`).join("\n"));

  const defaults = getDefaultConfig(consumer);
  const reactNative = createRequire(resolve("react-native/package.json"));
  const polyfillDirectories = defaults.serializer
    .getPolyfills({ platform: "android" })
    .map(dirname);
  const edges = new Map<string, Set<string>>();
  const config: Parameters<typeof Metro.runBuild>[0] = {
    ...defaults,
    maxWorkers: 2,
    watchFolders: [consumer, ...new Set(polyfillDirectories)],
    serializer: {
      ...defaults.serializer,
      getModulesRunBeforeMainModule: () => [resolve("react-native/setup-env")],
    },
    transformer: {
      ...defaults.transformer,
      asyncRequireModulePath: reactNative.resolve("metro-runtime/src/modules/asyncRequire"),
    },
    resolver: {
      ...defaults.resolver,
      useWatchman: false,
      resolveRequest(context, name, platform) {
        const result = context.resolveRequest(context, name, platform);
        if (result.type === "sourceFile") {
          const parents = edges.get(result.filePath) ?? new Set<string>();
          parents.add(context.originModulePath);
          edges.set(result.filePath, parents);
        }
        return result;
      },
    },
  };

  for (const platform of ["android", "ios"]) {
    const { code } = await Metro.runBuild(config, { entry, platform, dev: false, minify: false });
    assert.ok(code.length > 0, `Metro built ${platform}`);
  }
  const graph = [...edges.keys()].map((file) => file.replaceAll("\\", "/"));
  for (const { name, target } of entrypoints) {
    assert.ok(edges.has(target), `Metro selected the native target for ${name}`);
  }
  if (!adapters) {
    assert.ok(
      graph.some((file) => file.endsWith("/dist/native/rn-host.native.js")),
      "Metro selected the native host",
    );
  }
  assert.ok(
    !graph.some((file) => /\/@rnbase-ui\/(?:react|utils)\/dist\/web(?:-cjs|-node)?\//.test(file)),
    "Native excludes the browser and Node web builds",
  );
  const nativeRoot = join(installed, "dist/native") + sep;
  const nativeFiles = [...edges.keys()].filter((file) => file.startsWith(nativeRoot));
  assert.ok(nativeFiles.length > 0, "Metro resolved generated native package files");
  assert.deepEqual(
    findNativeIntrinsicHosts(nativeFiles).map((finding) => relative(consumer, finding)),
    [],
    "React element factories on the native Metro graph must use the host adapter",
  );

  const forbidden = graph.filter((file) =>
    /\/node_modules\/(?:react-dom|@floating-ui\/(?:dom|react-dom))\//.test(file),
  );
  assert.deepEqual(
    forbidden.map((file) => [
      relative(consumer, file),
      ...[...(edges.get(file) ?? [])].map((parent) => relative(consumer, parent)),
    ]),
    [],
    "Every native import path into a DOM renderer or DOM positioning dependency is listed above",
  );
}
