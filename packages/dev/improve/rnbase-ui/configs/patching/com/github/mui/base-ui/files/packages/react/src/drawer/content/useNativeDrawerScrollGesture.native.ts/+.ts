import { createModule } from "#patch";

export default createModule(
  "Arbitrate contact between the drawer drag responder and an inner ScrollView.",
  `import * as React from "react";
import {
  Platform,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewProps,
} from "react-native";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { useDrawerRootContext } from "../root/DrawerRootContext";
import {
  isHorizontalDrawer,
  scrollGesture,
  scrollTargets,
} from "../viewport/useNativeDrawerPan.native";

export function useNativeDrawerScrollGesture(props: ScrollViewProps) {
  const { swipeDirection } = useDrawerRootContext();
  const scroll = React.useRef({ offset: 0, viewportSize: 0, contentSize: 0 });
  const edgeTouch = React.useRef<{ primary: number; cross: number; claimed: boolean } | null>(null);
  const [reserved, setReserved] = React.useState(false);
  const horizontal = isHorizontalDrawer(swipeDirection);
  const scrollOnDrawerAxis = Boolean(props.horizontal) === horizontal;
  const scrollEnabled = props.scrollEnabled !== false;
  const sign = swipeDirection === "left" || swipeDirection === "up" ? -1 : 1;

  function canSwipe(distance: number) {
    const { offset, viewportSize, contentSize } = scroll.current;
    const scrollRange = contentSize - viewportSize;
    if (scrollRange <= 1) return true;
    // The snap points can be expanded from a plain surface or cross-axis scroller.
    // A scroller on the drawer axis owns the reverse gesture even at its far edge.
    return distance > 0 && (sign > 0 ? offset <= 1 : offset >= scrollRange - 1);
  }

  function onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    scroll.current = horizontal
      ? {
          offset: contentOffset.x,
          viewportSize: layoutMeasurement.width,
          contentSize: contentSize.width,
        }
      : {
          offset: contentOffset.y,
          viewportSize: layoutMeasurement.height,
          contentSize: contentSize.height,
        };
  }

  const restoreScroll = useStableCallback(() => {
    if (edgeTouch.current) {
      edgeTouch.current = null;
      setReserved(false);
    }
  });

  React.useLayoutEffect(() => {
    restoreScroll();
  }, [restoreScroll, scrollEnabled, scrollOnDrawerAxis, swipeDirection]);

  function onTouchStart(event: GestureResponderEvent) {
    const { pageX, pageY, touches } = event.nativeEvent;
    if (scrollEnabled) {
      scrollTargets.add(event.nativeEvent);
    }
    if (!scrollOnDrawerAxis || scrollGesture.has(event.nativeEvent)) {
      return;
    }
    restoreScroll();
    if (!scrollEnabled || (touches?.length ?? 1) !== 1) {
      return;
    }

    // Android ScrollView can intercept and cancel the responder stream at its own touch slop,
    // even when it has no content left in that direction. Hold interception at an edge until
    // movement tells us which surface can use the gesture.
    if (Platform.OS === "android" && canSwipe(1)) {
      edgeTouch.current = {
        primary: horizontal ? pageX : pageY,
        cross: horizontal ? pageY : pageX,
        claimed: false,
      };
      setReserved(true);
    }
    const touch = edgeTouch.current;
    scrollGesture.set(event.nativeEvent, {
      canStart: canSwipe,
      onClaim() {
        if (touch && edgeTouch.current === touch) touch.claimed = true;
      },
      onEnd() {
        if (touch && edgeTouch.current === touch) restoreScroll();
      },
    });
  }

  function onTouchMove(event: GestureResponderEvent) {
    const touch = edgeTouch.current;
    if (!touch || touch.claimed) {
      return;
    }
    const { pageX, pageY } = event.nativeEvent;
    const primary = (horizontal ? pageX : pageY) - touch.primary;
    const cross = (horizontal ? pageY : pageX) - touch.cross;
    if (
      Math.max(Math.abs(primary), Math.abs(cross)) >= 2 &&
      (Math.abs(cross) > Math.abs(primary) || !canSwipe(primary * sign))
    ) {
      restoreScroll();
    }
  }

  return {
    reserved,
    onScroll: scrollOnDrawerAxis ? onScroll : undefined,
    onTouchStart,
    onTouchMove: scrollOnDrawerAxis ? onTouchMove : undefined,
    onTouchEnd: scrollOnDrawerAxis ? restoreScroll : undefined,
    onLayout: scrollOnDrawerAxis
      ? (event: LayoutChangeEvent) => {
          const { width, height } = event.nativeEvent.layout;
          scroll.current.viewportSize = horizontal ? width : height;
        }
      : undefined,
    onContentSizeChange: scrollOnDrawerAxis
      ? (width: number, height: number) => {
          scroll.current.contentSize = horizontal ? width : height;
        }
      : undefined,
  };
}
`,
);
