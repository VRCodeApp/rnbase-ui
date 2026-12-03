import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { PreviewCard } from "@rnbase-ui/react/preview-card";
import { PortalHost } from "@rnbase-ui/react/host";
import {
  nativeBubble,
  nativeOutsidePress,
  nativePublicHost,
  renderUnderPortalHost,
} from "#overlay-fixture";

type Host = React.ComponentRef<typeof View>;
const openDelay = 600;
const noCollision = { side: "none", align: "none" } as const;

function mountTriggerAt(x: number): React.RefCallback<Host> {
  return (node) => {
    if (node) {
      Object.defineProperty(node, "measureInWindow", {
        configurable: true,
        value: (measure: (x: number, y: number, w: number, h: number) => void) =>
          measure(x, 70, 60, 30),
      });
    }
  };
}

function sceneWithTriggers({ holdExit = false, delayA = 0, delayB = openDelay } = {}) {
  const handle = PreviewCard.createHandle<number>();
  const actions = React.createRef<PreviewCard.Root.Actions>();
  const onOpenChange = jest.fn((open: boolean, details: PreviewCard.Root.ChangeEventDetails) => {
    if (!open && holdExit) details.preventUnmountOnClose();
  });
  const triggerA = mountTriggerAt(30);
  const triggerB = mountTriggerAt(185);

  const element = (
    <>
      <PreviewCard.Trigger
        handle={handle}
        id="a"
        testID="trigger-a"
        payload={1}
        delay={delayA}
        closeDelay={0}
        ref={triggerA}
      >
        Trigger 1
      </PreviewCard.Trigger>
      <PreviewCard.Trigger
        handle={handle}
        id="b"
        testID="trigger-b"
        payload={2}
        delay={delayB}
        closeDelay={0}
        ref={triggerB}
      >
        Trigger 2
      </PreviewCard.Trigger>
      <PreviewCard.Root handle={handle} actionsRef={actions} onOpenChange={onOpenChange}>
        {({ payload }) => (
          <PreviewCard.Portal keepMounted>
            <PreviewCard.Positioner
              testID="positioner"
              side="bottom"
              align="start"
              collisionAvoidance={noCollision}
              disableAnchorTracking
            >
              <PreviewCard.Popup testID="popup">{`Content ${payload}`}</PreviewCard.Popup>
            </PreviewCard.Positioner>
          </PreviewCard.Portal>
        )}
      </PreviewCard.Root>
    </>
  );
  return { element, handle, actions, onOpenChange };
}

async function tick(ms: number) {
  await act(() => {
    jest.advanceTimersByTime(ms);
  });
}

type Target = ReturnType<typeof screen.getByTestId>;
async function hover(target: Target, enter: boolean, relatedTarget?: unknown) {
  const name = enter ? "pointerEnter" : "pointerLeave";
  await fireEvent(target, name, {
    nativeEvent: { type: name.toLowerCase(), pointerType: "mouse", relatedTarget },
  });
}

async function focus(target: Target) {
  await fireEvent(target, "focus", { nativeEvent: { type: "focus" } });
}

async function escape(target: Target) {
  await fireEvent(target, "keyDown", {
    key: "Escape",
    nativeEvent: { key: "Escape" },
    preventDefault() {},
    stopPropagation() {},
  });
}

const popup = () => screen.getByTestId("popup", { includeHiddenElements: true });
const trigger = (id: string) => screen.getByTestId(`trigger-${id}`);

async function expectLeft(expected: number) {
  const positioner = screen.getByTestId("positioner");
  await fireEvent.layout(positioner, { x: 0, y: 0, width: 80, height: 28 });
  await waitFor(() => {
    expect(StyleSheet.flatten(positioner.props.style).left).toBe(expected);
  });
}

const outerTriggerRef = mountTriggerAt(30);
const innerTriggerRef = mountTriggerAt(95);

function NestedCards({
  defaultOuter = false,
  defaultInner = false,
  innerOpen,
  innerPortal = true,
  keepInner = false,
}: {
  defaultOuter?: boolean;
  defaultInner?: boolean;
  innerOpen?: boolean;
  innerPortal?: boolean;
  keepInner?: boolean;
}) {
  return (
    <>
      <Pressable testID="outside" />
      <PreviewCard.Root defaultOpen={defaultOuter}>
        <PreviewCard.Trigger
          testID="outer-trigger"
          ref={outerTriggerRef}
          delay={0}
          closeDelay={100}
        >
          Parent
        </PreviewCard.Trigger>
        <PreviewCard.Portal>
          <PreviewCard.Positioner disableAnchorTracking>
            <PreviewCard.Popup testID="outer">
              <PreviewCard.Root defaultOpen={defaultInner} open={innerOpen}>
                <PreviewCard.Trigger
                  testID="inner-trigger"
                  ref={innerTriggerRef}
                  delay={0}
                  closeDelay={100}
                >
                  Child
                </PreviewCard.Trigger>
                {innerPortal && (
                  <PreviewCard.Portal keepMounted={keepInner}>
                    <PreviewCard.Positioner disableAnchorTracking>
                      <PreviewCard.Popup testID="inner">Child content</PreviewCard.Popup>
                    </PreviewCard.Positioner>
                  </PreviewCard.Portal>
                )}
              </PreviewCard.Root>
            </PreviewCard.Popup>
          </PreviewCard.Positioner>
        </PreviewCard.Portal>
      </PreviewCard.Root>
    </>
  );
}

