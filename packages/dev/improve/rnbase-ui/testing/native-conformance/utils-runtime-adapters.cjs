function replace(text, original, replacement, count = 1) {
  if (text.split(original).length !== count + 1) {
    throw new Error(`Utility fixture expected ${count} copies of ${original}`);
  }
  return text.replaceAll(original, replacement);
}

const serverImports = `import { Text } from "react-native";
import { renderToStaticMarkup } from "react-dom/server";
`;

const legacyServerImport = `import { renderLegacyUtility } from "#utils-runtime-legacy-server";\n`;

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
      "function TestComponent({ id: idProp, prefix }: TestComponentProps)",
      "function TestComponent({ id: idProp, prefix, server }: TestComponentProps)",
    );
    text = replace(
      text,
      "    const { hydrate } = renderToString(<TestComponent />);\n\n    renderedIds = [];\n\n    hydrate();",
      `    expect(renderToStaticMarkup(<TestComponent server />)).toBe('<span></span>');
    expect(lastRenderedId()).toBeUndefined();

    renderedIds = [];

    render(<TestComponent />);`,
    );
    text = replace(
      text,
      "    // The server emits no id, so generating the fallback any earlier than the passive\n    // effect would put an id on the first client pass and mismatch the markup.",
      "    // A fresh native mount also waits for the passive effect to install the fallback ID.",
    );
    text = replace(
      text,
      `    renderToString(<TestComponent />);

    expect(lastRenderedId()).toBe(undefined);
    expect(screen.getByTestId('target')).not.toHaveAttribute('id');`,
      `    const { markup, renderedIdType } = renderLegacyUtility(17, 'id');

    expect(renderedIdType).toBe('undefined');
    expect(markup).toBe('<span></span>');`,
    );
  } else {
    text = replace(
      text,
      `({ skip }) => {
    if (React.useId === undefined) {
      skip();
    }
    function TestComponent() {
      const id = useId();
      return <span data-testid="target" id={id} />;
    }
    renderToString(<TestComponent />);

    expect(screen.getByTestId('target').id).not.toBe('');
  }`,
      `() => {
    const { markup, renderedId, renderedIdType } = renderLegacyUtility(18, 'id');

    expect(renderedIdType).toBe('string');
    expect(renderedId).not.toBe('');
    expect(markup).toBe(\`<span id="\${renderedId}"></span>\`);
  }`,
    );
    text = replace(
      text,
      "function TestComponent({ id: idProp }: TestComponentProps)",
      "function TestComponent({ id: idProp, server }: TestComponentProps)",
      2,
    );
    text = replace(
      text,
      '    const { hydrate } = renderToString(<TestComponent id="some-id" />);\n    const { setProps } = hydrate();',
      `    expect(renderToStaticMarkup(<TestComponent id="some-id" server />)).toBe('<span id="some-id"></span>');
    const { setProps } = render(<TestComponent id="some-id" />);`,
    );
    text = replace(
      text,
      "    const { hydrate } = renderToString(<TestComponent />);\n    const { setProps } = hydrate();",
      `    expect(renderToStaticMarkup(<TestComponent server />)).toMatch(/^<span id="[^"]+"><\\/span>$/);
    const { setProps } = render(<TestComponent />);`,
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
    "interface TestComponentProps {",
    "interface TestComponentProps {\n  server?: boolean;",
  );
  text = replace(
    text,
    "const { render, renderToString } = createRenderer();",
    "const { render } = createRenderer();",
  );
  // Keep the HTML server sink and read nativeID on the separately mounted host.
  text = text
    .replaceAll("<span data-testid=", "<Text testID=")
    .replace(/^(\s*)<\/span>/gm, "$1</Text>")
    .replaceAll(" id={id}", " nativeID={id}")
    .replaceAll(" id={labelId}", " nativeID={labelId}")
    .replaceAll(" id={labelPartA}", " nativeID={labelPartA}")
    .replaceAll(" id={labelPartB}", " nativeID={labelPartB}")
    .replaceAll(".toHaveProperty('id',", ".toHaveProp('nativeID',")
    .replace(/(screen\.getByTestId\('\w+'\))\.id\b/g, "$1.props.nativeID");
  text = replace(
    text,
    'return <Text testID="target" nativeID={id} />;',
    'return server ? <span id={id} /> : <Text testID="target" nativeID={id} />;',
    legacy ? 1 : 2,
  );
  return serverImports + legacyServerImport + text;
}

