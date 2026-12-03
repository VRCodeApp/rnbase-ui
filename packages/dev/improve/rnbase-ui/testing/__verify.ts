#!/usr/bin/env node
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { closeSync, openSync, readFileSync, renameSync, rmSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const workspace = fileURLToPath(new URL("../../../../../", import.meta.url));
const web = "@-/dev.improve.rnbase-ui.testing.web";
const failures: string[] = [];
const lanes = [
  "test:jsdom",
  "test:browser",
  "test:chromium",
  "reference:jsdom",
  "reference:browser",
  "reference:chromium",
] as const;
const reports = new Map<(typeof lanes)[number], string>();
const [mode, ...retainedReports] = process.argv.slice(2);

type WebReport = {
  success?: boolean;
  numFailedTests?: number;
  testResults: {
    status: string;
    message?: string;
    assertionResults: { status: string }[];
  }[];
  rnbaseUi?: {
    target?: string;
    lane?: string;
    revision?: string;
    exitCode?: number;
    dependencyRuntime?: string;
    webDigest?: string;
    vitestOutcome?: { reason: string; errors: string[] };
  };
};

if (mode && (mode !== "--web-reports" || retainedReports.length !== lanes.length)) {
  throw new Error(
    "Pass --web-reports followed by generated jsdom, Firefox, Chromium and reference jsdom, Firefox, Chromium reports.",
  );
}

const upstream = "repos/com/github/mui/base-ui";
const [gitlink, indexedPath] = execFileSync("git", ["ls-files", "--stage", "--", upstream], {
  cwd: workspace,
  encoding: "utf8",
})
  .trimEnd()
  .split("\t");
const revision = /^160000 ([0-9a-f]+) 0$/.exec(gitlink)?.[1];
if (!revision || indexedPath !== upstream) {
  throw new Error(`The upstream gitlink is missing from the workspace index: ${upstream}`);
}

if (mode) {
  lanes.forEach((script, index) => recordReport(script, retainedReports[index]));
} else {
  for (const check of [
    `${web}#test:parity`,
    `${web}#test:freeze`,
    "test:rn:host",
    "test:rn:native",
    "@-/dev.improve.rnbase-ui.testing.native#typecheck",
    "test:rn:native-conformance",
    "test:rn:native-utils",
    "test:rn:native-e2e",
    "@-/dev.improve.rnbase-ui.testing.native-conformance#typecheck",
    "test:rn:metro",
    "test:rn:types",
    "test:rn:native-react-types",
    "test:rn:exports",
    "@-/dev.improve.rnbase-ui.testing.integration#test",
  ]) {
    await run(check);
  }

  const webEnvironment = { ...process.env };
  for (const script of lanes) {
    const { report, code } = await run(`${web}#${script}`, webEnvironment, false);
    const accepted = recordReport(script, report, code);
    if (accepted) {
      const { file, rnbaseUi } = accepted;
      webEnvironment.RNBASE_UI_WEB_RUNTIME ??= rnbaseUi.dependencyRuntime;
      if (script === "test:jsdom" && rnbaseUi.webDigest) {
        webEnvironment.RNBASE_UI_WEB_PACKAGE = join(dirname(file), "package");
      }
    }
  }
}

for (const [name, generated, reference, filename] of [
  ["Firefox", "test:browser", "reference:browser", "audit.json"],
  ["Chromium", "test:chromium", "reference:chromium", "audit-chromium.json"],
] as const) {
  const pair = ["test:jsdom", generated, "reference:jsdom", reference] as const;
  const input = pair.map((lane) => reports.get(lane));
  if (input.every((report) => report !== undefined)) {
    await audit(name, input, filename);
  }
}

if (!mode) {
  await run("@-/dev.improve.rnbase-ui.testing.version-matrix#test");
}
if (failures.length) {
  console.error(`Failed checks: ${failures.join(", ")}`);
  process.exitCode = 1;
}

function recordReport(
  script: (typeof lanes)[number],
  report: string | undefined,
  processCode?: number | null,
) {
  if (report) {
    const file = resolve(report);
    let data: WebReport;
    try {
      data = JSON.parse(readFileSync(file, "utf8"));
    } catch (error) {
      console.error(`Cannot read report ${file}: ${String(error)}`);
      failures.push(`${script} report`);
      return;
    }
    const { rnbaseUi } = data;
    const [kind, lane] = script.split(":");
    const target = kind === "test" ? "generated" : "reference";
    if (rnbaseUi?.target !== target || rnbaseUi.lane !== lane) {
      console.error(
        `Expected a ${target} ${lane} report in ${file}. Received ${rnbaseUi?.target ?? "unknown target"} ${rnbaseUi?.lane ?? "unknown lane"}.`,
      );
    } else if (rnbaseUi.revision !== revision) {
      console.error(
        `Expected the indexed upstream revision ${revision} in ${file}. Received ${rnbaseUi.revision ?? "no revision"}.`,
      );
    } else if (processCode !== undefined && processCode !== rnbaseUi.exitCode) {
      console.error(
        `Process exit ${processCode} disagrees with reported exit ${rnbaseUi.exitCode} in ${file}.`,
      );
    } else if (rnbaseUi.exitCode !== 0 && rnbaseUi.exitCode !== 1) {
      console.error(`Unexpected report exit ${rnbaseUi.exitCode} in ${file}.`);
    } else if (
      data.testResults.some(({ assertionResults }) =>
        assertionResults.some(({ status }) => status === "pending"),
      )
    ) {
      console.error(`Unfinished tests in ${file}.`);
    } else if (
      rnbaseUi.vitestOutcome &&
      (rnbaseUi.vitestOutcome.reason !== (rnbaseUi.exitCode === 0 ? "passed" : "failed") ||
        !Array.isArray(rnbaseUi.vitestOutcome.errors) ||
        rnbaseUi.vitestOutcome.errors.length)
    ) {
      console.error(
        `Unexpected Vitest run outcome in ${file}: ${JSON.stringify(rnbaseUi.vitestOutcome)}.`,
      );
    } else if (target === "reference" && !hasReferenceOutcome(data, rnbaseUi.exitCode, file)) {
      failures.push(`${script} report`);
      return;
    } else {
      reports.set(script, file);
      return { file, rnbaseUi };
    }
  }
  failures.push(`${script} report`);
}

function hasReferenceOutcome(report: WebReport, exitCode: number, file: string) {
  const failed = report.testResults
    .flatMap(({ assertionResults }) => assertionResults)
    .filter(({ status }) => status === "failed").length;
  const success = exitCode === 0;
  if (
    report.success !== success ||
    report.numFailedTests !== failed ||
    (success ? failed !== 0 : failed === 0) ||
    report.testResults.some(
      ({ message, status, assertionResults }) =>
        message ||
        (status === "failed" && !assertionResults.some(({ status }) => status === "failed")),
    )
  ) {
    console.error(
      `Reference exit ${exitCode} is inconsistent with its test assertions in ${file}.`,
    );
    return false;
  }
  if (!success && !report.rnbaseUi?.vitestOutcome) {
    console.error(`Missing Vitest run outcome for a failed reference report in ${file}.`);
    return false;
  }
  return true;
}

async function audit(name: string, reports: string[], filename: string) {
  const output = join(dirname(reports[0]), filename);
  const pending = `${output}.${process.pid}.tmp`;
  try {
    const descriptor = openSync(pending, "w");
    let code: number | null;
    try {
      const child = spawn(
        process.execPath,
        [fileURLToPath(new URL("./web/__audit.mjs", import.meta.url)), ...reports],
        { cwd: workspace, stdio: ["ignore", descriptor, "inherit"] },
      );
      [code] = await once(child, "close");
    } finally {
      closeSync(descriptor);
    }
    const produced = statSync(pending).size > 0;
    if (produced) {
      renameSync(pending, output);
      console.log(`${name} conformance audit: ${output}`);
    } else {
      console.error(`${name} conformance audit did not write a report.`);
    }
    if (code !== 0 || !produced) failures.push(`${name} conformance audit`);
  } finally {
    rmSync(pending, { force: true });
  }
}

async function run(task: string, env = process.env, requireSuccess = true) {
  const child = spawn("vp", ["run", "--no-cache", task], {
    cwd: workspace,
    env,
    stdio: ["ignore", "pipe", "inherit"],
  });
  let line = "";
  let report: string | undefined;
  child.stdout.setEncoding("utf8").on("data", (data: string) => {
    process.stdout.write(data);
    line += data;
    const lines = line.split(/\r?\n/);
    line = lines.pop() ?? "";
    for (const completed of lines) {
      const match = /^Case report: (.+)$/.exec(completed.trim());
      if (match) {
        report = match[1];
      }
    }
  });
  const [code] = await once(child, "close");
  if (requireSuccess && code !== 0) {
    failures.push(task);
  }
  return { report, code };
}
