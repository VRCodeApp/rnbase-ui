import { readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { generatedWebResolution, launchCamoufox } from "@-/dev.improve.rnbase-ui.testing.web";
import { launchChromium } from "@-/dev.improve.rnbase-ui.testing.web";
import {
  files,
  harness,
  isInside,
  isTestSource,
  referenceResolution,
  relativeImport,
  upstream,
  upstreamSource,
  upstreamUtils,
} from "@-/dev.improve.rnbase-ui.testing.web";
import { viteOptions } from "@-/dev.improve.rnbase-ui.testing.web";
import { auditFixtureCases, auditRetainedCases, collectFixtureCases } from "#fixture-cases";
import { fixtureRunner } from "#fixture-runner";
import { startFixtureSite } from "#fixture-site";
import { stageRuntime, upstreamRequire, webRequire } from "#stage";
import { screenshotFiles } from "#visual-diff";

const { createVitest, startVitest } = await import(
  pathToFileURL(webRequire.resolve("vitest/node")).href
);
const matchTests = "**/*.test.{js,mjs,ts,tsx,mts,cts}";
// Run installed code through the resolver so React peers share the test renderer's instance.
const packedModules = { deps: { inline: [/\/node_modules\/@rnbase-ui\/(?:react|utils)\//] } };

function utilityResolution(artifact) {
  const plugin = generatedWebResolution(artifact);
  const fixture = (file) => isInside(file, upstreamUtils) && isTestSource(file);
  return {
    ...plugin,
    resolveId(source, importer, options) {
      const candidate = importer && relativeImport(source, importer);
      if (candidate && fixture(candidate)) return undefined;
      if (/^use-sync-external-store(?:\/|$)/.test(source)) {
        // The shim's CommonJS entry requires React from its own installation.
        return this.resolve(source, join(harness, "vite-options.mjs"), {
          ...options,
          skipSelf: true,
        });
      }
      return plugin.resolveId.call(this, source, importer, options);
    },
    load(id) {
      if (fixture(id.split("?")[0])) return undefined;
      return plugin.load(id);
    },
  };
}

export async function runRuntime(lane, run, { auditOnly = false, originalOnly = false } = {}) {
  const docs = lane === "docs";
  const browserLane = docs ? "jsdom" : lane.slice("utils-".length);
  const root = docs ? join(upstream, "docs") : upstreamUtils;
  const tests = files(root, matchTests).filter(
    (file) => !relative(root, file).split(sep).includes("node_modules"),
  );
  if (tests.length === 0) throw new Error(`No upstream runtime fixtures found in ${root}.`);
  const browser =
    browserLane === "browser"
      ? await launchCamoufox({ enableLateImportMaps: true })
      : browserLane === "chromium"
        ? await launchChromium({ runDirectory: run.directory })
        : undefined;
  try {
    Object.assign(process.env, {
      TZ: "UTC",
      VITEST_ENV: docs ? "node" : browserLane === "browser" ? "firefox" : browserLane,
      RNBASE_UI_WEB_LANE: browserLane,
      RNBASE_UI_WEB_RUN_DIRECTORY: run.directory,
      RNBASE_UI_CAMOUFOX_ENDPOINT: browserLane === "browser" ? browser.wsEndpoint() : "",
      RNBASE_UI_CHROMIUM_ENDPOINT: browserLane === "chromium" ? browser.wsEndpoint() : "",
      RNBASE_UI_WEB_FILTERS: "[]",
    });
    const config = await viteOptions(docs ? "docs" : "utils", tests, referenceResolution());
    config.cacheDir = join(run.directory, `${lane}-vite-cache`);
    // Preserve the module boundaries required by upstream's React 17 fixture.
    config.optimizeDeps = { exclude: ["@base-ui/utils", "@rnbase-ui/react", "@rnbase-ui/utils"] };
    if (browserLane === "browser") {
      // Match the Playwright provider preference when connecting to a Camoufox server.
      config.test.browser.importMapMocks = true;
    }
    config.test.retry = process.env.CI ? 1 : 0;
    if (docs) {
      config.test.environment = "node";
      config.test.env.VITEST_ENV = "node";
      config.oxc = { jsx: { runtime: "automatic" } };
    }
    if (originalOnly) {
      config.cacheDir = join(run.directory, `${lane}-original-vite-cache`);
      return await runVitest(`${lane}-original`, run, tests, config, browser, startVitest);
    }
    const reference = await collectFixtureCases(run, lane, tests, config, createVitest);
    if (auditOnly) return auditRetainedCases(run, lane, reference);
    config.plugins = [
      utilityResolution(browserLane === "jsdom" ? run.artifact : stageRuntime(run, lane)),
    ];
    config.test.server = packedModules;
    if (config.test.browser) {
      // Import-map mock keys lack the `?v=` hash Vite adds to installed modules,
      // so mocks such as React 17's `safeReact` miss. Playwright's routes match the path.
      config.test.browser.importMapMocks = false;
    }
    return await runVitest(lane, run, tests, config, browser, startVitest, reference);
  } finally {
    await browser?.close();
  }
}

export async function runFixtures(lane, run, { collectOnly = false } = {}) {
  const reference = lane.startsWith("regressions-reference");
  const visual = lane.startsWith("regressions");
  const suite = visual ? "regressions" : "e2e";
  const defaultTimeout = (process.env.CIRCLECI === "true" ? 4 : 2) * 1000;
  const testTimeout =
    suite === "e2e"
      ? Number(process.env.RNBASE_UI_E2E_TIMEOUT_MS ?? defaultTimeout)
      : defaultTimeout;
  if (!Number.isInteger(testTimeout) || testTimeout < 1)
    throw new Error("RNBASE_UI_E2E_TIMEOUT_MS must be a positive integer.");
  const screenshotDirectory = visual ? join(run.directory, `${lane}-screenshots`) : undefined;
  const testFile = join(upstream, "test", suite, "index.test.ts");
  const config = {
    root: upstream,
    cacheDir: join(run.directory, `${lane}-test-cache`),
    resolve: { alias: { "@base-ui/react": upstreamSource, "@base-ui/utils": upstreamUtils } },
    test: {
      name: lane,
      include: [`test/${suite}/index.test.ts`],
      environment: "node",
      globals: true,
      sequence: { hooks: "list" },
      taskTitleValueFormatTruncate: 4096,
      setupFiles: [join(upstream, "test/setupVitest.ts")],
      testTimeout,
      env: { VITEST: "true", VITEST_ENV: "node" },
    },
  };
  const { createVitest: upstreamCreateVitest, startVitest: upstreamRunner } = await import(
    pathToFileURL(upstreamRequire.resolve("vitest/node")).href
  );
  const originalCases = visual
    ? undefined
    : await collectFixtureCases(run, lane, [testFile], config, upstreamCreateVitest);
  if (collectOnly) return originalCases;
  const site = await startFixtureSite(suite, run, reference);
  try {
    const browser = await launchChromium({
      disableBackForwardCache: !visual,
      disableFontRenderHinting: visual,
    });
    try {
      const resolution = generatedWebResolution(run.artifact);
      const fixtureResolution = {
        ...resolution,
        resolveId(source, importer, options) {
          const candidate = importer && relativeImport(source, importer);
          if (
            /^@(?:base-ui|rnbase-ui)\//.test(source) ||
            (candidate && isInside(candidate, upstreamUtils))
          ) {
            return resolution.resolveId.call(this, source, importer, options);
          }
          return undefined;
        },
      };
      const packedConfig = {
        ...config,
        resolve: reference ? config.resolve : undefined,
        plugins: [
          fixtureRunner(testFile, site, browser, run.directory, screenshotDirectory),
          ...(reference ? [] : [fixtureResolution]),
        ],
        test: { ...config.test, server: packedModules },
      };
      return await runVitest(
        lane,
        run,
        [testFile],
        packedConfig,
        browser,
        upstreamRunner,
        originalCases,
      );
    } finally {
      await browser.close();
    }
  } finally {
    await site.close();
  }
}

async function runVitest(lane, run, expected, config, browser, runner, reference) {
  const reportFile = join(run.directory, `${lane}.json`);
  await runner(
    [],
    { run: true, reporters: ["default", "json"], outputFile: { json: reportFile } },
    {
      ...config,
      configFile: false,
      test: {
        ...config.test,
        allowOnly: false,
        fsModuleCachePath: join(run.directory, `${lane}-module-cache`),
      },
    },
  );
  const result = JSON.parse(readFileSync(reportFile, "utf8"));
  const fixtureFiles = new Set(
    result.testResults
      .filter((file) => file.assertionResults.length)
      .map((file) => resolve(file.name)),
  );
  const missing = expected.filter((file) => !fixtureFiles.has(file));
  const assertions = result.testResults.flatMap((file) => file.assertionResults);
  const passed = assertions.filter(({ status }) => status === "passed").length;
  const failed = assertions.filter(({ status }) => status === "failed").length;
  const registered = assertions.length;
  const skipped = registered - passed - failed;
  const screenshots = lane.startsWith("regressions")
    ? verifyScreenshots(join(run.directory, `${lane}-screenshots`), assertions)
    : undefined;
  const stats = {
    files: fixtureFiles.size,
    expectedFiles: expected.length,
    registered,
    passed,
    failed,
    skipped,
    missing,
    screenshots,
  };
  console.log(`${lane}: ${JSON.stringify(stats)}\nCase report: ${reportFile}`);
  writeFileSync(
    reportFile,
    JSON.stringify({
      ...result,
      rnbaseUi: {
        ...run,
        lane,
        stats,
        browserCapabilities: browser?.capabilities,
        exitCode: process.exitCode ?? 0,
      },
    }),
  );
  if (reference) auditFixtureCases(run, lane, result.testResults, reference);
  if (missing.length || !registered)
    throw new Error(`Missing upstream test cases in ${missing.join(", ") || lane}.`);
}

function verifyScreenshots(root, assertions) {
  const pngs = screenshotFiles(root);
  for (const test of assertions) {
    if (test.status !== "passed") continue;
    const route = test.title.replace(/^creates screenshots of \//, "");
    const png = readFileSync(join(root, `${route}.png`));
    if (
      png.length < 24 ||
      png.readUInt32BE(0) !== 0x89504e47 ||
      !png.readUInt32BE(16) ||
      !png.readUInt32BE(20)
    ) {
      throw new Error(`Invalid screenshot for ${test.title}.`);
    }
  }
  return pngs.length;
}
