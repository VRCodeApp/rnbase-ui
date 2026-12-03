import { PortalHost } from "@rnbase-ui/react/host";
import { Tooltip } from "@rnbase-ui/react/tooltip";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Fragment, useState, type ComponentRef } from "react";
import type { View } from "react-native";
import { nativeBubble, nativePublicHost, pointerHover } from "#overlay-fixture";

type Host = ComponentRef<typeof View>;
type Rect = [x: number, y: number, width: number, height: number];
const hidden = { includeHiddenElements: true };

function measure(rect: Rect) {
  return (host: Host | null) => {
    if (host) {
      Object.defineProperty(host, "measureInWindow", {
        configurable: true,
        value(callback: (...measured: Rect) => void) {
          callback(...rect);
        },
      });
    }
  };
}

const arrowMeasurement = measure([0, 0, 10, 10]);

function ArrowScene({
  arrowPadding,
  triggerWidth,
}: {
  arrowPadding: number;
  triggerWidth: number;
}) {
  return (
    <PortalHost>
      <Tooltip.Root open>
        <Tooltip.Trigger ref={measure([0, 30, triggerWidth, 20])}>Trigger</Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Positioner side="bottom" arrowPadding={arrowPadding} testID="positioner">
            <Tooltip.Popup>
              <Tooltip.Arrow
                testID="arrow"
                ref={arrowMeasurement}
                style={{ width: 10, height: 10 }}
              />
            </Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>
    </PortalHost>
  );
}

function layout(width: number, height = 40) {
  return fireEvent.layout(screen.getByTestId("positioner", hidden), { x: 0, y: 0, width, height });
}

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("<Tooltip.Arrow />", () => {
  it("is marked uncentered when it cannot point at the anchor", async () => {
    await render(<ArrowScene arrowPadding={40} triggerWidth={20} />);
    await layout(200);
    const arrow = screen.getByTestId("arrow", hidden);
    await waitFor(() => expect(arrow).toHaveStyle({ position: "absolute", left: 40 }));
    expect(arrow).toHaveProp("data-side", "bottom");
    expect(arrow).toHaveProp("data-uncentered", "");
  });

  it("is not marked uncentered when it can point at the anchor", async () => {
    await render(<ArrowScene arrowPadding={0} triggerWidth={200} />);
    await layout(200);
    const arrow = screen.getByTestId("arrow", hidden);
    await waitFor(() => expect(arrow).toHaveStyle({ position: "absolute", left: 90 }));
    expect(arrow).toHaveProp("data-side", "bottom");
    expect(arrow).not.toHaveProp("data-uncentered");
  });
});

describe("<Tooltip.Viewport />", () => {
  it("anchors the positioner from the far edge while it transitions", async () => {
    await render(
      <PortalHost>
        <Tooltip.Root>
          <Tooltip.Trigger ref={measure([300, 150, 50, 20])}>Trigger</Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Positioner side="left" sideOffset={8} testID="positioner">
              <Tooltip.Popup>
                <Tooltip.Viewport>Content</Tooltip.Viewport>
              </Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Portal>
        </Tooltip.Root>
      </PortalHost>,
    );
    await nativeBubble(screen.getByRole("button", { name: "Trigger" }), "onFocus", {
      nativeEvent: {},
    });
    for (const width of [80, 140]) {
      await layout(width);
      const positioner = screen.getByTestId("positioner", hidden);
      await waitFor(() => expect(positioner).toHaveStyle({ left: 292 - width, top: 140 }));
      expect(positioner).toHaveProp("data-side", "left");
    }
  });
});

