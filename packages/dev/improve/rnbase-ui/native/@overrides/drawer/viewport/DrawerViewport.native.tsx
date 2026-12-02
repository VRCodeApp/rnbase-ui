"use client";

import * as React from "react";
import { StyleSheet, type GestureResponderEvent, type LayoutChangeEvent } from "react-native";
import { clamp } from "@base-ui/utils/clamp";
import { useAnimationFrame } from "@base-ui/utils/useAnimationFrame";
import { DialogViewport } from "../../dialog/viewport/DialogViewport";
import { useDialogRootContext } from "../../dialog/root/DialogRootContext";
import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";
import { REASONS } from "../../internals/reasons";
import { mergeProps } from "../../merge-props";
import { useDrawerProviderContext } from "../provider/DrawerProviderContext";
import { useDrawerRootContext } from "../root/DrawerRootContext";
import { getSnapPointSwipeMovement, useDrawerSnapPoints } from "../root/useDrawerSnapPoints";
import { DrawerViewportContext } from "./DrawerViewportContext";
import { getNativeDrawerBackdropState } from "./nativeDrawerBackdropState.native";
import { resolveNativeDrawerSnap } from "./resolveNativeDrawerSnap.native";
import {
  drawerTransform,
  isHorizontalDrawer,
  useNativeDrawerPan,
} from "./useNativeDrawerPan.native";
import type { DrawerViewportProps, DrawerViewportState } from "./DrawerViewport.tsx";

export type { DrawerViewportProps, DrawerViewportState } from "./DrawerViewport.tsx";

type DrawerLayout = {
  viewportHeight: number;
  setPopupWidth(width: number): void;
  markPopupTouch(event: GestureResponderEvent): void;
  dismissed: boolean;
};

export const NativeDrawerLayoutContext = React.createContext<DrawerLayout | null>(null);

