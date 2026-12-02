import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { upstream } from "@-/dev.improve.rnbase-ui.testing.web";

const testDir = join(upstream, "test/screen-reader");
const { default: imported } = await import(
  pathToFileURL(join(testDir, "playwright.config.ts")).href
);
// Playwright can load the upstream TypeScript config as CommonJS.
const config = imported.default ?? imported;
if (
  config.use?.headless !== false ||
  config.workers !== 1 ||
  config.projects?.length !== 1 ||
  config.projects[0].name !== "chromium" ||
  (process.env.CI && config.projects[0].use.channel !== "chrome")
) {
  throw new Error("The upstream Guidepup configuration must use headed Chrome and one worker.");
}
const baseURL = process.env.RNBASE_UI_SCREEN_READER_URL;

export default {
  ...config,
  testDir,
  outputDir: process.env.RNBASE_UI_SCREEN_READER_OUTPUT,
  reporter: [["list"], ["json", { outputFile: process.env.RNBASE_UI_SCREEN_READER_REPORT }]],
  use: { ...config.use, baseURL, trace: "retain-on-failure" },
  // The integration launcher serves the built artifact during the real run.
  webServer: undefined,
};
