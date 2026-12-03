import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { PortalHost } from "@rnbase-ui/react/host";
import { Input } from "@rnbase-ui/react/input";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { StyleSheet, TextInput, View } from "react-native";
import {
  FloatingFocusManager,
  deliverFocus,
  expectRequests,
  holdFrames,
  observeFocusRequests,
  privateNative,
  useDismiss,
  useFloatingRootStore,
  useNativeOverlayFocusOwner,
} from "#floating-focus-replay-fixture";
import {
  flushOverlayCloseFocus,
  focusFixtureInput,
  nativeBubble,
  nativePublicHost,
} from "#overlay-fixture";
import type { Host, OnChange } from "#popup-focus-dismiss-fixture";

const { useClick } = privateNative<{
  useClick: (store: ReturnType<typeof useFloatingRootStore>) => {
    reference?: { onClick?: (event: unknown) => void };
  };
}>("utils/popups/interactions/useClick.native.js");

const hidden = { includeHiddenElements: true };
const node = (id: string) => screen.getByTestId(id, hidden);

function rendererAncestry(root: Host, id: string) {
  // The renderer has mounted host instances but does not implement Fabric's Node.contains.
  Object.defineProperty(root, "contains", {
    configurable: true,
    value(candidate: unknown) {
      if (candidate === root) return true;
      const mounted = screen.queryByTestId(id, hidden);
      return (
        mounted
          ?.queryAll((item) => typeof item.props.testID === "string")
          .some((item) => nativePublicHost(item) === candidate) ?? false
      );
    },
  });
}

function useReplayStore(onOpenChange?: OnChange) {
  const [open, setOpen] = React.useState(false);
  const store = useFloatingRootStore({
    open,
    onOpenChange(next, details) {
      onOpenChange?.(next, details);
      if (!details.isCanceled) setOpen(next);
    },
  });
  useNativeOverlayFocusOwner(store, open);
  const reference = React.useCallback(
    (host: Host | null) => {
      if (host) rendererAncestry(host, "reference");
      store.update({ anchorElement: host });
    },
    [store],
  );
  const floating = React.useCallback(
    (host: Host | null) => {
      if (host) rendererAncestry(host, "floating");
      store.update({ positionerElement: host });
    },
    [store],
  );
  return { store, open, reference, floating };
}

function WrappedReference({ accepted }: { accepted: (target: unknown) => void }) {
  const { store, open, reference, floating } = useReplayStore();
  const click = useClick(store);
  const dismiss = useDismiss(store, { bubbles: false });
  return (
    <PortalHost onFocusCapture={(event) => accepted(event.target)}>
      <Button testID="before">Before</Button>
      <View testID="reference" ref={reference} focusable={false}>
        <Button testID="disabled-reference" disabled>
          Disabled
        </Button>
        <Button testID="open-dialog" onClick={(event) => click.reference?.onClick?.(event)}>
          Open
        </Button>
        <Button testID="later-reference" onClick={(event) => click.reference?.onClick?.(event)}>
          Later
        </Button>
      </View>
      <Button testID="after">After</Button>
      <FloatingFocusManager store={store} openInteractionType="keyboard">
        {open && (
          <View testID="floating" ref={floating} {...dismiss.floating}>
            <Button testID="close-dialog">Close</Button>
          </View>
        )}
      </FloatingFocusManager>
    </PortalHost>
  );
}

async function openAndDismissFromReference(id: string) {
  const requests = observeFocusRequests();
  const frames = holdFrames();
  const accepted = jest.fn();
  await render(<WrappedReference accepted={accepted} />);
  const trigger = node(id);
  await deliverFocus(trigger);
  expect(accepted.mock.lastCall?.[0] === nativePublicHost(trigger)).toBe(true);
  expect(node("reference")).toHaveProp("focusable", false);

  // The native focusable button's keyboard activation is a delivered click.
  const activation = { type: "click", nativeEvent: { detail: 0 } };
  await nativeBubble(trigger, "onClick", activation);
  expect(node("close-dialog")).toBeOnTheScreen();
  await frames.next();
  await deliverFocus(node("close-dialog"));
  requests.mockClear();
  await nativeBubble(node("close-dialog"), "onKeyDown", {
    key: "Escape",
    nativeEvent: { key: "Escape" },
  });
  expect(screen.queryByTestId("close-dialog")).toBeNull();
  await frames.next();
  await frames.next();
  return { requests, accepted };
}

