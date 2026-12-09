import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { webDigest } from "@-/dev.improve.rnbase-ui.testing.integration";
import {
  launchCamoufox,
  harness,
  readManifest,
  runtimeFiles,
  selectExport,
  selectFiles,
  upstreamRuntime,
  viteOptions,
  workspace,
} from "@-/dev.improve.rnbase-ui.testing.web";
import { vitestOutcomeReporter } from "#outcome";
import { projectFiles, projectRuntime, readDocsFixture } from "#projects";
import { matrixResolution } from "#resolution";
import {
  assertFixtureCompatibility,
  cloneFixture,
  fileDigest,
  linkPackedDependencies,
  readStage,
} from "#stage";
import { readUpstreamCompiler } from "#upstream-compiler";

function harnessDigest(lane, driverDigest) {
  const hash = createHash("sha256");
  const sources = [
    [
      import.meta.dirname,
      [
        "__run.mjs",
        "outcome.mjs",
        "package.json",
        "projects.mjs",
        "resolution.mjs",
        "runtime.mjs",
        "stage.mjs",
        "upstream-compiler.mjs",
      ],
    ],
    [
      harness,
      ["+.mjs", "inventory.mjs", "package.json", "paths.mjs", "resolution.mjs", "vite-options.mjs"],
    ],
  ];
  for (const [directory, files] of sources) {
    for (const file of files)
      hash
        .update(file)
        .update("\0")
        .update(fileDigest(join(directory, file)));
  }
  for (const file of runtimeFiles.slice(upstreamRuntime.length)) {
    hash.update(basename(file)).update(fileDigest(file));
  }
  if (driverDigest) hash.update(driverDigest);
  return hash.update(lane).digest("hex");
}

