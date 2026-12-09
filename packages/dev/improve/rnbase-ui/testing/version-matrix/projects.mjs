import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, sep } from "node:path";
import { auditFixtureCases } from "@-/dev.improve.rnbase-ui.testing.integration";
import {
  files,
  isInside,
  isTestSource,
  readManifest,
  relativeImport,
  upstream,
  upstreamSource,
  upstreamUtils,
} from "@-/dev.improve.rnbase-ui.testing.web";
import { fileDigest, readStage } from "#stage";

const docs = join(upstream, "docs");
const docsReceiptName = "docs-fixture.json";
const shims = ["use-sync-external-store/shim", "use-sync-external-store/shim/with-selector"];

export function verificationScope(options) {
  const projectsOnly = options["projects-only"];
  const componentsOnly = options["components-only"];
  const projectLanes = options["project-lanes"];
  assert.ok(!(projectsOnly && componentsOnly), "Choose either projects-only or components-only.");
  assert.ok(
    !projectLanes || (projectsOnly && ["nonbrowser", "chromium"].includes(projectLanes)),
    "--project-lanes requires --projects-only and either nonbrowser or chromium.",
  );
  const docs = !componentsOnly && projectLanes !== "chromium";
  const utilityLanes = docs ? ["jsdom"] : [];
  if (!componentsOnly && projectLanes !== "nonbrowser") utilityLanes.push("chromium");
  return { components: !projectsOnly, docs, utilityLanes };
}

export function projectFiles(project) {
  assert.ok(project === "docs" || project === "utils", `Unknown CI project: ${project}.`);
  const root = project === "docs" ? docs : upstreamUtils;
  return files(root, "**/*.test.{js,mjs,ts,tsx,mts,cts}").filter(
    (file) => !relative(root, file).split(sep).includes("node_modules"),
  );
}

export function prepareDocsFixture(directory, source, state) {
  const config = readManifest(docs);
  const names = [
    ...new Set([
      ...Object.keys(config.dependencies),
      ...Object.keys(config.devDependencies),
      "stylelint",
      "remark-mdx",
      "unist-util-visit",
    ]),
  ];
  const upstreamRequire = createRequire(join(docs, "package.json"));
  const docsVersions = Object.fromEntries(
    names
      .filter((name) => !name.startsWith("@base-ui/") && !Object.hasOwn(state.versions, name))
      .map((name) => {
        const manifest = upstreamRequire.resolve
          .paths(name)
          .map((path) => join(path, name))
          .find((path) => existsSync(join(path, "package.json")));
        assert.ok(manifest, `Missing pinned upstream docs dependency ${name}.`);
        return [name, readManifest(manifest).version];
      }),
  );
  const versions = { ...state.versions, ...docsVersions };
  mkdirSync(directory);
  for (const file of [
    "rnbase-ui.tgz",
    "rnbase-ui-utils.tgz",
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
  ]) {
    if (existsSync(join(source, file))) copyFileSync(join(source, file), join(directory, file));
  }
  writeFileSync(
    join(directory, "package.json"),
    JSON.stringify({ private: true, type: "module", dependencies: versions }),
  );
  execFileSync(
    "pnpm",
    ["install", "--no-frozen-lockfile", "--ignore-scripts", "--prefer-offline"],
    {
      cwd: directory,
      stdio: "inherit",
    },
  );
  const require = createRequire(join(directory, "package.json"));
  const react = require.resolve("react/package.json");
  assert.equal(require("react/package.json").version, state.versions.react);
  assert.equal(require("react-dom/package.json").version, state.versions["react-dom"]);
  for (const name of ["next", "@mui/internal-docs-infra"]) {
    const manifest = realpathSync(join(directory, "node_modules", name, "package.json"));
    assert.equal(readManifest(dirname(manifest)).version, versions[name]);
    assert.equal(
      createRequire(manifest).resolve("react/package.json"),
      react,
      `${name} React peer`,
    );
  }
  const fixture = {
    ...state,
    artifact: dirname(require.resolve("@rnbase-ui/react/package.json")),
    versions,
    dependencyLockDigest: fileDigest(join(directory, "pnpm-lock.yaml")),
  };
  writeFileSync(join(directory, "matrix.json"), JSON.stringify(fixture, null, 2));
  writeFileSync(
    join(directory, docsReceiptName),
    JSON.stringify(
      {
        profile: state.profile,
        revision: state.revision,
        archiveDigest: state.archiveDigest,
        sourceLock: state.dependencyLockDigest,
        dependencyLock: fixture.dependencyLockDigest,
        docsVersions,
      },
      null,
      2,
    ),
  );
  return readStage(directory);
}

export function readDocsFixture(directory, source) {
  const fixture = readStage(directory);
  const receipt = JSON.parse(readFileSync(join(directory, docsReceiptName), "utf8"));
  for (const field of ["archiveDigest", "profile", "revision", "webDigest"]) {
    assert.equal(fixture[field], source[field], `Docs fixture ${field}`);
  }
  assert.equal(receipt.sourceLock, source.dependencyLockDigest);
  assert.equal(receipt.dependencyLock, fixture.dependencyLockDigest);
  return fixture;
}

