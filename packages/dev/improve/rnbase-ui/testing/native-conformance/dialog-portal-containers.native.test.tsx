import * as React from "react";
import { AlertDialog } from "@rnbase-ui/react/alert-dialog";
import { Dialog } from "@rnbase-ui/react/dialog";
import { PortalHost } from "@rnbase-ui/react/host";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { View } from "react-native";
import { flushOverlayCloseFocus, nativePublicHost } from "#overlay-fixture";

type Node = ReturnType<typeof screen.getByTestId>;
type Host = React.ComponentRef<typeof PortalHost>;
type Container = Dialog.Portal.Props["container"];
type OnChange = NonNullable<Dialog.Root.Props["onOpenChange"]>;
type PointerPhase = "PointerDown" | "PointerUp" | "Click";

const hosts = ["root", "outer", "inner"] as const;
type Destination = (typeof hosts)[number];

afterEach(flushOverlayCloseFocus);

// RN's renderer does not dispatch capture and bubble through host ancestry in tests.
// Play the already delivered RN event through the mounted handlers with one native payload.
async function deliver(target: Node, phase: PointerPhase, pointerId?: number) {
  const host = nativePublicHost(target);
  const path: Node[] = [];
  for (let node: Node | null = target; node; node = node.parent) path.push(node);
  const nativeEvent = {
    button: 0,
    ...(pointerId !== undefined && {
      pointerId,
      pointerType: "mouse",
      buttons: phase === "PointerDown" ? 1 : 0,
      detail: 0,
    }),
  };
  let stopped = false;
  const event = {
    nativeEvent,
    type: phase.toLowerCase(),
    target: host,
    currentTarget: host,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    stopPropagation() {
      stopped = true;
    },
  };
  function visit(nodes: Node[], handler: string) {
    for (const node of nodes) {
      if (stopped) break;
      if (typeof node.props[handler] === "function") {
        event.currentTarget = nativePublicHost(node);
        node.props[handler](event);
      }
    }
  }
  await act(() => {
    visit(path.slice().reverse(), `on${phase}Capture`);
    visit(path, `on${phase}`);
  });
  return nativeEvent;
}

async function responderPress(target: Node, identifier: number) {
  const nativeEvent = { identifier, timestamp: 20 };
  await fireEvent(target, "press", { nativeEvent });
  return nativeEvent;
}

function expectChange(
  change: jest.MockedFunction<OnChange>,
  index: number,
  open: boolean,
  reason: Dialog.Root.ChangeEventDetails["reason"],
  event: object,
) {
  expect(change).toHaveBeenCalledTimes(index + 1);
  const [nextOpen, details] = change.mock.calls[index]!;
  expect(nextOpen).toBe(open);
  expect(details.reason).toBe(reason);
  expect(details.event).toBe(event);
}

function hostTree(
  children: (refs: Record<Destination, React.RefObject<Host | null>>) => React.ReactNode,
  onBackgroundClick?: jest.Mock,
) {
  const root = React.createRef<Host>();
  const outer = React.createRef<Host>();
  const inner = React.createRef<Host>();
  return (
    <View style={{ flex: 1 }}>
      <PortalHost ref={root} testID="host-root">
        <View testID="root-background" style={{ height: 40 }} onClick={onBackgroundClick} />
        {children({ root, outer, inner })}
      </PortalHost>
      <PortalHost ref={outer} testID="host-outer">
        <View testID="outer-background" style={{ height: 40 }} onClick={onBackgroundClick} />
      </PortalHost>
      <PortalHost ref={inner} testID="host-inner">
        <View testID="inner-background" style={{ height: 40 }} onClick={onBackgroundClick} />
      </PortalHost>
    </View>
  );
}

function popupAt(id: string, destination: Destination) {
  const popup = screen.getByTestId(id, { includeHiddenElements: true });
  const path: string[] = [];
  for (let node = popup.parent; node; node = node.parent) {
    if (node.props.testID?.startsWith("host-")) path.push(node.props.testID);
  }
  expect(path).toEqual([`host-${destination}`]);
  return popup;
}

function expectRemoved(id: string) {
  for (const destination of hosts) {
    expect(
      within(
        screen.getByTestId(`host-${destination}`, { includeHiddenElements: true }),
      ).queryByTestId(id, { includeHiddenElements: true }),
    ).toBeNull();
  }
}

const nestedKinds = ["modal dialog", "non-modal dialog", "alert dialog"] as const;
type Kind = (typeof nestedKinds)[number];

function NestedDialog({
  kind,
  container,
  onOpenChange,
}: {
  kind: Kind;
  container: Container;
  onOpenChange: OnChange;
}) {
  const Parts = kind === "alert dialog" ? AlertDialog : Dialog;
  return (
    <Parts.Root {...(kind === "non-modal dialog" && { modal: false })} onOpenChange={onOpenChange}>
      <Parts.Trigger testID="open-nested">Open nested</Parts.Trigger>
      <Parts.Portal container={container}>
        {kind !== "non-modal dialog" && <Parts.Backdrop />}
        <Parts.Popup testID="nested" initialFocus={false} finalFocus={false}>
          <Parts.Close testID="close-nested">Close</Parts.Close>
        </Parts.Popup>
      </Parts.Portal>
    </Parts.Root>
  );
}

