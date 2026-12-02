import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Coordinate native popup visibility and navigation with its mounted viewport.",
  `"use client";

import * as React from "react";
import { Animated, type LayoutChangeEvent, type ViewStyle } from "react-native";
import { useDirection } from "../../../direction-provider";
import {
  measureNativeRect,
  type NativeRect,
} from "../../../internals/useNativeAnchoredLayout.native";
import { host } from "../../../rn-host";
import { useMediaQuery } from "../../../unstable-use-media-query";
import type {
  Offset,
  UsePopupViewportParameters,
  UsePopupViewportResult,
} from "./usePopupViewport.native";

// The host also wraps string children in native Text elements.
const ContentView = Animated.createAnimatedComponent(host("div"));
const motionQueryOptions = { defaultMatches: false };

type Content = {
  key: number;
  children: React.ReactNode;
  size?: Pick<NativeRect, "width" | "height">;
};

type TriggerChange = { from: Element | null; waitingForTarget: boolean };

function createAnimation(previous: Content, duration: number) {
  const progress = new Animated.Value(0);
  return {
    duration,
    previous,
    progress,
    previousOpacity: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
  };
}

export function useNativePopupViewport(
  { store, side, children, transitionDuration = 0 }: UsePopupViewportParameters,
  getActivationDirection: (offset: Offset) => string | undefined,
): UsePopupViewportResult {
  const activeTrigger: Element | null = store.useState("activeTriggerElement");
  const triggerId: string | null = store.useState("activeTriggerId");
  const open = store.useState("open");
  const mounted = store.useState("mounted");
  const payload = store.useState("payload");
  const active = Boolean(open && mounted);
  const trigger = active ? activeTrigger : null;
  const rtl = useDirection() === "rtl";
  const allowsMotion = useMediaQuery("(prefers-reduced-motion: no-preference)", motionQueryOptions);
  const animate = allowsMotion && Number.isFinite(transitionDuration) && transitionDuration > 0;

  const [viewport, setViewport] = React.useState(() => ({
    active,
    triggerId,
    trigger,
    payload,
    waitingForPayload: false,
    current: { key: 0, children } as Content,
    change: null as TriggerChange | null,
    animation: null as ReturnType<typeof createAnimation> | null,
    activationDirection: undefined as string | undefined,
  }));

  // Reconcile keys before React can commit new children into the old tree. Keeping the old
  // keyed tree mounted gives outgoing native views continuity without reconstructing them.
  const idChanged = triggerId !== viewport.triggerId;
  const triggerChanged = trigger !== viewport.trigger;
  const payloadChanged = !Object.is(payload, viewport.payload);
  if (
    active !== viewport.active ||
    idChanged ||
    triggerChanged ||
    payloadChanged ||
    !Object.is(children, viewport.current.children) ||
    (!animate && viewport.animation)
  ) {
    const receivedTarget =
      viewport.change?.waitingForTarget && trigger != null && trigger !== viewport.change.from;
    const replacedTrigger =
      triggerChanged && viewport.trigger != null && trigger != null && !receivedTarget;
    const switched =
      active &&
      viewport.active &&
      ((idChanged && viewport.triggerId != null && triggerId != null) || replacedTrigger);
    const payloadArrived = viewport.waitingForPayload && payloadChanged;
    const remount = idChanged || replacedTrigger || payloadArrived;

    let change = active ? viewport.change : null;
    let animation = active && animate ? viewport.animation : null;
    if (switched) {
      const from = viewport.trigger;
      change = { from, waitingForTarget: from === trigger || trigger == null };
      animation = animate ? createAnimation(viewport.current, transitionDuration) : null;
    } else if (receivedTarget && change) {
      change = { ...change, waitingForTarget: false };
    }
    if (!switched && payloadArrived && animation) {
      animation = createAnimation(animation.previous, animation.duration);
    }

    setViewport({
      active,
      triggerId,
      trigger,
      payload,
      waitingForPayload: idChanged
        ? !payloadChanged
        : viewport.waitingForPayload && !payloadChanged,
      current: remount
        ? { key: viewport.current.key + 1, children }
        : { ...viewport.current, children },
      change,
      animation,
      activationDirection: switched ? undefined : viewport.activationDirection,
    });
  }

  const { animation, change, current } = viewport;

  React.useLayoutEffect(() => {
    if (!change?.from || change.waitingForTarget || !trigger) {
      return undefined;
    }
    let live = true;
    measureNativeRect(change.from, (from) => {
      if (!live || !from) {
        return;
      }
      measureNativeRect(trigger, (to) => {
        if (!live || !to) {
          return;
        }
        const direction = getActivationDirection({
          horizontal: to.x + to.width / 2 - (from.x + from.width / 2),
          vertical: to.y + to.height / 2 - (from.y + from.height / 2),
        });
        setViewport((state) =>
          state.change === change && state.activationDirection !== direction
            ? { ...state, activationDirection: direction }
            : state,
        );
      });
    });
    return () => {
      live = false;
    };
  }, [change, getActivationDirection, trigger]);

  React.useLayoutEffect(() => {
    if (!animation) {
      return undefined;
    }
    let live = true;
    const transition = Animated.timing(animation.progress, {
      toValue: 1,
      duration: animation.duration,
      useNativeDriver: true,
      isInteraction: false,
    });
    transition.start(() => {
      if (live) {
        setViewport((state) =>
          state.animation === animation ? { ...state, animation: null } : state,
        );
      }
    });
    return () => {
      live = false;
      transition.stop();
    };
  }, [animation]);

  const key = current.key;
  const onLayout = React.useCallback(
    ({
      nativeEvent: {
        layout: { width, height },
      },
    }: LayoutChangeEvent) => {
      setViewport((state) => {
        const size = state.current.size;
        if (state.current.key !== key || (size?.width === width && size.height === height)) {
          return state;
        }
        return { ...state, current: { ...state.current, size: { width, height } } };
      });
    },
    [key],
  );

  const anchorRight = side === "left" || side === (rtl ? "inline-end" : "inline-start");
  const previousStyle: ViewStyle = {
    position: "absolute",
    ...(side === "top" ? { bottom: 0 } : { top: 0 }),
    ...(anchorRight ? { right: 0 } : { left: 0 }),
    ...animation?.previous.size,
  };

  return {
    children: (
      <>
        {animation && (
          <ContentView
            key={animation.previous.key}
            data-previous=""
            pointerEvents="none"
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ ...previousStyle, opacity: animation.previousOpacity }}
          >
            {animation.previous.children}
          </ContentView>
        )}
        <ContentView
          key={key}
          data-current=""
          onLayout={onLayout}
          style={animation ? { opacity: animation.progress } : undefined}
        >
          {children}
        </ContentView>
      </>
    ),
    state: {
      activationDirection: viewport.activationDirection,
      transitioning: animation != null,
    },
  };
}
`,
);
