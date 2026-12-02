import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
// oxlint-disable-next-line vite-plus/prefer-vite-plus-imports -- Use the provider from this Vitest runner's peer dependency graph.
import { playwright } from "@vitest/browser-playwright";
import { camoufoxContextOptions } from "#camoufox";
import { asWorkspacePath, selectFiles } from "#inventory";
import { harness, upstream, workspace } from "#paths";

export async function viteOptions(name, files, resolver, chromiumProvider) {
  const lane = process.env.RNBASE_UI_WEB_LANE;
  if (lane !== "jsdom" && lane !== "browser" && lane !== "chromium") {
    throw new Error("Use the testing/web package scripts to select a test lane.");
  }
  const endpoint = process.env.RNBASE_UI_CAMOUFOX_ENDPOINT;
  if (lane === "browser" && !endpoint) {
    throw new Error("The browser lane requires the headless Camoufox server.");
  }
  const chromiumEndpoint = process.env.RNBASE_UI_CHROMIUM_ENDPOINT;
  if (lane === "chromium" && !chromiumEndpoint) {
    throw new Error("The Chromium lane requires the isolated CDP endpoint.");
  }
  const runDirectory = process.env.RNBASE_UI_WEB_RUN_DIRECTORY;
  if (!runDirectory) throw new Error("Missing the isolated Vitest run directory.");
  const maxWorkers = Number(process.env.RNBASE_UI_WEB_WORKERS ?? (lane === "jsdom" ? 4 : 3));
  if (!Number.isInteger(maxWorkers) || maxWorkers < 1) {
    throw new Error("RNBASE_UI_WEB_WORKERS must be a positive integer.");
  }

  let browser;
  if (lane === "browser") {
    browser = {
      enabled: true,
      provider: playwright({
        connectOptions: { wsEndpoint: endpoint },
        contextOptions: camoufoxContextOptions,
      }),
      screenshotFailures: false,
      headless: true,
      instances: [{ browser: "firefox" }],
    };
  } else if (lane === "chromium") {
    // Resolve from the package after Vite has bundled the config. This keeps
    // the optional Chromium provider outside the jsdom and Camoufox configs.
    const require = createRequire(join(harness, "package.json"));
    const provider =
      chromiumProvider ?? (await import(pathToFileURL(require.resolve("#chromium")).href));
    browser = await provider.chromiumBrowserOptions(chromiumEndpoint, runDirectory);
  }

  return {
    root: harness,
    cacheDir: join(runDirectory, "vite-cache"),
    plugins: [resolver],
    resolve: {
      dedupe: ["react", "react-dom"],
    },
    server: {
      fs: { allow: [workspace, runDirectory, harness] },
    },
    define: {
      "process.env.NODE_ENV": JSON.stringify("test"),
    },
    test: {
      name: `${name}-${lane === "browser" ? "camoufox" : lane}`,
      api: lane === "jsdom" ? undefined : { host: "127.0.0.1", port: 0 },
      maxWorkers,
      fsModuleCachePath: join(runDirectory, "module-cache"),
      dir: workspace,
      include: selectFiles(files, JSON.parse(process.env.RNBASE_UI_WEB_FILTERS ?? "[]")).map(
        asWorkspacePath,
      ),
      sequence: { hooks: "list" },
      setupFiles: [join(upstream, "test/setupVitest.ts")],
      globals: true,
      allowOnly: false,
      environment: "jsdom",
      environmentOptions: {
        jsdom: { pretendToBeVisual: true, url: "http://localhost" },
      },
      browser,
      env: { VITEST: "true" },
    },
  };
}
