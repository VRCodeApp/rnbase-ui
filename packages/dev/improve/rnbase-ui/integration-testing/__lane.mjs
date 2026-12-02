#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { upstream } from "@-/dev.improve.rnbase-ui.web-testing";
import { verifyConsumer } from "#consumer";
import { runScreenReader } from "#screen-reader";

const [lane, fixture] = process.argv.slice(2);
const run = JSON.parse(readFileSync(fixture, "utf8"));
process.chdir(upstream);

if (lane === "consumer") {
  verifyConsumer(run);
} else if (lane === "upstream-lint-rules") {
  const { verifyUpstreamLintRules } = await import("#upstream-lint-rules");
  await verifyUpstreamLintRules(run);
} else if (lane === "benchmark-build") {
  const { buildBenchmark } = await import("#benchmark-build");
  await buildBenchmark(run);
} else if (lane === "benchmark") {
  const { runBenchmark } = await import("#benchmark");
  await runBenchmark(run);
} else if (lane.startsWith("screen-reader")) {
  await runScreenReader(lane, run);
} else if (lane === "regressions-diff") {
  const { compareScreenshots } = await import("#visual-diff");
  compareScreenshots(run);
} else {
  const { runFixtures, runRuntime } = await import("#vitest-lanes");
  if (lane === "e2e" || lane.startsWith("regressions")) await runFixtures(lane, run);
  else if (lane === "utils-browser-original")
    await runRuntime("utils-browser", run, { originalOnly: true });
  else if (lane.endsWith("-audit")) await runRuntime(lane.slice(0, -6), run, { auditOnly: true });
  else await runRuntime(lane, run);
}
