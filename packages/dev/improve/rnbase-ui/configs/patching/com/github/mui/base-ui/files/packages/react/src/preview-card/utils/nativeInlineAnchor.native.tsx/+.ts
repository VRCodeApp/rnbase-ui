import { createModule } from "#patch";

export default createModule(
  "Resolve the native text line underneath a Preview Card hover.",
  `"use client";
import * as React from "react";
import { Text } from "react-native";
import type { LayoutChangeEvent, LayoutRectangle, PointerEvent, TextLayoutEvent } from "react-native";
import { useDirection } from "../../direction-provider";
import { findLineIndex, getInlineReferenceRect, getLineRects } from "../../utils/popups/inlineRect";
import type { Side } from "../../internals/useAnchorPositioning";
import type { NativeAnchorTarget, NativePositionerAnchor } from "../../internals/useNativeAnchoredLayout.native";

type Point = Readonly<{ x: number; y: number }>;
type Line = Readonly<LayoutRectangle>;
type Contents = {
  origin?: Point;
  lines: Line[];
  pointer?: NativeInlineSelection;
};
type MeasurementTarget = {
  measureInWindow?: (callback: (x: number, y: number, width: number, height: number) => void) => void;
  measure?: (callback: (x: number, y: number, width: number, height: number, pageX: number, pageY: number) => void) => void;
};

const contentsByTrigger = new WeakMap<object, Contents>();

function triggerLineRects(lines: Line[], origin: Point) {
  return lines.map((line) => ({
    left: origin.x + line.x,
    top: origin.y + line.y,
    right: origin.x + line.x + line.width,
    bottom: origin.y + line.y + line.height,
    width: line.width,
    height: line.height,
  }));
}

function setLocalPoint(
  sample: NativeInlineSelection,
  rects: ReturnType<typeof triggerLineRects>,
  pageX: number,
  pageY: number,
) {
  if (!Number.isFinite(pageX) || !Number.isFinite(pageY)) return;
  const local = { x: sample.point.x - pageX, y: sample.point.y - pageY };
  sample.localPoint = local;
  const index = findLineIndex(rects, local.x, local.y);
  sample.lineIndex = index === -1 ? undefined : index;
}

function capturePoint(trigger: object, contents: Contents, point: Point): NativeInlineSelection {
  const sample: NativeInlineSelection = { trigger, point };
  if (contents.origin && contents.lines.length > 1) {
    // Capture the line at pointer delivery. The paragraph can move before a delayed open.
    const rects = triggerLineRects(contents.lines, contents.origin);
    (trigger as MeasurementTarget).measure?.((_x, _y, width, height, pageX, pageY) => {
      if (width > 0 && height > 0) setLocalPoint(sample, rects, pageX, pageY);
    });
  }
  return sample;
}

function getPoint(event: unknown): Point | undefined {
  const pointer = event as { pointerType?: string; clientX?: number; clientY?: number } | null;
  if (pointer?.pointerType !== "mouse" && pointer?.pointerType !== "pen") return undefined;
  const { clientX, clientY } = pointer;
  if (typeof clientX !== "number" || typeof clientY !== "number" ||
      !Number.isFinite(clientX) || !Number.isFinite(clientY)) return undefined;
  return { x: clientX, y: clientY };
}

export function updateNativeInlineRectCoords(trigger: object, event: unknown) {
  const contents = contentsByTrigger.get(trigger);
  if (!contents) return;
  const point = getPoint(event);
  // A pointer move on an unwrapped label cannot identify a line for a later hover open.
  contents.pointer = point && contents.lines.length !== 1
    ? capturePoint(trigger, contents, point)
    : undefined;
}

export function useNativeInlineTrigger(
  triggerRef: React.RefObject<object | null>,
  render: unknown,
  children: React.ReactNode,
  open: boolean,
) {
  // The default host already wraps bare text. A render override or arbitrary child tree
  // can have its own layout, so leave those children and their measurements alone.
  const label = render == null && typeof children === "string" ? children : null;
  const contents = React.useMemo<Contents>(() => ({ lines: [] }), [label]);
  React.useLayoutEffect(() => {
    const trigger = triggerRef.current;
    if (trigger) {
      contentsByTrigger.set(trigger, contents);
      return () => { contentsByTrigger.delete(trigger); };
    }
    return undefined;
  }, [contents, triggerRef, render]);

  function onLayout(event: LayoutChangeEvent) {
    const { x, y } = event.nativeEvent.layout;
    contents.origin = Number.isFinite(x) && Number.isFinite(y) ? { x, y } : undefined;
  }

  function onTextLayout(event: TextLayoutEvent) {
    const lines = event.nativeEvent.lines;
    contents.lines = lines.every(({ x, y, width, height }) =>
      [x, y, width, height].every(Number.isFinite) && width > 0 && height > 0
    ) ? [...lines].sort((a, b) => a.y - b.y) : [];
  }

  function rememberPointer(event: PointerEvent) {
    const trigger = triggerRef.current;
    if (!open && trigger) updateNativeInlineRectCoords(trigger, event.nativeEvent);
  }

  function clearPointer() {
    contents.pointer = undefined;
  }

  return {
    children: label === null ? children : <Text onLayout={onLayout} onTextLayout={onTextLayout}>{label}</Text>,
    onPointerEnter: rememberPointer,
    onPointerMove: rememberPointer,
    onPointerLeave: clearPointer,
    onFocus: clearPointer,
  };
}

export interface NativeInlineSelection {
  trigger: object;
  point: Point;
  localPoint?: Point | null;
  windowPoint?: Point;
  lineIndex?: number;
}

export function captureNativeInlineSelection(
  trigger: object | undefined,
  event: Event,
): NativeInlineSelection | undefined {
  const contents = trigger && contentsByTrigger.get(trigger);
  const entering = getPoint(event);
  if (!trigger || !contents || !entering) return undefined;
  return contents.pointer ?? capturePoint(trigger, contents, entering);
}

export function useNativeInlineAnchor(
  nativeAnchor: NativePositionerAnchor,
  side: Side,
  selection: React.RefObject<NativeInlineSelection | undefined>,
  explicitAnchor: NativePositionerAnchor | undefined,
): NativePositionerAnchor {
  const rtl = useDirection() === "rtl";
  const physicalSide = side === "inline-start" ? (rtl ? "right" : "left")
    : side === "inline-end" ? (rtl ? "left" : "right") : side;
  const measured = React.useMemo(() => {
    const trigger = nativeAnchor;
    if (!trigger || typeof trigger !== "object" || !("measureInWindow" in trigger) ||
        typeof trigger.measureInWindow !== "function") {
      return trigger;
    }
    const host: MeasurementTarget = trigger;
    return {
      measureInWindow(publish: (x: number, y: number, width: number, height: number) => void) {
        host.measureInWindow?.((x, y, width, height) => {
          const contents = contentsByTrigger.get(trigger);
          const origin = contents?.origin;
          if (!contents || !origin || contents.lines.length < 2) {
            publish(x, y, width, height);
            return;
          }
          const rects = triggerLineRects(contents.lines, origin);
          const captured = selection.current?.trigger === trigger ? selection.current : undefined;
          function publishRect() {
            // Select in the React viewport coordinate system once. Scroll and portal layout
            // updates use the new window origin without selecting a different text line.
            const rect = getInlineReferenceRect({ getClientRects: () => rects }, physicalSide,
              captured?.localPoint ? { ...captured.localPoint, lineIndex: captured.lineIndex } : undefined);
            if (rect) publish(x + rect.x, y + rect.y, rect.width, rect.height);
            else publish(x, y, width, height);
          }
          if (captured && captured.localPoint === undefined && typeof host.measure === "function") {
            host.measure((_localX, _localY, _w, _h, pageX, pageY) => {
              if (captured.localPoint === undefined) {
                setLocalPoint(captured, rects, pageX, pageY);
                captured.localPoint ??= null;
              }
              publishRect();
            });
          } else {
            publishRect();
          }
        });
      },
    };
  }, [nativeAnchor, physicalSide, selection]);
  return React.useMemo(() => {
    if (explicitAnchor == null) return measured;
    return () => {
      const target = readAnchor(explicitAnchor);
      if (target === nativeAnchor) return readAnchor(measured);
      return virtualInlineAnchor(target, physicalSide, selection.current);
    };
  }, [explicitAnchor, measured, nativeAnchor, physicalSide, selection]);
}

function virtualInlineAnchor(
  target: NativeAnchorTarget | null,
  side: string,
  captured: NativeInlineSelection | undefined,
): NativeAnchorTarget | null {
  if (!target || target.measureInWindow || !("getClientRects" in target) ||
      !target.getClientRects || !target.getBoundingClientRect) return target;
  const fragments = target.getClientRects();
  const { lines } = getLineRects(fragments);
  if (lines.length < 2) return target;

  const reference = { getClientRects: () => fragments };
  const context = "contextElement" in target ? target.contextElement : null;
  const matches = context != null && captured?.trigger === context;
  const savedLine = matches && captured.lineIndex != null ? lines[captured.lineIndex] : undefined;
  const windowPoint = matches ? captured.windowPoint : undefined;
  const line = savedLine ?? (!matches || windowPoint ? getInlineReferenceRect(reference, side, windowPoint) : null);
  if (line) {
    const { left: x, top: y, width, height } = line;
    return { getBoundingClientRect: () => ({ x, y, width, height }) };
  }

  if (!matches) return target;
  const bounding = target.getBoundingClientRect.bind(target);
  return {
    measureInWindow(publish) {
      // The pointer is relative to the React root. Virtual fragments use window coordinates.
      context.measure((_x, _y, _w, _h, pageX, pageY) => {
        context.measureInWindow((windowX, windowY) => {
          captured.windowPoint ??= {
            x: captured.point.x + windowX - pageX,
            y: captured.point.y + windowY - pageY,
          };
          const rect = getInlineReferenceRect(reference, side, captured.windowPoint) ?? bounding();
          publish(rect.x, rect.y, rect.width, rect.height);
        });
      });
    },
  };
}

function readAnchor(anchor: NativePositionerAnchor) {
  if (typeof anchor === "function") return anchor();
  return anchor && "current" in anchor ? anchor.current : anchor;
}
`,
);