function hydrationSource(text) {
  text = replace(
    text,
    `  return function Probe() {
    return <span data-testid={testId}>{hook() ? 'yes' : 'no'}</span>;
  };`,
    `  return function Probe({ server, observe }: { server?: boolean; observe?: (value: boolean) => void }) {
    const value = hook();
    observe?.(value);
    const content = value ? 'yes' : 'no';
    return server ? content : <Text testID={testId}>{content}</Text>;
  };`,
  );
  text = replace(
    text,
    "const { render, renderToString } = createRenderer();",
    "const { render } = createRenderer();",
  );
  for (const [testId, hook, expected] of [
    ["hydrated", "useIsHydrated", "no"],
    ["hydrating", "useIsHydrating", "yes"],
  ]) {
    const original = `renderToString(<Probe />);

      expect(screen.getByTestId('${testId}')).toHaveTextContent('${expected}');`;
    text = replace(
      text,
      `const legacy = await loadLegacy();
      const Probe = createProbe(legacy.${hook}, '${testId}');

      ${original}`,
      `expect(renderLegacyUtility(17, '${testId}').markup).toBe('${expected}');`,
    );
    text = replace(
      text,
      original,
      `expect(renderToStaticMarkup(<Probe server />)).toBe('${expected}');`,
    );
  }
  text = replace(
    text,
    `render(<Probe />);

      expect(screen.getByTestId('hydrating')).toHaveTextContent('no');`,
    `const observe = vi.fn();
      render(<Probe observe={observe} />);

      expect(observe).toHaveBeenNthCalledWith(1, false);
      expect(screen.getByTestId('hydrating')).toHaveTextContent('no');`,
    2,
  );
  text = replace(
    text,
    `it('stops reporting hydrating once mounted on the client', async () => {
      const legacy = await loadLegacy();
      const Probe = createProbe(legacy.useIsHydrating, 'hydrating');

      const observe = vi.fn();
      render(<Probe observe={observe} />);

      expect(observe).toHaveBeenNthCalledWith(1, false);`,
    `it('stops reporting hydrating once mounted on the client', async () => {
      const legacy = await loadLegacy();
      const Probe = createProbe(legacy.useIsHydrating, 'hydrating');

      const observe = vi.fn();
      render(<Probe observe={observe} />);

      expect(observe).toHaveBeenNthCalledWith(1, true);`,
  );
  text = replace(text, "describe.skipIf(!isJSDOM)", "describe");
  text = replace(
    text,
    `  // The React 17 paths cannot be reached by the majors under test, so force the
  // version branch, remove \`useSyncExternalStore\` as React 17 lacks it, and
  // re-import. Module mocking only takes effect in the jsdom environment; in the
  // browser these would silently exercise the modern path instead.`,
    "  // Isolate the legacy branch while retaining the React shared by the server and native renderers.",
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
          legacy = vi.requireActual("@rnbase-ui/utils/hydration");
        });
      } finally {
        vi.dontMock("react");
        vi.dontMock("@rnbase-ui/utils/reactVersion");
        vi.dontMock("@rnbase-ui/utils/safeReact");
      }
      return legacy;
    }`,
  );
  return serverImports + legacyServerImport + text;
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

function visuallyHiddenSource(text) {
  const mounted = Boolean(process.env.RNBASE_VISUALLY_HIDDEN_EXCHANGE);
  text = replace(
    text,
    "import { createRenderer, screen } from '@mui/internal-test-utils';",
    mounted
      ? `import { checkHiddenWidth, checkHiddenFocus, checkHiddenBounds } from "#visually-hidden-window";`
      : `import { render, screen } from "@testing-library/react-native";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { focusFixtureInput, nativePublicHost } from "#overlay-fixture";`,
  );
  text = replace(text, "describe.skipIf(isJSDOM)(", "describe(");
  text = replace(
    text,
    "  const { render } = createRenderer();\n",
    mounted
      ? ""
      : `  // Renderer fallback checks host styles and TextInput state.
  function expectHiddenHostStyle(testID, pinned) {
    const style = StyleSheet.flatten(screen.getByTestId(testID).props.style);
    expect(style.position).toBe("absolute");
    expect(style).toMatchObject({
      left: 0,
      top: pinned ? 0 : -1,
      margin: 0,
      width: pinned ? 0 : 1,
      height: pinned ? 0 : 1,
      padding: 0,
      borderWidth: 0,
      overflow: "hidden",
    });
    expect(style.display).not.toBe("none");
  }
