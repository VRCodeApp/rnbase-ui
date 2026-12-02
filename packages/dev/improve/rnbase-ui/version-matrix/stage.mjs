import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  constants,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { pinnedRevision, webDigest } from "@-/dev.improve.rnbase-ui.integration-testing";
import {
  generated,
  generatedUtils,
  harness,
  isInside,
  readManifest,
  upstream,
  webDist,
} from "@-/dev.improve.rnbase-ui.web-testing";

export function fileDigest(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

export function cloneFixture(directory, destination, state) {
  cpSync(join(directory, "node_modules"), join(destination, "node_modules"), {
    recursive: true,
    verbatimSymlinks: true,
    mode: constants.COPYFILE_FICLONE,
  });
  for (const file of [
    "package.json",
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
    "rnbase-ui.tgz",
    "rnbase-ui-utils.tgz",
  ]) {
    cpSync(join(directory, file), join(destination, file));
  }
  const root = realpathSync(destination);
  for (const entry of readdirSync(join(destination, "node_modules"), {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!entry.isSymbolicLink()) continue;
    const path = join(entry.parentPath, entry.name);
    assert.ok(isInside(realpathSync(path), root), `Fixture link escapes its clone: ${path}`);
  }
  const require = createRequire(join(root, "package.json"));
  const artifact = dirname(require.resolve("@rnbase-ui/react/package.json"));
  assert.equal(artifact, join(root, relative(directory, state.artifact)));
  const vitest = require.resolve("vitest/package.json");
  for (const name of ["@mui/internal-test-utils", "@vitest/browser-playwright"]) {
    const peerRequire = createRequire(require.resolve(name));
    assert.equal(peerRequire.resolve("vitest/package.json"), vitest, `${name} Vitest peer`);
  }
  writeFileSync(join(root, "matrix.json"), JSON.stringify({ ...state, artifact }));
  return readStage(root);
}

export function linkPackedDependencies(artifact, projection) {
  const installedModules = dirname(dirname(artifact));
  for (const name of Object.keys(readManifest(artifact).dependencies ?? {})) {
    const link = join(projection, "node_modules", name);
    mkdirSync(dirname(link), { recursive: true });
    symlinkSync(realpathSync(join(installedModules, name)), link, "junction");
  }
}

export function assertFixtureCompatibility(state, fixture) {
  assert.equal(fixture.profile, state.profile);
  assert.equal(fixture.revision, state.revision);
  assert.deepEqual(
    fixture.versions,
    state.versions,
    "Fixture versions changed since the reference run.",
  );
  const previous = readManifest(fixture.artifact);
  const current = readManifest(state.artifact);
  for (const field of [
    "name",
    "version",
    "dependencies",
    "optionalDependencies",
    "peerDependencies",
    "peerDependenciesMeta",
    "engines",
  ]) {
    assert.deepEqual(
      current[field],
      previous[field],
      `Packed dependency field ${field} changed since the reference run.`,
    );
  }
}

export function prepare(profile, input) {
  assert.ok(["react18", "react18-ci", "compiler"].includes(profile));
  const revision = pinnedRevision();
  const directory = realpathSync(mkdtempSync(join(tmpdir(), `rnbase-ui-${profile}-`)));
  const run = (command, args, cwd = directory) =>
    execFileSync(command, args, { cwd, stdio: "inherit" });
  const archive = join(directory, "rnbase-ui.tgz");
  const utilsArchive = join(directory, "rnbase-ui-utils.tgz");
  const sourceDigest = input ? undefined : webDigest(webDist);
  if (input) {
    cpSync(resolve(input), archive);
  } else {
    run("pnpm", ["pack", "--ignore-scripts", "--out", archive, "--silent"], generated);
  }
  if (process.env.RNBASE_UI_TEST_UTILS_TARBALL) {
    cpSync(resolve(process.env.RNBASE_UI_TEST_UTILS_TARBALL), utilsArchive);
  } else {
    run("pnpm", ["pack", "--ignore-scripts", "--out", utilsArchive, "--silent"], generatedUtils);
  }

  const dependencies = { ...readManifest(harness).devDependencies };
  delete dependencies["@base-ui/react"];
  const harnessRequire = createRequire(join(harness, "package.json"));
  for (const name of Object.keys(dependencies)) {
    if (name === "@rnbase-ui/react") continue;
    let file;
    try {
      file = harnessRequire.resolve(`${name}/package.json`);
    } catch {
      file = join(harness, "node_modules", name, "package.json");
    }
    dependencies[name] = JSON.parse(readFileSync(file, "utf8")).version;
  }
  dependencies["@rnbase-ui/react"] = "file:./rnbase-ui.tgz";
  dependencies["@rnbase-ui/utils"] = "file:./rnbase-ui-utils.tgz";
  const overrides = { "@rnbase-ui/utils": dependencies["@rnbase-ui/utils"] };
  const vitestRequire = createRequire(harnessRequire.resolve("vitest/package.json"));
  const vite = readManifest(dirname(vitestRequire.resolve("vite/package.json")));
  dependencies.vite = vite.name === "vite" ? vite.version : `npm:${vite.name}@${vite.version}`;
  if (profile.startsWith("react18")) {
    // The upstream override changes React, React DOM, React Is, and Scheduler.
    // Its TypeScript job keeps the locked React 19 declaration packages.
    const react18 = {
      react: "18.3.1",
      "react-dom": "18.3.1",
      "react-is": "18.3.1",
      scheduler: "0.23.2",
      "react-router": "7.18.7",
    };
    Object.assign(dependencies, react18);
    Object.assign(overrides, react18);
    if (profile === "react18") {
      Object.assign(dependencies, { "@types/react": "18.3.32", "@types/react-dom": "18.3.7" });
    } else {
      dependencies.typescript = readManifest(upstream).devDependencies[
        "@typescript/native"
      ].replace(/^npm:typescript@/, "");
    }
  } else {
    const tooling = readManifest(import.meta.dirname).devDependencies;
    Object.assign(dependencies, {
      "@babel/core": tooling["@babel/core"],
      "babel-plugin-react-compiler": tooling["babel-plugin-react-compiler"],
      "react-compiler-runtime": tooling["react-compiler-runtime"],
    });
  }

  writeFileSync(
    join(directory, "pnpm-workspace.yaml"),
    `overrides:\n${Object.entries(overrides)
      .map(([name, version]) => `  ${JSON.stringify(name)}: ${JSON.stringify(version)}`)
      .join("\n")}\n`,
  );
  writeFileSync(
    join(directory, "package.json"),
    JSON.stringify({ private: true, type: "module", dependencies }),
  );
  run("pnpm", [
    "install",
    "--no-frozen-lockfile",
    "--ignore-scripts",
    "--prefer-offline",
    "--strict-peer-dependencies",
  ]);
  const consumerRequire = createRequire(join(directory, "package.json"));
  const artifact = dirname(consumerRequire.resolve("@rnbase-ui/react/package.json"));
  const artifactRequire = createRequire(join(artifact, "package.json"));
  for (const name of ["react", "react-dom", "@types/react"]) {
    const specifier = `${name}/package.json`;
    assert.equal(artifactRequire.resolve(specifier), consumerRequire.resolve(specifier), name);
    assert.equal(consumerRequire(specifier).version, dependencies[name]);
  }
  for (const name of ["react-native", "react-native-web"]) {
    assert.throws(() => artifactRequire.resolve(`${name}/package.json`), {
      code: "MODULE_NOT_FOUND",
    });
  }
  const host = readFileSync(join(artifact, "dist/web/rn-host.js"), "utf8");
  const rnw = readFileSync(join(artifact, "dist/web/@react-native-web/createElement.js"), "utf8");
  assert.match(host, /\.\/@react-native-web\/createElement\.js/);
  assert.match(rnw, /^\/\*! react-native-web@\d+\.\d+\.\d+ createElement\./);
  const digest = webDigest(join(artifact, "dist/web"));
  if (sourceDigest) assert.equal(digest, sourceDigest, "Web build changed while packing.");
  const state = {
    profile,
    revision,
    artifact,
    archiveDigest: fileDigest(archive),
    utilsArchiveDigest: fileDigest(utilsArchive),
    dependencyLockDigest: fileDigest(join(directory, "pnpm-lock.yaml")),
    webDigest: digest,
    versions: dependencies,
  };
  writeFileSync(join(directory, "matrix.json"), JSON.stringify(state, null, 2));
  console.log(`React version matrix stage: ${directory}\nPacked web artifact SHA-256: ${digest}`);
  return directory;
}

export function readStage(directory) {
  const state = JSON.parse(readFileSync(join(directory, "matrix.json"), "utf8"));
  assert.equal(state.revision, pinnedRevision(), "The upstream pin changed since staging.");
  const archiveDigest = fileDigest(join(directory, "rnbase-ui.tgz"));
  assert.equal(archiveDigest, state.archiveDigest, "The packed archive changed since staging.");
  assert.equal(
    fileDigest(join(directory, "rnbase-ui-utils.tgz")),
    state.utilsArchiveDigest,
    "The packed utils archive changed since staging.",
  );
  assert.equal(
    webDigest(join(state.artifact, "dist/web")),
    state.webDigest,
    "Packed web snapshot changed.",
  );
  const dependencyLockDigest = fileDigest(join(directory, "pnpm-lock.yaml"));
  if (state.dependencyLockDigest) {
    assert.equal(
      dependencyLockDigest,
      state.dependencyLockDigest,
      "The dependency lock changed since staging.",
    );
  }
  if (state.compiler) {
    assert.equal(
      webDigest(join(state.compiler.artifact, "dist/web")),
      state.compiler.webDigest,
      "React Compiler web snapshot changed.",
    );
  }
  return { ...state, dependencyLockDigest };
}
