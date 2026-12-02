import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { chromiumBrowserOptions, launchChromium } from "#chromium";

await test("the first browser click targets the invoking file and session", async () => {
  const runDirectory = await mkdtemp(join(tmpdir(), "rnbase-chromium-frame-test-"));
  const commands = new Map();
  const sessionId = "current-session";
  const firstFile = "/fixtures/previous.test.tsx";
  const nextFile = "/fixtures/next test.test.tsx";
  const origin = "http://127.0.0.1:61230";
  const testerUrl = (session, file) =>
    `${origin}/?sessionId=${session}&iframeId=${encodeURIComponent(file)}`;

  let server;
  let provider;
  try {
    server = await launchChromium({ runDirectory });
    const options = chromiumBrowserOptions(server.wsEndpoint(), runDirectory).provider;
    provider = options.providerFactory({
      config: { browser: { name: "chromium", headless: true } },
      browser: { registerCommand: (name, command) => commands.set(name, command) },
    });
    const browser = await provider.openBrowser();
    const context = await browser.newContext();
    const page = await context.newPage();
    provider.contexts.set(sessionId, context);
    provider.pages.set(sessionId, page);

    const previous = testerUrl(sessionId, firstFile);
    const otherSession = testerUrl("other-session", nextFile);
    const next = testerUrl(sessionId, nextFile);
    const button = "<button onclick=\"this.textContent = 'Clicked'\">Click</button>";
    const iframe = (src, active = false) =>
      `<iframe name="vitest-iframe" src="${src.slice(origin.length)}"${active ? ' data-vitest="true"' : ""}></iframe>`;
    await page.route(`${origin}/`, (route) =>
      route.fulfill({ contentType: "text/html", body: iframe(previous) + iframe(otherSession) }),
    );
    for (const url of [previous, otherSession]) {
      await page.route(url, (route) => route.fulfill({ contentType: "text/html", body: button }));
    }
    const requested = Promise.withResolvers();
    const release = Promise.withResolvers();
    await page.route(next, async (route) => {
      requested.resolve();
      await release.promise;
      await route.fulfill({ contentType: "text/html", body: button });
    });
    await page.goto(origin);
    await page.evaluate(
      (source) => document.body.insertAdjacentHTML("beforeend", source),
      iframe(next, true),
    );
    await requested.promise;

    const commandContext = provider.getCommandsContext(sessionId);
    let selectedFrame;
    const click = commands.get("__vitest_click")(
      {
        ...commandContext,
        testPath: nextFile,
        async frame() {
          selectedFrame = await commandContext.frame.call(this);
          return selectedFrame;
        },
      },
      { locator: "button", selector: "button" },
    );
    release.resolve();
    await click;

    assert.equal(selectedFrame.url(), next);
    assert.equal(await selectedFrame.locator("button").textContent(), "Clicked");
    for (const url of [previous, otherSession]) {
      assert.equal(await page.frame({ url }).locator("button").textContent(), "Click");
    }
  } finally {
    await provider?.close();
    await server?.close();
    await rm(runDirectory, { recursive: true, force: true });
  }
});