export const DrawerViewport = React.forwardRef(function DrawerViewport(
  props: DrawerViewportProps,
  ref: React.ForwardedRef<HTMLDivElement>,
) {
  const { children, style, render, className, ...elementProps } = props;
  const store = useDialogRootContext();
  const open = store.useState("open");
  const popupElement = store.useState("popupElement");
  const nested = store.useState("nested");
  const nestedOpen = store.useState("nestedOpenDialogCount") > 0;
  const { visualStateStore } = useDrawerProviderContext() ?? {};
  const backdropState = getNativeDrawerBackdropState(store);
  const {
    swipeDirection,
    snapToSequentialPoints,
    frontmostHeight,
    notifyParentSwipingChange,
    notifyParentSwipeProgressChange,
  } = useDrawerRootContext();
  const [viewportHeight, setViewportHeight] = React.useState(0);
  const [popupWidth, setPopupWidth] = React.useState(0);
  const {
    popupHeight,
    activeSnapPoint,
    activeSnapPointOffset,
    resolvedSnapPoints,
    setActiveSnapPoint,
  } = useDrawerSnapPoints(viewportHeight);
  const [drag, setDrag] = React.useState<number | null>(null);
  const [dismissOffset, setDismissOffset] = React.useState<number | null>(null);
  const [previousOpen, setPreviousOpen] = React.useState(open);
  if (open !== previousOpen) {
    setPreviousOpen(open);
    setDrag(null);
    if (open) {
      setDismissOffset(null);
    }
  }
  const frame = useAnimationFrame();
  const popupTouches = React.useRef(new WeakSet<GestureResponderEvent["nativeEvent"]>());
  const horizontal = isHorizontalDrawer(swipeDirection);
  const startOffset = horizontal ? 0 : (activeSnapPointOffset ?? 0);
  const size = horizontal ? popupWidth : popupHeight;
  const useSnaps = !horizontal && resolvedSnapPoints.length > 0;
  const swiping = open && popupElement != null && drag !== null;
  const dismissed = dismissOffset !== null;
  const snapOffsets = useSnaps
    ? resolvedSnapPoints.map(({ offset }) => offset).sort((a, b) => a - b)
    : [];
  const [minOffset, nextOffset] = snapOffsets;
  const trackSnapProgress = nextOffset > minOffset;
  const progress = trackSnapProgress
    ? clamp(
        ((activeSnapPointOffset ?? minOffset) + (drag ?? 0) - minOffset) / (nextOffset - minOffset),
        0,
        1,
      )
    : swiping && size > 0
      ? clamp(drag / size, 0, 1)
      : 0;

  React.useLayoutEffect(() => {
    const activeProgress = open && !nested && !dismissed ? progress : 0;
    const activeHeight = activeProgress > 0 ? frontmostHeight : 0;
    // Nested dismissals feed their parent, while only the outermost drawer drives the provider.
    if (!nested) {
      visualStateStore?.set({
        swipeProgress: activeProgress,
        frontmostHeight: activeHeight,
      });
    }
    backdropState.set(swiping, dismissed, activeProgress, activeHeight);
  }, [
    backdropState,
    dismissed,
    frontmostHeight,
    nested,
    open,
    progress,
    swiping,
    visualStateStore,
  ]);

  React.useLayoutEffect(
    () => () => {
      if (!nested) {
        visualStateStore?.set({ swipeProgress: 0, frontmostHeight: 0 });
      }
      backdropState.set(false, false, 0, 0);
    },
    [backdropState, nested, visualStateStore],
  );

  const nestedSwiping = swiping && progress > 0;
  React.useLayoutEffect(() => {
    notifyParentSwipingChange?.(nestedSwiping);
  }, [notifyParentSwipingChange, nestedSwiping]);

  React.useLayoutEffect(() => {
    notifyParentSwipeProgressChange?.(swiping ? progress : 0);
  }, [notifyParentSwipeProgressChange, progress, swiping]);

  React.useLayoutEffect(
    () => () => {
      notifyParentSwipeProgressChange?.(0);
      notifyParentSwipingChange?.(false);
    },
    [notifyParentSwipeProgressChange, notifyParentSwipingChange],
  );

  const pan = useNativeDrawerPan({
    direction: swipeDirection,
    enabled: open && popupElement != null && !nestedOpen && !dismissed,
    allowReverse: useSnaps,
    canStart(event) {
      // Native touches begin in the popup, then bubble to the viewport for negotiation.
      return event.target == null || popupTouches.current.has(event.nativeEvent);
    },
    onMove(distance) {
      const movement = useSnaps
        ? getSnapPointSwipeMovement(startOffset, distance)
        : Math.max(0, distance);
      setDrag(movement);
    },
    onRelease({ distance, velocity, releaseVelocity, event }) {
      const nativeEvent = event.nativeEvent as unknown as TouchEvent;
      if (useSnaps) {
        const point = resolveNativeDrawerSnap(
          resolvedSnapPoints,
          startOffset,
          popupHeight,
          snapToSequentialPoints,
          distance,
          velocity,
          releaseVelocity,
        );
        const snapDetails = createChangeEventDetails(REASONS.swipe, nativeEvent);
        setActiveSnapPoint(point?.value ?? null, snapDetails);
        if (point || snapDetails.isCanceled) {
          return;
        }
      } else if (distance <= 0 || (velocity < 0.5 && distance <= Math.max(10, size * 0.5))) {
        return;
      }

      const details = createChangeEventDetails(REASONS.swipe, nativeEvent);
      const restore = () => {
        if (useSnaps) {
          setActiveSnapPoint(activeSnapPoint, createChangeEventDetails(REASONS.swipe, nativeEvent));
        }
        setDismissOffset(null);
      };
      setDismissOffset(size || startOffset + distance);
      store.setOpen(false, details);
      if (details.isCanceled) {
        restore();
      } else if (store.select("open")) {
        // Give a controlled parent one frame to commit the request before restoring the snap.
        frame.request(() => {
          if (store.select("open")) {
            restore();
          }
        });
      }
    },
    onFinish() {
      setDrag(null);
    },
  });

  const swipe = {
    swiping,
    swipeStrength: null,
    getDragStyles: () =>
      ({
        transform: drawerTransform(swipeDirection, dismissOffset ?? startOffset + (drag ?? 0)),
      }) as unknown as React.CSSProperties,
    setSwipeDismissed: (value: boolean) => setDismissOffset(value ? size : null),
  };
  const viewportProps = mergeProps<"div">(elementProps, {
    ...pan,
    pointerEvents: open ? "box-none" : "none",
    onLayout(event: LayoutChangeEvent) {
      setViewportHeight(event.nativeEvent.layout.height);
    },
  });
  const viewportStyle =
    typeof style === "function"
      ? (state: DrawerViewportState) => [StyleSheet.absoluteFill, style(state)]
      : [StyleSheet.absoluteFill, style];

  return (
    <DialogViewport
      ref={ref}
      render={render}
      className={className}
      style={viewportStyle}
      {...viewportProps}
    >
      <NativeDrawerLayoutContext.Provider
        value={{
          viewportHeight,
          setPopupWidth,
          dismissed,
          markPopupTouch: (event) => popupTouches.current.add(event.nativeEvent),
        }}
      >
        <DrawerViewportContext.Provider value={swipe}>{children}</DrawerViewportContext.Provider>
      </NativeDrawerLayoutContext.Provider>
    </DialogViewport>
  );
});

export namespace DrawerViewport {
  export type Props = DrawerViewportProps;
  export type State = DrawerViewportState;
}
