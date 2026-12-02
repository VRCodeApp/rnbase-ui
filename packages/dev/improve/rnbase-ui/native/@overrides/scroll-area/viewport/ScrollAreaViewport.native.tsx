"use client";
import * as React from "react";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { useMergedRefs } from "@base-ui/utils/useMergedRefs";
import { Platform } from "react-native";
import type {
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  ScrollViewProps,
} from "react-native";
import { host } from "../../rn-host";
import { useRenderElement } from "../../internals/useRenderElement";
import {
  getScrollExtent,
  useScrollAreaRootContext,
  type Axis,
} from "../root/ScrollAreaRootContext";
import { scrollAreaStateAttributesMapping } from "../root/stateAttributes";
import { ScrollAreaViewportContext } from "./ScrollAreaViewportContext";
import type {
  ScrollAreaViewportProps as WebProps,
  ScrollAreaViewportState,
} from "./ScrollAreaViewport.tsx";

export type { ScrollAreaViewportState } from "./ScrollAreaViewport.tsx";
type NativeScrollProps = Omit<ScrollViewProps, "style">;
type ScrollInstance = React.ComponentRef<typeof ScrollView>;
export interface ScrollAreaViewportProps
  extends
    Omit<WebProps, keyof NativeScrollProps | "onScroll" | "render" | "ref">,
    NativeScrollProps {
  render?:
    | React.ReactElement
    | ((
        props: ScrollViewProps & { ref?: React.Ref<ScrollInstance> },
        state: ScrollAreaViewportState,
      ) => React.ReactElement);
}

const ScrollHost = host("rn-scroll-view");
type ScrollEvent = NativeSyntheticEvent<NativeScrollEvent>;

