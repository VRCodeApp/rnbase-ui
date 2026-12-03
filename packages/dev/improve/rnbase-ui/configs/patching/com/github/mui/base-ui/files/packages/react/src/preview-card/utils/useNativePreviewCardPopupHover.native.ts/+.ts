import { createModule } from "#patch";

export default createModule(
  "Keep the native Preview Card open while the pointer is over a portaled child card.",
  `"use client";
import * as React from "react";
import { findNodeHandle } from "react-native";
import type { PointerEvent, View } from "react-native";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";
import { REASONS } from "../../internals/reasons";
import { useHoverPopupInteraction } from "../../utils/popups/interactions/useHoverPopupInteraction.native";
import { nativeHoverOpenEvents } from "../../utils/popups/interactions/useHoverTriggerInteraction.native";
import { PreviewCardStore } from "../store/PreviewCardStore";

function matchesNativeTarget(element: unknown, target: unknown) {
  if (!element || target == null) return false;
  if (typeof target === "number") {
    return findNodeHandle(element as React.ComponentRef<typeof View>) === target;
  }
  for (let node = target as { parentElement?: unknown } | null; node; node = node.parentElement as typeof node) {
    if (node === element) return true;
  }
  return false;
}

function findHoveredChild(store: PreviewCardStore<unknown>, target: unknown) {
  if (target == null) return undefined;
  const tree = store.select("popupTree");
  const id = store.select("popupNodeId");
  for (const node of tree?.descendants(id).reverse() ?? []) {
    const child = node.context?.rootStore;
    if (child instanceof PreviewCardStore && child.select("open") &&
        (matchesNativeTarget(child.select("popupElement"), target) ||
         matchesNativeTarget(child.select("positionerElement"), target))) {
      return child;
    }
  }
  return undefined;
}

export function useNativePreviewCardPopupHover(store: PreviewCardStore<unknown>, closeDelay: number) {
  const props = useHoverPopupInteraction(store, { closeDelay });
  const open = store.useState("open");
  const deferredClose = React.useRef<(() => void) | undefined>(undefined);
  const cancelDeferredClose = useStableCallback(() => {
    deferredClose.current?.();
    deferredClose.current = undefined;
  });
  React.useEffect(() => cancelDeferredClose, [cancelDeferredClose, open, store]);

  const onPointerEnter = useStableCallback(() => {
    cancelDeferredClose();
    props?.onPointerEnter();
  });
  const onPointerLeave = useStableCallback((event: PointerEvent) => {
    cancelDeferredClose();
    const openEvent = store.context.openEvent;
    const child = event.nativeEvent.pointerType !== "touch" && openEvent &&
      nativeHoverOpenEvents.has(openEvent) && findHoveredChild(store, event.nativeEvent.relatedTarget);
    if (!child) {
      props?.onPointerLeave(event);
      return;
    }

    // The child lives in another portal host. Its closing event continues the hover
    // leave once the pointer is no longer over it or the parent.
    props?.onPointerEnter();
    const onChildChange: Parameters<typeof child.context.events.on<"openChange">>[1] =
      ({ open: childOpen, reason, nativeEvent }) => {
        if (childOpen) return;
        if (reason !== REASONS.triggerHover) {
          cancelDeferredClose();
          return;
        }
        queueMicrotask(() => {
          if (deferredClose.current !== unsubscribe) return;
          cancelDeferredClose();
          if (store.select("open") && store.context.openEvent === openEvent) {
            store.setOpen(false, createChangeEventDetails(REASONS.triggerHover, nativeEvent));
          }
        });
      };
    function unsubscribe() {
      child.context.events.off("openChange", onChildChange);
    }
    child.context.events.on("openChange", onChildChange);
    deferredClose.current = unsubscribe;
  });
  return React.useMemo(() => ({ onPointerEnter, onPointerLeave }), [onPointerEnter, onPointerLeave]);
}
`,
);