export function projectRuntime(project, base, artifact, generated, upstreamCompiler, require) {
  const react = require.resolve("react/package.json");
  const useSyncExternalStore = Object.fromEntries(
    shims.map((specifier) => {
      const entry = require.resolve(specifier);
      assert.equal(createRequire(entry).resolve("react/package.json"), react, specifier);
      return [specifier, entry];
    }),
  );
  const roots = {
    sourceUtilities: upstreamUtils,
    sourceReact: upstreamSource,
    compiledUtilities: upstreamCompiler?.utils.artifact,
    compiledReact: upstreamCompiler?.react.artifact,
    packedModules: generated ? join(artifact, "dist/web") : undefined,
    // The utilities install as their own package beside the components.
    packedUtilities: generated
      ? join(
          dirname(
            createRequire(join(artifact, "package.json")).resolve("@rnbase-ui/utils/package.json"),
          ),
          "dist/web",
        )
      : undefined,
  };
  const routes = Object.entries(roots).filter(([, root]) => root);
  const observed = Object.fromEntries(routes.map(([name]) => [name, new Set()]));
  const utilityFixture = (file) => file && isInside(file, upstreamUtils) && isTestSource(file);
  return {
    plugin: {
      ...base,
      resolveId(id, importer, options) {
        const candidate = importer && relativeImport(id, importer.split("?")[0]);
        if (utilityFixture(candidate)) return undefined;
        // Compiler CI disables bare workspace aliases. Relative utility imports stay in source.
        if (upstreamCompiler && candidate && isInside(candidate, upstreamUtils)) return undefined;
        return base.resolveId.call(this, id, importer, options);
      },
      load(id) {
        const file = id.split("?")[0];
        if (utilityFixture(file)) return undefined;
        for (const [name, root] of routes) {
          if (isInside(file, root) && !isTestSource(file)) observed[name].add(relative(root, file));
        }
        if (upstreamCompiler && isInside(file, upstreamUtils)) return undefined;
        return base.load?.call(this, id);
      },
    },
    configure(config) {
      config.test.retry = process.env.CI ? 1 : 0;
      if (project === "docs") {
        config.test.environment = "node";
        config.test.env.VITEST_ENV = "node";
        config.resolve.alias = { docs };
        config.oxc = { jsx: { runtime: "automatic" } };
      }
    },
    evidence() {
      return {
        project,
        actualReact: react,
        useSyncExternalStore,
        observedModulePaths: Object.fromEntries(
          Object.entries(observed).map(([name, seen]) => [
            name,
            [...seen].sort((left, right) => left.localeCompare(right)),
          ]),
        ),
      };
    },
    verify() {
      if (generated) {
        const packed = project === "utils" ? observed.packedUtilities : observed.packedModules;
        assert.ok(packed.size, `The ${project} project did not load packed web modules.`);
        assert.equal(
          observed.sourceUtilities.size,
          0,
          "Original utility source reached the packed project.",
        );
      } else if (upstreamCompiler) {
        assert.ok(observed.compiledUtilities.size, "Missing authentic compiled utility imports.");
        assert.ok(observed.sourceUtilities.size, "Missing unchanged relative utility imports.");
      } else {
        assert.ok(
          observed.sourceUtilities.size,
          "The upstream project did not load source utilities.",
        );
      }
    },
  };
}

export function auditProjectPair(
  directory,
  name,
  referenceFile,
  generatedFile,
  project,
  lane,
  fixture,
  state,
) {
  function read(file, target) {
    const report = JSON.parse(readFileSync(file, "utf8"));
    const metadata = report.rnbaseUi;
    assert.ok(metadata.complete, `Incomplete ${target} project: ${file}.`);
    assert.deepEqual(metadata.infrastructureFailures, []);
    assert.equal(metadata.project, project);
    assert.equal(metadata.lane, lane);
    assert.equal(metadata.environment, project === "docs" ? "node" : lane);
    assert.equal(metadata.profile, state.profile);
    assert.equal(metadata.revision, state.revision);
    assert.equal(metadata.target, target);
    assert.equal(metadata.fixtureArchiveDigest, fixture.archiveDigest);
    assert.equal(metadata.dependencyLockDigest, fixture.dependencyLockDigest);
    assert.deepEqual(metadata.versions, fixture.versions);
    assert.equal(
      metadata.archiveDigest,
      target === "generated" ? state.archiveDigest : fixture.archiveDigest,
    );
    if (target === "generated") {
      assert.equal(metadata.webDigest, state.compiler?.webDigest ?? state.webDigest);
      assert.equal(metadata.artifactDependencyLockDigest, state.dependencyLockDigest);
    } else if (state.profile === "compiler") {
      assert.equal(metadata.upstreamCompiler?.revision, state.revision);
    }
    return report;
  }
  const original = read(referenceFile, "reference");
  const packed = read(generatedFile, "generated");
  for (const field of ["harnessSourceDigest", "nodeVersion", "workerCount"]) {
    assert.ok(original.rnbaseUi[field], `Project evidence lacks ${field}.`);
    assert.equal(original.rnbaseUi[field], packed.rnbaseUi[field], field);
  }
  if (lane === "chromium") {
    for (const field of ["browserCapabilities", "chromiumDriverDigest"]) {
      assert.ok(original.rnbaseUi[field], `Chromium project lacks ${field}.`);
      assert.deepEqual(original.rnbaseUi[field], packed.rnbaseUi[field], field);
    }
  }
  const cases = original.testResults.map((file) => ({
    ...file,
    assertionResults: file.assertionResults.map((test) => ({
      ...test,
      status: test.status === "passed" || test.status === "failed" ? "active" : test.status,
    })),
  }));
  return auditFixtureCases({ directory }, name, packed.testResults, cases);
}
