function replace(text, original, replacement, count = 1) {
  if (text.split(original).length !== count + 1) {
    throw new Error(`Utility fixture expected ${count} copies of ${original}`);
  }
  return text.replaceAll(original, replacement);
}

function idSource(file, text) {
  const legacy = file === "useId.react17.test.tsx";
  if (legacy) {
    text = replace(
      text,
      'vi.mock("@rnbase-ui/utils/safeReact", async (importOriginal) => {',
      'jest.mock("@rnbase-ui/utils/safeReact", () => {',
    );
    text = replace(
      text,
      "const original = await importOriginal<typeof import('@base-ui/utils/safeReact')>();",
      'const original = jest.requireActual("@rnbase-ui/utils/safeReact");',
    );
    text = replace(
      text,
      "    const { hydrate } = renderToString(<TestComponent />);\n\n    renderedIds = [];\n\n    hydrate();",
      "    renderedIds = [];\n\n    render(<TestComponent />);",
    );
    text = replace(
      text,
      "    // The server emits no id, so generating the fallback any earlier than the passive\n    // effect would put an id on the first client pass and mismatch the markup.",
      "    // Observe the native render before the mount effect installs the generated ID.",
    );
  } else {
    text = replace(
      text,
      '    const { hydrate } = renderToString(<TestComponent id="some-id" />);\n    const { setProps } = hydrate();',
      '    const { setProps } = render(<TestComponent id="some-id" />);',
    );
    text = replace(
      text,
      "    const { hydrate } = renderToString(<TestComponent />);\n    const { setProps } = hydrate();",
      "    const { setProps } = render(<TestComponent />);",
    );
    text = replace(
      text,
      "expect(screen.getByTestId('target').id).not.toBe('');",
      "expect(screen.getByTestId('target').props.nativeID ?? '').not.toBe('');",
    );
    text = replace(
      text,
      "aria-labelledby={`${labelPartA} ${labelPartB}`}",
      "accessibilityLabelledBy={[labelPartA, labelPartB]}",
    );
    text = replace(
      text,
      "`${screen.getByTestId('labelA').id} ${screen.getByTestId('labelB').id}`",
      "[screen.getByTestId('labelA').props.nativeID, screen.getByTestId('labelB').props.nativeID]",
    );
    text = replace(text, "aria-labelledby=", "accessibilityLabelledBy=", 2);
    text = replace(
      text,
      ".toHaveAttribute(\n      'aria-labelledby',",
      ".toHaveProp(\n      'accessibilityLabelledBy',",
      3,
    );
  }
  text = replace(
    text,
    "const { render, renderToString } = createRenderer();",
    "const { render } = createRenderer();",
  );
  // Read the native host property in place of the HTML ID reflection.
  text = text
    .replaceAll("<span data-testid=", "<Text testID=")
    .replaceAll("</span>", "</Text>")
    .replaceAll(" id={id}", " nativeID={id}")
    .replaceAll(" id={labelId}", " nativeID={labelId}")
    .replaceAll(" id={labelPartA}", " nativeID={labelPartA}")
    .replaceAll(" id={labelPartB}", " nativeID={labelPartB}")
    .replaceAll(".toHaveProperty('id',", ".toHaveProp('nativeID',")
    .replace(/(screen\.getByTestId\('\w+'\))\.id\b/g, "$1.props.nativeID");
  return `import { Text } from "react-native";\n${text}`;
}

