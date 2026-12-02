import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { JSDOM } from "jsdom";
import * as React from "react";
import { version as reactDomVersion } from "react-dom";
import { createRoot } from "react-dom/client";

const require = createRequire(import.meta.url);
const expectedReact = process.argv[2];
assert.equal(require("react/package.json").version, expectedReact);
assert.equal(require("react-dom/package.json").version, expectedReact);
assert.equal(React.version.split("-")[0], expectedReact);
assert.equal(reactDomVersion.split("-")[0], expectedReact);
const act = React.act ?? (await import("react-dom/test-utils")).default.act;
const { window } = new JSDOM('<div id="root"></div>', { pretendToBeVisual: true });
Object.assign(globalThis, {
  window,
  document: window.document,
  Element: window.Element,
  HTMLElement: window.HTMLElement,
  Node: window.Node,
  ShadowRoot: window.ShadowRoot,
  IS_REACT_ACT_ENVIRONMENT: true,
});
const { Button } = await import("@rnbase-ui/react/button");
const { host } = await import("@rnbase-ui/react/host");
const components = await import("@rnbase-ui/react");
assert.equal(Button, components.Button);
const ref = React.createRef();
const callbackRef = [];
const events = [];
const Host = host("section");
const root = createRoot(document.querySelector("#root"));
try {
  await act(async () => {
    root.render(
      React.createElement(
        Host,
        {
          ref: (node) => {
            callbackRef.push(node);
          },
          accessibilityRole: "link",
          testID: "semantic-host",
          style: { paddingHorizontal: 7 },
        },
        React.createElement(
          Button,
          {
            ref,
            onPress: (event) => events.push(["onPress", event.currentTarget]),
            onClick: (event) => events.push(["onClick", event.currentTarget]),
          },
          "Save",
        ),
      ),
    );
  });
  const section = document.querySelector('section[data-testid="semantic-host"]');
  const button = document.querySelector("button");
  assert.ok(section);
  assert.ok(button);
  assert.equal(section.getAttribute("role"), "link");
  assert.equal(section.style.paddingLeft, "7px");
  assert.equal(section.style.paddingRight, "7px");
  assert.deepEqual(callbackRef, [section]);
  assert.equal(ref.current, button);
  await act(async () => {
    button.click();
  });
  assert.deepEqual(events, [
    ["onPress", button],
    ["onClick", button],
  ]);
} finally {
  await act(async () => {
    root.unmount();
  });
  window.close();
}
assert.equal(ref.current, null);
assert.equal(callbackRef.at(-1), null);
console.log(
  `React ${expectedReact} packed exports, DOM object and callback refs, RNW semantics, and press/click events passed.`,
);
