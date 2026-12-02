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

const outsidePressDelay = 500;
const outsidePressDeadlines = new WeakMap<ContextMenuRootContext["actionsRef"], number>();

export function allowsNativeContextMenuOutsidePress(context: ContextMenuRootContext | undefined) {
  return !context || Date.now() >= (outsidePressDeadlines.get(context.actionsRef) ?? 0);
}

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
    (event: React.SyntheticEvent, x: number, y: number, longPress = false) => {
      if (disabled || isNativeEventPrevented(event)) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (longPress) {
        outsidePressDeadlines.set(context.actionsRef, Date.now() + outsidePressDelay);
      } else {
        outsidePressDeadlines.delete(context.actionsRef);
      }
      context.allowMouseUpTriggerRef.current = false;
      context.initialCursorPointRef.current = { x, y };
      context.setAnchor(nativeMenuAnchor(x, y, longPress ? 10 : 0));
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
        activate(event, pageX, pageY, true);
      },
      onPointerDown(event: PointerEvent) {
        if (event.nativeEvent.button === 2) {
          activate(event, event.nativeEvent.clientX, event.nativeEvent.clientY);
        }
      },
      onContextMenu(event: React.MouseEvent) {
        activate(
          event,
          event.clientX ?? event.nativeEvent.clientX ?? 0,
          event.clientY ?? event.nativeEvent.clientY ?? 0,
        );
      },
      onKeyDown(event: React.KeyboardEvent) {
        const key = event.key ?? event.nativeEvent.key;
        if (
          key === "ContextMenu" ||
          (key === "F10" && (event.shiftKey ?? event.nativeEvent.shiftKey))
        ) {
          activate(event, 0, 0);
        }
      },
      focusable: !disabled,
    },
  };
}
`,
);
