import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readManifest } from "@-/dev.improve.rnbase-ui.testing.web";
import { startFixtureSite } from "#fixture-site";
import { screenReaderEvidence } from "#screen-reader-report";
import { upstreamRequire } from "#stage";

export const hasDisposableWindowsDesktop =
  process.platform === "win32" &&
  ((process.env.CI === "true" && process.env.RUNNER_ENVIRONMENT === "github-hosted") ||
    process.env.RNBASE_UI_DISPOSABLE_NVDA_DESKTOP === "1");

function bin(dependency, name) {
  const root = dirname(upstreamRequire.resolve(`${dependency}/package.json`));
  return join(root, readManifest(root).bin[name]);
}

export function runNode(args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { stdio: "inherit", ...options });
    child.once("error", reject);
    child.once("close", (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`Node exited with ${signal ?? code}: ${args[0]}`));
    });
  });
}

export async function runScreenReader(lane, run) {
  const list = lane === "screen-reader-list";
  const reportPath = join(run.directory, `${lane}.json`);
  let site;
  let executionError;
  try {
    if (!list) {
      if (!hasDisposableWindowsDesktop) {
        throw new Error(
          "The upstream NVDA suite requires headed Chrome on a disposable Windows desktop.",
        );
      }
      site = await startFixtureSite("e2e", run);
      await runNode([bin("@guidepup/setup", "guidepup"), "install"]);
    }
    await runNode(
      [
        bin("@playwright/test", "playwright"),
        "test",
        "--config",
        fileURLToPath(import.meta.resolve("#screen-reader-config")),
        ...(list ? ["--list"] : []),
      ],
      {
        env: {
          ...process.env,
          RNBASE_UI_SCREEN_READER_URL: site?.baseURL ?? "",
          RNBASE_UI_SCREEN_READER_OUTPUT: join(run.directory, "screen-reader-results"),
          RNBASE_UI_SCREEN_READER_REPORT: reportPath,
        },
      },
    );
  } catch (error) {
    executionError = error;
  } finally {
    await site?.close();
  }
  const report = existsSync(reportPath) ? JSON.parse(readFileSync(reportPath, "utf8")) : undefined;
  const evidence = screenReaderEvidence(report);
  writeFileSync(
    reportPath,
    JSON.stringify({
      ...report,
      rnbaseUi: {
        ...run,
        lane,
        collectionOnly: list,
        ...evidence,
        passed: !list && !executionError && evidence.passed,
        executionError: executionError?.message,
      },
    }),
  );
  console.log(`Case report: ${reportPath}`);
  if (executionError) throw executionError;
  if (!evidence.registered)
    throw new Error("Playwright collected no upstream screen-reader cases.");
  if (!list && !evidence.passed) {
    throw new Error(
      "All eight upstream Chrome/NVDA cases must run and pass on their first attempt.",
    );
  }
  console.log(
    `${lane}: ${evidence.registered} registered, ${list ? "collection only" : JSON.stringify(report.stats)}.`,
  );
}