async function acceptEditor(id: string) {
  const input = node(id);
  const release = await focusFixtureInput(input);
  const payload = await deliverFocus(input);
  expect(TextInput.State.currentlyFocusedInput() === nativePublicHost(input)).toBe(true);
  return {
    payload,
    async blur() {
      await release();
      await nativeBubble(input, "onBlurCapture", { nativeEvent: {} });
    },
  };
}

function NonModal({ closeOnFocusOut, onChange }: { closeOnFocusOut: boolean; onChange: OnChange }) {
  const { store, open, reference, floating } = useReplayStore(onChange);
  const click = useClick(store);
  const first = React.useRef<React.ComponentRef<typeof Input>>(null);
  return (
    <PortalHost>
      <Button
        ref={reference}
        testID="reference"
        onPress={(event) => click.reference?.onClick?.(event)}
      >
        Open
      </Button>
      <FloatingFocusManager
        store={store}
        modal={false}
        closeOnFocusOut={closeOnFocusOut}
        initialFocus={first}
      >
        {open && (
          <View testID="floating" role="dialog" ref={floating}>
            <Input testID="one" ref={first} />
            <Input testID="two" />
            <Input testID="three" />
          </View>
        )}
      </FloatingFocusManager>
      <Input testID="last" />
    </PortalHost>
  );
}

async function leaveNonModal(closeOnFocusOut: boolean, onChange: OnChange) {
  const requests = observeFocusRequests();
  await render(<NonModal closeOnFocusOut={closeOnFocusOut} onChange={onChange} />);
  await fireEvent.press(node("reference"));
  expect(node("floating")).toBeOnTheScreen();
  await waitFor(() => expectRequests(requests, "one"));
  let focused = await acceptEditor("one");
  let from = "one";
  for (const to of ["two", "three", "last"]) {
    await nativeBubble(node(from), "onKeyDown", { key: "Tab", nativeEvent: { key: "Tab" } });
    await focused.blur();
    focused = await acceptEditor(to);
    from = to;
  }
  await flushOverlayCloseFocus();
  expect(TextInput.State.currentlyFocusedInput() === nativePublicHost(node("last"))).toBe(true);
  return focused;
}

type Loss = "remove" | "hide";
const styles = StyleSheet.create({ hidden: { display: "none" }, input: { height: 40 } });

function Recovery({ loss, disableFollowing }: { loss: Loss; disableFollowing?: boolean }) {
  const { store, open, reference, floating } = useReplayStore();
  const [lost, setLost] = React.useState(false);
  const click = useClick(store);
  const target = React.useRef<React.ComponentRef<typeof Input> | null>(null);
  const connect = React.useCallback((host: React.ComponentRef<typeof Input> | null) => {
    target.current = host;
    if (host) {
      Object.defineProperty(host, "isConnected", {
        configurable: true,
        get: () => screen.queryByTestId("two", hidden) !== null,
      });
    }
  }, []);
  return (
    <PortalHost>
      <Button testID="change" onPress={() => setLost(true)}>
        Change
      </Button>
      <Button
        ref={reference}
        testID="reference"
        onPress={(event) => click.reference?.onClick?.(event)}
      >
        Open
      </Button>
      <FloatingFocusManager store={store} restoreFocus initialFocus={target}>
        {open && (
          <View testID="floating" ref={floating}>
            <Input testID="one" />
            {(!lost || loss === "hide") && (
              <Input testID="two" ref={connect} style={[styles.input, lost && styles.hidden]} />
            )}
            <Input testID="three" disabled={disableFollowing} />
          </View>
        )}
      </FloatingFocusManager>
      <Input testID="outside" />
    </PortalHost>
  );
}