`,
  );
  text = replace(text, "('$name', ({ style }) => {", "('$name', ({ name, style }) => {");
  text = replace(
    text,
    `        await render(
          <div
            data-testid="scroller"
            dir={scrollerDirection}
            style={{ width: 100, height: 100, overflow: 'auto' }}
          >
            {/* Establish a fixed-position containing block below the scroller's top edge. */}
            <div dir={contentDirection} style={{ transform: 'translateY(20px)' }}>
              <input type="radio" style={style} />
            </div>
          </div>,
        );

        const scroller = screen.getByTestId('scroller');
        expect(scroller.scrollWidth).toBe(scroller.clientWidth);`,
    mounted
      ? `        await checkHiddenWidth(name, style, scrollerDirection, contentDirection);`
      : `        await render(
          <ScrollView horizontal testID="scroller" style={{ width: 100, height: 100, direction: scrollerDirection }}>
            <View testID="content" style={{ direction: contentDirection, transform: [{ translateY: 20 }] }}>
              <TextInput testID="input" style={style} showSoftInputOnFocus={false} />
            </View>
          </ScrollView>,
        );

        expect(StyleSheet.flatten(screen.getByTestId('scroller').props.style)).toMatchObject({
          width: 100, height: 100, direction: scrollerDirection,
        });
        expect(StyleSheet.flatten(screen.getByTestId('content').props.style)).toMatchObject({
          direction: contentDirection, transform: [{ translateY: 20 }],
        });
        expectHiddenHostStyle('input', name === 'visuallyHiddenInputPinned');`,
  );
  text = replace(
    text,
    `    // Label clicks and native validation focus hidden inputs.
    it('does not scroll the page when focused', async ({ onTestFinished }) => {
      onTestFinished(() => window.scrollTo(0, 0));
      await render(
        <div style={{ paddingTop: 2000, height: 5000 }}>
          <input type="checkbox" data-testid="input" style={style} />
        </div>,
      );
      window.scrollTo(0, 1500);
      expect(window.scrollY).toBe(1500);

      screen.getByTestId('input').focus();
      expect(window.scrollY).toBe(1500);`,
    mounted
      ? `    it('does not scroll the page when focused', async () => {
      await checkHiddenFocus(name, style);`
      : `    it('does not scroll the page when focused', async () => {
      await render(
        <ScrollView>
          <View style={{ paddingTop: 2000, height: 5000 }}>
            <TextInput testID="input" style={style} showSoftInputOnFocus={false} />
          </View>
        </ScrollView>,
      );

      const input = screen.getByTestId('input');
      const host = nativePublicHost(input);
      expect(TextInput.State.currentlyFocusedInput()).not.toBe(host);
      const blur = await focusFixtureInput(input);
      try {
        expect(TextInput.State.currentlyFocusedInput()).toBe(host);
        expectHiddenHostStyle('input', name === 'visuallyHiddenInputPinned');
      } finally {
        await blur();
      }
      expect(TextInput.State.currentlyFocusedInput()).not.toBe(host);`,
  );
  return replace(
    text,
    `    await render(<span data-testid="hidden" style={visuallyHidden} />);
    expect(screen.getByTestId('hidden').getBoundingClientRect().bottom).toBe(0);`,
    mounted
      ? `    await checkHiddenBounds(visuallyHidden);`
      : `    await render(<Text testID="hidden" style={visuallyHidden} />);
    expectHiddenHostStyle('hidden', false);`,
  );
}

function closestSource(text) {
  for (const title of [
    "finds an ancestor across nested shadow roots from a non-Element node",
    "follows the composed tree through slots",
    "returns null for a detached node instead of falling back to the document element",
    "preserves native selector validation",
    "finds an interactive ancestor outside a composed event target shadow root",
  ]) {
    text = replace(text, `it('${title}', () => {`, `it('${title}', async () => {`);
  }
  text = replace(
    text,
    `const button = document.createElement('button');
      const outerHost = document.createElement('span');
      const innerHost = document.createElement('span');
      const target = document.createTextNode('target');

      document.body.appendChild(button);
      button.appendChild(outerHost);
      outerHost.attachShadow({ mode: 'open' }).appendChild(innerHost);
      innerHost.attachShadow({ mode: 'open' }).appendChild(target);`,
    `const { root, farButton, button, outerHost, innerHost, target: container, paragraph } =
        await mountClosestTree();
      const target = paragraph.firstChild;
      expect(target?.nodeType).toBe(3);
      expect(target?.nodeValue).toBe('target');
      expect(target?.parentNode).toBe(paragraph);
      expect(paragraph.parentNode).toBe(container);
      expect(container.parentNode).toBe(innerHost);
      expect(innerHost.parentNode).toBe(outerHost);
      expect(outerHost.parentNode).toBe(button);
      expect(button.parentNode).toBe(farButton);
      expect(closest(farButton, 'button')).toBe(farButton);
      expect(closest(target, 'input')).toBeNull();
      expect(closest(target, 'div.match[data-testid="closest-root"]')).toBe(root);
      expect(closest(target, 'div.match[data-testid="missing"]')).toBeNull();`,
  );
  text = replace(
    text,
    `const host = document.createElement('span');
      const target = document.createElement('span');
      const shadowAncestor = document.createElement('div');
      const slot = document.createElement('slot');

      shadowAncestor.dataset.testid = 'shadow-ancestor';
      shadowAncestor.appendChild(slot);
      host.attachShadow({ mode: 'open' }).appendChild(shadowAncestor);
      host.appendChild(target);
      document.body.appendChild(host);`,
    `const tree = await mountProjectedClosestTree();
      const selector = '[data-testid="shadow-ancestor"]';
      expect(closest(tree.inline, selector)).toBe(tree.source);
      expect(closest(tree.target, selector)).toBe(tree.first);
      const target = await tree.moveToSecond();
      const shadowAncestor = tree.second;`,
  );
  text = replace(
    text,
    `document.documentElement.classList.add('match');
      const element = document.createElement('div');

      expect(closest(element, '.match')).toBeNull();
      document.documentElement.classList.remove('match');`,
    String.raw`const { document, root, target: element, detachTarget, clearRootClass } =
        await mountClosestTree();
      const surfaceRootSelector = document.documentElement.tagName.replace(':', '\\:');
      expect(closest(element, '.match')).toBe(root);
      expect(closest(element, surfaceRootSelector)).toBe(document.documentElement);
      await detachTarget();
      expect(element.isConnected).toBe(false);
      expect(element.parentNode).toBeNull();
      expect(element.ownerDocument).toBe(document);
      expect(closest(root, '.match')).toBe(root);
      expect(closest(document.documentElement, surfaceRootSelector)).toBe(document.documentElement);
      expect(closest(element, '.match')).toBeNull();
      expect(closest(element, surfaceRootSelector)).toBeNull();
      await clearRootClass();
      expect(document.getElementById('closest-root')).toBe(root);
      expect(closest(root, '.match')).toBeNull();`,
  );
  text = replace(
    text,
    `const element = document.createElement('div');

      expect(() => closest(element, '[')).toThrow();`,
    `const { target: element, detachTarget } = await mountClosestTree();
      await detachTarget();
      expect(element.isConnected).toBe(false);
      expect(closest(element, '[data-testid="missing"]')).toBeNull();
      expect(() => closest(element, '[')).toThrow(SyntaxError);`,
  );
  text = replace(
    text,
    `const button = document.createElement('button');
      let matchedElement: Element | null = null;
      const listener = vi.fn((event: PointerEvent) => {
        matchedElement = closest(getTarget(event) as Node, 'button');
      });
      const host = document.createElement('span');
      const target = document.createElement('span');

      document.body.appendChild(button);
      button.appendChild(host);
      host.attachShadow({ mode: 'open' }).appendChild(target);
      button.addEventListener('pointerdown', listener);

      target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));`,
    `let matchedElement = null;
      let source;
      let currentTarget;
      const listener = vi.fn((event) => {
        source = getTarget(event);
        currentTarget = event.currentTarget;
        matchedElement = closest(source, 'button');
      });
      const { button, target, dispatchPointerDown } = await mountClosestTree(listener);

      await dispatchPointerDown();
      expect(source).toBe(target);
      expect(currentTarget).toBe(button);`,
  );
  text = replace(
    text,
    "expect(listener).toHaveBeenCalledOnce();",
    "expect(listener).toHaveBeenCalledTimes(1);",
  );
  return `import { mountClosestTree, mountProjectedClosestTree } from "#closest-fabric-fixture";\n${text}`;
}

function eventTargetSource(text) {
  text = replace(
    text,
    "afterEach(() => {\n  document.body.innerHTML = '';\n});",
    "afterEach(unmountEventTree);",
  );
  text = replace(
    text,
    "const parent = document.createElement('div');\n      const child = document.createElement('span');\n      parent.appendChild(child);\n      document.body.appendChild(parent);",
    "const { parent, child, root, document } = await mountEventTree();",
  );
  text = replace(
    text,
    "const element = document.createElement('div');\n      document.body.appendChild(element);",
    "const { child: element } = await mountEventTree();",
  );
  text = replace(text, "being dispatched', () => {", "being dispatched', async () => {");
  text = replace(
    text,
    "dispatch has completed', () => {",
    "dispatch has completed', async () => {",
  );
  text = replace(
    text,
    "let target: EventTarget | null = null;",
    "let target: EventTarget | null = null;\n      let delivered;",
  );
  text = replace(
    text,
    "target = getTarget(event);",
    `target = getTarget(event);
        delivered = {
          listener: event.currentTarget,
          path: event.composedPath(),
          pathTarget: getTarget({ target: parent, composedPath: () => event.composedPath() }),
        };`,
  );
  text = replace(
    text,
    "expect(target).toBe(child);",
    `expect(target).toBe(child);
      expect(delivered.listener).toBe(parent);
      expect(delivered.path).toEqual([child, parent, root, document]);
      expect(delivered.pathTarget).toBe(child);`,
  );
  text = replace(text, "      parent.remove();", "");
  text = replace(text, "      element.remove();", "");
  return `import { NativeEvent as Event, mountEventTree, unmountEventTree } from "#utility-fabric-events";
${text}`;
}

function defaultSubmitterSource(text) {
  text = replace(text, "expect, describe, afterEach, it", "expect, describe, it");
  text = replace(
    text,
    `  function setup(html: string) {
    document.body.innerHTML = html;
    return document.querySelector<HTMLFormElement>('#test-form')!;
  }

  afterEach(() => {
    document.body.innerHTML = '';
  });

`,
    "",
  );
  for (const title of [
    "returns the first submit button associated with the form",
    "returns a disabled submit button when it is first in form.elements",
    "supports buttons with the default submit type",
    "supports input submitters from form.elements and ignores non-submit controls",
    "returns null when there is no default submitter",
  ]) {
    text = replace(text, `it('${title}', () => {`, `it('${title}', async () => {`);
  }
  text = replace(
    text,
    `const form = setup(\`
      <button id="external-before" form="test-form" type="submit">External before</button>
      <form id="test-form">
        <input type="checkbox" />
        <button id="internal" type="submit">Internal</button>
      </form>
    \`);

    expect(getDefaultFormSubmitter(form)).toBe(document.querySelector('#external-before'));`,
    `const form = createRef<ComponentRef<typeof Form>>();
    const track = trackSubmitterOrder();
    const external = track("external-before");
    const internal = track("internal");
    await render(
      <>
        <Button ref={external.attach} testID="external-before" form="test-form" type="submit">External before</Button>
        <Form ref={form} id="test-form">
          <Checkbox.Root />
          <Button ref={internal.attach} testID="internal" type="submit">Internal</Button>
        </Form>
      </>,
    );
    expect(form.current).not.toBeNull();
    expect(external.ref.current).not.toBeNull();
    expect(internal.ref.current).not.toBeNull();
    expect(getDefaultFormSubmitter(form.current)).toBe(external.ref.current);`,
  );
  text = replace(
    text,
    `const form = setup(\`
      <form id="test-form">
        <button id="disabled" type="submit" disabled>Disabled</button>
        <button id="enabled" type="submit">Enabled</button>
      </form>
    \`);

    expect(getDefaultFormSubmitter(form)).toBe(document.querySelector('#disabled'));`,
    `const form = createRef<ComponentRef<typeof Form>>();
    const track = trackSubmitterOrder();
    const disabled = track("disabled");
    const enabled = track("enabled");
    await render(
      <Form ref={form} id="test-form">
        <Button ref={disabled.attach} testID="disabled" type="submit" disabled>Disabled</Button>
        <Button ref={enabled.attach} testID="enabled" type="submit">Enabled</Button>
      </Form>,
    );
    expect(form.current).not.toBeNull();
    expect(disabled.ref.current).not.toBeNull();
    expect(enabled.ref.current).not.toBeNull();
    expect(getDefaultFormSubmitter(form.current)).toBe(disabled.ref.current);`,
  );
  text = replace(
    text,
    `const form = setup(\`
      <form id="test-form">
        <button id="default">Default</button>
        <button id="explicit" type="submit">Explicit</button>
      </form>
    \`);

    expect(getDefaultFormSubmitter(form)).toBe(document.querySelector('#default'));`,
    `const form = createRef<ComponentRef<typeof Form>>();
    const track = trackSubmitterOrder();
    const implicit = track("default");
    const explicit = track("explicit");
    const submit = jest.fn(submittedHost);
    const fixture = (type?: "button") => (
      <Form ref={form} id="test-form" onSubmit={submit}>
        <HostButton ref={implicit.attach} testID="default" type={type}>Default</HostButton>
        <HostButton ref={explicit.attach} testID="explicit" type="submit">Explicit</HostButton>
      </Form>
    );
    const { rerender } = await render(fixture());
    expect(form.current).not.toBeNull();
    expect(implicit.ref.current).not.toBeNull();
    expect(explicit.ref.current).not.toBeNull();
    expect(getDefaultFormSubmitter(form.current)).toBe(implicit.ref.current);
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Default" }));
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.results[0].value).toBe(implicit.ref.current);

    const implicitHost = implicit.ref.current;
    await rerender(fixture("button"));
    expect(implicit.ref.current).toBe(implicitHost);
    expect(getDefaultFormSubmitter(form.current)).toBe(explicit.ref.current);
    await user.press(screen.getByRole("button", { name: "Default" }));
    expect(submit).toHaveBeenCalledTimes(1);`,
  );
  text = replace(
    text,
    `const form = setup(\`
      <form id="test-form">
        <button id="button" type="button">Button</button>
        <input id="reset" type="reset" />
        <input id="submit" type="submit" />
      </form>
    \`);

    expect(getDefaultFormSubmitter(form)).toBe(document.querySelector('#submit'));`,
    `const form = createRef<ComponentRef<typeof Form>>();
    const button = createRef<ComponentRef<typeof HostButton>>();
    const reset = createRef<ComponentRef<typeof HostButton>>();
    const submitter = createRef<ComponentRef<typeof HostButton>>();
    const submit = jest.fn(submittedHost);
    const onReset = jest.fn();
    const fixture = (includeSubmitter: boolean) => (
      <Form ref={form} id="test-form" onSubmit={submit} onReset={onReset}>
        <HostButton ref={button} testID="button" type="button">Button</HostButton>
        <HostInput ref={reset} testID="reset" type="reset" />
        {includeSubmitter && <HostInput ref={submitter} testID="submit" type="submit" />}
      </Form>
    );
    const { rerender } = await render(fixture(true));
    expect(form.current).not.toBeNull();
    expect(button.current).not.toBeNull();
    expect(reset.current).not.toBeNull();
    expect(submitter.current).not.toBeNull();
    expect(getDefaultFormSubmitter(form.current)).toBe(submitter.current);
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Button" }));
    await user.press(screen.getByRole("button", { name: "Reset" }));
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(submit).not.toHaveBeenCalled();
    await user.press(screen.getByRole("button", { name: "Submit" }));
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.results[0].value).toBe(submitter.current);

    await rerender(fixture(false));
    expect(submitter.current).toBeNull();
    expect(getDefaultFormSubmitter(form.current)).toBeNull();`,
  );
  text = replace(
    text,
    `const form = setup(\`
      <form id="test-form">
        <input type="checkbox" />
        <button type="button">Button</button>
      </form>
    \`);

    expect(getDefaultFormSubmitter(form)).toBe(null);`,
    `const form = createRef<ComponentRef<typeof Form>>();
    await render(
      <Form ref={form} id="test-form">
        <Checkbox.Root />
        <Button type="button">Button</Button>
      </Form>,
    );
    expect(form.current).not.toBeNull();
    expect(getDefaultFormSubmitter(form.current)).toBe(null);`,
  );
  return `import { createRef, type ComponentRef } from "react";
import { render, screen, userEvent } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { Checkbox } from "@rnbase-ui/react/checkbox";
import { Form } from "@rnbase-ui/react/form";
import { host } from "@rnbase-ui/react/host";
import { trackSubmitterOrder } from "#default-form-submitter-fixture";

const HostButton = host("button");
const HostInput = host("input");
type SubmitEvent = Parameters<NonNullable<Form.Props["onSubmit"]>>[0];
function submittedHost(event: SubmitEvent) {
  return (event.nativeEvent as Event & { submitter?: unknown }).submitter;
}
${text}`;
}

function adaptSource(file, text) {
  if (file === "getDefaultFormSubmitter.test.ts") text = defaultSubmitterSource(text);
  if (file === "shadowDom.test.ts") text = eventTargetSource(text);
  if (file === "shadowDom.test.ts") text = closestSource(text);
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
  if (file === "visuallyHidden.test.tsx") text = visuallyHiddenSource(text);
  return text
    .replaceAll("from '@mui/internal-test-utils';", 'from "#utils-runtime-react";')
    .replaceAll("from '@testing-library/react';", 'from "#utils-runtime-react";');
}

module.exports = { adaptSource, replace };
