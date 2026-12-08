import { createModule } from "#patch";

export default createModule(
  "Keep the native Preview Card open while the pointer is over a portaled child card.",
  `"use client";
import * as React from "react";
import { findNodeHandle } from "react-native";
import type { PointerEvent, View } from "react-native";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { useTimeout } from "@base-ui/utils/useTimeout";
import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";
import { REASONS } from "../../internals/reasons";
import { isNativeReleaseLeave } from "../../utils/popups/portal/nativeReleaseLeave.native";
import { useHoverPopupInteraction } from "../../utils/popups/interactions/useHoverPopupInteraction.native";
import { nativeHoverClose, nativeHoverOpenEvents } from "../../utils/popups/interactions/useHoverTriggerInteraction.native";
import { PreviewCardStore } from "../store/PreviewCardStore";

const childEntryGracePeriod = 40;
const pendingHandoffs = new WeakMap<PreviewCardStore<unknown>, (child: PreviewCardStore<unknown>) => void>();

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

function getOpenDescendants(store: PreviewCardStore<unknown>) {
  const tree = store.select("popupTree");
  const id = store.select("popupNodeId");
  return (tree?.descendants(id).reverse() ?? []).flatMap((node) => {
    const child = node.context?.rootStore;
    return child instanceof PreviewCardStore && child.select("open") ? [child] : [];
  });
}

export function useNativePreviewCardPopupHover(store: PreviewCardStore<unknown>, closeDelay: number) {
  const props = useHoverPopupInteraction(store, { closeDelay });
  const open = store.useState("open");
  const awaitingEntry = useTimeout();
  const deferredClose = React.useRef<(() => void) | undefined>(undefined);
  const cancelDeferredClose = useStableCallback(() => {
    awaitingEntry.clear();
    pendingHandoffs.delete(store);
    deferredClose.current?.();
    deferredClose.current = undefined;
  });
  React.useLayoutEffect(() => cancelDeferredClose, [cancelDeferredClose, open, store]);

  const onPointerEnter = useStableCallback((event: PointerEvent) => {
    cancelDeferredClose();
    props?.onPointerEnter();
    if (event.nativeEvent.pointerType === "touch") return;
    const tree = store.select("popupTree");
    for (const ancestor of tree?.ancestors(store.select("popupNodeId")) ?? []) {
      const parent = ancestor.context?.rootStore;
      if (parent instanceof PreviewCardStore) pendingHandoffs.get(parent)?.(store);
    }
  });
  const onPointerLeave = useStableCallback((event: PointerEvent) => {
    if (isNativeReleaseLeave(event)) return;
    cancelDeferredClose();
    const { nativeEvent } = event;
    const openEvent = store.context.openEvent;
    if (nativeEvent.pointerType === "touch" || !openEvent || !nativeHoverOpenEvents.has(openEvent)) {
      props?.onPointerLeave(event);
      return;
    }
    const descendants = getOpenDescendants(store);
    const { relatedTarget } = nativeEvent;
    const child = descendants.find((candidate) =>
      matchesNativeTarget(candidate.select("popupElement"), relatedTarget) ||
      matchesNativeTarget(candidate.select("positionerElement"), relatedTarget),
    );
    function closeParent(cause: Event | undefined) {
      if (store.select("open") && store.context.openEvent === openEvent) {
        store.setOpen(false, createChangeEventDetails(REASONS.triggerHover, cause));
      }
    }
    function deferToChild(hovered: PreviewCardStore<unknown>) {
      cancelDeferredClose();
      props?.onPointerEnter();
      // The child lives in another portal host. Its hover close continues the leave
      // once the pointer is no longer over it or the parent.
      const onChildChange: Parameters<typeof hovered.context.events.on<"openChange">>[1] =
        ({ open: childOpen, reason, nativeEvent: childEvent }) => {
          if (childOpen) return;
          if (reason !== REASONS.triggerHover) {
            cancelDeferredClose();
            return;
          }
          queueMicrotask(() => {
            if (deferredClose.current !== unsubscribe) return;
            cancelDeferredClose();
            closeParent(childEvent);
          });
        };
      function unsubscribe() {
        hovered.context.events.off("openChange", onChildChange);
      }
      hovered.context.events.on("openChange", onChildChange);
      deferredClose.current = unsubscribe;
      nativeHoverClose.set(store, cancelDeferredClose);
    }
    if (child) {
      deferToChild(child);
    } else if (relatedTarget == null && descendants.length) {
      // Some native hosts omit relatedTarget. Allow the child popup's own pointer-enter
      // notification to confirm the handoff, without guessing which child the pointer hit.
      props?.onPointerEnter();
      pendingHandoffs.set(store, (enteredChild) => {
        if (descendants.includes(enteredChild)) deferToChild(enteredChild);
      });
      nativeHoverClose.set(store, cancelDeferredClose);
      awaitingEntry.start(Math.max(childEntryGracePeriod, closeDelay), () => {
        pendingHandoffs.delete(store);
        closeParent(nativeEvent as unknown as Event);
      });
    } else {
      props?.onPointerLeave(event);
    }
  });
  return React.useMemo(() => ({ onPointerEnter, onPointerLeave }), [onPointerEnter, onPointerLeave]);
}
`,
);
