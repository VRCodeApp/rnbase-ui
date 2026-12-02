"use client";

import * as React from "react";
import type { PointerEvent } from "react-native";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { useTimeout } from "@base-ui/utils/useTimeout";
import { createChangeEventDetails } from "../../../internals/createBaseUIEventDetails";
import { REASONS } from "../../../internals/reasons";
import type { PopupInteractionStore } from "../types";
import { nativeHoverClose, nativeHoverOpenEvents } from "./useHoverTriggerInteraction.native";
import type { UseHoverPopupInteractionProps } from "./useHoverPopupInteraction.ts";

export type { UseHoverPopupInteractionProps } from "./useHoverPopupInteraction.ts";

export function useHoverPopupInteraction(
  store: PopupInteractionStore,
  { enabled = true, closeDelay = 0 }: UseHoverPopupInteractionProps = {},
) {
  const timeout = useTimeout();
  const onPointerEnter = useStableCallback(() => nativeHoverClose.get(store)?.());
  const onPointerLeave = useStableCallback((event: PointerEvent) => {
    const openEvent = store.context.openEvent;
    if (
      event.nativeEvent.pointerType === "touch" ||
      !store.select("open") ||
      !openEvent ||
      !nativeHoverOpenEvents.has(openEvent)
    ) {
      return;
    }
    const details = createChangeEventDetails(
      REASONS.triggerHover,
      event.nativeEvent as unknown as MouseEvent,
    );
    nativeHoverClose.set(store, () => timeout.clear());
    timeout.start(typeof closeDelay === "function" ? closeDelay() : closeDelay, () => {
      store.setOpen(false, details);
    });
  });
  return React.useMemo(
    () => (enabled ? { onPointerEnter, onPointerLeave } : undefined),
    [enabled, onPointerEnter, onPointerLeave],
  );
}