function hydrationSource(text) {
  text = replace(
    text,
    "<span data-testid={testId}>{hook() ? 'yes' : 'no'}</span>",
    "<Text testID={testId}>{hook() ? 'yes' : 'no'}</Text>",
  );
  text = replace(
    text,
    "const { render, renderToString } = createRenderer();",
    "const { render } = createRenderer();",
  );
  text = replace(text, "describe.skipIf(!isJSDOM)", "describe");
  text = replace(
    text,
    `  // The React 17 paths cannot be reached by the majors under test, so force the
  // version branch, remove \`useSyncExternalStore\` as React 17 lacks it, and
  // re-import. Module mocking only takes effect in the jsdom environment; in the
  // browser these would silently exercise the modern path instead.`,
    "  // Isolate the legacy branch while retaining the React used by the native renderer.",
  );
  text = replace(
    text,
    `    afterEach(() => {
      vi.doUnmock("@rnbase-ui/utils/reactVersion");
      vi.doUnmock("@rnbase-ui/utils/safeReact");
      vi.resetModules();
    });

    async function loadLegacy() {
      vi.doMock("@rnbase-ui/utils/reactVersion", () => ({ isReactVersionAtLeast: () => false }));
      vi.doMock("@rnbase-ui/utils/safeReact", () => ({
        SafeReact: { ...React, useSyncExternalStore: undefined },
      }));
      vi.resetModules();
      return import("@rnbase-ui/utils/hydration");
    }`,
    `    async function loadLegacy() {
      vi.doMock("react", () => React);
      vi.doMock("@rnbase-ui/utils/reactVersion", () => ({ isReactVersionAtLeast: () => false }));
      vi.doMock("@rnbase-ui/utils/safeReact", () => ({
        SafeReact: { ...React, useSyncExternalStore: undefined },
      }));
      let legacy;
      try {
        vi.isolateModules(() => {
          legacy = require("@rnbase-ui/utils/hydration");
        });
      } finally {
        vi.dontMock("react");
        vi.dontMock("@rnbase-ui/utils/reactVersion");
        vi.dontMock("@rnbase-ui/utils/safeReact");
      }
      return legacy;
    }`,
  );
  return `import { Text } from "react-native";\n${text}`;
}

function idleSource(text) {
  // Load through Jest's native resolver only after the original fixture sets its globals.
  text = replace(
    text,
    'await import("@rnbase-ui/utils/useIdleCallback")',
    'await Promise.resolve().then(() => require("@rnbase-ui/utils/useIdleCallback"))',
  );
  text = replace(text, "vi.stubGlobal(", "stubGlobal(", 2);
  text = replace(text, "vi.unstubAllGlobals();", "unstubAllGlobals();");
  return `import { stubGlobal, unstubAllGlobals } from "#utils-runtime-idle";\n${text}`;
}

function adaptSource(file, text) {
  if (file === "useId.test.tsx" || file === "useId.react17.test.tsx") text = idSource(file, text);
  if (file === "hydration.test.tsx") text = hydrationSource(text);
  if (file === "useIdleCallback.test.tsx" || file === "useIdleCallback.fallback.test.ts")
    text = idleSource(text);
  if (file === "store/ReactStore.test.tsx") {
    text = replace(
      text,
      "import { act, createRenderer, screen }",
      "import { act, createRenderer, screen, textOf }",
    );
    text = replace(text, "<output data-testid=", "<Text testID=", 2);
    text = replace(text, "</output>", "</Text>", 2);
    text = replace(text, "output.textContent", "textOf(output)", 6);
    // These values are only compared by reference identity in the originals.
    text = replace(text, "document.createElement('div')", "Object.freeze({})", 3);
    text = `import { Text } from "react-native";\n${text}`;
  }
  if (file === "useMergedRefs.test.tsx") {
    text = replace(text, "outerRef.current!.textContent", "outerRef.current!.props.children");
    text = replace(text, "<div", "<Text", 5);
    text = replace(text, "</div>", "</Text>", 2);
    text = replace(text, 'data-testid="hasRef"', 'testID="hasRef"');
    text = replace(
      text,
      "const { leftRef, rightRef, ...other }",
      "const { leftRef, rightRef, id, ...other }",
    );
    text = replace(text, "{...other} ref={handleRef}", "{...other} nativeID={id} ref={handleRef}");
    text = replace(text, '<Text id="test"', '<Text nativeID="test"');
    text = replace(text, "current!.id", "current!.props.nativeID", 5);
    text = replace(text, "setup(ref.id)", "setup(ref.props.nativeID)");
    text = replace(text, "setup2(ref.id)", "setup2(ref.props.nativeID)");
    text = `import { Text } from "react-native";\n${text}`;
  }
  if (file === "useAnimationFrame.test.ts") {
    text = replace(
      text,
      "    const firstId = AnimationFrame.request",
      `    const cancelFrame = vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {});
    const firstId = AnimationFrame.request`,
    );
    text = replace(
      text,
      "    callbacks[0]?.(0);",
      `    expect(cancelFrame.mock.calls).toEqual([[1]]);
    expect(callbacks).toHaveLength(2);

    // The native scheduler releases the first frame after its last subscriber cancels.
    callbacks[0](0);
    expect(secondCallback).not.toHaveBeenCalled();
    callbacks[1](0);`,
    );
  }
  return text
    .replaceAll("from '@mui/internal-test-utils';", 'from "#utils-runtime-react";')
    .replaceAll("from '@testing-library/react';", 'from "#utils-runtime-react";');
}

module.exports = { adaptSource, replace };