async function preservesParent(kind: Kind, outer?: Destination, nested?: Destination) {
  const outerChange = jest.fn<ReturnType<OnChange>, Parameters<OnChange>>();
  const nestedChange = jest.fn<ReturnType<OnChange>, Parameters<OnChange>>();
  const siblingChange = jest.fn<ReturnType<OnChange>, Parameters<OnChange>>();
  await render(
    hostTree((refs) => (
      <>
        <Dialog.Root defaultOpen modal={false} onOpenChange={siblingChange}>
          <Dialog.Portal>
            <Dialog.Popup testID="sibling" initialFocus={false} finalFocus={false} />
          </Dialog.Portal>
        </Dialog.Root>
        <Dialog.Root defaultOpen modal={kind !== "non-modal dialog"} onOpenChange={outerChange}>
          <Dialog.Portal container={outer && refs[outer]}>
            {kind !== "non-modal dialog" && <Dialog.Backdrop />}
            <Dialog.Popup testID="parent" initialFocus={false} finalFocus={false}>
              <NestedDialog
                kind={kind}
                container={nested && refs[nested]}
                onOpenChange={nestedChange}
              />
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </>
    )),
  );
  const outerHost = outer ?? "root";
  const parent = popupAt("parent", outerHost);
  const parentHost = nativePublicHost(parent);
  const siblingHost = nativePublicHost(popupAt("sibling", "root"));
  const trigger = within(parent).getByTestId("open-nested");
  const nestedHost = nested ?? outerHost;

  // Pressability also activates via its responder press. Its pointer-backed Click is ignored.
  const activate = [(target: Node) => deliver(target, "Click"), responderPress];
  for (const [cycle, press] of activate.entries()) {
    const open = await press(trigger, 1);
    expectChange(nestedChange, cycle * 2, true, "trigger-press", open);
    expect(outerChange).not.toHaveBeenCalled();
    expect(siblingChange).not.toHaveBeenCalled();
    const popup = popupAt("nested", nestedHost);
    const close = await press(within(popup).getByTestId("close-nested"), 2);
    expectChange(nestedChange, cycle * 2 + 1, false, "close-press", close);
    await waitFor(() => expectRemoved("nested"));
    const retainedParent = popupAt("parent", outerHost);
    expect(retainedParent).toBeVisible();
    expect(nativePublicHost(retainedParent)).toBe(parentHost);
    expect(outerChange).not.toHaveBeenCalled();
    expect(nativePublicHost(popupAt("sibling", "root"))).toBe(siblingHost);
    expect(siblingChange).not.toHaveBeenCalled();
  }
}

const arrangements = [
  { name: "contained triggers" },
  { name: "detached triggers" },
  { name: "multiple detached triggers" },
] as const;

async function outsideFixture(
  arrangement: (typeof arrangements)[number]["name"],
  modal: boolean,
  enclosingHost = false,
) {
  const onChange = jest.fn<ReturnType<OnChange>, Parameters<OnChange>>();
  const onBackgroundClick = jest.fn();
  const handle = Dialog.createHandle();
  const detached = arrangement !== "contained triggers";
  const tree = hostTree(
    ({ outer }) => (
      <>
        {detached && <Dialog.Trigger handle={handle}>Open detached</Dialog.Trigger>}
        {arrangement === "multiple detached triggers" && (
          <Dialog.Trigger handle={handle}>Open second</Dialog.Trigger>
        )}
        <Dialog.Root
          defaultOpen
          modal={modal}
          handle={detached ? handle : undefined}
          onOpenChange={onChange}
        >
          {!detached && <Dialog.Trigger>Open contained</Dialog.Trigger>}
          <Dialog.Portal container={outer}>
            {modal && !enclosingHost && <Dialog.Backdrop testID="user-backdrop" />}
            <Dialog.Popup testID="dialog" initialFocus={false} finalFocus={false}>
              <View testID="inside" style={{ height: 40 }} onClick={onBackgroundClick} />
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </>
    ),
    onBackgroundClick,
  );
  await render(
    enclosingHost ? (
      <PortalHost testID="app-surface">
        <View testID="app-control" accessibilityRole="button" />
        {tree}
      </PortalHost>
    ) : (
      tree
    ),
  );
  expect(popupAt("dialog", "outer")).toBeVisible();
  return { onChange, onBackgroundClick };
}

