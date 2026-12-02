"use client";
import * as React from "react";
import { clamp } from "@base-ui/utils/clamp";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { useTimeout } from "@base-ui/utils/useTimeout";
import { useDirection } from "../../internals/direction-context/DirectionContext";
import { useRenderElement } from "../../internals/useRenderElement";
import { normalizeScrollOffset } from "../../utils/scrollEdges";
import { SCROLL_TIMEOUT } from "../constants";
import {
  getScrollExtent,
  ScrollAreaRootContext,
  type Axis,
  type ScrollMetrics,
} from "./ScrollAreaRootContext";
import { scrollAreaStateAttributesMapping } from "./stateAttributes";
import type { ScrollAreaRootProps, ScrollAreaRootState } from "./ScrollAreaRoot.tsx";

export type {
  Coords,
  HiddenState,
  OverflowEdges,
  Size,
  ScrollAreaRootProps,
  ScrollAreaRootState,
} from "./ScrollAreaRoot.tsx";

const EMPTY_METRICS: ScrollMetrics = { viewport: 0, content: 0, offset: 0, track: 0, thickness: 0 };

export const ScrollAreaRoot = React.forwardRef(function ScrollAreaRoot(
  componentProps: ScrollAreaRootProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { className, render, style, overflowEdgeThreshold, ...elementProps } = componentProps;
  const direction = useDirection();
  const [metrics, setMetrics] = React.useState({ x: EMPTY_METRICS, y: EMPTY_METRICS });
  const [scrolling, setScrolling] = React.useState({ x: false, y: false });
  const [hovering, setHovering] = React.useState(false);
  const activeScroll = React.useRef({ x: false, y: false });
  const relevantOffset = React.useRef({ x: 0, y: 0 });
  const commands = React.useRef<ScrollAreaRootContext["commands"]["current"]>({});
  const scrollbarGestures = React.useRef({ x: 0, y: 0 });
  const xTimeout = useTimeout();
  const yTimeout = useTimeout();
  const endScroll = useStableCallback((axis: Axis) => {
    activeScroll.current[axis] = false;
    setScrolling((previous) => (previous[axis] ? { ...previous, [axis]: false } : previous));
  });
  const beginScroll = useStableCallback((axis: Axis) => {
    activeScroll.current[axis] = true;
    (axis === "x" ? xTimeout : yTimeout).start(SCROLL_TIMEOUT, () => endScroll(axis));
  });
  const update = useStableCallback(
    (axis: Axis, values: Partial<ScrollMetrics>, isScrollEvent = false) => {
      setMetrics((previous) => {
        const before = previous[axis];
        const after = { ...before, ...values };
        return before.viewport === after.viewport &&
          before.content === after.content &&
          before.offset === after.offset &&
          before.track === after.track &&
          before.thickness === after.thickness
          ? previous
          : { ...previous, [axis]: after };
      });
      if (values.offset == null) return;
      const moved = values.offset !== relevantOffset.current[axis];
      relevantOffset.current[axis] = values.offset;
      if (isScrollEvent && moved && activeScroll.current[axis]) {
        setScrolling((previous) => (previous[axis] ? previous : { ...previous, [axis]: true }));
        beginScroll(axis);
      }
    },
  );
  const scrollTo = useStableCallback((axis: Axis, offset: number) => {
    const target = clamp(offset, 0, getScrollExtent(metrics[axis]));
    beginScroll(axis);
    update(axis, { offset: target }, true);
    commands.current[axis]?.(target);
  });

  const threshold =
    typeof overflowEdgeThreshold === "number"
      ? {
          xStart: overflowEdgeThreshold,
          xEnd: overflowEdgeThreshold,
          yStart: overflowEdgeThreshold,
          yEnd: overflowEdgeThreshold,
        }
      : overflowEdgeThreshold;
  const maxX = getScrollExtent(metrics.x);
  const maxY = getScrollExtent(metrics.y);
  const hasOverflowX = maxX > 0;
  const hasOverflowY = maxY > 0;
  const cornerHidden = !hasOverflowX || !hasOverflowY;
  const scrollX = normalizeScrollOffset(metrics.x.offset, maxX);
  const scrollY = normalizeScrollOffset(metrics.y.offset, maxY);
  const showEdge = (distance: number, key: "xStart" | "xEnd" | "yStart" | "yEnd") =>
    distance > Math.max(0, threshold?.[key] || 0);
  const state: ScrollAreaRootState = {
    scrolling: scrolling.x || scrolling.y,
    hasOverflowX,
    hasOverflowY,
    overflowXStart: hasOverflowX && showEdge(scrollX, "xStart"),
    overflowXEnd: hasOverflowX && showEdge(maxX - scrollX, "xEnd"),
    overflowYStart: hasOverflowY && showEdge(scrollY, "yStart"),
    overflowYEnd: hasOverflowY && showEdge(maxY - scrollY, "yEnd"),
    cornerHidden,
  };
  const cornerSize = cornerHidden
    ? { width: 0, height: 0 }
    : { width: metrics.y.thickness || 8, height: metrics.x.thickness || 8 };
  const element = useRenderElement("div", componentProps, {
    ref: forwardedRef,
    state,
    props: [
      {
        role: "presentation",
        style: { position: "relative", direction },
        onPointerEnter(event: React.PointerEvent) {
          if (event.nativeEvent.pointerType !== "touch") setHovering(true);
        },
        onPointerLeave() {
          setHovering(false);
        },
      },
      elementProps,
    ],
    stateAttributesMapping: scrollAreaStateAttributesMapping,
  });
  return (
    <ScrollAreaRootContext.Provider
      value={{
        state,
        cornerSize,
        metrics,
        scrolling,
        hovering,
        direction,
        commands,
        scrollbarGestures,
        update,
        beginScroll,
        endScroll,
        scrollTo,
      }}
    >
      {element}
    </ScrollAreaRootContext.Provider>
  );
});

export namespace ScrollAreaRoot {
  export type State = ScrollAreaRootState;
  export type Props = ScrollAreaRootProps;
}
