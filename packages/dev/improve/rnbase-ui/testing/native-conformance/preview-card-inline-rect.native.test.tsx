import { createRef, type ComponentRef } from "react";
import { PreviewCard } from "@rnbase-ui/react/preview-card";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { LayoutRectangle, PointerEvent, View } from "react-native";

type Host = ComponentRef<typeof View>;
type Rect = Readonly<LayoutRectangle>;
type TriggerId = "first" | "second";
type Offset = Exclude<PreviewCard.Positioner.Props["sideOffset"], number | undefined>;

function rect(x: number, y: number, width: number, height: number): Rect {
  return { x, y, width, height };
}

const shortLines = [rect(0, 0, 10, 10), rect(0, 20, 10, 10)];
const disjointLines = [rect(80, 0, 40, 10), rect(0, 20, 60, 10)];
const shiftedLines = [rect(80, 100, 40, 10), rect(0, 120, 60, 10)];
const matchingLines = [rect(0, 0, 80, 10), rect(0, 20, 80, 10)];
const floating = rect(0, 0, 20, 10);
const noCollision = { side: "none", align: "none" } as const;
const labels = { first: "First preview link", second: "Second preview link" };

function geometry({
  delay = 0,
  first = rect(0, 0, 10, 30),
  windowRect = first,
  second,
  side = "bottom",
}: {
  delay?: number;
  first?: Rect;
  windowRect?: Rect;
  second?: Rect;
  side?: "top" | "bottom";
} = {}) {
  const trigger = createRef<Host>();
  const onOpenChange = jest.fn();
  const measureWindow = jest.fn();
  const measureViewport = jest.fn();
  const offset = jest.fn<ReturnType<Offset>, Parameters<Offset>>(() => 0);
  function install(host: Host, viewport: Rect, window: Rect) {
    Object.defineProperties(host, {
      measure: {
        configurable: true,
        value(
          receive: (
            x: number,
            y: number,
            width: number,
            height: number,
            pageX: number,
            pageY: number,
          ) => void,
        ) {
          measureViewport(viewport);
          receive(0, 0, viewport.width, viewport.height, viewport.x, viewport.y);
        },
      },
      measureInWindow: {
        configurable: true,
        value(receive: (x: number, y: number, width: number, height: number) => void) {
          measureWindow(window);
          receive(window.x, window.y, window.width, window.height);
        },
      },
    });
  }

  const firstRef = (host: Host | null) => {
    trigger.current = host;
    if (host) install(host, first, windowRect);
  };
  const secondRef = (host: Host | null) => {
    if (host && second) install(host, second, second);
  };

  function scene(props: { open?: boolean; triggerId?: TriggerId } = {}) {
    return (
      <PreviewCard.Root {...props} onOpenChange={onOpenChange}>
        <PreviewCard.Trigger ref={firstRef} id="first" testID="first" delay={delay}>
          {labels.first}
        </PreviewCard.Trigger>
        {second && (
          <PreviewCard.Trigger ref={secondRef} id="second" testID="second" delay={delay}>
            {labels.second}
          </PreviewCard.Trigger>
        )}
        <PreviewCard.Portal>
          <PreviewCard.Positioner
            testID="positioner"
            side={side}
            sideOffset={offset}
            align="start"
            collisionAvoidance={noCollision}
            disableAnchorTracking
          >
            <PreviewCard.Popup testID="popup">Preview content</PreviewCard.Popup>
          </PreviewCard.Positioner>
        </PreviewCard.Portal>
      </PreviewCard.Root>
    );
  }

  async function textLines(lines: readonly Rect[], id: TriggerId = "first") {
    const viewport = id === "first" ? first : second!;
    const text = screen.getByText(labels[id]);
    expect(text.type).toBe("Text");
    expect(text).toHaveProp("onTextLayout", expect.any(Function));
    // Convert the pinned viewport rects to paragraph and text-local RN layout metrics.
    const x = Math.min(...lines.map((line) => line.x));
    const y = Math.min(...lines.map((line) => line.y));
    const width = Math.max(...lines.map((line) => line.x + line.width)) - x;
    const height = Math.max(...lines.map((line) => line.y + line.height)) - y;
    await fireEvent.layout(text, rect(x - viewport.x, y - viewport.y, width, height));
    await fireEvent(text, "textLayout", {
      nativeEvent: {
        lines: lines.map((line) => rect(line.x - x, line.y - y, line.width, line.height)),
      },
    });
  }

  async function expectAnchor(expected: Rect) {
    const node = await screen.findByTestId("positioner");
    await fireEvent.layout(node, floating);
    await waitFor(() => {
      expect(offset.mock.lastCall?.[0].anchor).toEqual(expected);
      expect(offset.mock.lastCall?.[0].positioner).toEqual(floating);
      expect(node).toHaveStyle({
        left: expected.x,
        top: side === "bottom" ? expected.y + expected.height : expected.y - floating.height,
      });
    });
  }

  return {
    trigger,
    scene,
    textLines,
    expectAnchor,
    offset,
    measureWindow,
    measureViewport,
    onOpenChange,
  };
}