async function loseFocusedEditor(loss: Loss, disableFollowing = false) {
  const requests = observeFocusRequests();
  const frames = holdFrames();
  await render(<Recovery loss={loss} disableFollowing={disableFollowing} />);
  await fireEvent.press(node("reference"));
  await frames.next();
  expectRequests(requests, "two");
  const focused = await acceptEditor("two");
  const previous = nativePublicHost(node("two"));
  requests.mockClear();
  await fireEvent.press(node("change"));
  if (loss === "hide") {
    expect(nativePublicHost(node("two")) === previous).toBe(true);
    expect(node("two")).toHaveStyle({ display: "none" });
    expect(previous.isConnected).toBe(true);
    await focused.blur();
  } else {
    expect(screen.queryByTestId("two", hidden)).toBeNull();
    expect(previous.isConnected).toBe(false);
  }
  expectRequests(requests);
  return { requests, frames };
}

describe("FloatingFocusManager", () => {
  describe("JSDOM-only coverage", () => {
    describe("prop: returnFocus", () => {
      it("return to the first focusable descendent of the reference, if the reference is not focusable", async () => {
        const { requests, accepted } = await openAndDismissFromReference("open-dialog");
        expectRequests(requests, "open-dialog");
        await deliverFocus(node("open-dialog"));
        expect(accepted.mock.lastCall?.[0] === nativePublicHost(node("open-dialog"))).toBe(true);
      });
    });

    describe("prop: modal", () => {
      it("closeOnFocusOut: false keeps a non-modal element open when focus leaves", async () => {
        const changed = jest.fn<ReturnType<OnChange>, Parameters<OnChange>>();
        const focused = await leaveNonModal(false, changed);
        expect(node("floating")).toBeOnTheScreen();
        expect(changed.mock.calls.map(([open]) => open)).toEqual([true]);
        await focused.blur();
      });
    });
  });

  describe("prop: restoreFocus", () => {
    it("true: restores focus to nearest tabbable element if currently focused element is removed", async () => {
      const { requests, frames } = await loseFocusedEditor("remove");
      await frames.next();
      expectRequests(requests, "three");
      const focused = await acceptEditor("three");
      await focused.blur();
    });

    it("restores focus to the nearest tabbable element when the focused element becomes hidden", async () => {
      const { requests, frames } = await loseFocusedEditor("hide");
      await frames.next();
      expectRequests(requests, "three");
      const focused = await acceptEditor("three");
      await focused.blur();
    });
  });
});

describe("native focus fallback controls", () => {
  it("chooses the first eligible reference child after activation from a later child", async () => {
    const { requests } = await openAndDismissFromReference("later-reference");
    expectRequests(requests, "open-dialog");
  });

  it("closes an opted-in nonmodal popup with the outside native focus event", async () => {
    const changed = jest.fn<ReturnType<OnChange>, Parameters<OnChange>>();
    const focused = await leaveNonModal(true, changed);
    expect(screen.queryByTestId("floating")).toBeNull();
    expect(changed.mock.calls.map(([open]) => open)).toEqual([true, false]);
    expect(changed.mock.lastCall?.[1].reason).toBe("focus-out");
    expect(changed.mock.lastCall?.[1].event).toBe(focused.payload);
    await focused.blur();
  });

  it("keeps the popup and outside focus when focus-out dismissal is canceled", async () => {
    const changed = jest.fn<ReturnType<OnChange>, Parameters<OnChange>>((open, details) => {
      if (!open) details.cancel();
    });
    const focused = await leaveNonModal(true, changed);
    expect(node("floating")).toBeOnTheScreen();
    expect(changed.mock.calls.map(([open]) => open)).toEqual([true, false]);
    expect(changed.mock.lastCall?.[1].event).toBe(focused.payload);
    await focused.blur();
  });

  it("falls back to the preceding host when the next host is disabled", async () => {
    const { requests, frames } = await loseFocusedEditor("hide", true);
    await frames.next();
    expectRequests(requests, "one");
    const focused = await acceptEditor("one");
    await focused.blur();
  });

  it("keeps accepted outside focus after removing the focused child", async () => {
    const { requests, frames } = await loseFocusedEditor("remove");
    const focused = await acceptEditor("outside");
    await frames.next();
    expectRequests(requests);
    expect(TextInput.State.currentlyFocusedInput() === nativePublicHost(node("outside"))).toBe(
      true,
    );
    await focused.blur();
  });
});
