import { writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { availableParallelism, loadavg, release } from "node:os";
import { join } from "node:path";
import { launchChromium } from "@-/dev.improve.rnbase-ui.web-testing";
import MagicString from "magic-string";
import {
  benchmarkFilters,
  benchmarkReportTools,
  benchmarkTool,
  prepareBenchmark,
} from "#benchmark-build";
import { upstreamRequire } from "#stage";

async function interleavedRunner(endpoint) {
  const url = benchmarkTool("runner/runInterleaved.mjs");
  const ts = upstreamRequire("typescript");
  const hook = registerHooks({
    load(resolved, context, nextLoad) {
      const result = nextLoad(resolved, context);
      if (resolved !== url) return result;
      const code =
        typeof result.source === "string"
          ? result.source
          : Buffer.from(result.source).toString("utf8");
      const tree = ts.createSourceFile(url, code, ts.ScriptTarget.Latest, true);
      const launches = [];
      function visit(node) {
        if (ts.isCallExpression(node) && node.expression.getText(tree) === "chromium.launch") {
          launches.push(node);
        }
        ts.forEachChild(node, visit);
      }
      visit(tree);
      if (launches.length !== 1)
        throw new Error("Expected one browser launch in the pinned benchmark runner.");
      const [launch] = launches;
      // The engine keeps its real pages, viewport, interactions and sampling.
      const source = new MagicString(code).overwrite(
        launch.getStart(tree),
        launch.getEnd(),
        `chromium.connectOverCDP(${JSON.stringify(endpoint)}, { isLocal: true, noDefaults: true, timeout: 60_000 })`,
      );
      return { ...result, source: source.toString() };
    },
  });
  try {
    return (await import(url)).runInterleaved;
  } finally {
    hook.deregister();
  }
}

function auditBenchmarks(cases, benchmarks) {
  const actual = new Set(benchmarks.map((benchmark) => benchmark.name));
  const failures = [];
  if (benchmarks.length !== cases.length || cases.some((name) => !actual.has(name))) {
    failures.push(
      `Expected ${cases.join(", ")}. The pinned runner registered ${[...actual].join(", ")}.`,
    );
  }
  for (const { name, error, sampling, samples } of benchmarks) {
    if (error) {
      failures.push(`${name}: ${error}`);
      continue;
    }
    const current = samples?.current?.["bench:paint"]?.length;
    const baseline = samples?.baseline?.["bench:paint"]?.length;
    if (!sampling || !current || current !== baseline || current < sampling.sampleSize) {
      failures.push(
        `${name}: missing paired paint samples (packed ${current}, upstream ${baseline}).`,
      );
    }
  }
  return failures;
}

export async function runBenchmark(run) {
  const receipt = await prepareBenchmark(run);
  const { benchmarkRunReportSchema, summarizeRun } = await benchmarkReportTools();
  const { BENCHMARK_LAUNCH_ARGS, BENCHMARK_VIEWPORT } = await import(
    benchmarkTool("launchArgs.mjs")
  );
  const directory = join(run.directory, "benchmark");
  const save = (name, data) => writeFileSync(join(directory, name), JSON.stringify(data, null, 2));
  let browser;
  try {
    browser = await launchChromium({ benchmark: true });
    const startedAt = Date.now();
    save("environment.json", {
      node: process.version,
      osRelease: release(),
      logicalCPUs: availableParallelism(),
      initialLoadAverage: loadavg(),
      viewport: BENCHMARK_VIEWPORT,
      reactProfiling: true,
      launcher: "isolated headless agent-browser",
      capabilities: browser.capabilities,
    });
    if (
      !browser.capabilities.exposesGC ||
      BENCHMARK_LAUNCH_ARGS.some(
        (arg) => !browser.capabilities.effectiveBenchmarkArgs.includes(arg),
      )
    ) {
      throw new Error("The dedicated browser lacks the pinned runner's benchmark flags.");
    }
    const measure = await interleavedRunner(browser.wsEndpoint());
    const { metrics, benchmarks, browserVersion } = await measure({
      buildsDir: receipt.buildsDir,
      benchFiles: receipt.fixtures,
      benchRefs: [{ variant: "current" }, { variant: "baseline", sha: run.revision }],
      launchArgs: [],
    });
    const report = {
      version: 2,
      generatedAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      head: { sha: run.archiveDigest },
      selection: { filters: benchmarkFilters },
      environment: {
        browser: `Chromium ${browserVersion}`,
        platform: process.platform,
        arch: process.arch,
        launchArgs: browser.capabilities.effectiveBenchmarkArgs,
      },
      builds: {
        current: { label: `Packed @rnbase-ui/react (${run.webDigest.slice(0, 8)})` },
        baseline: { sha: run.revision, label: "Pinned, packed @base-ui/react" },
      },
      metrics,
      benchmarks,
    };
    save("results.json", report);
    benchmarkRunReportSchema.parse(report);
    const summary = summarizeRun(report);
    const failures = auditBenchmarks(receipt.cases, benchmarks);
    save("analysis.json", { ...summary, failures, finalLoadAverage: loadavg() });
    console.log(
      `Smoke benchmarks: ${benchmarks.length} cases, ${failures.length} execution or case-audit failures, ${summary.regressions.length} local performance alarms.`,
    );
    if (failures.length) throw new Error(failures.join("\n"));
  } catch (error) {
    save("failure.json", { error: error.stack ?? String(error) });
    throw error;
  } finally {
    await browser?.close();
  }
}