describe("<Dialog.Root />", () => {
  describe.each(arrangements)("when using $name", ({ name }) => {
    describe("outside press event with backdrops", () => {
      async function clickEnclosingHost(modal: boolean) {
        const { onChange } = await outsideFixture(name, modal, true);
        await deliver(screen.getByTestId("inner-background"), "Click");
        if (modal) await deliver(screen.getByTestId("app-control"), "Click");
        expect(onChange).not.toHaveBeenCalled();
        const click = await deliver(screen.getByTestId("app-surface"), "Click");
        expectChange(onChange, 0, false, "outside-press", click);
        await waitFor(() => expectRemoved("dialog"));
      }

      it("closing via outside press: works when clicking outside the shadow root", () =>
        clickEnclosingHost(false));

      it("closing via outside press: works for a modal dialog when clicking outside the shadow root", () =>
        clickEnclosingHost(true));

      it("closing via intentional outside press with user backdrop (modal=true): works when portaled into a shadow DOM", async () => {
        const { onChange } = await outsideFixture(name, true);
        const backdrop = within(screen.getByTestId("host-outer")).getByTestId("user-backdrop", {
          includeHiddenElements: true,
        });
        await deliver(backdrop, "PointerDown", 1);
        await deliver(backdrop, "PointerUp", 1);
        await deliver(backdrop, "Click", 1);
        expect(onChange).not.toHaveBeenCalled();
        expect(popupAt("dialog", "outer")).toBeVisible();
        const click = await deliver(backdrop, "Click");
        expectChange(onChange, 0, false, "outside-press", click);
        await waitFor(() => expectRemoved("dialog"));
      });

      it("closing via outside press: works when clicking another element inside the same shadow root", async () => {
        const { onChange, onBackgroundClick } = await outsideFixture(name, false);
        const insideTarget = screen.getByTestId("inside");
        await deliver(insideTarget, "PointerDown", 1);
        expect(onChange).not.toHaveBeenCalled();
        await deliver(insideTarget, "PointerUp", 1);
        const inside = await deliver(insideTarget, "Click", 1);
        expect(onBackgroundClick.mock.calls[0]?.[0].nativeEvent).toBe(inside);
        expect(onChange).not.toHaveBeenCalled();
        const target = screen.getByTestId("outer-background");
        const outside = await deliver(target, "PointerDown", 2);
        expectChange(onChange, 0, false, "outside-press", outside);
        await deliver(target, "PointerUp", 2);
        const click = await deliver(target, "Click", 2);
        expect(onBackgroundClick).toHaveBeenCalledTimes(2);
        expect(onBackgroundClick.mock.calls[1]?.[0].nativeEvent).toBe(click);
        expectChange(onChange, 0, false, "outside-press", outside);
        await waitFor(() => expectRemoved("dialog"));
      });
    });
  });

  describe("closed shadow root", () => {
    describe.each(nestedKinds.map((name) => ({ name })))("nested $name", ({ name }) => {
      it.each([
        { outer: "shadow root", nested: "undefined", outerHost: "outer", nestedHost: undefined },
        { outer: "shadow root", nested: "shadow root", outerHost: "outer", nestedHost: "outer" },
        { outer: "shadow root", nested: "body", outerHost: "outer", nestedHost: "root" },
        { outer: "undefined", nested: "undefined", outerHost: undefined, nestedHost: undefined },
        { outer: "undefined", nested: "shadow root", outerHost: undefined, nestedHost: "outer" },
      ] as const)(
        "keeps the parent open on close (outer: $outer, nested: $nested)",
        ({ outerHost, nestedHost }) => preservesParent(name, outerHost, nestedHost),
      );
    });

    it("still dismisses on a press outside the popup", async () => {
      const { onChange, onBackgroundClick } = await outsideFixture("contained triggers", false);
      const click = await deliver(screen.getByTestId("outer-background"), "Click");
      expect(onBackgroundClick).toHaveBeenCalledTimes(1);
      expect(onBackgroundClick.mock.calls[0]?.[0].nativeEvent).toBe(click);
      expectChange(onChange, 0, false, "outside-press", click);
      await waitFor(() => expectRemoved("dialog"));
    });
  });
});

describe("native Dialog portal destinations", () => {
  it.each(nestedKinds)("keeps the parent open when the nested %s uses a sibling host", (kind) =>
    preservesParent(kind, "outer", "inner"),
  );

  it.each([false, true])(
    "leaves a Dialog open after another host receives background input (modal: %s)",
    async (modal) => {
      const { onChange, onBackgroundClick } = await outsideFixture("contained triggers", modal);
      const root = screen.getByTestId("root-background");
      const inner = screen.getByTestId("inner-background");
      await deliver(root, "PointerDown", 1);
      await deliver(root, "PointerUp", 1);
      const mouseClick = await deliver(root, "Click", 1);
      const click = await deliver(inner, "Click");
      expect(onBackgroundClick).toHaveBeenCalledTimes(2);
      expect(onBackgroundClick.mock.calls[0]?.[0].nativeEvent).toBe(mouseClick);
      expect(onBackgroundClick.mock.calls[1]?.[0].nativeEvent).toBe(click);
      expect(onChange).not.toHaveBeenCalled();
      expect(popupAt("dialog", "outer")).toBeVisible();
      const outside = await deliver(
        screen.getByTestId(modal ? "user-backdrop" : "outer-background", {
          includeHiddenElements: modal,
        }),
        "Click",
      );
      expectChange(onChange, 0, false, "outside-press", outside);
      await waitFor(() => expectRemoved("dialog"));
    },
  );
});