export async function runtime(
  directory,
  state,
  target,
  lane,
  filters,
  reportDirectory,
  fixtureStage,
  { project, docsFixture } = {},
) {
  assert.ok(["generated", "reference"].includes(target));
  assert.ok(["jsdom", "chromium", "browser"].includes(lane));
  const generated = target === "generated";
  let artifact = state.compiler?.artifact ?? state.artifact;
  const digest = state.compiler?.webDigest ?? state.webDigest;
  if (generated && state.profile === "compiler")
    assert.ok(state.compiler, "Build the compiler variant first.");
  if (generated) assert.equal(webDigest(join(artifact, "dist/web")), digest);
  if (project === "docs") assert.equal(lane, "jsdom", "Docs uses the Node project.");
  const files = project ? projectFiles(project) : generated ? runtimeFiles : upstreamRuntime;
  const expected = selectFiles(files, filters);
  assert.ok(expected.length, "No original test files matched.");
  const casePattern = process.env.RNBASE_UI_MATRIX_CASE_PATTERN || undefined;
  assert.ok(!casePattern || filters.length, "Case-name probes require file filters.");
  const output = reportDirectory || mkdtempSync(join(directory, `${target}-${lane}-`));
  mkdirSync(output, { recursive: true });
  const runDirectory = realpathSync(output);
  const sourceFixture = fixtureStage ? realpathSync(fixtureStage) : directory;
  let fixtureDirectory = sourceFixture;
  let fixture = sourceFixture === directory ? state : readStage(sourceFixture);
  const upstreamCompiler =
    !generated && state.profile === "compiler"
      ? readUpstreamCompiler(sourceFixture, state.revision)
      : undefined;
  if (sourceFixture !== directory) {
    assert.ok(generated, "A different fixture stage is only valid for the generated lane.");
    assertFixtureCompatibility(state, fixture);
  }
  if (project === "docs") {
    fixtureDirectory = realpathSync(docsFixture);
    fixture = readDocsFixture(fixtureDirectory, fixture);
  }
  let chromiumProvider;
  let chromiumDriverDigest;
  let driver;
  if (lane === "chromium") {
    fixtureDirectory = join(runDirectory, "fixtures");
    fixture = cloneFixture(sourceFixture, fixtureDirectory, fixture);
    const source = process.env.RNBASE_UI_MATRIX_CHROMIUM_DRIVER ?? join(harness, "chromium.mjs");
    const expectedDriverDigest =
      process.env.RNBASE_UI_MATRIX_CHROMIUM_DRIVER_DIGEST ?? fileDigest(source);
    driver = join(fixtureDirectory, "chromium.mjs");
    cpSync(source, driver);
    chromiumDriverDigest = fileDigest(driver);
    assert.equal(chromiumDriverDigest, expectedDriverDigest, "Chromium driver source changed.");
    chromiumProvider = await import(pathToFileURL(driver).href);
  }
  const harnessSourceDigest = harnessDigest(lane, chromiumDriverDigest);
  if (generated && fixtureDirectory !== directory) {
    // Attach the sealed web files to the exact fixture install used by the
    // references. Keep the package archive and actual dependency lock separate.
    const snapshot = join(runDirectory, "artifact");
    cpSync(join(artifact, "dist/web"), join(snapshot, "dist/web"), { recursive: true });
    cpSync(join(artifact, "package.json"), join(snapshot, "package.json"));
    linkPackedDependencies(fixture.artifact, snapshot);
    artifact = snapshot;
    assert.equal(webDigest(join(artifact, "dist/web")), digest);
  }
  const reportFile = join(runDirectory, "results.json");
  const browser =
    lane === "chromium"
      ? await chromiumProvider.launchChromium({ runDirectory })
      : lane === "browser"
        ? await launchCamoufox()
        : undefined;
  try {
    Object.assign(process.env, {
      TZ: "UTC",
      VITEST_ENV: project === "docs" ? "node" : lane === "browser" ? "firefox" : lane,
      RNBASE_UI_WEB_LANE: lane,
      RNBASE_UI_WEB_RUN_DIRECTORY: runDirectory,
      RNBASE_UI_WEB_FILTERS: JSON.stringify(filters),
      RNBASE_UI_CHROMIUM_ENDPOINT: lane === "chromium" ? browser.wsEndpoint() : "",
      RNBASE_UI_CAMOUFOX_ENDPOINT: lane === "browser" ? browser.wsEndpoint() : "",
    });
    const importer = join(fixtureDirectory, "package.json");
    const require = createRequire(importer);
    const resolver = matrixResolution(
      artifact,
      generated,
      importer,
      fixture.versions,
      upstreamCompiler,
    );
    const selectedProject = project
      ? projectRuntime(project, resolver, artifact, generated, upstreamCompiler, require)
      : undefined;

    const config = await viteOptions(
      [state.profile, target, project].filter(Boolean).join("-"),
      files,
      selectedProject?.plugin ?? resolver,
      chromiumProvider,
    );
    config.resolve.dedupe = [];
    config.server.fs.allow.push(directory, fixtureDirectory);
    if (upstreamCompiler) config.server.fs.allow.push(upstreamCompiler.checkout);
    selectedProject?.configure(config);
    if (lane !== "jsdom") {
      config.root = workspace;
      const dependencies = [
        "react",
        "react-dom",
        "react-dom/client",
        "react-dom/server",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@mui/internal-test-utils",
        "@mui/internal-test-utils/setupVitest",
        "@testing-library/dom",
        "@testing-library/jest-dom/vitest",
        "@testing-library/react",
        "@testing-library/react/pure.js",
        "@testing-library/user-event",
        "chai",
        "react-router",
        "use-sync-external-store/shim",
        "use-sync-external-store/shim/with-selector",
      ];
      if (Object.hasOwn(state.versions, "react-compiler-runtime")) {
        dependencies.push("react-compiler-runtime");
      }
      // The optimizer uses its own resolution pipeline. Prebundle the renderer,
      // CJS-based helpers and Vitest internals with the same entry paths as tests.
      const vitest = ["vitest", "vitest/internal/browser", "vitest/internal/traces"];
      const vitestRequire = createRequire(require.resolve("vitest/package.json"));
      config.resolve.alias = [...dependencies, ...vitest].map((specifier) => {
        // Share User Event's document interceptors between the CommonJS renderer and direct imports.
        if (specifier === "@testing-library/user-event") {
          return {
            find: /^@testing-library\/user-event$/,
            replacement: require.resolve(specifier),
          };
        }
        const packageName = specifier.match(/^(?:@[^/]+\/)?[^/]+/)[0];
        const host = packageName === "chai" ? vitestRequire : require;
        const root = dirname(host.resolve(`${packageName}/package.json`));
        const subpath = "." + specifier.slice(packageName.length);
        const entry = selectExport(
          readManifest(root).exports?.[subpath],
          new Set(["browser", "import"]),
        );
        return {
          find: new RegExp(`^${specifier.replaceAll(".", "\\.")}$`),
          replacement: entry ? join(root, entry) : host.resolve(specifier),
        };
      });
      config.optimizeDeps = { include: dependencies, noDiscovery: true };
    }
    // Vite must follow the generated module and test helper imports through the same React graph.
    // The utilities must stay in it too, or mocks such as React 17's `safeReact` miss them.
    config.test.server = { deps: { inline: [/\/node_modules\/@rnbase-ui\/(?:react|utils)\//] } };
    if (generated && config.test.browser) {
      // Import-map mock keys lack the `?v=` hash Vite adds to installed modules.
      // Playwright's routes match the path instead.
      config.test.browser.importMapMocks = false;
    }
    const { startVitest } = await import(pathToFileURL(require.resolve("vitest/node")).href);
    console.log(
      `React ${state.versions.react}, React DOM ${state.versions["react-dom"]}, router ${state.versions["react-router"]}.`,
    );
    const outcome = {};
    await startVitest(
      [],
      {
        run: true,
        testNamePattern: casePattern,
        reporters: ["default", "json", vitestOutcomeReporter(outcome)],
        outputFile: { json: reportFile },
      },
      { ...config, configFile: false },
    );
    const finalStage = readStage(directory);
    assert.equal(finalStage.archiveDigest, state.archiveDigest);
    assert.equal(finalStage.dependencyLockDigest, state.dependencyLockDigest);
    if (fixtureDirectory !== directory) {
      const finalFixture = readStage(fixtureDirectory);
      assert.equal(finalFixture.archiveDigest, fixture.archiveDigest);
      assert.equal(finalFixture.dependencyLockDigest, fixture.dependencyLockDigest);
    }
    if (generated) assert.equal(webDigest(join(artifact, "dist/web")), digest);
    if (upstreamCompiler)
      assert.deepEqual(readUpstreamCompiler(sourceFixture, state.revision), upstreamCompiler);
    if (driver) assert.equal(fileDigest(driver), chromiumDriverDigest);
    assert.equal(harnessDigest(lane, chromiumDriverDigest), harnessSourceDigest);
    const report = JSON.parse(readFileSync(reportFile, "utf8"));
    const registered = new Set(
      report.testResults
        .filter(({ assertionResults }) => assertionResults.length)
        .map(({ name }) => name),
    );
    const missing = expected.filter((file) => !registered.has(file));
    const collectedAll = missing.length === 0 && registered.size === expected.length;
    const complete = filters.length === 0 && collectedAll;
    const infrastructureFailures = outcome.infrastructureFailures ?? [
      "Missing Vitest run outcome.",
    ];
    if (outcome.reason === "interrupted")
      infrastructureFailures.push("Vitest run was interrupted.");
    if (selectedProject) {
      try {
        selectedProject.verify();
      } catch (error) {
        infrastructureFailures.push(error.message);
      }
    }
    const exitCode =
      Number(process.exitCode ?? 0) ||
      (report.success && collectedAll && !infrastructureFailures.length ? 0 : 1);
    const rnbaseUi = {
      target,
      lane,
      revision: state.revision,
      profile: state.profile,
      versions: fixture.versions,
      webDigest: generated ? digest : undefined,
      archiveDigest: state.archiveDigest,
      dependencyLockDigest: fixture.dependencyLockDigest,
      fixtureArchiveDigest: fixture.archiveDigest,
      artifactDependencyLockDigest: state.dependencyLockDigest,
      compiler: generated ? state.compiler : undefined,
      upstreamCompiler,
      nodeVersion: process.version,
      harnessSourceDigest,
      chromiumDriverDigest,
      browserCapabilities: lane === "chromium" ? browser.capabilities : undefined,
      workerCount: config.test.maxWorkers,
      infrastructureFailures,
      vitestRunReason: outcome.reason,
      inventory: { available: files.length, selected: expected.length, collected: registered.size },
      complete,
      exitCode,
      ...(project ? { environment: project === "docs" ? "node" : lane } : {}),
      ...selectedProject?.evidence(),
    };
    writeFileSync(reportFile, JSON.stringify({ ...report, rnbaseUi }));
    console.log(
      `Collected ${registered.size}/${expected.length} files, ${report.numPassedTests} passed, ${report.numFailedTests} failed, ${report.numPendingTests} skipped.\nCase report: ${reportFile}`,
    );
    assert.deepEqual(missing, [], "Uncollected or empty upstream fixtures.");
    assert.equal(registered.size, expected.length, "Unexpected collected files.");
    if (exitCode) process.exitCode = exitCode;
  } finally {
    await browser?.close();
  }
}
