import * as React from "react";
import { StyleSheet, View } from "react-native";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { PreviewCard } from "@rnbase-ui/react/preview-card";
import { PortalHost, type PortalHostHandle } from "@rnbase-ui/react/host";

type Host = React.ComponentRef<typeof View>;
type Rect = [x: number, y: number, width: number, height: number];

const lines = [
  { x: 0, y: 0, width: 110, height: 18 },
  { x: 3, y: 18, width: 85, height: 18 },
  { x: 0, y: 36, width: 53, height: 18 },
];
const link = "A link that wraps across three lines";
const otherLink = "Another link with wrapped lines";
const noCollision = { side: "none", align: "none" } as const;

function measureHost(host: Host, getWindow: () => Rect, getViewport = getWindow) {
  Object.defineProperties(host, {
    measureInWindow: {
      configurable: true,
      value: (callback: (...values: Rect) => void) => callback(...getWindow()),
    },
    measure: {
      configurable: true,
      value: (
        callback: (x: number, y: number, w: number, h: number, px: number, py: number) => void,
      ) => {
        const [x, y, width, height] = getViewport();
        callback(0, 0, width, height, x, y);
      },
    },
  });
}

function nativeGeometry(delay = 0, side: "top" | "bottom" | "left" | "right" = "bottom") {
  const trigger = React.createRef<Host>();
  const destination = React.createRef<PortalHostHandle>();
  let triggerWindow: Rect = [40, 70, 130, 72];
  let triggerViewport: Rect = [20, 40, 130, 72];
  const measureTrigger: React.RefCallback<Host> = (element) => {
    trigger.current = element;
    if (element)
      measureHost(
        element,
        () => triggerWindow,
        () => triggerViewport,
      );
  };
  const measureOtherTrigger: React.RefCallback<Host> = (element) => {
    if (element) measureHost(element, () => [160, 115, 130, 72]);
  };
  const measurePositioner: React.RefCallback<Host> = (element) => {
    if (element) measureHost(element, () => [0, 0, 80, 40]);
  };
  function scene(
    props: {
      open?: boolean;
      keepMounted?: boolean;
      triggerId?: string;
      other?: boolean;
      clipped?: boolean;
      track?: boolean;
      anchor?: PreviewCard.Positioner.Props["anchor"];
      onOpenChange?: PreviewCard.Root.Props["onOpenChange"];
    } = {},
  ) {
    return (
      <PreviewCard.Root
        open={props.open}
        triggerId={props.triggerId}
        onOpenChange={props.onOpenChange}
      >
        <PreviewCard.Trigger
          id="trigger"
          ref={measureTrigger}
          delay={delay}
          closeDelay={0}
          testID="trigger"
        >
          {link}
        </PreviewCard.Trigger>
        {props.other && (
          <PreviewCard.Trigger id="other" ref={measureOtherTrigger} delay={0} testID="other">
            {otherLink}
          </PreviewCard.Trigger>
        )}
        {props.clipped && (
          <View testID="destination">
            <PortalHost ref={destination} />
          </View>
        )}
        <PreviewCard.Portal
          keepMounted={props.keepMounted}
          container={props.clipped ? destination : undefined}
        >
          <PreviewCard.Positioner
            ref={measurePositioner}
            testID="positioner"
            side={side}
            align="start"
            sideOffset={5}
            collisionAvoidance={props.clipped ? undefined : noCollision}
            collisionBoundary={props.clipped ? { x: 0, y: 0, width: 300, height: 120 } : undefined}
            collisionPadding={props.clipped ? 0 : undefined}
            anchor={props.clipped ? trigger : props.anchor}
            disableAnchorTracking={props.track === false}
          >
            <PreviewCard.Popup>Preview content</PreviewCard.Popup>
          </PreviewCard.Positioner>
        </PreviewCard.Portal>
      </PreviewCard.Root>
    );
  }
  return {
    scene,
    trigger,
    moveWindow(next: Rect, viewport: Rect) {
      triggerWindow = next;
      triggerViewport = viewport;
    },
  };
}

async function textLayout(metrics = lines, label = link) {
  const text = screen.getByText(label);
  await fireEvent.layout(text, { x: 7, y: 4, width: 116, height: 54 });
  await fireEvent(text, "textLayout", { nativeEvent: { lines: metrics } });
}

async function pointer(
  type: "pointerEnter" | "pointerMove" | "pointerLeave",
  x: number,
  y: number,
  pointerType = "mouse",
) {
  await fireEvent(screen.getByTestId("trigger"), type, {
    nativeEvent: {
      type: type.toLowerCase(),
      pointerType,
      clientX: x,
      clientY: y,
      pageX: x,
      pageY: y,
    },
  });
}

async function expectPosition(x: number, y: number, layout = true) {
  const positioner = screen.getByTestId("positioner");
  if (layout) await fireEvent.layout(positioner, { x: 0, y: 0, width: 80, height: 40 });
  await waitFor(() => {
    const { left, top } = StyleSheet.flatten(positioner.props.style);
    expect({ x: left, y: top }).toEqual({ x, y });
  });
}

