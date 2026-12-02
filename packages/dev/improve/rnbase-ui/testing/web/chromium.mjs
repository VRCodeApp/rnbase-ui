import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
// oxlint-disable-next-line vite-plus/prefer-vite-plus-imports -- Vitest's Playwright provider supplies Vitest browser commands and module mocking.
import { PlaywrightBrowserProvider, playwright } from "@vitest/browser-playwright";
import { chromium } from "playwright";

const exec = promisify(execFile);
const contextOptions = { timezoneId: "UTC" };
// The launcher tab belongs to agent-browser. Vitest and the probe use fresh contexts.
const cdpOptions = { isLocal: true, noDefaults: true, timeout: 60_000 };
const capabilitiesFile = "chromium-capabilities.json";

function loopbackCdpUrl(endpoint) {
  const url = new URL(endpoint);
  if (
    url.protocol !== "ws:" ||
    url.hostname !== "127.0.0.1" ||
    !url.port ||
    !/^\/devtools\/browser\/[\w-]+$/.test(url.pathname) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error("Expected a loopback browser-level Chromium CDP endpoint.");
  }
  return url.href;
}

export function connectChromium(endpoint) {
  return chromium.connectOverCDP(loopbackCdpUrl(endpoint), cdpOptions);
}

async function closeStartupTab(endpoint) {
  const origin = new URL(endpoint);
  origin.protocol = "http:";
  const request = async (path) => {
    const response = await fetch(new URL(path, origin), { signal: AbortSignal.timeout(10_000) });
    if (!response.ok)
      throw new Error(`Chromium target request failed with HTTP ${response.status}.`);
    return response;
  };
  const startupTabs = async () => {
    const targets = await (await request("/json/list")).json();
    return targets.filter(({ type, url }) => type === "page" && url === "chrome://newtab/");
  };

  // agent-browser opens about:blank in a separate tab. Playwright waits for
  // existing pages to initialize, including the network-dependent new tab page.
  for (const { id } of await startupTabs()) {
    await (await request(`/json/close/${encodeURIComponent(id)}`)).text();
  }
  const deadline = Date.now() + 10_000;
  while ((await startupTabs()).length) {
    if (Date.now() >= deadline) throw new Error("Chromium did not close its startup tab.");
    await delay(50);
  }
}

async function probeCapabilities(browser, benchmarkArgs) {
  const session = await browser.newBrowserCDPSession();
  const { product, userAgent, graphics, effectiveBenchmarkArgs } = await (async () => {
    try {
      const version = await session.send("Browser.getVersion");
      if (!benchmarkArgs) return version;
      const { gpu, commandLine } = await session.send("SystemInfo.getInfo");
      return {
        ...version,
        graphics: {
          devices: gpu.devices.map(({ vendorString, deviceString }) => ({
            vendorString,
            deviceString,
          })),
          features: gpu.featureStatus,
        },
        effectiveBenchmarkArgs: benchmarkArgs.filter((arg) => commandLine.includes(arg)),
      };
    } finally {
      await session.detach();
    }
  })();
  if (!/^(?:Chrome|Chromium)\//.test(product) || !/\bHeadlessChrome\//.test(userAgent)) {
    throw new Error(`Expected a headless Chromium browser, got ${product} (${userAgent}).`);
  }

  const context = await browser.newContext(contextOptions);
  try {
    const page = await context.newPage();
    await page.setContent(
      '<a href="#a">Link</a><button>Button</button><input aria-label="Input"><select><option>Option</option></select><div tabindex="0">Focusable</div>' +
        '<div id="scroll" style="height:50px;overflow:auto"><div style="height:150px"></div><div id="destination">Destination</div></div>',
    );
    const focusOrder = [];
    for (const key of ["Tab", "Tab", "Tab", "Tab", "Tab", "Shift+Tab"]) {
      await page.keyboard.press(key);
      focusOrder.push(await page.evaluate(() => document.activeElement?.tagName));
    }
    const { exposesGC, ...runtime } = await page.evaluate(() => {
      const scroller = document.querySelector("#scroll");
      document.querySelector("#destination").scrollIntoView({ block: "nearest" });
      return {
        platform: navigator.platform,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        viewport: [innerWidth, innerHeight],
        devicePixelRatio,
        maxTouchPoints: navigator.maxTouchPoints,
        touch: typeof Touch,
        touchEvent: typeof TouchEvent,
        pointerFine: matchMedia("(pointer: fine)").matches,
        hover: matchMedia("(hover: hover)").matches,
        focused: document.hasFocus(),
        focusVisible: document.activeElement?.matches(":focus-visible"),
        scrollTop: scroller.scrollTop,
        visualViewport: !!window.visualViewport,
        exposesGC: typeof window.gc === "function",
      };
    });
    const capabilities = {
      product,
      userAgent,
      focusOrder,
      ...runtime,
      ...(benchmarkArgs ? { exposesGC, graphics, effectiveBenchmarkArgs } : {}),
    };
    console.log(`Headless Chromium capabilities: ${JSON.stringify(capabilities)}`);
    return capabilities;
  } finally {
    await context.close();
  }
}

