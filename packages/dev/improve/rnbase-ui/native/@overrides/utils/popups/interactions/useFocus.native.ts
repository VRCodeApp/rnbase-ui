"use client";

import * as React from "react";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { useTimeout } from "@base-ui/utils/useTimeout";
import { createChangeEventDetails } from "../../../internals/createBaseUIEventDetails";
import { isNativeEventPrevented } from "../../../internals/nativeEventPrevented.native";
import { REASONS } from "../../../internals/reasons";
import type { ElementProps, PopupInteractionStore } from "../types";
import type { UseFocusProps } from "./useFocus.ts";

export type { UseFocusProps } from "./useFocus.ts";

export function useFocus(
  store: PopupInteractionStore,
  props: UseFocusProps & { triggerElementRef?: React.RefObject<Element | null> } = {},
): ElementProps {
  const { enabled = true, delay, triggerElementRef } = props;
  const timeout = useTimeout();
  const onFocus = useStableCallback((event: React.FocusEvent) => {
    if (isNativeEventPrevented(event)) {
      return;
    }
    const trigger = triggerElementRef?.current ?? event.currentTarget;
    const details = createChangeEventDetails(REASONS.triggerFocus, event.nativeEvent, trigger);
    if (store.select("open") || !delay) {
      store.setOpen(true, details);
    } else {
      timeout.start(delay, () => store.setOpen(true, details));
    }
  });
  const onBlur = useStableCallback((event: React.FocusEvent) => {
    timeout.clear();
    const target = event.relatedTarget as HTMLElement | null;
    const positioner = store.select("positionerElement");
    if (
      target &&
      (positioner?.contains?.(target) || store.context.triggerElements.hasElement(target))
    ) {
      return;
    }
    if (store.select("open")) {
      store.setOpen(false, createChangeEventDetails(REASONS.triggerFocus, event.nativeEvent));
    }
  });
  return React.useMemo(() => {
    const reference = { onFocus, onBlur };
    return enabled ? { reference, trigger: reference } : {};
  }, [enabled, onBlur, onFocus]);
}
