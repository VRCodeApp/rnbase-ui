"use client";

import * as React from "react";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { createChangeEventDetails } from "../../../internals/createBaseUIEventDetails";
import {
  getMaxListIndex,
  getMinListIndex,
  getNextListIndex,
} from "../../../internals/composite/listIndex";
import { isNativeEventPrevented } from "../../../internals/nativeEventPrevented.native";
import { focusNativeHardwareMenuTarget } from "../../../internals/NativeHardwareKeyScope.native";
import { REASONS } from "../../../internals/reasons";
import { stopEvent } from "../event";
import type { ElementProps, PopupInteractionStore } from "../types";
import { nativePopupItemMetadata } from "./nativePopupItemMetadata.native";
import {
  isCrossOrientationCloseKey,
  isCrossOrientationOpenKey,
  isMainOrientationKey,
  isMainOrientationToEndKey,
  type UseListNavigationProps,
} from "./useListNavigation.ts";

export {
  isCrossOrientationCloseKey,
  isCrossOrientationOpenKey,
  isMainOrientationKey,
  isMainOrientationToEndKey,
};
export type { UseListNavigationProps };

export function useListNavigation(
  store: PopupInteractionStore,
  {
    listRef,
    activeIndex,
    onNavigate,
    enabled = true,
    selectedIndex = null,
    allowEscape = false,
    loopFocus = false,
    nested = false,
    rtl = false,
    virtual = false,
    focusItemOnOpen = "auto",
    focusItemOnHover = true,
    openOnArrowKeyDown = true,
    disabledIndices,
    orientation = "vertical",
    triggerOrientation = orientation,
    parentOrientation,
    id,
    resetOnPointerLeave = true,
    nestedReturnFocusRef,
    grid,
    closeOnTab = false,
    nativeInitialItem,
    navigateUnmounted = false,
  }: UseListNavigationProps & {
    nativeInitialItem?:
      | {
          initial: boolean;
          subscribe: (listener: () => void) => () => void;
        }
      | undefined;
    navigateUnmounted?: boolean | undefined;
  },
): ElementProps {
  const open = store.useState("open");
  const positioner = store.useState("positionerElement");
  const lastOpenKey = React.useRef<React.KeyboardEvent | null>(null);
  const initialized = React.useRef(false);
  // An external window has valid logical indexes whose views have not mounted yet.
  const navigableDisabledIndices = navigateUnmounted
    ? Object.assign(
        (index: number) =>
          typeof disabledIndices === "function"
            ? disabledIndices(index)
            : (disabledIndices?.includes(index) ?? false),
        { includeUnmounted: true },
      )
    : disabledIndices;
  const hasNavigableIndex = (index: number) =>
    index >= 0 &&
    index < listRef.current.length &&
    (navigateUnmounted || Boolean(listRef.current[index]));

  React.useLayoutEffect(() => {
    store.context.orientation = orientation;
  }, [orientation, store]);

  const navigate = useStableCallback((index: number | null, event?: React.SyntheticEvent) => {
    onNavigate?.(index === -1 ? null : index, event);
  });
  const initialize = useStableCallback(() => {
    if (initialized.current || !store.select("open")) {
      return;
    }
    const event = lastOpenKey.current;
    const eventType = store.context.openEvent?.type;
    const keyboard = event != null || eventType === "keydown" || eventType === "keyup";
    const hasItems = navigateUnmounted
      ? listRef.current.length > 0
      : listRef.current.some((item) => item && item.isConnected !== false);
    if (!hasItems) {
      return;
    }
    initialized.current = true;
    lastOpenKey.current = null;
    if (activeIndex != null || focusItemOnOpen === false) {
      return;
    }
    if (selectedIndex != null) {
      navigate(selectedIndex, event ?? undefined);
    } else if (keyboard || focusItemOnOpen === true || nativeInitialItem?.initial) {
      const key = event?.key ?? event?.nativeEvent.key ?? "";
      const fromEnd = !nested && !isMainOrientationToEndKey(key, triggerOrientation, rtl);
      const excluded =
        nativeInitialItem || navigateUnmounted ? navigableDisabledIndices : undefined;
      const index = fromEnd
        ? getMaxListIndex(listRef, excluded)
        : getMinListIndex(listRef, excluded);
      if (hasNavigableIndex(index)) {
        navigate(index, event ?? undefined);
      }
    }
  });
  React.useLayoutEffect(() => {
    if (!enabled) {
      return undefined;
    }
    if (!open) {
      if (initialized.current || activeIndex != null) {
        initialized.current = false;
        lastOpenKey.current = null;
        navigate(null);
      }
      return undefined;
    }
    // A hosted menu may mount its rows after the positioner and the next frame.
    const unsubscribe = nativeInitialItem?.subscribe(initialize);
    // Other lists batch registration within the content commit.
    initialize();
    const frame = requestAnimationFrame(initialize);
    return () => {
      unsubscribe?.();
      cancelAnimationFrame(frame);
    };
  }, [activeIndex, enabled, initialize, nativeInitialItem, navigate, open, positioner]);

  React.useLayoutEffect(() => {
    if (enabled && open && !virtual && activeIndex != null) {
      listRef.current[activeIndex]?.focus?.();
    }
  }, [activeIndex, enabled, listRef, open, virtual]);

  const getParentOrientation = () =>
    parentOrientation ??
    store.select("popupTree")?.getNode(store.select("popupParentNodeId"))?.context?.rootStore
      .context.orientation ??
    "vertical";

  const onListKeyDown = useStableCallback((event: React.KeyboardEvent) => {
    if (!store.select("open") || isNativeEventPrevented(event)) {
      return;
    }
    const native = event.nativeEvent;
    if (
      event.altKey ||
      native.altKey ||
      event.ctrlKey ||
      native.ctrlKey ||
      event.metaKey ||
      native.metaKey ||
      event.isComposing ||
      native.isComposing
    ) {
      return;
    }
    const key = event.key ?? native.key;
    if (!virtual && key === "Tab" && (closeOnTab || event.shiftKey || native.shiftKey)) {
      stopEvent(event);
      store.setOpen(false, createChangeEventDetails(REASONS.focusOut, native));
      return;
    }
    if (nested && isCrossOrientationCloseKey(key, orientation, rtl, grid != null)) {
      if (!isMainOrientationKey(key, getParentOrientation())) {
        stopEvent(event);
      }
      const details = createChangeEventDetails(REASONS.listNavigation, native);
      store.setOpen(false, details);
      if (!details.isCanceled) {
        const target =
          nestedReturnFocusRef?.current ?? (store.select("anchorElement") as HTMLElement | null);
        if (!focusNativeHardwareMenuTarget(target)) {
          target?.focus?.();
        }
      }
      return;
    }
    if (key !== "Home" && key !== "End" && !isMainOrientationKey(key, orientation)) {
      return;
    }
    const items = listRef.current;
    const minIndex = getMinListIndex(listRef, navigableDisabledIndices);
    const maxIndex = getMaxListIndex(listRef, navigableDisabledIndices);
    const decrement = !isMainOrientationToEndKey(key, orientation, rtl);
    const from = activeIndex ?? (decrement ? items.length : -1);
    const next =
      key === "Home"
        ? minIndex
        : key === "End"
          ? maxIndex
          : (grid?.(
              event,
              from,
              listRef,
              orientation,
              loopFocus,
              rtl,
              navigableDisabledIndices,
              minIndex,
              maxIndex,
            ) ??
            getNextListIndex(items, from, {
              decrement,
              loopFocus,
              allowEscape,
              disabledIndices: navigableDisabledIndices,
              minIndex,
              maxIndex,
            }).index);
    stopEvent(event);
    navigate(hasNavigableIndex(next) ? next : null, event);
  });

  const onTriggerKeyDown = useStableCallback((event: React.KeyboardEvent) => {
    if (isNativeEventPrevented(event)) {
      return;
    }
    const native = event.nativeEvent;
    const key = event.key ?? native.key;
    if (store.select("open")) {
      onListKeyDown(event);
      return;
    }
    const openingKey = nested
      ? isCrossOrientationOpenKey(key, getParentOrientation(), rtl)
      : isMainOrientationKey(key, triggerOrientation);
    if (!openOnArrowKeyDown || !openingKey || event.shiftKey || native.shiftKey) {
      return;
    }
    stopEvent(event);
    event.persist?.();
    lastOpenKey.current = event;
    const details = createChangeEventDetails(REASONS.listNavigation, native, event.currentTarget);
    store.setOpen(true, details);
    if (details.isCanceled) {
      lastOpenKey.current = null;
    }
  });

  const onItemFocus = useStableCallback((event: React.FocusEvent) => {
    const index = listRef.current.indexOf(event.currentTarget);
    if (store.select("open") && !virtual && index >= 0 && index !== activeIndex) {
      navigate(index, event);
    }
  });
  const onPointerMove = useStableCallback((event: React.PointerEvent) => {
    const index = listRef.current.indexOf(event.currentTarget);
    if (event.nativeEvent?.pointerType !== "touch" && index >= 0 && index !== activeIndex) {
      navigate(index, event);
    }
  });
  const onPointerLeave = useStableCallback((event: React.PointerEvent) => {
    if (event.nativeEvent?.pointerType !== "touch" && virtual) {
      navigate(null, event);
    }
  });

  return React.useMemo(() => {
    if (!enabled) {
      return {};
    }
    const activeItem = activeIndex == null ? null : listRef.current[activeIndex];
    const ariaActiveDescendant =
      virtual && open && activeItem
        ? (nativePopupItemMetadata.get(activeItem)?.id ?? activeItem.id ?? id)
        : undefined;
    const trigger = { onKeyDown: onTriggerKeyDown };
    const reference = { ...trigger, "aria-activedescendant": ariaActiveDescendant };
    const floating = { onKeyDown: onListKeyDown };
    const item = {
      onFocus: onItemFocus,
      onPointerMove: focusItemOnHover ? onPointerMove : undefined,
      onPointerLeave: resetOnPointerLeave ? onPointerLeave : undefined,
    };
    return { reference, trigger, floating, item };
  }, [
    activeIndex,
    enabled,
    focusItemOnHover,
    id,
    listRef,
    onItemFocus,
    onListKeyDown,
    onPointerLeave,
    onPointerMove,
    onTriggerKeyDown,
    open,
    resetOnPointerLeave,
    virtual,
  ]);
}
