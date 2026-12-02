import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  globSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { webDigest } from "@-/dev.improve.rnbase-ui.testing.integration";
import {
  isInside,
  isTestSource,
  readManifest,
  relativeImport,
  selectExport,
  upstream,
  upstreamReact,
  upstreamSource,
  upstreamUtils,
} from "@-/dev.improve.rnbase-ui.testing.web";
import { fileDigest } from "#stage";

const receiptName = "upstream-compiler.json";
const runtimePackage = "react-compiler-runtime";
const compilerTool = "babel-plugin-react-compiler";
const buildTool = "@mui/internal-code-infra";
const runtimeImport = /\bfrom\s*["']react-compiler-runtime["']/;
const conditions = new Set(["browser", "import"]);

function revisionAt(checkout) {
  return execFileSync("git", ["rev-parse", "HEAD"], { cwd: checkout, encoding: "utf8" }).trim();
}

function packageBuild(checkout, name) {
  const artifact = join(checkout, "packages", name, "build");
  const modules = globSync("**/*.mjs", { cwd: artifact })
    .sort()
    .filter((file) => runtimeImport.test(readFileSync(join(artifact, file), "utf8")));
  assert.ok(modules.length, `The upstream ${name} build has no React Compiler runtime imports.`);
  return { artifact, digest: webDigest(artifact), modules };
}

export function prepareUpstreamCompiler(directory, state, existing) {
  assert.equal(state.profile, "compiler");
  const checkout = realpathSync(
    existing ?? mkdtempSync(join(tmpdir(), "rnbase-upstream-compiler-")),
  );
  const run = (command, args, env = process.env) =>
    execFileSync(command, args, { cwd: checkout, env, stdio: "inherit" });
  if (!existing) {
    run("git", ["clone", "--quiet", "--shared", "--no-checkout", upstream, checkout]);
    run("git", ["checkout", "--quiet", "--detach", state.revision]);
    run("pnpm", ["install", "--frozen-lockfile", "--prefer-offline", "--ignore-scripts"]);
    run("pnpm", [
      "-F",
      "./packages/*",
      "add",
      "--save-exact",
      "--ignore-scripts",
      "--prefer-offline",
      `${runtimePackage}@${state.versions[runtimePackage]}`,
    ]);
    run("pnpm", ["release:build", "--enableReactCompiler"], {
      ...process.env,
      MUI_REACT_COMPILER_MODE: "infer",
      NX_DAEMON: "false",
      TZ: "UTC",
    });
  }
  assert.equal(revisionAt(checkout), state.revision);
  const rootRequire = createRequire(join(checkout, "package.json"));
  const buildRequire = createRequire(rootRequire.resolve(`${buildTool}/package.json`));
  const version = buildRequire.resolve(`${compilerTool}/package.json`);
  assert.equal(JSON.parse(readFileSync(version, "utf8")).version, state.versions[compilerTool]);
  const peerRange = readManifest(join(checkout, "packages/react")).peerDependencies.react;
  const target = peerRange.match(/\b\d+/)?.[0];
  assert.equal(target, "17", "The minimum upstream React peer has changed.");
  const react = packageBuild(checkout, "react");
  const utils = packageBuild(checkout, "utils");
  for (const { artifact } of [react, utils])
    assert.equal(
      readManifest(artifact).dependencies[runtimePackage],
      state.versions[runtimePackage],
    );
  const receipt = {
    checkout,
    revision: state.revision,
    dependencyLockDigest: fileDigest(join(checkout, "pnpm-lock.yaml")),
    compilationMode: "infer",
    target,
    react,
    utils,
  };
  const resolver = compiledUpstreamResolution(receipt);
  const fixture = join(upstreamSource, "internals/useAnchorPositioning.test.tsx");
  const internal = join(react.artifact, "internals/useAnchorPositioning.mjs");
  assert.equal(resolver.resolveId("./useAnchorPositioning", fixture), internal);
  assert.equal(
    resolver.resolveId("@base-ui/react/internals/useAnchorPositioning", fixture),
    internal,
  );
  assert.equal(
    resolver.resolveId("@base-ui/react/drawer", fixture),
    join(react.artifact, "drawer/index.mjs"),
  );
  assert.throws(
    () => resolver.load(join(upstreamSource, "internals/useAnchorPositioning.ts")),
    /Original source reached/,
  );
  writeFileSync(join(directory, receiptName), JSON.stringify(receipt, null, 2) + "\n");
  console.log(
    `Upstream compiler React tree ${react.digest} (${react.modules.length} transformed modules), utils tree ${utils.digest} (${utils.modules.length} transformed modules).\nUpstream compiler checkout: ${checkout}`,
  );
  return receipt;
}

export function readUpstreamCompiler(directory, revision) {
  const receipt = JSON.parse(readFileSync(join(directory, receiptName), "utf8"));
  assert.equal(receipt.revision, revision);
  assert.equal(revisionAt(receipt.checkout), revision);
  assert.equal(receipt.compilationMode, "infer");
  assert.equal(receipt.target, "17");
  assert.equal(fileDigest(join(receipt.checkout, "pnpm-lock.yaml")), receipt.dependencyLockDigest);
  for (const { artifact, digest } of [receipt.react, receipt.utils])
    assert.equal(webDigest(artifact), digest);
  return receipt;
}

export function compiledUpstreamResolution(compiler) {
  const react = readManifest(compiler.react.artifact);
  const utils = readManifest(compiler.utils.artifact);
  function isProduction(file) {
    return (
      file &&
      (isInside(file, upstreamSource) || isInside(file, upstreamUtils)) &&
      !isTestSource(file)
    );
  }
  function built(root, paths, id) {
    for (const path of paths) {
      const file = join(root, path);
      if (isInside(file, root) && statSync(file, { throwIfNoEntry: false })?.isFile()) return file;
    }
    throw new Error(`No compiled upstream file for ${id} in ${root}.`);
  }
  return {
    name: "rnbase-ui-compiled-upstream",
    enforce: "pre",
    resolveId(source, importer) {
      const [id, query = ""] = source.split(/(?=\?)/, 2);
      const match = /^@base-ui\/(react|utils)(?=\/|$)/.exec(id);
      if (match) {
        const kind = match[1];
        const manifest = kind === "react" ? react : utils;
        const subpath = "." + id.slice(match[0].length);
        const wildcard = subpath.slice(2);
        const entry =
          selectExport(manifest.exports[subpath], conditions) ??
          (kind === "utils" && subpath.startsWith("./")
            ? selectExport(manifest.exports["./*"], conditions)?.replace("*", wildcard)
            : undefined);
        assert.ok(entry, `No compiled upstream export for ${id}.`);
        return built(compiler[kind].artifact, [entry], id) + query;
      }
      if (id === "#test-utils") return join(upstreamReact, "test/index.ts");
      const from = importer?.split("?")[0];
      const file = from && relativeImport(id, from);
      if (!file || !isProduction(file)) return undefined;
      const kind = isInside(file, upstreamSource) ? "react" : "utils";
      const original = kind === "react" ? upstreamSource : upstreamUtils;
      const stem = relative(original, file).replace(/\.[cm]?[jt]sx?$/, "");
      return (
        built(compiler[kind].artifact, [`${stem}.mjs`, join(stem, "index.mjs")], source) + query
      );
    },
    load(id) {
      if (isProduction(id.split("?")[0]))
        throw new Error(`Original source reached a compiler reference: ${id}`);
    },
  };
}
