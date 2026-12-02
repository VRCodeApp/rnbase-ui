"use client";

import * as React from "react";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { useTimeout } from "@base-ui/utils/useTimeout";
import { createChangeEventDetails } from "../../../internals/createBaseUIEventDetails";
import { isNativeEventPrevented } from "../../../internals/nativeEventPrevented.native";
import { REASONS } from "../../../internals/reasons";
import type { ElementProps, PopupInteractionStore } from "../types";
import type { UseClickProps } from "./useClick.ts";

export type { UseClickProps } from "./useClick.ts";

export function useClick(
  store: PopupInteractionStore,
  props: UseClickProps & {
    triggerElementRef?: React.RefObject<Element | null>;
    singleAnchor?: boolean;
  } = {},
): ElementProps {
  const {
    enabled = true,
    toggle = true,
    stickIfOpen = true,
    touchOpenDelay = 0,
    reason = REASONS.triggerPress,
    triggerElementRef,
    singleAnchor = false,
  } = props;
  const timeout = useTimeout();
  const onClick = useStableCallback((event: React.MouseEvent) => {
    if (isNativeEventPrevented(event)) {
      return;
    }
    const trigger = triggerElementRef?.current ?? event.currentTarget;
    const open = store.select("open");
    const preserve = typeof stickIfOpen === "function" ? stickIfOpen() : stickIfOpen;
    // Single-anchor comboboxes can be positioned on the input even when a trigger is pressed.
    const inactiveTrigger =
      !singleAnchor && trigger != null && store.select("anchorElement") !== trigger;
    const nextOpen =
      !open ||
      !toggle ||
      inactiveTrigger ||
      (preserve && store.context.openEvent?.type === "pointerenter");
    const details = createChangeEventDetails(reason, event.nativeEvent, trigger ?? undefined);
    timeout.clear();
    if (nextOpen && touchOpenDelay > 0) {
      timeout.start(touchOpenDelay, () => store.setOpen(true, details));
    } else {
      store.setOpen(nextOpen, details);
    }
  });

  return React.useMemo(() => (enabled ? { reference: { onClick } } : {}), [enabled, onClick]);
}
