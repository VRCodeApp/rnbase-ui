import * as React from "react";
import { Popover } from "@rnbase-ui/react/popover";
import { act, screen } from "@testing-library/react-native";
import { View } from "react-native";
import {
  flushOverlayCloseFocus,
  nativeClock,
  nativePointer,
  nativePublicHost,
  placeNestedFixturePopover,
  renderUnderPortalHost,
} from "#overlay-fixture";

type Host = React.ComponentRef<typeof View>;
const instantEnter = (complete: () => void) => complete();
type Instant = Popover.Popup.State["instant"];
const hidden = { includeHiddenElements: true };

function animationOnHost() {
  let finish: () => void = () => {};
  const finished = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const read = jest.fn(() => [{ finished }]);
  const attach = (host: Host | null) => {
    if (host) {
      // Supply the completion surface the transition code normally gets from CSS.
      // No layout or animation timing is inferred from the renderer.
      Object.assign(host, { getAnimations: read, getRootNode: () => host });
    }
  };
  return {
    attach,
    read,
    finish: () =>
      act(async () => {
        finish();
        await finished;
      }),
  };
}

nativeClock.withFakeTimers({ doNotFake: ["queueMicrotask"] });
afterAll(flushOverlayCloseFocus);

describe("<Popover.Root />", () => {
  describe("closing before the popup attaches", () => {
    it("waits for the closing animation once the popup attaches", async () => {
      const exit = animationOnHost();
      const complete = jest.fn();
      const order: string[] = [];

      function App() {
        const [open, setOpen] = React.useState(true);
        const attach = React.useCallback((host: Host | null) => {
          exit.attach(host);
          if (host) order.push("attach");
        }, []);
        React.useLayoutEffect(() => {
          order.push("close");
          setOpen(false);
        }, []);
        return (
          <Popover.Root open={open} onOpenChange={setOpen} onOpenChangeComplete={complete}>
            <Popover.Trigger>Open</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup ref={attach} onEnter={instantEnter} testID="popup">
                  Content
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        );
      }

      await renderUnderPortalHost(<App />);
      const popup = screen.getByTestId("popup", hidden);
      expect(order).toEqual(["close", "attach"]);
      expect(popup).toHaveProp("data-ending-style", "");
      await nativeClock.tickAsync(32);
      expect(exit.read).toHaveBeenCalled();
      expect(complete).not.toHaveBeenCalledWith(false);
      expect(screen.getByTestId("popup", hidden)).toBe(popup);

      await exit.finish();
      expect(complete).toHaveBeenLastCalledWith(false);
      expect(screen.queryByTestId("popup", hidden)).toBeNull();
    });
  });

  describe("multiple detached triggers", () => {
    async function renderTriggerSwitch(lateCommit = false) {
      const movement = animationOnHost();
      const exit = animationOnHost();
      const ending: Instant[] = [];
      const pending: Instant[] = [];
      const opened: unknown[] = [];
      const completed = jest.fn();
      const handle = Popover.createHandle<number>();
      const firstTrigger = React.createRef<Host>();
      let closeRequested = false;

      function App() {
        const [open, setOpen] = React.useState(false);
        const [triggerId, setTriggerId] = React.useState<string | null>(null);
        return (
          <>
            <Popover.Trigger
              ref={firstTrigger}
              handle={handle}
              id="trigger-1"
              payload={1}
              openOnHover
              delay={0}
            >
              Trigger 1
            </Popover.Trigger>
            <Popover.Trigger handle={handle} id="trigger-2" payload={2} openOnHover delay={0}>
              Trigger 2
            </Popover.Trigger>
            <Popover.Root
              handle={handle}
              open={open}
              triggerId={triggerId}
              onOpenChangeComplete={completed}
              onOpenChange={(next, details) => {
                if (next) {
                  const trigger = details.trigger;
                  opened.push(trigger);
                  setTriggerId(trigger === firstTrigger.current ? "trigger-1" : "trigger-2");
                  closeRequested = false;
                  setOpen(true);
                } else {
                  closeRequested = true;
                  if (lateCommit) setTimeout(() => setOpen(false), 400);
                  else setOpen(false);
                }
              }}
            >
              {({ payload }) => (
                <Popover.Portal>
                  <Popover.Positioner ref={movement.attach} testID="popup-positioner">
                    <Popover.Popup
                      ref={exit.attach}
                      testID="popup"
                      onEnter={instantEnter}
                      render={(props, state) => {
                        if (state.transitionStatus === "ending") ending.push(state.instant);
                        else if (closeRequested) pending.push(state.instant);
                        return <View {...props} />;
                      }}
                    >
                      {String(payload)}
                    </Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              )}
            </Popover.Root>
          </>
        );
      }

      await renderUnderPortalHost(<App />);
      const first = screen.getByRole("button", { name: "Trigger 1" });
      const second = screen.getByRole("button", { name: "Trigger 2" });
      await nativePointer(first, "pointerEnter");
      await placeNestedFixturePopover("Trigger 1", "popup");
      expect(screen.getByTestId("popup")).toHaveTextContent(/^1$/);
      await nativePointer(first, "pointerLeave", { relatedTarget: second });
      await nativePointer(second, "pointerEnter");
      await placeNestedFixturePopover("Trigger 2", "popup");
      const popup = screen.getByTestId("popup");
      expect(popup).toHaveTextContent(/^2$/);
      expect(opened).toEqual([nativePublicHost(first), nativePublicHost(second)]);
      await nativeClock.tickAsync(32);
      expect(movement.read).toHaveBeenCalled();
      expect(popup).not.toHaveProp("data-instant", "trigger-change");
      return { second, popup, movement, exit, ending, pending, completed };
    }

    it("does not restore the trigger-change instant after a reopen on the same trigger", async () => {
      const { second, popup, movement, exit, completed } = await renderTriggerSwitch();
      await nativePointer(second, "pointerLeave");
      await nativeClock.tickAsync(40);
      expect(popup).toHaveProp("data-ending-style", "");
      await nativeClock.tickAsync(32);
      expect(exit.read).toHaveBeenCalled();
      expect(completed).not.toHaveBeenCalledWith(false);

      await nativePointer(second, "pointerEnter");
      await nativeClock.tickAsync(32);
      expect(screen.getByTestId("popup")).toBe(popup);
      expect(popup).not.toHaveProp("data-ending-style");
      await movement.finish();
      expect(popup).not.toHaveProp("data-instant");
      await exit.finish();
      expect(popup).toHaveProp("data-open", "");
      expect(completed).not.toHaveBeenCalledWith(false);
    });

    it("does not restore the trigger-change instant when a controlled close commits late", async () => {
      const { second, popup, movement, exit, ending, pending } = await renderTriggerSwitch(true);
      await nativePointer(second, "pointerLeave");
      await nativeClock.tickAsync(200);
      expect(popup).toHaveProp("data-open", "");
      await movement.finish();
      expect(pending).toContain("trigger-change");

      await nativeClock.tickAsync(250);
      expect(popup).toHaveProp("data-ending-style", "");
      expect(ending.length).toBeGreaterThan(0);
      expect(ending).not.toContain("trigger-change");
      await nativeClock.tickAsync(32);
      expect(exit.read).toHaveBeenCalled();
      await exit.finish();
      expect(screen.queryByTestId("popup", hidden)).toBeNull();
    });

    it("does not restore the trigger-change instant after a hover close has started", async () => {
      const { second, popup, movement, exit, completed } = await renderTriggerSwitch();
      await nativePointer(second, "pointerLeave");
      await nativeClock.tickAsync(40);
      expect(popup).toHaveProp("data-ending-style", "");
      await nativeClock.tickAsync(32);
      await movement.finish();
      expect(screen.getByTestId("popup", hidden)).toBe(popup);
      expect(popup).toHaveProp("data-ending-style", "");
      expect(popup).not.toHaveProp("data-instant");
      expect(completed).not.toHaveBeenCalledWith(false);
      await exit.finish();
      expect(completed).toHaveBeenLastCalledWith(false);
      expect(screen.queryByTestId("popup", hidden)).toBeNull();
    });
  });
});
