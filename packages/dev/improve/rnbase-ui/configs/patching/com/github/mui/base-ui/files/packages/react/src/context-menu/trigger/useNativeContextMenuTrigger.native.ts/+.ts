import { createModule } from "#patch";

export default createModule(
  "Route native long presses into the context menu.",
  `"use client";

import * as React from "react";
import type { GestureResponderEvent, PointerEvent } from "react-native";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { REASONS } from "../../internals/reasons";
import type { MenuStore } from "../../menu/store/MenuStore";
import { nativeMenuAnchor } from "../../menu/utils/nativeMenuAnchor.native";
import type { ContextMenuRootContext } from "../root/ContextMenuRootContext";

export function useNativeContextMenuTrigger(
  store: MenuStore<unknown>,
  context: ContextMenuRootContext,
  disabled: boolean,
) {
  const triggerRef = React.useRef<HTMLDivElement>(null);
  const canceledTouch = React.useRef(false);
  const open = store.useState("open");
  const popupId = store.useState("popupId");
  const activate = useStableCallback(
    (event: React.SyntheticEvent, x: number, y: number, size: number) => {
      if (disabled || isNativeEventPrevented(event)) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      context.allowMouseUpTriggerRef.current = false;
      context.initialCursorPointRef.current = { x, y };
      context.setAnchor(nativeMenuAnchor(x, y, size));
      context.actionsRef.current?.setOpen(
        true,
        createChangeEventDetails(
          REASONS.triggerPress,
          event.nativeEvent as MouseEvent,
          triggerRef.current ?? undefined,
        ),
      );
    },
  );

  return {
    triggerRef,
    triggerProps: {
      "aria-haspopup": "menu",
      "aria-expanded": open,
      "aria-controls": open ? popupId : undefined,
      "aria-disabled": disabled || undefined,
      delayLongPress: 500,
      onTouchStart(event: GestureResponderEvent) {
        canceledTouch.current = event.nativeEvent.touches.length > 1;
      },
      onTouchMove(event: GestureResponderEvent) {
        if (event.nativeEvent.touches.length > 1) canceledTouch.current = true;
      },
      onLongPress(event: GestureResponderEvent) {
        if (canceledTouch.current || (event.nativeEvent.touches?.length ?? 0) > 1) return;
        const { pageX = 0, pageY = 0 } = event.nativeEvent;
        activate(event, pageX, pageY, 10);
      },
      onPointerDown(event: PointerEvent) {
        if (event.nativeEvent.button === 2) {
          activate(event, event.nativeEvent.clientX, event.nativeEvent.clientY, 0);
        }
      },
      onContextMenu(event: React.MouseEvent) {
        activate(
          event,
          event.clientX ?? event.nativeEvent.clientX ?? 0,
          event.clientY ?? event.nativeEvent.clientY ?? 0,
          0,
        );
      },
      onKeyDown(event: React.KeyboardEvent) {
        const key = event.key ?? event.nativeEvent.key;
        if (
          key === "ContextMenu" ||
          (key === "F10" && (event.shiftKey ?? event.nativeEvent.shiftKey))
        ) {
          activate(event, 0, 0, 0);
        }
      },
      focusable: !disabled,
    },
  };
}
`,
);
