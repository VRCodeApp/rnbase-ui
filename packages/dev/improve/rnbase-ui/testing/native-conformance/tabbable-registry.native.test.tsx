import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { PortalHost } from "@rnbase-ui/react/host";
import { Input } from "@rnbase-ui/react/input";
import { Radio } from "@rnbase-ui/react/radio";
import { RadioGroup } from "@rnbase-ui/react/radio-group";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet, View } from "react-native";
import {
  deliverFocus,
  expectRequests,
  FloatingFocusManager,
  holdFrames,
  observeFocusRequests,
  privateNative,
  useFloatingRootStore,
} from "#floating-focus-replay-fixture";
import { nativeBubble, nativePublicHost } from "#overlay-fixture";
import type { Host } from "#popup-focus-dismiss-fixture";

interface FocusScope {
  focused: Host | null;
  interactions: number;
}

const {
  NativeOverlayFocusContext,
  firstNativeInitialFocus,
  getNativeReferenceFocusTarget,
  getNativeTabbableChildren,
} = privateNative<{
  NativeOverlayFocusContext: React.Context<React.RefObject<FocusScope> | null>;
  firstNativeInitialFocus: (candidates: ReadonlySet<Host>, popup: Host) => Host | null;
  getNativeReferenceFocusTarget: (scope: FocusScope, value: Host) => Host | null;
  getNativeTabbableChildren: (scope: FocusScope, element: Host) => Host[];
}>("utils/popups/focus/NativeOverlayFocusContext.native.js");

const hidden = { includeHiddenElements: true };
const node = (id: string) => screen.getByTestId(id, hidden);
const host = (id: string): Host => nativePublicHost(node(id));

function committedChildren(rootId: string) {
  return node(rootId).queryAll(
    (child) => typeof child.props.testID === "string" && child.props.testID !== rootId,
  );
}

function modelNativeOrder(rootId: string) {
  const descendants = (): Host[] => committedChildren(rootId).map(nativePublicHost);
  // Read the renderer's committed hierarchy at query time. Its ref objects
  // lack the Fabric containment and ordering APIs used by the packed registry.
  Object.defineProperty(host(rootId), "contains", {
    configurable: true,
    value: (candidate: Host) => descendants().includes(candidate),
  });
  for (const target of descendants()) {
    Object.defineProperty(target, "compareDocumentPosition", {
      configurable: true,
      value(other: Host) {
        const order = descendants();
        const from = order.indexOf(target);
        const to = order.indexOf(other);
        if (from === -1 || to === -1) return 1;
        return from < to ? 4 : from > to ? 2 : 0;
      },
    });
  }
}

function ScopeProbe({ receive }: { receive: (scope: FocusScope) => void }) {
  const scope = React.useContext(NativeOverlayFocusContext);
  React.useLayoutEffect(() => {
    if (!scope) throw new Error("PortalHost did not supply a native focus scope");
    receive(scope.current);
  }, [scope, receive]);
  return null;
}

async function renderRegistry(children: React.ReactNode) {
  let scope: FocusScope | undefined;
  function receive(current: FocusScope) {
    scope = current;
  }
  function scene(content: React.ReactNode) {
    return (
      <PortalHost>
        <ScopeProbe receive={receive} />
        <View testID="scope-root">{content}</View>
        <Button testID="outside">Outside</Button>
      </PortalHost>
    );
  }
  const view = await render(scene(children));
  modelNativeOrder("scope-root");
  if (!scope) throw new Error("Native focus scope was not mounted");
  const mountedScope = scope;
  function candidates() {
    return getNativeTabbableChildren(mountedScope, host("scope-root"));
  }
  const candidateNames = () =>
    candidates().map(
      (target) =>
        committedChildren("scope-root").find((item) => nativePublicHost(item) === target)?.props
          .testID,
    );
  return {
    candidates: candidateNames,
    first: () => firstNativeInitialFocus(new Set(candidates()), host("scope-root")),
    reference: (target: Host) => getNativeReferenceFocusTarget(mountedScope, target),
    rerender: async (next: React.ReactNode) => {
      await view.rerender(scene(next));
      modelNativeOrder("scope-root");
    },
    unmount: view.unmount,
  };
}