async function pointer(
  phase: "pointerEnter" | "pointerMove",
  x: number,
  y: number,
  id: TriggerId = "first",
) {
  const nativeEvent = {
    pointerType: "mouse",
    clientX: x,
    clientY: y,
    pageX: x,
    pageY: y,
  } satisfies Pick<
    PointerEvent["nativeEvent"],
    "pointerType" | "clientX" | "clientY" | "pageX" | "pageY"
  >;
  await fireEvent(screen.getByTestId(id), phase, { nativeEvent });
  return nativeEvent;
}

function rememberedPoint(trigger: Host | null) {
  // The already-bundled private adapter is also used by PreviewCardStore on hover open.
  const { captureNativeInlineSelection } = jest.requireActual<{
    captureNativeInlineSelection: (
      trigger: object | null,
      pointer: { pointerType: string; clientX: number; clientY: number },
    ) => { point: { x: number; y: number } } | undefined;
  }>(
    "../../../../../../npm/@rnbase-ui/react/dist/native/preview-card/utils/nativeInlineAnchor.native.js",
  );
  return captureNativeInlineSelection(trigger, {
    pointerType: "mouse",
    clientX: 200,
    clientY: 200,
  })?.point;
}

describe("inlineRect", () => {
  afterEach(() => jest.useRealTimers());

  it("stores undefined when the trigger does not wrap", async () => {
    jest.useFakeTimers();
    const fixture = geometry({ delay: 100 });
    await render(fixture.scene());
    await fixture.textLines(shortLines);
    await pointer("pointerEnter", 5, 25);
    expect(rememberedPoint(fixture.trigger.current)).toEqual({ x: 5, y: 25 });

    await fixture.textLines([shortLines[0]]);
    await pointer("pointerMove", 5, 5);
    // With no stored move, capture uses this call's fallback point.
    expect(rememberedPoint(fixture.trigger.current)).toEqual({ x: 200, y: 200 });
    expect(screen.queryByTestId("popup")).toBeNull();
    await fixture.textLines(shortLines);
    await act(() => jest.advanceTimersByTime(100));
    await fixture.expectAnchor(shortLines[1]);
  });

  it("updates stored coords on mouse move while closed", async () => {
    jest.useFakeTimers();
    const fixture = geometry({ delay: 100 });
    await render(fixture.scene());
    await fixture.textLines(shortLines);
    expect(rememberedPoint(fixture.trigger.current)).toEqual({ x: 200, y: 200 });
    await pointer("pointerMove", 5, 25);
    expect(rememberedPoint(fixture.trigger.current)).toEqual({ x: 5, y: 25 });
    expect(screen.queryByTestId("popup")).toBeNull();

    const entering = await pointer("pointerEnter", 1, 1);

    await act(() => jest.advanceTimersByTime(99));
    expect(screen.queryByTestId("popup")).toBeNull();
    await pointer("pointerMove", 5, 25);
    expect(rememberedPoint(fixture.trigger.current)).toEqual({ x: 5, y: 25 });
    expect(screen.queryByTestId("popup")).toBeNull();
    expect(fixture.onOpenChange).not.toHaveBeenCalled();

    await act(() => jest.advanceTimersByTime(1));
    expect(fixture.onOpenChange).toHaveBeenCalledWith(
      true,
      expect.objectContaining({ event: entering, reason: "trigger-hover" }),
    );
    await fixture.expectAnchor(shortLines[1]);
  });

  async function checkPreservedPoint(phase: "pointerMove" | "pointerEnter") {
    const fixture = geometry();
    await render(fixture.scene());
    await fixture.textLines(shortLines);
    await pointer("pointerEnter", 1, 1);
    await fixture.expectAnchor(shortLines[0]);

    await pointer(phase, 5, 25);
    expect(rememberedPoint(fixture.trigger.current)).toEqual({ x: 1, y: 1 });
    expect(screen.getByTestId("popup")).toBeVisible();
    expect(fixture.onOpenChange).toHaveBeenCalledTimes(1);
    await fixture.expectAnchor(shortLines[0]);
  }

  it("does not update stored coords on mouse move while open", async () => {
    await checkPreservedPoint("pointerMove");
  });

  it("does not update stored coords on mouse enter while open", async () => {
    await checkPreservedPoint("pointerEnter");
  });

  it("reuses the captured line index if client coordinates become stale", async () => {
    jest.useFakeTimers();
    const fixture = geometry({ first: rect(0, 0, 120, 30), delay: 100 });
    await render(fixture.scene());
    await fixture.textLines(disjointLines);
    await pointer("pointerEnter", 100, 5);
    expect(screen.queryByTestId("positioner")).toBeNull();
    await fixture.textLines(shiftedLines);
    await act(() => jest.advanceTimersByTime(100));
    await fixture.expectAnchor(shiftedLines[0]);

    fixture.measureViewport.mockClear();
    await fixture.textLines(disjointLines);
    await fixture.expectAnchor(disjointLines[0]);
    expect(fixture.measureViewport).not.toHaveBeenCalled();
    expect(fixture.onOpenChange).toHaveBeenCalledTimes(1);
  });

  it("uses the fallback rect for disjoint two-line rects when coords miss", async () => {
    const fixture = geometry({ first: rect(80, 0, 40, 30) });
    await render(fixture.scene());
    await fixture.textLines(disjointLines);

    await pointer("pointerEnter", 200, 200);
    expect(rememberedPoint(fixture.trigger.current)).toEqual({ x: 200, y: 200 });
    await fixture.expectAnchor(rect(0, 0, 120, 30));
  });

  it("does not create inline rects when the reference does not wrap", async () => {
    const fixture = geometry({ first: shortLines[0] });
    await render(fixture.scene());
    await fixture.textLines([shortLines[0]]);

    await pointer("pointerEnter", 5, 5);
    await fixture.expectAnchor(shortLines[0]);
    expect(fixture.measureViewport).not.toHaveBeenCalled();

    const inset = rect(2, 2, 6, 6);
    await fixture.textLines([inset]);
    await fixture.expectAnchor(shortLines[0]);
    expect(fixture.measureViewport).not.toHaveBeenCalled();

    await fixture.textLines([inset, shortLines[1]]);
    await fixture.expectAnchor(inset);
  });

  it("does not run when the reference has no client rects", async () => {
    const fixture = geometry({ first: shortLines[0] });
    await render(fixture.scene({ open: true }));

    await fixture.expectAnchor(shortLines[0]);
    expect(fixture.measureViewport).not.toHaveBeenCalled();
  });

  it("does not reset when the inline rect matches the current reference rect", async () => {
    const fixture = geometry({ first: matchingLines[1] });
    await render(fixture.scene());
    await pointer("pointerEnter", 2, 23);
    await fixture.expectAnchor(matchingLines[1]);

    await fixture.textLines(matchingLines);
    fixture.offset.mockClear();
    fixture.measureWindow.mockClear();
    await fireEvent.layout(screen.getByTestId("positioner"), floating);
    expect(fixture.measureWindow).toHaveBeenCalled();
    expect(fixture.measureViewport).toHaveBeenCalledWith(matchingLines[1]);
    expect(fixture.offset).not.toHaveBeenCalled();
    expect(screen.getByTestId("positioner")).toHaveStyle({ left: 0, top: 30 });

    const changed = rect(0, 20, 85, 10);
    await fixture.textLines([matchingLines[0], changed]);
    await fixture.expectAnchor(changed);
  });

  it("ignores stored coords from a different element", async () => {
    const fixture = geometry({ first: rect(0, 0, 120, 30), second: rect(0, 100, 120, 30) });
    const view = await render(fixture.scene({ open: false, triggerId: "first" }));
    await fixture.textLines(disjointLines);
    await fixture.textLines(shiftedLines, "second");

    await pointer("pointerEnter", 100, 5);
    expect(rememberedPoint(fixture.trigger.current)).toEqual({ x: 100, y: 5 });
    await view.rerender(fixture.scene({ open: true, triggerId: "first" }));
    await fixture.expectAnchor(disjointLines[0]);

    await view.rerender(fixture.scene({ open: true, triggerId: "second" }));
    expect(screen.getByTestId("second")).toHaveProp("data-popup-open", "");
    await fixture.expectAnchor(rect(0, 100, 60, 30));
  });

  it("converts client-space inline rects through the positioning platform", async () => {
    const first = rect(100, 300, 80, 30);
    const windowRect = rect(100, 800, 80, 30);
    const fixture = geometry({ first, windowRect, side: "top" });
    await render(fixture.scene({ open: true }));
    await fixture.expectAnchor(windowRect);

    await fixture.textLines([rect(140, 300, 40, 10), rect(100, 320, 80, 10)]);
    await fixture.expectAnchor(rect(140, 800, 40, 30));
  });
});
