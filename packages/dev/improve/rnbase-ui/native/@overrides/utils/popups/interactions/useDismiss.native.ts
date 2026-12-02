"use client";

import * as React from "react";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { isScopedNativeHardwareKey } from "../../../internals/NativeHardwareKeyScope.native";
import { isNativeEventPrevented } from "../../../internals/nativeEventPrevented.native";
import { REASONS } from "../../../internals/reasons";
import {
  dismissNativeBack,
  dismissNativeEscape,
  NativeOverlayContext,
  registerNativeOverlay,
  requestNativeDismiss,
} from "../portal/NativeOverlayLayer.native";
import type { ElementProps, PopupInteractionStore } from "../types";
import type { UseDismissProps } from "./useDismiss.ts";

export type { UseDismissProps } from "./useDismiss.ts";

type NativeDismissProps = UseDismissProps & {
  backdropOnly?: boolean | undefined;
};

export function useDismiss(
  store: PopupInteractionStore,
  props: NativeDismissProps = {},
): ElementProps {
  const {
    enabled = true,
    escapeKey = true,
    outsidePress = true,
    referencePress,
    bubbles,
    backdropOnly,
  } = props;
  const open = store.useState("open");
  const { store: parent } = React.useContext(NativeOverlayContext);

  const escape = useStableCallback((event?: KeyboardEvent) => {
    if (!escapeKey) {
      return true;
    }
    const details = requestNativeDismiss(store, REASONS.escapeKey, event);
    const bubble = typeof bubbles === "boolean" ? bubbles : bubbles?.escapeKey;
    return details.isCanceled || (!details.isPropagationAllowed && !bubble);
  });
  const outside = useStableCallback((event: MouseEvent | TouchEvent, backdrop: boolean) => {
    if (outsidePress === false || (backdropOnly && !backdrop)) {
      return;
    }
    if (typeof outsidePress !== "function" || outsidePress(event)) {
      requestNativeDismiss(store, REASONS.outsidePress, event);
    }
  });

  React.useLayoutEffect(() => {
    if (enabled && open) {
      return registerNativeOverlay({ store, parent, escape, outside });
    }
    return undefined;
  }, [enabled, escape, open, outside, parent, store]);

  const onKeyDown = useStableCallback((event: React.KeyboardEvent) => {
    if (
      (event.key ?? event.nativeEvent.key) === "Escape" &&
      !isNativeEventPrevented(event) &&
      !(event.altKey || event.ctrlKey || event.shiftKey || event.metaKey) &&
      !(
        event.nativeEvent.altKey ||
        event.nativeEvent.ctrlKey ||
        event.nativeEvent.shiftKey ||
        event.nativeEvent.metaKey
      )
    ) {
      const handled = isScopedNativeHardwareKey(event.nativeEvent)
        ? dismissNativeEscape(store, event.nativeEvent)
        : dismissNativeBack(event.nativeEvent);
      if (handled) {
        event.stopPropagation();
      }
    }
  });
  const onClick = useStableCallback((event: React.MouseEvent) => {
    if (store.select("open") && referencePress?.() && !isNativeEventPrevented(event)) {
      requestNativeDismiss(store, REASONS.triggerPress, event.nativeEvent);
    }
  });
  return React.useMemo(() => {
    if (!enabled) {
      return {};
    }
    const reference = { onClick, onKeyDown };
    return { reference, trigger: reference, floating: { onKeyDown } };
  }, [enabled, onClick, onKeyDown]);
}
