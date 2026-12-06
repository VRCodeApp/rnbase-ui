import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { Checkbox } from "@rnbase-ui/react/checkbox";
import { Collapsible } from "@rnbase-ui/react/collapsible";
import { Dialog } from "@rnbase-ui/react/dialog";
import { host as nativeHost, PortalHost } from "@rnbase-ui/react/host";
import { Input } from "@rnbase-ui/react/input";
import { Popover } from "@rnbase-ui/react/popover";
import { Radio } from "@rnbase-ui/react/radio";
import { RadioGroup } from "@rnbase-ui/react/radio-group";
import { useRender } from "@rnbase-ui/react/use-render";
import { visuallyHidden, visuallyHiddenInput } from "@rnbase-ui/utils/visuallyHidden";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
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
import {
  flushOverlayCloseFocus,
  nativeBubble,
  nativePointer,
  nativePublicHost,
  placeNestedFixturePopover,
  withNativeHostAncestors,
} from "#overlay-fixture";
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

function exposeFabricProps(id: string) {
  // The test renderer exposes committed props on its test nodes. Fabric exposes
  // the same props through the public host's canonical instance handle.
  Object.defineProperty(host(id), "__internalInstanceHandle", {
    configurable: true,
    value: {
      stateNode: {
        canonical: {
          get currentProps() {
            const props = node(id).props;
            // The stock View mock keeps tabIndex. Fabric resolves it to focusable.
            return props.tabIndex == null ? props : { ...props, focusable: props.tabIndex === 0 };
          },
        },
      },
    },
  });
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
      <Input testID="hidden-type" type="hidden" />
      <Input testID="hidden-input" hidden />
    </>,
  );
  expect(node("hidden-input")).toHaveStyle({ display: "none" });
  expect(screen.queryByTestId("hidden-type", hidden)).toBeNull();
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
  type Phase = "enabled" | "aria" | "accessibility" | "negative" | "disabled-button";
  function RenderBox({ phase }: { phase: Phase }) {
    return useRender({ props: propsFor(phase, "render"), defaultTagName: "div" });
  }
  function propsFor(phase: Phase, testID: string) {
    return {
      testID,
      tabIndex: phase === "negative" ? (-1 as const) : (0 as const),
      "aria-disabled": phase === "aria" || phase === "negative" || undefined,
      accessibilityState: phase === "accessibility" ? { disabled: true } : undefined,
    };
  }
  function controls(phase: Phase) {
    return (
      <>
        <View {...propsFor(phase, "view")} />
        <Container {...propsFor(phase, "host")} />
        <RenderBox phase={phase} />
        <Button {...propsFor(phase, "button")} disabled={phase === "disabled-button"} />
        <Button testID="after">After</Button>
      </>
    );
  }
  const registry = await renderRegistry(controls("aria"));
  const ordered = ["view", "host", "render", "button", "after"];
  const refs = ordered.map(host);
  // Without the Fabric tree the registered public controls still participate.
  expect(registry.candidates()).toEqual(["render", "button", "after"]);
  for (const id of ordered) exposeFabricProps(id);
  Object.defineProperty(host("scope-root"), "children", { configurable: true, get: () => refs });
  for (const phase of [
    "enabled",
    "aria",
    "accessibility",
    "negative",
    "disabled-button",
    "enabled",
  ] as const) {
    await registry.rerender(controls(phase));
    expect(ordered.every((id, index) => host(id) === refs[index])).toBe(true);
    if (phase === "aria" || phase === "accessibility") {
      expect(node("button")).toBeDisabled();
      expect(node("view")).toHaveProp("tabIndex", 0);
      expect(registry.candidates()).toEqual(["host", "render", "button", "after"]);
    } else if (phase === "negative") {
      expect(registry.candidates()).toEqual(["after"]);
    } else if (phase === "disabled-button") {
      expect(registry.candidates()).toEqual(["view", "host", "render", "after"]);
    } else {
      expect(registry.candidates()).toEqual(ordered);
    }
  }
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
  exposeFabricProps("contents");
  await withNativeHostAncestors(node("descendant"), async () => {
    expect(registry.candidates()).toEqual(["descendant"]);
    expect(registry.reference(host("contents")) === host("descendant")).toBe(true);
  });
});