const outer = () => screen.getByTestId("outer");
const inner = () => screen.getByTestId("inner");
const outerTrigger = () => screen.getByTestId("outer-trigger");
const innerTrigger = () => screen.getByTestId("inner-trigger");

async function openNestedByHover() {
  await hover(outerTrigger(), true);
  expect(outer()).toHaveProp("data-open", "");
  await hover(outerTrigger(), false, nativePublicHost(outer()));
  await hover(outer(), true);
  await hover(innerTrigger(), true);
  expect(inner()).toHaveProp("data-open", "");
}

async function enterChildPopup() {
  const destination = nativePublicHost(inner());
  await hover(innerTrigger(), false, destination);
  await hover(outer(), false, destination);
  await hover(inner(), true);
}

describe("<PreviewCard.Root />", () => {
  afterEach(() => jest.useRealTimers());

  describe("handle-backed root ownership", () => {
    it("keeps a default-open root open while a detached trigger migrates after the initial commit", async () => {
      const handle = PreviewCard.createHandle();
      const onOpenChange = jest.fn();
      await render(
        <>
          <PreviewCard.Root
            handle={handle}
            defaultOpen
            defaultTriggerId="trigger"
            onOpenChange={onOpenChange}
          >
            <PreviewCard.Portal>
              <PreviewCard.Positioner>
                <PreviewCard.Popup testID="popup">Content</PreviewCard.Popup>
              </PreviewCard.Positioner>
            </PreviewCard.Portal>
          </PreviewCard.Root>
          <PreviewCard.Trigger handle={handle} id="trigger" testID="detached-trigger">
            Trigger
          </PreviewCard.Trigger>
        </>,
      );
      expect(screen.getByTestId("detached-trigger")).toHaveProp("data-popup-open", "");
      expect(popup()).toHaveProp("data-open", "");
      expect(handle.isOpen).toBe(true);
      expect(onOpenChange).not.toHaveBeenCalled();
    });
  });

  describe("multiple triggers within Root", () => {
    it("should open again after escape when focusing another trigger", async () => {
      await render(
        <PreviewCard.Root>
          <PreviewCard.Trigger id="a" testID="trigger-a" delay={0}>
            Trigger 1
          </PreviewCard.Trigger>
          <PreviewCard.Trigger id="b" testID="trigger-b" delay={0}>
            Trigger 2
          </PreviewCard.Trigger>
          <PreviewCard.Portal>
            <PreviewCard.Positioner>
              <PreviewCard.Popup testID="popup">Content</PreviewCard.Popup>
            </PreviewCard.Positioner>
          </PreviewCard.Portal>
        </PreviewCard.Root>,
      );
      await focus(trigger("a"));
      expect(popup()).toHaveProp("data-open", "");
      await escape(popup());
      await waitFor(() =>
        expect(screen.queryByTestId("popup", { includeHiddenElements: true })).toBeNull(),
      );
      await focus(trigger("b"));
      expect(popup()).toHaveProp("data-open", "");
      expect(trigger("b")).toHaveProp("data-popup-open", "");
    });
  });

  describe("multiple detached triggers", () => {
    it("should reposition to a different trigger when reopened with keepMounted=true", async () => {
      jest.useFakeTimers();
      const { element } = sceneWithTriggers({ delayB: 0 });
      await render(element);
      await hover(trigger("a"), true);
      await expectLeft(30);
      expect(popup()).toHaveTextContent("Content 1");
      await hover(trigger("a"), false);
      await tick(80);
      expect(popup()).not.toBeVisible();
      await hover(trigger("b"), true);
      await expectLeft(185);
      expect(popup()).toHaveTextContent("Content 2");
    });

    it("opens immediately when entering trigger B during trigger A close transition", async () => {
      jest.useFakeTimers();
      const { element, handle } = sceneWithTriggers({ holdExit: true });
      await render(element);
      await hover(trigger("a"), true);
      expect(popup()).toHaveTextContent("Content 1");
      await hover(trigger("a"), false);
      await tick(80);
      expect(handle.isOpen).toBe(false);
      expect(popup()).toHaveProp("data-ending-style", "");
      await hover(trigger("b"), true);
      expect(popup()).toHaveTextContent("Content 2");
      expect(handle.isOpen).toBe(true);
    });

    it("still respects trigger B open delay after trigger A close transition finishes", async () => {
      jest.useFakeTimers();
      const { element, actions, handle } = sceneWithTriggers({ holdExit: true });
      await render(element);
      await hover(trigger("a"), true);
      expect(popup()).toHaveTextContent("Content 1");
      await hover(trigger("a"), false);
      await tick(80);
      expect(popup()).toHaveProp("data-ending-style", "");
      await act(() => actions.current!.unmount());
      expect(popup()).not.toHaveProp("data-ending-style");
      await hover(trigger("b"), true);
      await tick(openDelay - 1);
      expect(handle.isOpen).toBe(false);
      await tick(1);
      expect(handle.isOpen).toBe(true);
      expect(popup()).toHaveTextContent("Content 2");
    });

    it("reopens immediately when re-hovering trigger A during its close transition", async () => {
      jest.useFakeTimers();
      const { element, handle } = sceneWithTriggers({ holdExit: true, delayA: openDelay });
      await render(element);
      await hover(trigger("a"), true);
      await tick(openDelay);
      expect(popup()).toHaveTextContent("Content 1");
      await hover(trigger("a"), false);
      await tick(80);
      expect(popup()).toHaveProp("data-ending-style", "");
      await hover(trigger("a"), true);
      expect(handle.isOpen).toBe(true);
      expect(popup()).toHaveTextContent("Content 1");
    });

    it("respects open delay on later same-trigger hovers after close lifecycle finishes", async () => {
      jest.useFakeTimers();
      const { element, actions, handle } = sceneWithTriggers({ holdExit: true, delayA: openDelay });
      await render(element);
      await hover(trigger("a"), true);
      await tick(openDelay);
      expect(popup()).toHaveTextContent("Content 1");
      await hover(trigger("a"), false);
      await tick(80);
      expect(popup()).toHaveProp("data-ending-style", "");
      await hover(trigger("a"), true);
      expect(handle.isOpen).toBe(true);
      await hover(trigger("a"), false);
      await tick(80);
      expect(handle.isOpen).toBe(false);
      expect(popup()).toHaveProp("data-ending-style", "");
      await act(() => actions.current!.unmount());
      await hover(trigger("a"), true);
      await tick(openDelay - 1);
      expect(handle.isOpen).toBe(false);
      await tick(1);
      expect(handle.isOpen).toBe(true);
      expect(popup()).toHaveTextContent("Content 1");
    });
  });

  describe.each([
    { name: "contained triggers" },
    { name: "detached triggers" },
    { name: "multiple detached triggers" },
  ])("when using $name", ({ name: arrangement }) => {
    describe("dismissal", () => {
      it("reopens on hover after Escape closes it", async () => {
        jest.useFakeTimers();
        const handle =
          arrangement === "contained triggers" ? undefined : PreviewCard.createHandle();
        const link = (
          <PreviewCard.Trigger handle={handle} id="a" delay={100} testID="trigger-a">
            Link
          </PreviewCard.Trigger>
        );
        await render(
          <>
            {handle && link}
            {arrangement === "multiple detached triggers" && (
              <PreviewCard.Trigger handle={handle} id="b" testID="trigger-b">
                Other link
              </PreviewCard.Trigger>
            )}
            <PreviewCard.Root handle={handle}>
              {!handle && link}
              <PreviewCard.Portal>
                <PreviewCard.Positioner disableAnchorTracking>
                  <PreviewCard.Popup testID="popup">Content</PreviewCard.Popup>
                </PreviewCard.Positioner>
              </PreviewCard.Portal>
            </PreviewCard.Root>
          </>,
        );
        await hover(trigger("a"), true);
        await tick(100);
        expect(popup()).toHaveProp("data-open", "");
        await escape(popup());
        await tick(1);
        expect(screen.queryByTestId("popup", { includeHiddenElements: true })).toBeNull();
        await hover(trigger("a"), false);
        await hover(trigger("a"), true);
        await tick(99);
        expect(screen.queryByTestId("popup", { includeHiddenElements: true })).toBeNull();
        await tick(1);
        expect(popup()).toHaveProp("data-open", "");
      });
    });
  });

  describe("nested preview card interactions", () => {
    it("keeps the parent preview card open when press starts in nested popup and ends outside", async () => {
      await renderUnderPortalHost(<NestedCards defaultOuter defaultInner />);
      const outside = screen.getByTestId("outside");
      const start = {
        pageX: 110,
        pageY: 125,
        identifier: 0,
        target: nativePublicHost(inner())._nativeTag,
      };
      const end = { ...start, pageX: 10, pageY: 10, target: nativePublicHost(outside)._nativeTag };
      await nativeBubble(inner(), "onTouchStart", {
        nativeEvent: { ...start, timestamp: 1, touches: [start] },
      });
      await fireEvent.press(outside, { nativeEvent: { ...end, timestamp: 130 } });
      await nativeBubble(outside, "onTouchEnd", {
        nativeEvent: { ...end, timestamp: 130, changedTouches: [end], touches: [] },
      });
      expect(outer()).toHaveProp("data-open", "");
      expect(inner()).toHaveProp("data-open", "");
      await nativeOutsidePress(outside);
      await waitFor(() => expect(screen.queryByTestId("inner")).toBeNull());
    });

    describe("race condition between close timers and hover-open logic", () => {
      it("keeps the parent open and re-opens the child when re-entering after partial close", async () => {
        jest.useFakeTimers();
        await renderUnderPortalHost(<NestedCards defaultOuter />);
        await hover(innerTrigger(), true);
        expect(inner()).toHaveProp("data-open", "");
        await hover(inner(), false);
        await hover(outer(), false);
        await tick(50);
        expect(inner()).toHaveProp("data-open", "");
        await hover(outer(), true);
        await tick(51);
        expect(screen.queryByTestId("inner")).toBeNull();
        expect(outer()).toHaveProp("data-open", "");
        await hover(innerTrigger(), true);
        await enterChildPopup();
        await tick(101);
        expect(outer()).toHaveProp("data-open", "");
        expect(inner()).toHaveProp("data-open", "");
      });
    });

    describe("synchronized closing", () => {
      it("parent popup closes as soon as the child popup closes", async () => {
        jest.useFakeTimers();
        await renderUnderPortalHost(<NestedCards />);
        await openNestedByHover();
        await enterChildPopup();
        await hover(inner(), false);
        await tick(99);
        expect(outer()).toHaveProp("data-open", "");
        expect(inner()).toHaveProp("data-open", "");
        await tick(2);
        expect(screen.queryByTestId("inner")).toBeNull();
        expect(screen.queryByTestId("outer")).toBeNull();
      });
    });
  });

  describe("popup tree membership", () => {
    it("closes a nested preview card and its parent when the pointer leaves both", async () => {
      jest.useFakeTimers();
      await renderUnderPortalHost(<NestedCards />);
      await openNestedByHover();
      await enterChildPopup();
      // A full close delay passes while the pointer is over the child.
      await tick(101);
      expect(outer()).toHaveProp("data-open", "");
      expect(inner()).toHaveProp("data-open", "");
      await hover(inner(), false);
      await tick(101);
      expect(screen.queryByTestId("inner")).toBeNull();
      expect(screen.queryByTestId("outer")).toBeNull();
    });

    it("closes on leave after a nested preview card closes once its portal unmounted while open", async () => {
      jest.useFakeTimers();
      const view = await render(
        <PortalHost>
          <NestedCards innerOpen={false} />
        </PortalHost>,
      );
      await hover(outerTrigger(), true);
      await hover(outerTrigger(), false, nativePublicHost(outer()));
      await hover(outer(), true);
      await view.rerender(
        <PortalHost>
          <NestedCards innerOpen />
        </PortalHost>,
      );
      expect(inner()).toHaveProp("data-open", "");
      await view.rerender(
        <PortalHost>
          <NestedCards innerOpen innerPortal={false} />
        </PortalHost>,
      );
      expect(screen.queryByTestId("inner", { includeHiddenElements: true })).toBeNull();
      await view.rerender(
        <PortalHost>
          <NestedCards innerOpen={false} innerPortal={false} />
        </PortalHost>,
      );
      expect(outer()).toHaveProp("data-open", "");
      await hover(outer(), false);
      await tick(101);
      expect(screen.queryByTestId("outer")).toBeNull();
    });

    it("closes on leave while a kept-mounted preview card nested in it is closed", async () => {
      jest.useFakeTimers();
      await renderUnderPortalHost(<NestedCards keepInner />);
      await hover(outerTrigger(), true);
      await hover(outerTrigger(), false, nativePublicHost(outer()));
      await hover(outer(), true);
      const kept = screen.getByTestId("inner", { includeHiddenElements: true });
      expect(kept).not.toBeVisible();
      await hover(outer(), false);
      await tick(101);
      expect(screen.queryByTestId("outer")).toBeNull();
    });
  });
});