export const ScrollAreaViewport = React.forwardRef(function ScrollAreaViewport(
  componentProps: ScrollAreaViewportProps,
  forwardedRef: React.ForwardedRef<ScrollInstance>,
) {
  const {
    children,
    horizontal,
    className,
    render,
    style,
    contentOffset,
    contentContainerStyle,
    onScroll,
    onContentSizeChange,
    onScrollBeginDrag,
    onMomentumScrollBegin,
    onMomentumScrollEnd,
    onScrollEndDrag,
    scrollEnabled,
    nestedScrollEnabled = true,
    ...elementProps
  } = componentProps;
  const { commands, direction, metrics, scrollbarGestures, update, beginScroll, endScroll, state } =
    useScrollAreaRootContext();
  const twoAxes = horizontal === undefined;
  const outerAxis: Axis = horizontal ? "x" : "y";
  const x = React.useRef<ScrollInstance>(null);
  const y = React.useRef<ScrollInstance>(null);
  const gestures = React.useRef({ x: false, y: false });
  const attachedRef = useMergedRefs(forwardedRef, outerAxis === "x" ? x : y);
  // Android's horizontal ScrollView commands and events use the left-origin
  // native offset even in RTL. iOS Fabric already converts it at the boundary.
  const physicalRtlX = Platform.OS === "android" && direction === "rtl";
  const moveX = useStableCallback((offset: number) => {
    const target = physicalRtlX ? getScrollExtent(metrics.x) - offset : offset;
    x.current?.scrollTo({ x: target, animated: false });
  });

  React.useLayoutEffect(() => {
    const moveY = (offset: number) => y.current?.scrollTo({ y: offset, animated: false });
    if (twoAxes || horizontal) commands.current.x = moveX;
    else update("x", { content: 0, viewport: 0, offset: 0 });
    if (!horizontal) commands.current.y = moveY;
    else update("y", { content: 0, viewport: 0, offset: 0 });
    return () => {
      if (commands.current.x === moveX) {
        delete commands.current.x;
        gestures.current.x = false;
        endScroll("x");
        update("x", { content: 0, viewport: 0, offset: 0 });
      }
      if (commands.current.y === moveY) {
        delete commands.current.y;
        gestures.current.y = false;
        endScroll("y");
        update("y", { content: 0, viewport: 0, offset: 0 });
      }
    };
  }, [commands, endScroll, horizontal, moveX, twoAxes, update]);

  const updateScroll = useStableCallback((axis: Axis, event: ScrollEvent) => {
    const { contentOffset, contentSize, layoutMeasurement, responderIgnoreScroll } =
      event.nativeEvent;
    // The iOS Fabric event identifies user-initiated scrolling even after
    // UIKit consumes the touch. Android uses this flag for responder transfer.
    const hasNativeModality = Platform.OS === "ios" && responderIgnoreScroll !== undefined;
    if (hasNativeModality && !responderIgnoreScroll) beginScroll(axis);
    const dimension = axis === "x" ? "width" : "height";
    const content = contentSize?.[dimension] ?? metrics[axis].content;
    const viewport = layoutMeasurement?.[dimension] ?? metrics[axis].viewport;
    const offset =
      axis === "x" && physicalRtlX
        ? Math.max(0, content - viewport) - contentOffset.x
        : contentOffset[axis];
    update(
      axis,
      { offset, content, viewport },
      gestures.current[axis] || !hasNativeModality || !responderIgnoreScroll,
    );
    onScroll?.(event);
  });

  function scrollProps(axis: Axis): ScrollViewProps {
    return {
      horizontal: axis === "x",
      nestedScrollEnabled,
      scrollEnabled,
      showsHorizontalScrollIndicator: false,
      showsVerticalScrollIndicator: false,
      scrollEventThrottle: 16,
      ...(contentOffset && {
        contentOffset: axis === "x" ? { x: contentOffset.x, y: 0 } : { x: 0, y: contentOffset.y },
      }),
      onLayout(event) {
        const { width, height } = event.nativeEvent.layout;
        update(axis, { viewport: axis === "x" ? width : height });
      },
      onContentSizeChange(width, height) {
        update(axis, { content: axis === "x" ? width : height });
        if (axis === outerAxis) onContentSizeChange?.(width, height);
      },
      onScroll(event) {
        updateScroll(axis, event);
      },
      onScrollBeginDrag(event) {
        gestures.current[axis] = true;
        beginScroll(axis);
        onScrollBeginDrag?.(event);
      },
      onScrollEndDrag(event) {
        gestures.current[axis] = false;
        onScrollEndDrag?.(event);
      },
      onMomentumScrollBegin(event) {
        gestures.current[axis] = true;
        beginScroll(axis);
        onMomentumScrollBegin?.(event);
      },
      onMomentumScrollEnd(event) {
        // iOS Fabric emits a momentum end for each non-animated scrollTo call.
        const scrollbarCommandEnded =
          Platform.OS === "ios" &&
          event.nativeEvent.responderIgnoreScroll === true &&
          scrollbarGestures.current[axis] > 0;
        if (!scrollbarCommandEnded) {
          gestures.current[axis] = false;
          endScroll(axis);
        }
        onMomentumScrollEnd?.(event);
      },
    };
  }

  const inner = twoAxes ? (
    <ScrollHost
      {...scrollProps("x")}
      ref={x}
      style={{ flexGrow: 0, flexShrink: 0, direction }}
      contentContainerStyle={[{ minWidth: "100%" }, contentContainerStyle]}
    >
      {children}
    </ScrollHost>
  ) : (
    children
  );

  const element = useRenderElement("rn-scroll-view" as "div", componentProps, {
    ref: attachedRef,
    state,
    props: [
      {
        ...scrollProps(outerAxis),
        style: { direction },
        children: inner,
        contentContainerStyle: twoAxes ? undefined : contentContainerStyle,
      },
      elementProps,
    ],
    stateAttributesMapping: scrollAreaStateAttributesMapping,
  });
  return <ScrollAreaViewportContext.Provider value>{element}</ScrollAreaViewportContext.Provider>;
});

export namespace ScrollAreaViewport {
  export type State = ScrollAreaViewportState;
  export type Props = ScrollAreaViewportProps;
}