function Radios({
  value,
  disabled,
  reverse,
}: {
  value: string | null;
  disabled?: boolean;
  reverse?: boolean;
}) {
  const first = (
    <Radio.Root key="first" testID="first" value="first" disabled={disabled}>
      First
    </Radio.Root>
  );
  const second = (
    <Radio.Root key="second" testID="second" value="second">
      Second
    </Radio.Root>
  );
  return (
    <RadioGroup name="group" value={value}>
      {reverse ? [second, first] : [first, second]}
    </RadioGroup>
  );
}

type Controls = (disabled: boolean) => React.ReactNode;

function Recovery({ controls }: { controls: Controls }) {
  const store = useFloatingRootStore({ open: true });
  const [disabled, setDisabled] = React.useState(false);
  const popupRef = React.useCallback(
    (popup: Host | null) => store.update({ positionerElement: popup }),
    [store],
  );
  return (
    <PortalHost>
      <Button testID="disable" onPress={() => setDisabled(true)}>
        Disable
      </Button>
      <FloatingFocusManager store={store} initialFocus={false} restoreFocus>
        <View testID="popup" ref={popupRef}>
          {controls(disabled)}
        </View>
      </FloatingFocusManager>
    </PortalHost>
  );
}

async function expectRecovery(controls: Controls, anchorId: string, expectedId: string) {
  const requests = observeFocusRequests();
  const frames = holdFrames();
  const view = await render(<Recovery controls={controls} />);
  modelNativeOrder("popup");
  await frames.next();
  await deliverFocus(node(anchorId));
  requests.mockClear();
  await fireEvent.press(node("disable"));
  expect(node(anchorId)).toBeDisabled();
  await nativeBubble(node(anchorId), "onBlurCapture", { nativeEvent: {} });
  await frames.next();
  expectRequests(requests, expectedId);
  await view.unmount();
}

it("includes basic tabbable controls and excludes hidden inputs", async () => {
  const registry = await renderRegistry(
    <>
      <Button testID="button">Button</Button>
      <Input testID="input" />
      <Input testID="hidden-input" hidden />
    </>,
  );
  expect(node("hidden-input")).toHaveStyle({ display: "none" });
  expect(registry.candidates()).toEqual(["button", "input"]);
});

it("excludes disabled controls from the tab order", async () => {
  function Buttons({ disabled }: { disabled: boolean }) {
    return (
      <>
        <Button testID="enabled">Enabled</Button>
        <Button testID="candidate" disabled={disabled}>
          Candidate
        </Button>
      </>
    );
  }
  const registry = await renderRegistry(<Buttons disabled />);
  expect(node("candidate")).toBeDisabled();
  expect(registry.candidates()).toEqual(["enabled"]);
  await registry.rerender(<Buttons disabled={false} />);
  expect(registry.candidates()).toEqual(["enabled", "candidate"]);
});

it("keeps aria-disabled elements in the tab order", async () => {
  const registry = await renderRegistry(
    <Button testID="aria-disabled" tabIndex={0} aria-disabled>
      Focusable
    </Button>,
  );
  expect(node("aria-disabled")).toHaveProp("focusable", true);
  expect(node("aria-disabled")).toBeDisabled();
  // Popup selection excludes disabled targets. The public host retains the
  // focusability setting for traversal owned by the platform.
  expect(registry.candidates()).toEqual([]);
});

