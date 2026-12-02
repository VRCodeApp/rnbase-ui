import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as React from "react";
import { JSDOM } from "jsdom";

const mode = process.argv[2];
const officialId = "react-native-stylesheet";
const clientSelector = "style[data-rnbase-ui-stylesheet]";
const styledProps = {
  pointerEvents: "none",
  style: [{ marginHorizontal: 8 }, false, { opacity: 0.5 }],
};

if (mode === "server") {
  const [{ renderToString, renderToStaticMarkup }, { Button }, { AppRegistry }] = await Promise.all(
    [import("react-dom/server"), import("@rnbase-ui/react/button"), import("react-native-web")],
  );
  const button = React.createElement(Button, styledProps, "Save");
  AppRegistry.registerComponent("HostFixture", () => () => button);
  const { getStyleElement } = AppRegistry.getApplication("HostFixture");
  const html = renderToString(button);
  const css = renderToStaticMarkup(getStyleElement());
  process.stdout.write(JSON.stringify({ html, css }));
} else {
  await runClient();
}

async function runClient() {
  const server =
    mode === "hydrate"
      ? JSON.parse(
          execFileSync(process.execPath, [process.argv[1], "server"], { encoding: "utf8" }),
        )
      : undefined;
  const dom = new JSDOM(
    `<!doctype html><head>${server?.css ?? ""}</head><body><main>${server?.html ?? ""}</main></body>`,
  );
  const { window } = dom;
  const { document } = window;
  Object.assign(globalThis, {
    window,
    document,
    Element: window.Element,
    HTMLElement: window.HTMLElement,
    HTMLButtonElement: window.HTMLButtonElement,
    Node: window.Node,
    ShadowRoot: window.ShadowRoot,
    IS_REACT_ACT_ENVIRONMENT: true,
  });

  let stock = mode === "stock-first" ? await import("react-native-web") : undefined;
  const originalStyle = document.getElementById(officialId);
  const originalSheet = originalStyle?.sheet;
  const originalRuleCount = originalSheet?.cssRules.length;
  const serverButton = document.querySelector("button");
  const container = document.querySelector("main");
  const [{ Button }, { createRoot, hydrateRoot }] = await Promise.all([
    import("@rnbase-ui/react/button"),
    import("react-dom/client"),
  ]);
  const button = (props) => React.createElement(Button, props, "Save");
  let root;
  if (server) {
    const hydrationErrors = [];
    await React.act(async () => {
      root = hydrateRoot(container, button(styledProps), {
        onRecoverableError: (error) => hydrationErrors.push(error),
      });
    });
    assert.deepEqual(hydrationErrors, []);
    assert.equal(container.querySelector("button"), serverButton);
  } else {
    root = createRoot(container);
    await React.act(async () => root.render(button({})));
    assert.equal(container.querySelector("button").textContent, "Save");
    if (mode === "client") {
      assert.equal(document.querySelectorAll("[id]").length, 0);
    }
    await React.act(async () => root.render(button(styledProps)));
  }

  const styledButton = container.querySelector("button");
  assert.equal(window.getComputedStyle(styledButton).pointerEvents, "none");
  assert.equal(styledButton.style.marginLeft, "8px");
  assert.equal(styledButton.style.opacity, "0.5");

  const ownStyles = [...document.querySelectorAll(clientSelector)];
  if (mode === "client") {
    assert.equal(document.querySelectorAll("[id]").length, 0);
    assert.equal(ownStyles.length, 1);
    const ownSheet = ownStyles[0].sheet;
    const ruleCount = ownSheet.cssRules.length;
    const bundle = new URL(
      "../../../../../../npm/@rnbase-ui/react/dist/web/@react-native-web/createElement.js",
      import.meta.url,
    );
    bundle.searchParams.set("instance", "second");
    await import(bundle.href);
    assert.equal(document.querySelectorAll(clientSelector).length, 1);
    assert.equal(ownStyles[0].sheet, ownSheet);
    assert.equal(ownSheet.cssRules.length, ruleCount);
  } else {
    assert.equal(ownStyles.length, 0);
    assert.equal(document.getElementById(officialId), originalStyle);
    assert.equal(originalStyle.sheet, originalSheet);
    assert.equal(originalSheet.cssRules.length, originalRuleCount);
  }

  stock ??= await import("react-native-web");
  const stockStyleElement = document.getElementById(officialId);
  const { custom } = stock.StyleSheet.create({ custom: { backgroundColor: "#123456" } });
  await React.act(async () =>
    root.render(
      React.createElement(
        React.Fragment,
        null,
        button(styledProps),
        stock.unstable_createElement("div", {
          testID: "stock-view",
          style: custom,
        }),
      ),
    ),
  );
  assert.equal(
    window.getComputedStyle(container.querySelector('[data-testid="stock-view"]')).backgroundColor,
    "rgb(18, 52, 86)",
  );
  assert.equal(window.getComputedStyle(container.querySelector("button")).pointerEvents, "none");
  assert.equal(document.getElementById(officialId), stockStyleElement);
  assert.equal(document.querySelectorAll(`style#${officialId}`).length, 1);
  assert.deepEqual([...document.querySelectorAll(clientSelector)], ownStyles);
  await React.act(async () => root.unmount());
  dom.window.close();
}
