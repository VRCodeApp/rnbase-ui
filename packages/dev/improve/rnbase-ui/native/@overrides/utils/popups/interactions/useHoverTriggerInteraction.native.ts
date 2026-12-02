"use client";

import * as React from "react";
import {
  findNodeHandle,
  type GestureResponderEvent,
  type PointerEvent,
  type View,
} from "react-native";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { useTimeout } from "@base-ui/utils/useTimeout";
import { createChangeEventDetails } from "../../../internals/createBaseUIEventDetails";
import { isNativeEventPrevented } from "../../../internals/nativeEventPrevented.native";
import { REASONS } from "../../../internals/reasons";
import { measureNativeRect } from "../../../internals/useNativeAnchoredLayout.native";
import type { PopupInteractionStore } from "../types";
import { getDelay } from "./useHoverShared";
import type { UseHoverTriggerInteractionProps } from "./useHoverTriggerInteraction.ts";

export type { UseHoverTriggerInteractionProps } from "./useHoverTriggerInteraction.ts";

export const nativeHoverClose = new WeakMap<PopupInteractionStore, () => void>();
export const nativeHoverOpenEvents = new WeakSet<Event>();

const hoverTransitDelay = 40;

function reachesPopup(event: PointerEvent, popup: HTMLElement) {
  const target = event.nativeEvent.relatedTarget;
  if (typeof target === "number") {
    return target === findNodeHandle(popup as unknown as React.ComponentRef<typeof View>);
  }
  for (let node = target as unknown as Element | null; node; node = node.parentElement) {
    if (node === popup) return true;
  }
  return false;
}

export function useHoverTriggerInteraction(
  store: PopupInteractionStore,
  props: UseHoverTriggerInteractionProps & {
    longPress?: boolean;
    tooltip?: { closeOnClick: boolean };
  } = {},
) {
  const {
    enabled = true,
    delay = 0,
    restMs = 0,
    triggerElementRef,
    shouldOpen,
    longPress,
    tooltip,
    handleClose,
  } = props;
  const openTimeout = useTimeout();
  const closeTimeout = useTimeout();
  const { events } = store.context;
  const isTooltip = tooltip !== undefined;

  // Tooltip.Trigger dispatches this event on pointerdown and activation even when the
  // tooltip is still closed. Clear delayed native opens through the same store signal.
  React.useEffect(() => {
    if (!enabled || !isTooltip) return undefined;
    function onOpenChange(details: { open: boolean }) {
      if (!details.open) {
        openTimeout.clear();
        nativeHoverClose.get(store)?.();
      }
    }
    events.on("openChange", onOpenChange);
    return () => {
      events.off("openChange", onOpenChange);
      openTimeout.clear();
    };
  }, [enabled, events, isTooltip, openTimeout, store]);

  const resolveDelay = useStableCallback((type: "open" | "close") =>
    getDelay(typeof delay === "function" ? delay() : delay, type),
  );
  const open = useStableCallback((event: PointerEvent | GestureResponderEvent, wait: number) => {
    if (isNativeEventPrevented(event)) {
      return;
    }
    nativeHoverClose.get(store)?.();
    const trigger = triggerElementRef?.current;
    const details = createChangeEventDetails(
      REASONS.triggerHover,
      event.nativeEvent as unknown as MouseEvent,
      trigger ?? undefined,
    );
    const show = () => {
      if (
        shouldOpen?.() === false ||
        (store.select("open") && trigger != null && store.select("anchorElement") === trigger)
      ) {
        return;
      }
      nativeHoverOpenEvents.add(details.event);
      store.setOpen(true, details);
    };
    if (wait > 0) {
      openTimeout.start(wait, show);
    } else {
      show();
    }
  });
  const onPointerEnter = useStableCallback((event: PointerEvent) => {
    if (event.nativeEvent.pointerType !== "touch") {
      open(event, (typeof restMs === "function" ? restMs() : restMs) || resolveDelay("open"));
    }
  });
  const onPointerLeave = useStableCallback((event: PointerEvent) => {
    openTimeout.clear();
    if (!tooltip) closeTimeout.clear();
    const openEvent = store.context.openEvent;
    const trigger = triggerElementRef?.current;
    if (
      event.nativeEvent.pointerType === "touch" ||
      !store.select("open") ||
      store.select("anchorElement") !== trigger ||
      !openEvent ||
      (tooltip && !nativeHoverOpenEvents.has(openEvent))
    ) {
      return;
    }
    const details = createChangeEventDetails(
      REASONS.triggerHover,
      event.nativeEvent as unknown as MouseEvent,
    );
    const closeDelay = resolveDelay("close");
    if (!tooltip) {
      nativeHoverClose.set(store, () => closeTimeout.clear());
      closeTimeout.start(Math.max(hoverTransitDelay, closeDelay), () => {
        store.setOpen(false, details);
      });
      return;
    }

    const popup = handleClose && store.select("positionerElement");
    if (popup && reachesPopup(event, popup)) return;

    let pending = true;
    function close() {
      if (
        pending &&
        store.context.openEvent === openEvent &&
        store.select("anchorElement") === trigger
      ) {
        pending = false;
        closeTimeout.clear();
        store.setOpen(false, details);
      }
    }
    nativeHoverClose.get(store)?.();
    nativeHoverClose.set(store, () => {
      pending = false;
      closeTimeout.clear();
    });

    const { pageX, pageY } = event.nativeEvent;
    if (!popup || closeDelay > 0 || !Number.isFinite(pageX) || !Number.isFinite(pageY)) {
      if (closeDelay > 0) closeTimeout.start(closeDelay, close);
      else close();
      return;
    }

    // Fabric may omit relatedTarget. Allow a handoff while the pointer is over the
    // popup or in the gap between its facing edge and the trigger.
    closeTimeout.start(hoverTransitDelay, close);
    measureNativeRect(popup, (popupRect) => {
      if (!pending || !popupRect) return;
      const right = popupRect.x + popupRect.width;
      const bottom = popupRect.y + popupRect.height;
      const withinX = pageX >= popupRect.x && pageX <= right;
      const withinY = pageY >= popupRect.y && pageY <= bottom;
      if (withinX && withinY) return;
      measureNativeRect(trigger, (triggerRect) => {
        if (!pending || !triggerRect) return;
        const triggerRight = triggerRect.x + triggerRect.width;
        const triggerBottom = triggerRect.y + triggerRect.height;
        const inVerticalGap =
          withinX &&
          ((pageY >= triggerBottom && pageY <= popupRect.y) ||
            (pageY >= bottom && pageY <= triggerRect.y));
        const inHorizontalGap =
          withinY &&
          ((pageX >= triggerRight && pageX <= popupRect.x) ||
            (pageX >= right && pageX <= triggerRect.x));
        if (!inVerticalGap && !inHorizontalGap) close();
      });
    });
  });
  const onLongPress = useStableCallback((event: GestureResponderEvent) => open(event, 0));
  const onPressIn = useStableCallback(() => {
    if (tooltip?.closeOnClick !== false) openTimeout.clear();
    if (!tooltip) closeTimeout.clear();
  });

  return React.useMemo(
    () =>
      enabled
        ? {
            onPointerEnter,
            onPointerLeave,
            onPressIn,
            ...(longPress && { onLongPress }),
          }
        : undefined,
    [enabled, longPress, onLongPress, onPointerEnter, onPointerLeave, onPressIn],
  );
}