it("keeps descendants of display: contents ancestors in the tab order", async () => {
  const registry = await renderRegistry(
    <View testID="contents" style={{ display: "contents" }}>
      <View role="dialog">
        <Button testID="descendant">Descendant</Button>
      </View>
    </View>,
  );
  modelNativeOrder("contents");
  expect(node("contents")).toHaveStyle({ display: "contents" });
  expect(registry.candidates()).toEqual(["descendant"]);
  expect(registry.reference(host("contents")) === host("descendant")).toBe(true);
});

it("keeps zero-size elements in the tab order", async () => {
  const style = StyleSheet.create({ zero: { width: 0, height: 0, padding: 0, borderWidth: 0 } });
  const registry = await renderRegistry(<Button testID="zero" style={style.zero} />);
  expect(node("zero")).toHaveStyle({ width: 0, height: 0, padding: 0, borderWidth: 0 });
  expect(registry.candidates()).toEqual(["zero"]);
  expect(registry.first() === host("zero")).toBe(true);
});

it("keeps only the checked radio in a named group", async () => {
  function Choices({ value }: { value: string }) {
    return (
      <>
        <Radios value={value} />
        <Button testID="button">After</Button>
      </>
    );
  }
  const registry = await renderRegistry(<Choices value="second" />);
  expect(node("first")).not.toBeChecked();
  expect(node("second")).toBeChecked();
  expect(registry.candidates()).toEqual(["first", "second", "button"]);
  expect(registry.first() === host("second")).toBe(true);
  await registry.rerender(<Choices value="first" />);
  expect(registry.first() === host("first")).toBe(true);
});

it("keeps only the first radio when a named group has no checked item", async () => {
  const registry = await renderRegistry(<Radios value={null} />);
  expect(node("first")).not.toBeChecked();
  expect(node("second")).not.toBeChecked();
  expect(registry.candidates()).toEqual(["first", "second"]);
  expect(registry.first() === host("first")).toBe(true);
});

it("finds adjacent controls around a disabled anchor", async () => {
  for (const disableFollowing of [false, true]) {
    await expectRecovery(
      (disabled) => (
        <>
          <Button testID="before">Before</Button>
          <Button testID="anchor" disabled={disabled}>
            Anchor
          </Button>
          <Button testID="after" disabled={disableFollowing}>
            After
          </Button>
        </>
      ),
      "anchor",
      disableFollowing ? "before" : "after",
    );
  }
});

it("does not choose a destination when the anchor is absent from the composed tree", async () => {
  function Buttons({ anchor = false }: { anchor?: boolean }) {
    return (
      <>
        <Button testID="other">Other</Button>
        {anchor && <Button testID="anchor">Anchor</Button>}
      </>
    );
  }
  const registry = await renderRegistry(<Buttons anchor />);
  const anchor = host("anchor");
  Object.defineProperty(anchor, "isConnected", {
    configurable: true,
    get: () => screen.queryByTestId("anchor", hidden) !== null,
  });
  expect(registry.reference(anchor) === anchor).toBe(true);
  await registry.rerender(<Buttons />);
  expect(registry.candidates()).toEqual(["other"]);
  expect(registry.reference(anchor)).toBeNull();
});

it.each([
  [false, 1],
  [false, -1],
  [true, 1],
  [true, -1],
])(
  "does not let a disabled radio anchor suppress its peer when checked=%s and direction=%s",
  async (checked, direction) => {
    const other = <Button testID="other">Other</Button>;
    const controls = (disabled: boolean) => (
      <>
        {direction === -1 && other}
        <Radios value={checked ? "first" : null} disabled={disabled} reverse={direction === -1} />
        {direction === 1 && other}
      </>
    );
    const registry = await renderRegistry(controls(true));
    expect(node("first")).toBeDisabled();
    if (checked) expect(node("first")).toBeChecked();
    else expect(node("first")).not.toBeChecked();
    expect(registry.candidates()).toEqual(
      direction === 1 ? ["second", "other"] : ["other", "second"],
    );
    await registry.unmount();
    await expectRecovery(controls, "first", "second");
  },
);