export async function launchChromium({
  benchmark = false,
  disableBackForwardCache = false,
  disableFontRenderHinting = false,
  runDirectory,
} = {}) {
  const session = `rnbase-chromium-${randomBytes(6).toString("hex")}`;
  const directory = mkdtempSync(join(tmpdir(), "rnbase-ui-chromium-browser-"));
  const config = join(directory, "agent-browser.json");
  writeFileSync(config, JSON.stringify({ headed: false, autoConnect: false }));
  const fallback = join(homedir(), ".local/bin/agent-browser");
  const cli = existsSync(fallback) ? fallback : "agent-browser";
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.startsWith("AGENT_BROWSER_")),
  );
  // Match the relevant Playwright defaults for background pages and browser extensions.
  const browserArgs = [
    "--disable-background-timer-throttling",
    "--disable-component-extensions-with-background-pages",
    "--disable-default-apps",
    "--disable-extensions",
    "--disable-renderer-backgrounding",
  ];
  if (benchmark) {
    browserArgs.push("--js-flags=--expose-gc", "--disable-backgrounding-occluded-windows");
  }
  if (disableBackForwardCache) browserArgs.push("--disable-back-forward-cache");
  if (disableFontRenderHinting) browserArgs.push("--font-render-hinting=none");
  const run = async (...args) => {
    const { stdout } = await exec(
      cli,
      [
        "--config",
        config,
        "--session",
        session,
        "--args",
        browserArgs.join("\n"),
        "--json",
        ...args,
      ],
      {
        env,
        timeout: 60_000,
      },
    );
    const { success, data, error } = JSON.parse(stdout);
    if (!success) throw new Error(String(error));
    return data;
  };
  const close = async () => {
    try {
      await run("close");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  };

  try {
    const { lifecycle } = await run("open", "about:blank");
    if (
      !lifecycle?.effectiveLaunch?.browserLaunched ||
      lifecycle.effectiveLaunch.engine !== "chrome" ||
      lifecycle.restoreStatus !== "not_configured"
    ) {
      throw new Error("agent-browser did not launch a dedicated Chromium instance.");
    }
    const { cdpUrl } = await run("get", "cdp-url");
    const endpoint = loopbackCdpUrl(cdpUrl);
    await closeStartupTab(endpoint);
    if (runDirectory) {
      // Vitest records its probe over the connection it uses to run tests.
      const probeFile = join(runDirectory, capabilitiesFile);
      return {
        wsEndpoint: () => endpoint,
        close,
        get capabilities() {
          return existsSync(probeFile) ? JSON.parse(readFileSync(probeFile, "utf8")) : undefined;
        },
      };
    }
    const browser = await connectChromium(endpoint);
    try {
      const capabilities = await probeCapabilities(browser, benchmark ? browserArgs : undefined);
      return { wsEndpoint: () => endpoint, close, capabilities };
    } finally {
      await browser.close();
    }
  } catch (error) {
    await close().catch(() => {});
    throw error;
  }
}

export function chromiumBrowserOptions(endpoint, runDirectory) {
  const wsEndpoint = loopbackCdpUrl(endpoint);
  // Standard Vitest browser commands, routing and context isolation apply over CDP.
  // connectOptions also disables Playwright's independent browser prewarming.
  const provider = playwright({ connectOptions: { wsEndpoint }, contextOptions });
  class CdpChromiumProvider extends PlaywrightBrowserProvider {
    getCommandsContext(sessionId) {
      const context = super.getCommandsContext(sessionId);
      const { page } = context;
      return {
        ...context,
        async frame() {
          const testPath = this?.testPath;
          if (!testPath) return context.frame();

          // Resolve the DOM element for this command's actual tester. The previous
          // test iframe may still be present in Playwright's frame list during a swap.
          const src = `/?sessionId=${sessionId}&iframeId=${encodeURIComponent(testPath)}`;
          const tester = page.frameLocator(
            `iframe[data-vitest="true"][src=${JSON.stringify(src)}]`,
          );
          const root = await tester.locator("html").elementHandle();
          try {
            const frame = await root.ownerFrame();
            if (!frame) throw new Error(`Chromium lost the tester frame for ${testPath}.`);
            return frame;
          } finally {
            await root.dispose();
          }
        },
      };
    }

    async openBrowser() {
      await this._throwIfClosing();
      if (this.browser) return this.browser;
      this.browserPromise ??= connectChromium(wsEndpoint)
        .then(async (browser) => {
          try {
            const capabilities = await probeCapabilities(browser);
            writeFileSync(join(runDirectory, capabilitiesFile), JSON.stringify(capabilities));
            this.browser = browser;
            return browser;
          } catch (error) {
            await browser.close();
            throw error;
          }
        })
        .finally(() => {
          this.browserPromise = null;
        });
      return this.browserPromise;
    }
  }

  return {
    enabled: true,
    provider: {
      ...provider,
      providerFactory: (project) => new CdpChromiumProvider(project, provider.options),
    },
    screenshotFailures: false,
    headless: true,
    instances: [{ browser: "chromium" }],
  };
}