async function focusLink() {
  await fireEvent(screen.getByTestId("trigger"), "focus", { nativeEvent: { type: "focus" } });
}

describe("<PreviewCard.Positioner />", () => {
  describe("multiline inline trigger", () => {
    afterEach(() => jest.useRealTimers());
    it("positions the popup relative to the hovered line of a multiline trigger", async () => {
      const fixture = nativeGeometry();
      await render(fixture.scene());
      await textLayout();
      await pointer("pointerEnter", 41, 67);
      expect(screen.getByText("Preview content")).toBeVisible();
      await expectPosition(50, 115);
    });

    it("falls back to the measured host when no text layout is available", async () => {
      const fixture = nativeGeometry();
      await render(fixture.scene());
      await pointer("pointerEnter", 41, 67);
      await expectPosition(40, 147);
    });

    it("falls back to the measured host for a single line", async () => {
      const fixture = nativeGeometry();
      await render(fixture.scene());
      await textLayout([lines[0]]);
      await pointer("pointerEnter", 41, 52);
      await expectPosition(40, 147);
    });

    it("falls back to the measured host when text layout contains invalid metrics", async () => {
      const fixture = nativeGeometry();
      await render(fixture.scene());
      await textLayout([{ ...lines[0], y: Number.NaN }, lines[1]]);
      await pointer("pointerEnter", 41, 67);
      await expectPosition(40, 147);
    });

    it("stays closed for a delivered touch pointer over wrapped text", async () => {
      const fixture = nativeGeometry();
      await render(fixture.scene());
      await textLayout();
      await pointer("pointerEnter", 41, 67, "touch");
      expect(screen.queryByText("Preview content")).toBeNull();
    });

    describe("with delayed opening", () => {
      it("uses the latest hovered line", async () => {
        jest.useFakeTimers();
        const fixture = nativeGeometry(100);
        await render(fixture.scene());
        await textLayout();
        await pointer("pointerEnter", 41, 52);
        await act(() => {
          jest.advanceTimersByTime(99);
        });
        expect(screen.queryByText("Preview content")).toBeNull();
        await pointer("pointerMove", 41, 67);
        await act(() => {
          jest.advanceTimersByTime(1);
        });
        await expectPosition(50, 115);
      });
    });

    it("keeps the popup aligned after page scroll", async () => {
      jest.useFakeTimers();
      const fixture = nativeGeometry();
      await render(fixture.scene());
      await textLayout();
      await pointer("pointerEnter", 41, 67);
      await expectPosition(50, 115);
      // Change the measured window and viewport origins with no new pointer or layout event.
      fixture.moveWindow([40, 45, 130, 72], [20, 15, 130, 72]);
      await act(() => {
        jest.advanceTimersByTime(64);
      });
      await expectPosition(50, 90, false);
    });

    it("stays anchored to the opened line while already open", async () => {
      const fixture = nativeGeometry();
      await render(fixture.scene());
      await textLayout();
      await pointer("pointerEnter", 41, 67);
      await expectPosition(50, 115);
      await pointer("pointerMove", 41, 87);
      await expectPosition(50, 115);
    });

    it("re-anchors to a newly entered line while reopening during close transition", async () => {
      jest.useFakeTimers();
      const fixture = nativeGeometry(100);
      await render(
        fixture.scene({
          keepMounted: true,
          track: false,
          onOpenChange(open, details) {
            if (!open) details.preventUnmountOnClose();
          },
        }),
      );
      await textLayout();
      await pointer("pointerEnter", 41, 67);
      await act(() => {
        jest.advanceTimersByTime(100);
      });
      await expectPosition(50, 115);
      await pointer("pointerLeave", 41, 67);
      await act(() => {
        jest.advanceTimersByTime(40);
      });
      expect(screen.getByTestId("positioner")).toHaveProp("data-closed", "");
      await pointer("pointerEnter", 41, 52);
      expect(screen.getByTestId("positioner")).toHaveProp("data-open", "");
      await expectPosition(47, 97);
    });

    it("positions the popup relative to the side-aligned rect when open is controlled", async () => {
      const fixture = nativeGeometry();
      await render(fixture.scene({ open: true }));
      await textLayout();
      await expectPosition(47, 133);
    });

    it("clears hovered-line coords after close before controlled reopen of the same trigger", async () => {
      const fixture = nativeGeometry();
      const onOpenChange = jest.fn();
      const view = await render(fixture.scene({ open: false, keepMounted: true, onOpenChange }));
      await textLayout();
      await pointer("pointerEnter", 41, 67);
      expect(onOpenChange).toHaveBeenCalledWith(
        true,
        expect.objectContaining({ reason: "trigger-hover" }),
      );
      await view.rerender(fixture.scene({ open: true, keepMounted: true, onOpenChange }));
      await expectPosition(50, 115);
      await view.rerender(fixture.scene({ open: false, keepMounted: true, onOpenChange }));
      await waitFor(() =>
        expect(
          screen.getByText("Preview content", { includeHiddenElements: true }),
        ).not.toBeVisible(),
      );
      await view.rerender(fixture.scene({ open: true, keepMounted: true, onOpenChange }));
      await expectPosition(47, 133);
    });

    it("ignores stale hovered coords when a controlled trigger switch reuses the popup", async () => {
      const fixture = nativeGeometry();
      const initial = { open: false, keepMounted: true, other: true, triggerId: "trigger" };
      const view = await render(fixture.scene(initial));
      await textLayout();
      await textLayout(lines, otherLink);
      await pointer("pointerEnter", 41, 67);
      await view.rerender(fixture.scene({ ...initial, open: true }));
      await expectPosition(50, 115);
      await view.rerender(fixture.scene({ ...initial, open: true, triggerId: "other" }));
      await expectPosition(167, 178);
      expect(screen.getByTestId("other")).toHaveProp("data-popup-open", "");
    });

    it("uses the hovered line with a custom anchor in a clipped keepMounted portal", async () => {
      const fixture = nativeGeometry();
      await render(fixture.scene({ keepMounted: true, clipped: true }));
      await textLayout();
      await pointer("pointerEnter", 41, 67);
      await expectPosition(50, 47);
      expect(within(screen.getByTestId("destination")).getByTestId("positioner")).toHaveProp(
        "data-side",
        "top",
      );
    });

    it("preserves an unrelated explicit anchor even when the trigger wraps", async () => {
      const fixture = nativeGeometry();
      await render(
        fixture.scene({
          anchor: { measureInWindow: (measure) => measure(210, 180, 80, 30) },
        }),
      );
      await textLayout();
      await pointer("pointerEnter", 41, 67);
      await expectPosition(210, 215);
    });

    it("positions the popup relative to the side-aligned rect when opened via focus", async () => {
      const fixture = nativeGeometry(0, "top");
      await render(fixture.scene());
      await textLayout();
      await focusLink();
      await expectPosition(47, 29);
    });

    it("clears hovered-line coords when opened via focus", async () => {
      const fixture = nativeGeometry(0, "top");
      const onOpenChange = jest.fn();
      const view = await render(fixture.scene({ open: false, keepMounted: true, onOpenChange }));
      await textLayout();
      await pointer("pointerEnter", 41, 67);
      expect(onOpenChange).toHaveBeenLastCalledWith(
        true,
        expect.objectContaining({ reason: "trigger-hover" }),
      );
      expect(
        screen.getByText("Preview content", { includeHiddenElements: true }),
      ).not.toBeVisible();
      await focusLink();
      expect(onOpenChange).toHaveBeenLastCalledWith(
        true,
        expect.objectContaining({ reason: "trigger-focus" }),
      );
      await view.rerender(fixture.scene({ open: true, keepMounted: true, onOpenChange }));
      await expectPosition(47, 29);
    });
  });
});