const Container = nativeHost("div");
const visibilityStyles = StyleSheet.create({
  contents: { display: "contents" },
  hidden: { display: "none" },
  zero: { width: 0, height: 0, padding: 0, borderWidth: 0 },
});

function VisibilityControls({ concealed }: { concealed: boolean }) {
  return (
    <>
      <Container testID="ancestor" style={concealed && visibilityStyles.hidden}>
        <View style={visibilityStyles.contents}>
          <Button testID="descendant">Descendant</Button>
        </View>
      </Container>
      <View testID="raw-ancestor" style={concealed && visibilityStyles.hidden}>
        <View>
          <Button testID="raw-descendant">Raw descendant</Button>
        </View>
      </View>
      <Button testID="zero" style={visibilityStyles.zero} />
      <Button testID="other">Other</Button>
    </>
  );
}

it("excludes descendants of display: none ancestors from the tab order", async () => {
  const registry = await renderRegistry(<VisibilityControls concealed={false} />);
  const descendant = host("descendant");
  const raw = host("raw-descendant");
  exposeFabricProps("raw-ancestor");
  async function checkRaw(concealed: boolean) {
    await withNativeHostAncestors(node("raw-descendant"), async () => {
      expect(host("raw-descendant") === raw).toBe(true);
      expect(registry.candidates()).toEqual(
        concealed ? ["zero", "other"] : ["descendant", "raw-descendant", "zero", "other"],
      );
      expect(registry.first() === (concealed ? host("zero") : descendant)).toBe(true);
      expect(registry.reference(raw) === (concealed ? null : raw)).toBe(true);
      const first = firstNativeInitialFocus(new Set([raw, host("other")]), host("scope-root"));
      expect(first === (concealed ? host("other") : raw)).toBe(true);
    });
  }
  await checkRaw(false);

  await registry.rerender(<VisibilityControls concealed />);
  expect(node("ancestor")).toHaveStyle({ display: "none" });
  expect(node("descendant")).not.toBeVisible();
  expect(host("descendant") === descendant).toBe(true);
  await checkRaw(true);

  await registry.rerender(<VisibilityControls concealed={false} />);
  expect(node("descendant")).toBeVisible();
  expect(host("descendant") === descendant).toBe(true);
  await checkRaw(false);
});

it("recovers from a focused descendant hidden by a native render override", async () => {
  const requests = observeFocusRequests();
  const frames = holdFrames();
  await render(
    <Recovery
      controls={(concealed) => (
        <>
          <Collapsible.Root defaultOpen>
            <Collapsible.Panel
              render={(props) => (
                <View {...props} style={[props.style, concealed && visibilityStyles.hidden]} />
              )}
            >
              <Button testID="descendant">Descendant</Button>
            </Collapsible.Panel>
          </Collapsible.Root>
          <Button testID="other">Other</Button>
        </>
      )}
    />,
  );
  modelNativeOrder("popup");
  await frames.next();
  const descendant = node("descendant");
  await deliverFocus(descendant);
  requests.mockClear();
  await fireEvent.press(node("disable"));
  expect(descendant).not.toBeVisible();
  await nativeBubble(descendant, "onBlurCapture", { nativeEvent: {} });
  await frames.next();
  expectRequests(requests, "other");
});

type PopupKind = "Dialog" | "Popover";

