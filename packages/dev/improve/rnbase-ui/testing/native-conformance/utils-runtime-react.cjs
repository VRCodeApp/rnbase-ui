const { format } = require("node:util");
const { afterEach, beforeEach, expect, jest: jestApi } = require("@jest/globals");
const React = require("react");
const { reset: resetLogOnce } = require("@rnbase-ui/utils/error");
const { within } = require("@testing-library/react-native");
const { createRoot } = require("test-renderer");
const { assertNativeExports } = require("#utils-runtime-resolver");

assertNativeExports(["@rnbase-ui/utils/error"]);

const unmounts = new Set();
let current;
let previousActEnvironment;

beforeEach(() => {
  previousActEnvironment = Object.getOwnPropertyDescriptor(globalThis, "IS_REACT_ACT_ENVIRONMENT");
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  try {
    for (const unmount of unmounts) unmount();
  } finally {
    resetLogOnce();
    current = undefined;
    if (previousActEnvironment) {
      Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", previousActEnvironment);
    } else {
      delete globalThis.IS_REACT_ACT_ENVIRONMENT;
    }
  }
});

expect.extend({
  toErrorDev(callback, expected) {
    const spy = jestApi.spyOn(console, "error").mockImplementation(() => {});
    let messages;
    try {
      callback();
      messages = spy.mock.calls.map((args) => format(...args));
    } finally {
      spy.mockRestore();
    }
    const patterns = expected === undefined ? [] : [expected].flat();
    const pass =
      expected === undefined
        ? messages.length > 0
        : messages.length === patterns.length &&
          patterns.every((pattern, index) => messages[index].includes(pattern));
    return {
      pass,
      message: () =>
        `Expected ${this.isNot ? "no" : "matching"} development errors ${this.utils.printExpected(patterns)}. Received ${this.utils.printReceived(messages)}.`,
    };
  },
});

// Keep upstream's synchronous setProps and nested act boundaries so batched work
// and development diagnostics are observed at the original points in each test.
function createRenderer({ strict = true } = {}) {
  return {
    render(element, options = {}) {
      const root = createRoot({
        isStrictMode: options.strict ?? strict,
        textComponentTypes: ["Text", "RCTText", "RCTVirtualText"],
      });
      let latest = element;
      function rerender(next) {
        latest = next;
        React.act(() => root.render(latest));
      }
      function unmount() {
        if (unmounts.delete(unmount)) React.act(() => root.unmount());
      }
      unmounts.add(unmount);
      current = root;
      rerender(element);
      return {
        rerender,
        setProps: (props) => rerender(React.cloneElement(latest, props)),
        unmount,
      };
    },
  };
}

function renderHook(callback, { initialProps } = {}) {
  const result = { current: undefined };
  function Hook({ props }) {
    const value = callback(props);
    React.useEffect(() => {
      result.current = value;
    });
    return null;
  }
  const renderer = createRenderer({ strict: false });
  const view = renderer.render(React.createElement(Hook, { props: initialProps }));
  return {
    result,
    rerender: (props) => view.rerender(React.createElement(Hook, { props })),
    unmount: view.unmount,
  };
}

function textOf(node) {
  return typeof node === "string" ? node : node.children.map(textOf).join("");
}

const screen = {
  getByTestId: (...args) => within(current.container).getByTestId(...args),
  getByText: (...args) => within(current.container).getByText(...args),
};

module.exports = { act: React.act, createRenderer, renderHook, screen, textOf };
