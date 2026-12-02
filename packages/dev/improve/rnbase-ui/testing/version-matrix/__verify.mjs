#!/usr/bin/env node
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  auditWebReports,
  runtimeFiles,
  upstreamRuntime,
  workspace,
} from "@-/dev.improve.rnbase-ui.testing.web";
import { inspectRuntimeOutcome } from "#outcome";
import { auditProjectPair, prepareDocsFixture, verificationScope } from "#projects";
import { assertFixtureCompatibility, prepare, readStage } from "#stage";
import { prepareUpstreamCompiler, readUpstreamCompiler } from "#upstream-compiler";

const lanes = ["jsdom", "chromium"];
const focusRemovalFile = "packages/dev/improve/rnbase-ui/testing/web/focus-removal.test.jsx";
const focusRemovalTitles = [
  "Dialog recovers focus when the focused child's ancestor is removed",
  "Popover recovers focus when the focused child's ancestor is removed",
  "keeps focus moved by the caller after removing a focused child",
  "cancels deferred recovery when a kept-mounted popup closes and reopens",
];

const { values } = parseArgs({
  options: {
    stage: { type: "string" },
    "compiler-stage": { type: "string" },
    references: { type: "string" },
    "projects-only": { type: "boolean" },
    "components-only": { type: "boolean" },
    "project-lanes": { type: "string" },
    "react18-only": { type: "boolean" },
    help: { type: "boolean", short: "h" },
  },
});

if (values.help) {
  console.log(
    "Verify the packed web React 18 and React Compiler matrix.\nOptions: --stage <react18-ci stage>, --compiler-stage <compiler stage>, --references <component report receipt>, --react18-only, --projects-only, --project-lanes <nonbrowser|chromium>, --components-only",
  );
} else {
  verify();
}