describe("inlineRect", () => {
  const edgeLines = [
    { x: 20, y: 0, width: 70, height: 18 },
    { x: 0, y: 18, width: 40, height: 18 },
    { x: 20, y: 36, width: 70, height: 18 },
  ];

  it("clears stored coords on focus", async () => {
    const { captureNativeInlineSelection } = jest.requireActual<{
      captureNativeInlineSelection(
        trigger: object | null,
        pointer: { pointerType: string; clientX: number; clientY: number },
      ): { point: { x: number; y: number } } | undefined;
    }>(
      "../../../../../../npm/@rnbase-ui/react/dist/native/preview-card/utils/nativeInlineAnchor.native.js",
    );
    const fixture = nativeGeometry();
    await render(fixture.scene({ open: false }));
    await pointer("pointerMove", 2, 3);
    const nextPointer = { pointerType: "mouse", clientX: 20, clientY: 30 };
    const captured = () =>
      captureNativeInlineSelection(fixture.trigger.current, nextPointer)?.point;
    expect(captured()).toEqual({ x: 2, y: 3 });
    await focusLink();
    expect(captured()).toEqual({ x: 20, y: 30 });
  });

  it("uses the edge-aligned rect for right placements", async () => {
    const fixture = nativeGeometry(0, "right");
    fixture.moveWindow([150, 70, 130, 72], [130, 40, 130, 72]);
    await render(fixture.scene({ open: true }));
    await textLayout(edgeLines);
    await expectPosition(252, 74);
  });

  it("uses the edge-aligned rect for left placements", async () => {
    const fixture = nativeGeometry(0, "left");
    fixture.moveWindow([150, 70, 130, 72], [130, 40, 130, 72]);
    await render(fixture.scene({ open: true }));
    await textLayout(edgeLines);
    await expectPosition(72, 92);
  });

  it("creates inline middleware rects from the hovered line", async () => {
    // The native positioner consumes the shared line selection through a window measurement.
    const fixture = nativeGeometry(0, "right");
    fixture.moveWindow([150, 70, 130, 72], [130, 40, 130, 72]);
    await render(fixture.scene());
    await textLayout(edgeLines);
    await pointer("pointerEnter", 150, 67);
    await expectPosition(202, 92);
  });
});
