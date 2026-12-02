"use client";
import * as React from "react";
import { clamp } from "@base-ui/utils/clamp";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import type { GestureResponderEvent, View } from "react-native";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { useRenderElement } from "../../internals/useRenderElement";
import {
  getScrollExtent,
  getThumbMetrics,
  useScrollAreaRootContext,
  type Axis,
} from "../root/ScrollAreaRootContext";
import { scrollAreaStateAttributesMapping } from "../root/stateAttributes";
import { ScrollAreaScrollbarContext } from "./ScrollAreaScrollbarContext";
import type { ScrollAreaScrollbarProps, ScrollAreaScrollbarState } from "./ScrollAreaScrollbar.tsx";

export type { ScrollAreaScrollbarProps, ScrollAreaScrollbarState } from "./ScrollAreaScrollbar.tsx";

type Touch = GestureResponderEvent["nativeEvent"];
type Drag = {
  axis: Axis;
  start: Touch;
  latest: Touch;
  offset: number;
};

export const ScrollAreaScrollbar = React.forwardRef(function ScrollAreaScrollbar(
  componentProps: ScrollAreaScrollbarProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    render,
    className,
    orientation = "vertical",
    keepMounted = false,
    style,
    ...elementProps
  } = componentProps;
  const root = useScrollAreaRootContext();
  const vertical = orientation === "vertical";
  const axis = vertical ? "y" : "x";
  const metrics = root.metrics[axis];
  const max = getScrollExtent(metrics);
  const thumb = getThumbMetrics(metrics);
  const reversed = !vertical && root.direction === "rtl";
  const page = (touch: Touch) => (vertical ? touch.pageY : touch.pageX);
  const local = (touch: Touch) => (vertical ? touch.locationY : touch.locationX);
  const bar = React.useRef<View>(null);
  const mountedThumbs = React.useRef(new Set<HTMLDivElement>());
  const dragRef = React.useRef<Drag | null>(null);
  const state: ScrollAreaScrollbarState = {
    ...root.state,
    orientation,
    hovering: root.hovering,
    scrolling: root.scrolling[axis],
  };

  const finish = useStableCallback(() => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    root.scrollbarGestures.current[drag.axis] -= 1;
    root.endScroll(drag.axis);
  });
  const registerThumb = useStableCallback((node: HTMLDivElement | null) => {
    if (!node) return undefined;
    const thumbs = mountedThumbs.current;
    thumbs.add(node);
    return () => {
      thumbs.delete(node);
      if (!thumbs.size) finish();
    };
  });
  const context = React.useMemo(
    () => ({ orientation, registerThumb }),
    [orientation, registerThumb],
  );
  const canDrag = () =>
    mountedThumbs.current.size > 0 &&
    Boolean(root.commands.current[axis]) &&
    max > 0 &&
    thumb.travel > 0;
  React.useLayoutEffect(() => finish, [axis, reversed, finish]);
  React.useLayoutEffect(() => {
    if (dragRef.current && (max <= 0 || thumb.travel <= 0)) finish();
  }, [finish, max, thumb.travel]);

  const updateDrag = useStableCallback((drag: Drag) => {
    if (!canDrag()) {
      finish();
      return;
    }
    const delta = (page(drag.latest) - page(drag.start)) * (reversed ? -1 : 1);
    root.scrollTo(axis, drag.offset + (delta * max) / thumb.travel);
  });

  function start(touch: Touch, position: number) {
    const trackLength = metrics.track || metrics.viewport;
    const coord = reversed ? trackLength - position : position;
    const hitThumb = coord >= thumb.position && coord <= thumb.position + thumb.length;
    const offset = hitThumb
      ? metrics.offset
      : clamp(((coord - thumb.length / 2) * max) / thumb.travel, 0, max);
    const drag = { axis, start: touch, latest: touch, offset };
    dragRef.current = drag;
    root.scrollbarGestures.current[axis] += 1;
    if (!hitThumb) updateDrag(drag);
  }

  const props = {
    "aria-hidden": true,
    style: {
      position: "absolute",
      ...(vertical
        ? { width: 8, end: 0, top: 0, bottom: root.cornerSize.height }
        : { height: 8, start: 0, end: root.cornerSize.width, bottom: 0 }),
    },
    onLayout(event: Parameters<NonNullable<React.ComponentProps<typeof View>["onLayout"]>>[0]) {
      const { width, height } = event.nativeEvent.layout;
      root.update(axis, { track: vertical ? height : width, thickness: vertical ? width : height });
    },
    onStartShouldSetResponder(event: GestureResponderEvent) {
      return !event || (canDrag() && (event.nativeEvent.touches?.length ?? 1) === 1);
    },
    onResponderGrant(event: GestureResponderEvent) {
      if (
        dragRef.current ||
        !canDrag() ||
        (event.nativeEvent.touches?.length ?? 1) !== 1 ||
        isNativeEventPrevented(event)
      ) {
        return;
      }
      const touch = event.nativeEvent;
      const rect = bar.current?.getBoundingClientRect?.();
      const position =
        rect && (vertical ? rect.height : rect.width) > 0
          ? page(touch) - (vertical ? rect.y : rect.x)
          : local(touch);
      start(touch, position);
      return true;
    },
    onResponderMove(event: GestureResponderEvent) {
      const drag = dragRef.current;
      const touch = event.nativeEvent;
      if (!drag || touch.identifier !== drag.start.identifier || isNativeEventPrevented(event))
        return;
      if ((touch.touches?.length ?? 1) > 1) {
        finish();
        return;
      }
      drag.latest = touch;
      updateDrag(drag);
    },
    onResponderRelease(event: GestureResponderEvent) {
      const drag = dragRef.current;
      if (!drag || event.nativeEvent.identifier !== drag.start.identifier) return;
      finish();
    },
    onResponderTerminate: finish,
    onResponderTerminationRequest(event: GestureResponderEvent) {
      return !dragRef.current || (event.nativeEvent.touches?.length ?? 1) > 1;
    },
  };
  const element = useRenderElement("div", componentProps, {
    ref: [forwardedRef, bar],
    state,
    props: [props, elementProps],
    stateAttributesMapping: scrollAreaStateAttributesMapping,
    enabled: keepMounted || max > 0,
  });

  return (
    <ScrollAreaScrollbarContext.Provider value={context}>
      {element}
    </ScrollAreaScrollbarContext.Provider>
  );
});

export namespace ScrollAreaScrollbar {
  export type State = ScrollAreaScrollbarState;
  export type Props = ScrollAreaScrollbarProps;
}
