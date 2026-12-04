import { createRef, type ComponentRef } from "react";
import { PreviewCard } from "@rnbase-ui/react/preview-card";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Text, type LayoutRectangle, type PointerEvent, type View } from "react-native";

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

function virtualAnchor(bounds: Rect, lines: readonly Rect[], contextElement: Host | null) {
  return {
    getBoundingClientRect: () => bounds,
    getClientRects: () =>
      lines.map(({ x, y, width, height }) => ({
        left: x,
        top: y,
        right: x + width,
        bottom: y + height,
        width,
        height,
      })),
    contextElement,
  };
}

function geometry({
  delay = 0,
  first = rect(0, 0, 10, 30),
  windowRect = first,
  second,
  firstLabel = labels.first,
  side = "bottom",
}: {
  delay?: number;
  first?: Rect;
  windowRect?: Rect;
  second?: Rect;
  firstLabel?: React.ReactNode;
  side?: "top" | "bottom";
} = {}) {
  const trigger = createRef<Host>();
  const secondTrigger = createRef<Host>();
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
    secondTrigger.current = host;
    if (host && second) install(host, second, second);
  };

  function scene(
    props: { open?: boolean; triggerId?: TriggerId } = {},
    anchor?: PreviewCard.Positioner.Props["anchor"],
  ) {
    return (
      <PreviewCard.Root {...props} onOpenChange={onOpenChange}>
        <PreviewCard.Trigger ref={firstRef} id="first" testID="first" delay={delay}>
          {firstLabel}
        </PreviewCard.Trigger>
        {second && (
          <PreviewCard.Trigger ref={secondRef} id="second" testID="second" delay={delay}>
            {labels.second}
          </PreviewCard.Trigger>
        )}
        <PreviewCard.Portal>
          <PreviewCard.Positioner
            testID="positioner"
            anchor={anchor}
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
    secondTrigger,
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

function inlineAdapter() {
  // The already-bundled private adapter is also used by PreviewCardStore on hover open.
  return jest.requireActual<{
    updateNativeInlineRectCoords: (trigger: Host, pointer: unknown) => void;
    captureNativeInlineSelection: (
      trigger: object | null,
      pointer: { pointerType: string; clientX: number; clientY: number },
    ) => { trigger: object; point: { x: number; y: number }; lineIndex?: number } | undefined;
  }>(
    "../../../../../../npm/@rnbase-ui/react/dist/native/preview-card/utils/nativeInlineAnchor.native.js",
  );
}

function rememberedSelection(trigger: Host | null) {
  return inlineAdapter().captureNativeInlineSelection(trigger, {
    pointerType: "mouse",
    clientX: 200,
    clientY: 200,
  });
}

function rememberedPoint(trigger: Host | null) {
  return rememberedSelection(trigger)?.point;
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

  it("updates stored coords from a native mouse event while open", async () => {
    const fixture = geometry();
    await render(fixture.scene());
    await fixture.textLines(shortLines);
    await pointer("pointerEnter", 1, 1);
    await fixture.expectAnchor(shortLines[0]);
    const trigger = fixture.trigger.current!;

    const move = await pointer("pointerMove", 5, 25);
    expect(rememberedSelection(trigger)).toMatchObject({ point: { x: 1, y: 1 }, lineIndex: 0 });
    // The pinned unit invokes its setter directly on the open trigger. The ordinary
    // hover handler above deliberately preserves the selection while that trigger is open.
    inlineAdapter().updateNativeInlineRectCoords(trigger, move);
    const updated = rememberedSelection(trigger);
    expect(updated?.trigger).toBe(trigger);
    expect(updated?.point).toEqual({ x: 5, y: 25 });
    expect(updated?.lineIndex).toBe(1);
    expect(screen.getByTestId("popup")).toBeVisible();
    expect(fixture.onOpenChange).toHaveBeenCalledTimes(1);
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

  it("accepts stored coords from a virtual reference context element", async () => {
    const bounds = rect(0, 0, 120, 30);
    const fixture = geometry({ first: bounds, second: rect(0, 100, 120, 30) });
    const anchor = (lines: readonly Rect[], contextElement: Host | null) =>
      virtualAnchor(bounds, lines, contextElement);
    const view = await render(
      fixture.scene({}, () => anchor(disjointLines, fixture.trigger.current)),
    );
    await fixture.textLines(disjointLines);
    await pointer("pointerEnter", 100, 5);
    await fixture.expectAnchor(disjointLines[0]);

    // The saved index follows the virtual lines when they move independently of the trigger.
    const reference = createRef<ReturnType<typeof anchor>>();
    reference.current = anchor(shiftedLines, fixture.trigger.current);
    await view.rerender(fixture.scene({}, reference));
    await fixture.expectAnchor(shiftedLines[0]);

    // A reference without the original trigger uses the placement edge.
    expect(fixture.secondTrigger.current).toBeTruthy();
    reference.current = anchor(shiftedLines, fixture.secondTrigger.current);
    await fixture.expectAnchor(rect(0, 100, 60, 30));
    reference.current = anchor([shortLines[0]], fixture.trigger.current);
    await fixture.expectAnchor(bounds);
  });

  it("converts a root-relative pointer to window coordinates for a virtual reference", async () => {
    jest.useFakeTimers();
    const bounds = rect(0, 100, 120, 30);
    const fixture = geometry({
      delay: 100,
      first: rect(0, 0, 120, 30),
      windowRect: bounds,
      firstLabel: <Text>Custom text layout</Text>,
    });
    await render(
      fixture.scene({}, () => virtualAnchor(bounds, shiftedLines, fixture.trigger.current)),
    );
    // Only the virtual reference supplies fragments, so the trigger has no saved line index.
    await pointer("pointerEnter", 5, 25);
    await pointer("pointerMove", 100, 5);
    expect(screen.queryByTestId("popup")).toBeNull();
    await act(() => jest.advanceTimersByTime(100));
    await fixture.expectAnchor(shiftedLines[0]);
    fixture.measureWindow.mockClear();
    await fixture.expectAnchor(shiftedLines[0]);
    expect(fixture.measureWindow).not.toHaveBeenCalled();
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