describe("<Tooltip.Root />", () => {
  describe("handle-backed root ownership", () => {
    it("keeps a default-open root open while a detached trigger migrates after the initial commit", async () => {
      const handle = Tooltip.createHandle();
      const onOpenChange = jest.fn();
      const scene = (withRoot: boolean) => (
        <PortalHost>
          {withRoot && (
            <Tooltip.Root
              handle={handle}
              defaultOpen
              defaultTriggerId="detached"
              onOpenChange={onOpenChange}
            >
              <Tooltip.Portal>
                <Tooltip.Positioner>
                  <Tooltip.Popup testID="popup">Content</Tooltip.Popup>
                </Tooltip.Positioner>
              </Tooltip.Portal>
            </Tooltip.Root>
          )}
          <Tooltip.Trigger handle={handle} id="detached" key="detached">
            Trigger
          </Tooltip.Trigger>
        </PortalHost>
      );
      const { rerender } = await render(scene(false));
      const trigger = screen.getByRole("button", { name: "Trigger" });
      expect(trigger).not.toHaveProp("data-popup-open");
      await rerender(scene(true));
      await act(async () => {});
      expect(trigger).toHaveProp("data-popup-open", "");
      expect(screen.getByTestId("popup")).toHaveProp("data-open", "");
      expect(handle.isOpen).toBe(true);
      expect(onOpenChange).not.toHaveBeenCalled();
    });
  });

  describe.each([
    { name: "contained triggers" },
    { name: "detached triggers" },
    { name: "multiple detached triggers" },
  ])("when using $name", ({ name }) => {
    describe("animations", () => {
      it("unmounts an exiting tooltip when another tooltip opens", async () => {
        const onFirstOpen = jest.fn();
        function TwoTooltips() {
          const [first] = useState(() => Tooltip.createHandle());
          const [second] = useState(() => Tooltip.createHandle());
          return (
            <PortalHost>
              <Tooltip.Provider timeout={30000}>
                {[first, second].map((handle, index) => {
                  const id = index + 1;
                  const contained = name === "contained triggers";
                  const trigger = (
                    <Tooltip.Trigger delay={0} handle={contained ? undefined : handle}>
                      {`Trigger ${id}`}
                    </Tooltip.Trigger>
                  );
                  return (
                    <Fragment key={id}>
                      {!contained && trigger}
                      {name === "multiple detached triggers" && (
                        <Tooltip.Trigger handle={handle}>{`Other ${id}`}</Tooltip.Trigger>
                      )}
                      <Tooltip.Root
                        handle={contained ? undefined : handle}
                        onOpenChange={index === 0 ? onFirstOpen : undefined}
                      >
                        {contained && trigger}
                        <Tooltip.Portal>
                          <Tooltip.Positioner>
                            <Tooltip.Popup testID={`popup-${id}`}>{`Content ${id}`}</Tooltip.Popup>
                          </Tooltip.Positioner>
                        </Tooltip.Portal>
                      </Tooltip.Root>
                    </Fragment>
                  );
                })}
              </Tooltip.Provider>
            </PortalHost>
          );
        }
        await render(<TwoTooltips />);
        const first = screen.getByRole("button", { name: "Trigger 1" });
        const second = screen.getByRole("button", { name: "Trigger 2" });
        await pointerHover(first, true);
        expect(screen.getByTestId("popup-1")).toHaveProp("data-open", "");
        await pointerHover(first, false);
        await pointerHover(second, true);
        expect(screen.getByTestId("popup-2")).toHaveProp("data-open", "");
        await waitFor(() => expect(screen.queryByTestId("popup-1", hidden)).toBeNull());
        expect(onFirstOpen.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
          [true, "trigger-hover"],
          [false, "trigger-hover"],
        ]);
      });
    });
  });

  describe("hover changes", () => {
    it("commits a hover open while the hover event is dispatched", async () => {
      const onOpenChange = jest.fn();
      await render(
        <PortalHost>
          <Tooltip.Root onOpenChange={onOpenChange}>
            <Tooltip.Trigger delay={0}>Trigger</Tooltip.Trigger>
            <Tooltip.Portal>
              <Tooltip.Positioner>
                <Tooltip.Popup testID="popup">Content</Tooltip.Popup>
              </Tooltip.Positioner>
            </Tooltip.Portal>
          </Tooltip.Root>
        </PortalHost>,
      );
      const trigger = screen.getByRole("button", { name: "Trigger" });
      await act(() => {
        trigger.props.onPointerEnter({
          nativeEvent: { type: "pointerenter", pointerType: "mouse" },
        });
        expect(onOpenChange).toHaveBeenCalledTimes(1);
        expect(onOpenChange).toHaveBeenCalledWith(
          true,
          expect.objectContaining({ reason: "trigger-hover" }),
        );
      });
      expect(screen.getByTestId("popup")).toHaveProp("data-open", "");
    });

    it("reopens immediately when re-hovering the trigger during its close transition", async () => {
      jest.useFakeTimers();
      try {
        const onOpenChange = jest.fn((open: boolean, details: Tooltip.Root.ChangeEventDetails) => {
          if (!open) details.preventUnmountOnClose();
        });
        await render(
          <PortalHost>
            <Tooltip.Root onOpenChange={onOpenChange}>
              <Tooltip.Trigger delay={600}>Trigger</Tooltip.Trigger>
              <Tooltip.Portal keepMounted>
                <Tooltip.Positioner>
                  <Tooltip.Popup testID="popup">Content</Tooltip.Popup>
                </Tooltip.Positioner>
              </Tooltip.Portal>
            </Tooltip.Root>
          </PortalHost>,
        );
        const trigger = screen.getByRole("button", { name: "Trigger" });
        await pointerHover(trigger, true);
        await act(() => jest.advanceTimersByTime(599));
        expect(onOpenChange).not.toHaveBeenCalled();
        await act(() => jest.advanceTimersByTime(1));
        const popup = screen.getByTestId("popup");
        await pointerHover(trigger, false);
        expect(popup).toHaveProp("data-ending-style", "");
        await pointerHover(trigger, true);
        expect(popup).toHaveProp("data-open", "");
        expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([true, false, true]);
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe("multiple detached triggers", () => {
    it("should close when focusing a disabled trigger while another trigger is open", async () => {
      const handle = Tooltip.createHandle<number>();
      const onOpenChange = jest.fn();
      await render(
        <PortalHost>
          <Tooltip.Trigger handle={handle} id="first" payload={1}>
            First
          </Tooltip.Trigger>
          <Tooltip.Trigger handle={handle} id="disabled" payload={2} disabled>
            Disabled
          </Tooltip.Trigger>
          <Tooltip.Root handle={handle} onOpenChange={onOpenChange}>
            {({ payload }) => (
              <Tooltip.Portal>
                <Tooltip.Positioner>
                  <Tooltip.Popup testID="popup">{`Payload ${payload}`}</Tooltip.Popup>
                </Tooltip.Positioner>
              </Tooltip.Portal>
            )}
          </Tooltip.Root>
        </PortalHost>,
      );
      const first = screen.getByRole("button", { name: "First" });
      const disabled = screen.getByRole("button", { name: "Disabled" });
      expect(disabled).toBeDisabled();
      await nativeBubble(first, "onFocus", { nativeEvent: {} });
      expect(screen.getByTestId("popup")).toHaveTextContent("Payload 1");
      const losingFocus = {
        nativeEvent: {},
        relatedTarget: nativePublicHost(disabled),
      };
      const gainingFocus = {
        nativeEvent: {},
        relatedTarget: nativePublicHost(first),
      };
      await nativeBubble(first, "onBlur", losingFocus);
      await nativeBubble(disabled, "onFocus", gainingFocus);
      await waitFor(() => expect(screen.queryByTestId("popup")).toBeNull());
      expect(disabled).not.toHaveProp("data-popup-open");
      expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([true, false]);
    });
  });

  it("keeps the tooltip open when moving across spaced triggers without a closeDelay", async () => {
    jest.useFakeTimers();
    const handle = Tooltip.createHandle<number>();
    const onOpenChange = jest.fn();
    await render(
      <PortalHost>
        <Tooltip.Provider timeout={400}>
          {[1, 2, 3].map((index) => (
            <Tooltip.Trigger
              key={index}
              id={String(index)}
              handle={handle}
              payload={index}
              delay={0}
              ref={measure([40 + 72 * (index - 1), 100, 40, 20])}
            >
              {`Trigger ${index}`}
            </Tooltip.Trigger>
          ))}
          <Tooltip.Root handle={handle} onOpenChange={onOpenChange}>
            {({ payload }) => (
              <Tooltip.Portal>
                <Tooltip.Positioner ref={measure([20, 75, 250, 20])}>
                  <Tooltip.Popup testID="popup">{`Payload ${payload}`}</Tooltip.Popup>
                </Tooltip.Positioner>
              </Tooltip.Portal>
            )}
          </Tooltip.Root>
        </Tooltip.Provider>
      </PortalHost>,
    );
    const [first, second, third] = [1, 2, 3].map((index) =>
      screen.getByRole("button", { name: `Trigger ${index}` }),
    );
    await pointerHover(first, true);
    const popup = screen.getByTestId("popup");
    expect(popup).toHaveTextContent("Payload 1");
    for (const [index, leaving, entering] of [
      [2, first, second],
      [3, second, third],
    ] as const) {
      await fireEvent(leaving, "pointerLeave", {
        nativeEvent: {
          type: "pointerleave",
          pointerType: "mouse",
          pageX: 80 + 72 * (index - 2),
          pageY: 98,
        },
      });
      // Move into the next trigger one frame later, within the native hover transit window.
      await act(() => jest.advanceTimersByTime(16));
      expect(popup).toHaveProp("data-open", "");
      await pointerHover(entering, true);
      await act(() => jest.advanceTimersByTime(100));
      expect(screen.getByTestId("popup")).toBe(popup);
      expect(popup).toHaveTextContent(`Payload ${index}`);
    }
    expect(onOpenChange.mock.calls.filter(([open]) => !open)).toHaveLength(0);
  });
});