function InitialFocusExample({ kind, expanded }: { kind: PopupKind; expanded: boolean }) {
  const controls = (
    <>
      <Collapsible.Root open={expanded}>
        <Collapsible.Panel keepMounted render={<View />}>
          <Button testID="descendant">Descendant</Button>
        </Collapsible.Panel>
      </Collapsible.Root>
      <View style={visibilityStyles.contents}>
        <Button testID="zero" style={visibilityStyles.zero} />
      </View>
    </>
  );
  return kind === "Dialog" ? (
    <Dialog.Root>
      <Dialog.Trigger>Open</Dialog.Trigger>
      <Dialog.Portal keepMounted>
        <Dialog.Popup testID="popup">
          {controls}
          <Dialog.Close testID="close">Close</Dialog.Close>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  ) : (
    <Popover.Root>
      <Popover.Trigger>Open</Popover.Trigger>
      <Popover.Portal keepMounted>
        <Popover.Positioner testID="popup-positioner">
          <Popover.Popup testID="popup">
            {controls}
            <Popover.Close testID="close">Close</Popover.Close>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

it.each(["Dialog", "Popover"] as const)(
  "chooses visible initial focus after hiding and reopening a panel in %s",
  async (kind) => {
    const requests = observeFocusRequests();
    function scene(expanded: boolean) {
      return (
        <PortalHost>
          <InitialFocusExample kind={kind} expanded={expanded} />
        </PortalHost>
      );
    }
    const fixture = await render(scene(false));
    async function open() {
      const trigger = screen.getByRole("button", { name: "Open" });
      await nativePointer(trigger, "pointerDown", { pointerType: "mouse" });
      await fireEvent.press(trigger, {
        nativeEvent: { type: "click", pointerType: "mouse", detail: 1 },
      });
      if (kind === "Popover") await placeNestedFixturePopover("Open", "popup");
      await waitFor(() => expect(node("popup")).toBeVisible());
    }

    await open();
    const descendant = host("descendant");
    expect(node("descendant")).not.toBeVisible();
    await waitFor(() => expectRequests(requests, "zero"));
    await fireEvent.press(node("close"));
    await waitFor(() => expect(node("popup")).not.toBeVisible());
    await flushOverlayCloseFocus();
    await fixture.rerender(scene(true));

    requests.mockClear();
    await open();
    expect(node("descendant")).toBeVisible();
    expect(host("descendant") === descendant).toBe(true);
    await waitFor(() => expectRequests(requests, "descendant"));
  },
);

it("keeps zero-size elements in the tab order", async () => {
  const registry = await renderRegistry(<Button testID="zero" style={visibilityStyles.zero} />);
  expect(node("zero")).toHaveStyle({ width: 0, height: 0, padding: 0, borderWidth: 0 });
  expect(registry.candidates()).toEqual(["zero"]);
  expect(registry.first() === host("zero")).toBe(true);
});

it("keeps visuallyHidden elements in the tab order", async () => {
  const registry = await renderRegistry(
    <>
      <Button testID="clipped-button" style={visuallyHidden}>
        Action
      </Button>
      <Button testID="next">Next</Button>
    </>,
  );
  expect(node("clipped-button")).toHaveStyle({ width: 1, height: 1, overflow: "hidden", top: -1 });
  expect(registry.candidates()).toEqual(["clipped-button", "next"]);
  expect(registry.first() === host("clipped-button")).toBe(true);
});

it("keeps visuallyHiddenInput elements in the tab order", async () => {
  const registry = await renderRegistry(
    <>
      <Checkbox.Root testID="clipped-checkbox" style={visuallyHiddenInput} />
      <Button testID="next">Next</Button>
    </>,
  );
  expect(screen.getByRole("checkbox", hidden)).toBe(node("clipped-checkbox"));
  expect(node("clipped-checkbox")).toHaveStyle({
    width: 1,
    height: 1,
    overflow: "hidden",
    margin: -1,
  });
  expect(registry.candidates()).toEqual(["clipped-checkbox", "next"]);
  expect(registry.first() === host("clipped-checkbox")).toBe(true);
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
  expect(registry.candidates()).toEqual(["second", "button"]);
  expect(registry.first() === host("second")).toBe(true);
  await registry.rerender(<Choices value="first" />);
  expect(registry.candidates()).toEqual(["first", "button"]);
  expect(registry.first() === host("first")).toBe(true);
  await registry.unmount();
  await expectRecovery(
    (disabled) => (
      <>
        <Button testID="anchor" disabled={disabled}>
          Anchor
        </Button>
        <Radios value="second" />
      </>
    ),
    "anchor",
    "second",
  );
});

it("keeps only the first radio when a named group has no checked item", async () => {
  const registry = await renderRegistry(<Radios value={null} />);
  expect(node("first")).not.toBeChecked();
  expect(node("second")).not.toBeChecked();
  expect(registry.candidates()).toEqual(["first"]);
  expect(registry.first() === host("first")).toBe(true);
  const second = host("second");
  await registry.rerender(<Radios value={null} reverse />);
  expect(host("second") === second).toBe(true);
  expect(registry.candidates()).toEqual(["second"]);
  expect(registry.first() === second).toBe(true);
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
