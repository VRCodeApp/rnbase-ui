import assert from "node:assert/strict";
import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import {
  generatedWebResolution,
  readManifest,
  referenceResolution,
  selectExport,
  upstreamSource,
} from "@-/dev.improve.rnbase-ui.testing.web";
import { compiledUpstreamResolution } from "#upstream-compiler";

export function matrixResolution(artifact, generated, importer, versions, upstreamCompiler) {
  const resolution = generated
    ? generatedWebResolution(artifact)
    : upstreamCompiler
      ? compiledUpstreamResolution(upstreamCompiler)
      : referenceResolution();
  return {
    ...resolution,
    async resolveId(id, from, options) {
      // Let the shared resolver map packed modules and mock IDs. Anchor its
      // external dependency lookups in the exact fixture install.
      const context = {
        resolve: (source, _importer, settings) => this.resolve(source, importer, settings),
      };
      const resolved = await resolution.resolveId.call(context, id, from, options);
      if (resolved) return resolved;
      const name = id.match(/^(?:@[^/]+\/)?[^/]+/)?.[0];
      if (name !== "@rnbase-ui/react" && Object.hasOwn(versions, name)) {
        return this.resolve(id, importer, { ...options, skipSelf: true });
      }
      return undefined;
    },
  };
}

export async function verifyPositioningMock(directory, state) {
  const artifact = state.compiler?.artifact ?? state.artifact;
  const importer = join(directory, "package.json");
  const require = createRequire(importer);
  const resolution = matrixResolution(artifact, true, importer, state.versions);
  const context = {
    resolve(id, from) {
      assert.equal(from, importer, `${id} must use the private fixture install.`);
      return require.resolve(id);
    },
  };
  const fixture = join(upstreamSource, "internals/useAnchorPositioning.test.tsx");
  const entry = selectExport(
    readManifest(artifact).exports?.["./internals/useAnchorPositioning"],
    new Set(["browser", "import"]),
  );
  assert.ok(entry, "The packed browser positioning helper must be exported.");
  const module = join(artifact, entry);
  const source = readFileSync(module, "utf8");
  const importPath = source.match(/from ["']([^"']*\/@floating-ui\/react-dom\.js)["']/)?.[1];
  assert.ok(importPath, "The packed positioning helper must import the vendored module.");
  const imported = realpathSync(join(dirname(module), importPath));
  const mocked = await resolution.resolveId.call(context, "@floating-ui/react-dom", fixture, {});
  assert.equal(
    mocked,
    imported,
    "The upstream mock must resolve to the module imported by the packed helper.",
  );
  const react = await resolution.resolveId.call(context, "react", fixture, {});
  assert.equal(react, require.resolve("react"));
  console.log(`Packed ${state.profile} positioning and mock resolve to ${importPath}.`);
}