function verify() {
  const scope = verificationScope(values);
  const stage = values.stage ? resolve(values.stage) : prepare("react18-ci");
  const base = readStage(stage);
  assert.equal(base.profile, "react18-ci", "The matrix requires a react18-ci stage.");
  const archive = join(stage, "rnbase-ui.tgz");
  const directory = mkdtempSync(join(stage, "verification-"));
  const summaryFile = join(directory, "summary.json");
  const runner = fileURLToPath(import.meta.resolve("#runner"));
  let frozenRunner;
  const replay = values.references
    ? JSON.parse(readFileSync(values.references, "utf8"))
    : undefined;
  const summary = {
    revision: base.revision,
    archive,
    archiveDigest: base.archiveDigest,
    webDigest: base.webDigest,
    includesCompiler: !values["react18-only"],
    scope,
    profiles: {
      "react18-ci": { directory: stage, dependencyLockDigest: base.dependencyLockDigest },
    },
    references: {},
    generatedReports: {},
    checks: [],
  };

  function resolveFixtures(consumer, retained) {
    const artifact = readStage(consumer);
    if (!retained) return { directory: consumer, state: artifact, references: {} };
    const directory = resolve(retained.stage);
    const state = readStage(directory);
    assertFixtureCompatibility(artifact, state);
    const references = {};
    for (const lane of scope.components ? lanes : []) {
      if (!retained[lane]) continue;
      references[lane] = verifyRuntimeOutcome(retained[lane], state, "reference", lane, state);
    }
    summary.references[artifact.profile] = references;
    summary.profiles[`${artifact.profile}-fixtures`] = {
      directory,
      archiveDigest: state.archiveDigest,
      dependencyLockDigest: state.dependencyLockDigest,
    };
    return { directory, state, references };
  }

  const react18Fixtures = resolveFixtures(stage, replay);

  function save() {
    const pending = `${summaryFile}.tmp`;
    writeFileSync(pending, JSON.stringify(summary, null, 2) + "\n");
    renameSync(pending, summaryFile);
  }

  function check(name, action, evidence = {}) {
    const record = { name, ...evidence, status: "running" };
    summary.checks.push(record);
    save();
    console.log(`Version matrix ${name}`);
    try {
      const result = action();
      record.status = "passed";
      return result;
    } catch (error) {
      record.status = "failed";
      record.error = error instanceof Error ? error.message : String(error);
      console.error(record.error);
      process.exitCode = 1;
    } finally {
      save();
    }
  }

  function stageProfile(profile, retained) {
    const directory = retained ? resolve(retained) : prepare(profile, archive);
    const state = readStage(directory);
    assert.equal(state.profile, profile);
    assert.equal(state.archiveDigest, base.archiveDigest, `${profile} archive changed.`);
    assert.equal(state.webDigest, base.webDigest, `${profile} compiled web artifact changed.`);
    summary.profiles[profile] = { directory, dependencyLockDigest: state.dependencyLockDigest };
    return directory;
  }

  function invoke(args, runDirectory, fixtures, project, docsFixture) {
    if (runDirectory && !frozenRunner) {
      const lock = join(workspace, "pnpm-lock.yaml");
      const dependencyLockDigest = reportDigest(readFileSync(lock));
      const deployment = join(directory, "harness");
      const sourceRequire = createRequire(import.meta.url);
      const deployedRequire = createRequire(join(deployment, "package.json"));
      const originalManifest = readFileSync(new URL("./package.json", import.meta.url));
      const { name } = JSON.parse(originalManifest);
      const manifests = [
        "@-/dev.improve.rnbase-ui.testing.web",
        "@-/dev.improve.rnbase-ui.testing.integration",
      ].map((library) => [
        library,
        readFileSync(join(dirname(sourceRequire.resolve(library)), "package.json")),
      ]);
      execFileSync(
        "pnpm",
        [
          "--filter",
          name,
          "deploy",
          "--legacy",
          "--prefer-offline",
          "--frozen-lockfile",
          "--ignore-scripts",
          deployment,
        ],
        { cwd: workspace, stdio: "inherit" },
      );
      assert.equal(
        reportDigest(readFileSync(lock)),
        dependencyLockDigest,
        "Workspace lock changed while freezing the matrix harness.",
      );
      // Deploy adds injection metadata. Retain the original manifest bytes in
      // the source checksum while keeping its installed dependency graph.
      for (const [destination, bytes] of [
        [deployment, originalManifest],
        ...manifests.map(([library, bytes]) => [dirname(deployedRequire.resolve(library)), bytes]),
      ]) {
        const pending = join(destination, "package.original.json");
        writeFileSync(pending, bytes);
        renameSync(pending, join(destination, "package.json"));
      }
      // The deployed workspace libraries omit their dev dependencies. Their
      // static browser helper imports use the already isolated CI fixture graph.
      const fixtureRequire = createRequire(join(stage, "package.json"));
      for (const name of ["playwright", "@vitest/browser-playwright"]) {
        const link = join(deployment, "node_modules", name);
        if (existsSync(link)) continue;
        mkdirSync(dirname(link), { recursive: true });
        symlinkSync(dirname(fixtureRequire.resolve(`${name}/package.json`)), link, "junction");
      }
      frozenRunner = join(deployment, "__run.mjs");
      summary.harness = { directory: deployment, dependencyLockDigest };
      save();
    }
    const result = spawnSync(process.execPath, [runDirectory ? frozenRunner : runner, ...args], {
      env: {
        ...process.env,
        RNBASE_UI_WEB_SOURCE_WORKSPACE: workspace,
        RNBASE_UI_WEB_WORKERS: process.env.RNBASE_UI_WEB_WORKERS ?? "1",
        RNBASE_UI_MATRIX_RUN_DIRECTORY: runDirectory ?? "",
        RNBASE_UI_MATRIX_FIXTURE_STAGE: fixtures ?? "",
        RNBASE_UI_MATRIX_PROJECT: project ?? "",
        RNBASE_UI_MATRIX_DOCS_FIXTURE: docsFixture ?? "",
      },
      stdio: "inherit",
    });
    if (result.error) throw result.error;
    return result;
  }

  function verifyProjects(profile, consumer, fixtures) {
    if (!scope.docs && !scope.utilityLanes.length) return;
    const state = readStage(consumer);
    const projects = [];
    if (scope.docs) {
      const docsDirectory = join(directory, `${profile}-docs-fixture`);
      const docs = check(
        `${profile} prepare docs dependencies`,
        () => prepareDocsFixture(docsDirectory, fixtures.directory, fixtures.state),
        { fixture: docsDirectory },
      );
      if (docs) projects.push({ project: "docs", lane: "jsdom", fixture: docs, docsDirectory });
    }
    for (const lane of scope.utilityLanes) {
      projects.push({ project: "utils", lane, fixture: fixtures.state });
    }
    for (const { project, lane, fixture, docsDirectory } of projects) {
      const name = `${profile}-${project}-${project === "docs" ? "node" : lane}`;
      const reports = {};
      for (const target of ["reference", "generated"]) {
        const runDirectory = join(directory, `${name}-${target}`);
        const generated = target === "generated";
        reports[target] = join(runDirectory, "results.json");
        check(
          `${name} ${target}`,
          () => {
            const result = invoke(
              [target, generated ? consumer : fixtures.directory, lane],
              runDirectory,
              generated ? fixtures.directory : undefined,
              project,
              docsDirectory,
            );
            assert.equal(result.status, 0, `${name} ${target} failed. See ${reports[target]}.`);
          },
          { report: reports[target] },
        );
      }
      check(
        `${name} case audit`,
        () =>
          auditProjectPair(
            directory,
            name,
            reports.reference,
            reports.generated,
            project,
            lane,
            fixture,
            state,
          ),
        { report: join(directory, `${name}-case-audit.json`) },
      );
    }
  }

  function invokeCheck(name, ...args) {
    return check(name, () => {
      assert.equal(invoke(args).status, 0, `${name} failed.`);
      return true;
    });
  }

  function runLane(profile, consumer, target, lane, fixtures) {
    const name = `${profile}-${target}-${lane}`;
    const runDirectory = join(directory, name);
    const reportFile = join(runDirectory, "results.json");
    check(
      name,
      () => {
        const result = invoke([target, consumer, lane], runDirectory, fixtures?.directory);
        const state = readStage(consumer);
        const evidence = verifyRuntimeOutcome(
          reportFile,
          state,
          target,
          lane,
          fixtures?.state ?? state,
          result.status,
        );
        if (target === "generated") {
          assert.equal(state.archiveDigest, base.archiveDigest);
        } else {
          (summary.references[profile] ??= {})[lane] = evidence;
        }
      },
      { report: reportFile },
    );
    return reportFile;
  }

  function verifyProfile(profile, consumer, fixtures, retained, baseline) {
    const references = {};
    const generated = {};
    const generatedReports = (summary.generatedReports[profile] = {});
    for (const lane of lanes) {
      references[lane] =
        fixtures.references[lane]?.report ??
        runLane(profile, fixtures.directory, "reference", lane);
      if (retained?.[lane]) {
        const reportFile = resolve(retained[lane]);
        generated[lane] = reportFile;
        check(
          `${profile}-generated-${lane} replay`,
          () => {
            const artifact = readStage(consumer);
            verifyRuntimeOutcome(reportFile, artifact, "generated", lane, fixtures.state);
          },
          { report: reportFile },
        );
      } else {
        generated[lane] = runLane(profile, consumer, "generated", lane, fixtures);
      }
      try {
        generatedReports[lane] = {
          report: generated[lane],
          reportDigest: reportDigest(readFileSync(generated[lane])),
        };
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
    const auditFile = join(directory, `${profile}-case-audit.json`);
    check(
      `${profile} case audit`,
      () => {
        for (const reference of [
          ...Object.values(fixtures.references),
          ...Object.values(generatedReports),
        ]) {
          assert.equal(
            reportDigest(readFileSync(reference.report)),
            reference.reportDigest,
            "Retained runtime report changed.",
          );
        }
        const audit = auditWebReports([
          generated.jsdom,
          generated.chromium,
          references.jsdom,
          references.chromium,
        ]);
        const artifact = readStage(consumer);
        if (baseline) {
          for (const lane of lanes) {
            const { report } = readRuntimeReport(
              references[lane],
              fixtures.state,
              "reference",
              lane,
            );
            assert.deepEqual(
              report.rnbaseUi.upstreamCompiler,
              baseline,
              `${lane}: upstream compiler build changed.`,
            );
          }
        }
        const chromium = [
          readRuntimeReport(generated.chromium, artifact, "generated", "chromium", fixtures.state),
          readRuntimeReport(references.chromium, fixtures.state, "reference", "chromium"),
        ].map(({ report }) => report.rnbaseUi);
        for (const field of [
          "chromiumDriverDigest",
          "harnessSourceDigest",
          "nodeVersion",
          "workerCount",
        ]) {
          if (!chromium[0][field] || chromium[0][field] !== chromium[1][field]) {
            audit.problems.push(
              `chromium: generated and reference ${field} differ or are missing.`,
            );
          }
        }
        const cases = new Map(audit.cases.map((candidate) => [candidate.name, candidate]));
        for (const title of focusRemovalTitles) {
          const name = `${focusRemovalFile} > ${title}`;
          const candidate = cases.get(name);
          if (candidate?.jsdom !== "passed")
            audit.problems.push(`jsdom: required local case did not pass: ${name}`);
          if (candidate?.browser !== "passed")
            audit.problems.push(`chromium: required local case did not pass: ${name}`);
        }
        writeFileSync(auditFile, JSON.stringify(audit, null, 2) + "\n");
        assert.equal(
          audit.problems.length,
          0,
          `${profile} case audit found ${audit.problems.length} problems.`,
        );
      },
      { report: auditFile },
    );
  }

  save();
  console.log(`Version matrix summary: ${summaryFile}`);
  console.log(`Verification scope: ${JSON.stringify(scope)}`);
  if (scope.components) {
    const consumer = check("prepare React 18 consumer", () => stageProfile("react18"));
    if (consumer) {
      invokeCheck("React 18 packed consumer", "consumer", consumer);
      invokeCheck("React 18 public declarations", "types", consumer, "public");
    }
    invokeCheck("Upstream CI declarations", "types", stage);
    invokeCheck("React 18 packed positioning mock identity", "mock-identity", stage);
    verifyProfile(base.profile, stage, react18Fixtures, replay?.generated);
  }
  verifyProjects(base.profile, stage, react18Fixtures);

  if (!values["react18-only"]) {
    const retained = replay?.compiler?.generated;
    const retainedStage = values["compiler-stage"] ?? retained?.stage;
    const compiler = check("prepare React Compiler consumer", () =>
      stageProfile("compiler", retainedStage),
    );
    const compiled =
      compiler &&
      (readStage(compiler).compiler ||
        invokeCheck("Transform generated web source", "compile", compiler));
    if (compiled) {
      const state = readStage(compiler);
      summary.profiles.compiler.webDigest = state.compiler.webDigest;
      summary.profiles.compiler.transformed = state.compiler.transformed.length;
      if (scope.components)
        invokeCheck("Compiler packed positioning mock identity", "mock-identity", compiler);
      const fixture = replay?.compiler ? resolve(replay.compiler.stage) : compiler;
      const baseline = check("Upstream React Compiler build", () => {
        const frozen = readStage(fixture);
        assertFixtureCompatibility(state, frozen);
        return existsSync(join(fixture, "upstream-compiler.json"))
          ? readUpstreamCompiler(fixture, state.revision)
          : prepareUpstreamCompiler(fixture, frozen);
      });
      if (baseline) {
        summary.profiles.compiler.upstream = baseline;
        const fixtures = resolveFixtures(compiler, replay?.compiler);
        if (scope.components) verifyProfile("compiler", compiler, fixtures, retained, baseline);
        verifyProjects("compiler", compiler, fixtures);
      }
    }
  }
  check("Verify authoritative archive", () => {
    const state = readStage(stage);
    assert.equal(state.archiveDigest, base.archiveDigest);
    assert.equal(state.dependencyLockDigest, base.dependencyLockDigest);
  });
  console.log(`Version matrix summary: ${summaryFile}`);
}

function readRuntimeReport(path, artifact, target, lane, fixture = artifact) {
  const contents = readFileSync(path);
  const report = JSON.parse(contents.toString("utf8"));
  const metadata = report.rnbaseUi;
  assert.equal(metadata.revision, artifact.revision);
  assert.equal(metadata.archiveDigest, artifact.archiveDigest);
  assert.equal(metadata.dependencyLockDigest, fixture.dependencyLockDigest);
  assert.deepEqual(metadata.versions, fixture.versions);
  assert.equal(metadata.profile, artifact.profile);
  assert.equal(metadata.target, target);
  assert.equal(metadata.lane, lane);
  assert.ok(metadata.complete, `${path} did not collect its full inventory.`);
  if (target === "generated") {
    assert.equal(metadata.webDigest, artifact.compiler?.webDigest ?? artifact.webDigest);
    assert.equal(metadata.artifactDependencyLockDigest, artifact.dependencyLockDigest);
    assert.equal(metadata.fixtureArchiveDigest, fixture.archiveDigest);
  }
  if (target === "reference" && artifact.profile === "compiler") {
    assert.equal(
      metadata.upstreamCompiler?.revision,
      artifact.revision,
      `${path} lacks the compiled upstream reference.`,
    );
  }
  if (lane === "chromium") {
    for (const field of ["chromiumDriverDigest", "harnessSourceDigest"]) {
      assert.match(metadata[field] ?? "", /^[a-f0-9]{64}$/, `${path} lacks ${field}.`);
    }
    assert.ok(
      Number.isInteger(metadata.workerCount) && metadata.workerCount > 0,
      `${path} lacks a Chromium worker count.`,
    );
  }
  return { report, reportDigest: reportDigest(contents) };
}

function reportDigest(contents) {
  return createHash("sha256").update(contents).digest("hex");
}

function verifyRuntimeOutcome(path, artifact, target, lane, fixture, liveStatus) {
  const { report, reportDigest } = readRuntimeReport(path, artifact, target, lane, fixture);
  const files = target === "generated" ? runtimeFiles : upstreamRuntime;
  const outcome = inspectRuntimeOutcome(report, target, files, liveStatus);
  return { report: path, reportDigest, ...outcome };
}
