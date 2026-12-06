import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove(
        "import from @base-ui/utils/useIsoLayoutEffect",
        "import from @base-ui/utils/owner",
      );
      module.remove(
        "import from @base-ui/utils/useValueAsRef",
        "import from @base-ui/utils/platform",
        "import from @base-ui/utils/shadowDom",
        "import from @floating-ui/utils/dom",
      );
      module.before(
        "import from ../../../internals/reasons",
        `import {
  getMaxListIndex,
  getMinListIndex,
  getNextListIndex,
  isElementVisible,
} from "../../../internals/composite/listIndex";

import { isNativeEventPrevented } from "../../../internals/nativeEventPrevented.native";
import { getNativeFocusTarget } from "../focus/NativeOverlayFocusContext.native";
import { nativePortalContains } from "../portal/NativePortalHost.native";
import { isNativeKeyboardActivation, nativeKeyboardEvent } from "../../../internals/nativeKeyboardEvent.native";
import { Platform } from "react-native";

import { focusNativeHardwareMenuTarget } from "../../../internals/NativeHardwareKeyScope.native";`,
      );
      module.before("import from ../types", 'import { stopEvent } from "../event";');
      module.replace(
        "import from ../../../internals/composite/listIndex",
        `import { nativePopupItemMetadata } from "./nativePopupItemMetadata.native";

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

export type { UseListNavigationProps };`,
      );
      module.remove(
        "import from ./gridNavigation",
        "import from ../constants",
        "import from ../element",
        "import from ../focus/enqueueFocus",
        "import from ../event",
        "function isStationaryWebKitPointer",
        "function doSwitch",
        "export function isMainOrientationKey",
        "export function isMainOrientationToEndKey",
        "export function isCrossOrientationOpenKey",
        "export function isCrossOrientationCloseKey",
        "export interface UseListNavigationProps",
      );
      module.signature(
        "export function useListNavigation",
        `export function useListNavigation(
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
    focusItemFallback,
    focusOnPointerLeave,
    onItemPointerLeave,
    nativeInitialItem,
    deferInitialNavigation = false,
    navigateUnmounted = false,
  }: Omit<UseListNavigationProps, "focusItemOnOpen"> & {
    focusItemOnOpen?: UseListNavigationProps["focusItemOnOpen"] | (() => boolean);
    focusItemFallback?: ((item: HTMLElement) => boolean) | undefined;
    focusOnPointerLeave?: (() => void) | undefined;
    onItemPointerLeave?: ((item: HTMLElement, event: React.PointerEvent) => void) | undefined;
    deferInitialNavigation?: boolean | undefined;
    nativeInitialItem?:
      | {
          initial: boolean;
          subscribe: (listener: () => void) => () => void;
        }
      | undefined;
    navigateUnmounted?: boolean | undefined;
  },
): ElementProps `,
      );
      {
        const body = module.body("export function useListNavigation");
        body.remove("const { listRef", "const isGrid", "if ( process .");
        body.replace(
          "const positionerElement",
          `const positioner = store.useState("positionerElement");

const lastOpenKey = React.useRef<React.KeyboardEvent | null>(null);

const initialized = React.useRef(false);

const pointerModality = React.useRef(false);
const hoveredMenuItem = React.useRef<HTMLElement | null>(null);
const lastMousePosition = React.useRef<{ id: number; x: number; y: number } | null>(null);
const mouseLeaveFrame = useAnimationFrame();
const pendingMouseLeave = React.useRef<number | null>(null);

const cancelMouseLeave = useStableCallback(() => {
    pendingMouseLeave.current = null;
    mouseLeaveFrame.cancel();
  });

const onPointerEnter = useStableCallback((event: React.PointerEvent) => {
    const native = event.nativeEvent;
    if (native?.pointerType === "mouse" && native.pointerId === pendingMouseLeave.current) {
      cancelMouseLeave();
    }
  });

// Fabric reports window coordinates on both platforms. A keyboard scroll can
// put another item under a mouse that has stayed at the same window position.
const recordMousePosition = useStableCallback((event: React.PointerEvent) => {
    const native = event.nativeEvent;
    if (native?.pointerType !== "mouse") return;
    const { pointerId, clientX, clientY } = native;
    if (!Number.isFinite(pointerId) || !Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
    const previous = lastMousePosition.current;
    if (previous && previous.id === pointerId && previous.x === clientX && previous.y === clientY) {
      return false;
    }
    lastMousePosition.current = { id: pointerId, x: clientX, y: clientY };
    if (previous && previous.id === pointerId) return true;
  });

const onFloatingPointerMove = useStableCallback((event: React.PointerEvent) => {
    if (recordMousePosition(event) === true) pointerModality.current = true;
  });

const pendingInitialFocus = React.useRef<{ index: number; frame?: number } | null>(null);

const cancelInitialFocus = useStableCallback(() => {
    const pending = pendingInitialFocus.current;
    pendingInitialFocus.current = null;
    if (pending?.frame != null) cancelAnimationFrame(pending.frame);
  });

const focusListItem = useStableCallback((item: HTMLElement | null | undefined) => {
    const hovered = hoveredMenuItem.current;
    hoveredMenuItem.current = null;
    if (!item) return;
    // A pointer highlight can commit after Android put focus on the popup during opening.
    if (item === hovered && !Object.hasOwn(item, "focus") && focusNativeHardwareMenuTarget(item)) return;
    // Preserve the menu scheduler and host-specific focus methods, including
    // the disabled-focus registration. Stock Android View.focus() is optional.
    if (nativeInitialItem || Object.hasOwn(item, "focus") ||
        (!focusNativeHardwareMenuTarget(item) && !focusItemFallback?.(item))) {
      item.focus?.();
    }
  });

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

const navigate = useStableCallback((index: number | null, event?: React.SyntheticEvent, hoveredItem?: HTMLElement | null) => {
    hoveredMenuItem.current = hoveredItem ?? null;
    onNavigate?.(index === -1 ? null : index, event);
  });

const initialize = useStableCallback(() => {
    if (initialized.current || !store.select("open")) {
      return;
    }
    const event = lastOpenKey.current;
    const openEvent = store.context.openEvent;
    const eventType = openEvent?.type;
    const openPointer = openEvent as Partial<PointerEvent> | undefined;
    // Fabric's stock mouse click has pointer fields on nativeEvent without a DOM event type.
    const mouseRelease = openPointer?.pointerType === "mouse" &&
      openPointer.button === 0 && openPointer.buttons === 0;
    const keyboard = event != null || eventType === "keydown" || eventType === "keyup";
    const hasItems = navigateUnmounted
      ? listRef.current.length > 0
      : listRef.current.some((item) => isElementVisible(item));
    if (!hasItems) {
      return;
    }
    initialized.current = true;
    lastOpenKey.current = null;
    const focusOnOpen = typeof focusItemOnOpen === "function" ? focusItemOnOpen() : focusItemOnOpen;
    if (activeIndex != null || focusOnOpen === false) {
      return;
    }
    if (selectedIndex != null) {
      navigate(selectedIndex, event ?? undefined);
    } else if (keyboard || focusOnOpen === true || nativeInitialItem?.initial) {
      const key = event?.key ?? event?.nativeEvent.key ?? "";
      const fromEnd = !nested && isMainOrientationKey(key, triggerOrientation) &&
        !isMainOrientationToEndKey(key, triggerOrientation, rtl);
      const excluded =
        nativeInitialItem || navigateUnmounted ? navigableDisabledIndices : undefined;
      const index = fromEnd
        ? getMaxListIndex(listRef, excluded)
        : getMinListIndex(listRef, excluded);
      if (hasNavigableIndex(index)) {
        // Allow a pointer to leave the initial item before issuing its focus command.
        // Keyboard navigation and a menu's native focus scheduler have their own timing.
        if (focusOnOpen === true && !virtual && !nativeInitialItem && !keyboard &&
            openEvent && !isNativeKeyboardActivation(openEvent) &&
            (eventType === "click" || mouseRelease || "changedTouches" in openEvent)) {
          pendingInitialFocus.current = { index };
        }
        navigate(index, event ?? undefined);
      }
    }
  });

React.useLayoutEffect(() => {
    if (!enabled) {
      return undefined;
    }
    if (!open) {
      cancelMouseLeave();
      cancelInitialFocus();
      lastMousePosition.current = null;
      hoveredMenuItem.current = null;
      pointerModality.current = false;
      if (initialized.current || activeIndex != null) {
        initialized.current = false;
        lastOpenKey.current = null;
        navigate(null);
      }
      return undefined;
    }
    // A hosted menu may mount its rows after the positioner and the next frame.
    const unsubscribe = nativeInitialItem?.subscribe(initialize);
    // A Select opening with a query replaces its closed typeahead rows with the filtered rows.
    if (!deferInitialNavigation) initialize();
    const frame = requestAnimationFrame(initialize);
    return () => {
      unsubscribe?.();
      cancelAnimationFrame(frame);
    };
  }, [activeIndex, cancelInitialFocus, cancelMouseLeave, deferInitialNavigation, enabled, initialize, nativeInitialItem, navigate, open, positioner]);

React.useLayoutEffect(() => {
    if (!enabled || !open || virtual || activeIndex == null) {
      return undefined;
    }
    const item = listRef.current[activeIndex];
    const pending = pendingInitialFocus.current;
    if (pending?.index !== activeIndex) {
      cancelInitialFocus();
      focusListItem(item);
      return undefined;
    }
    function focusPendingItem() {
      if (pendingInitialFocus.current !== pending) return;
      if (focusItemOnHover && pendingMouseLeave.current != null) {
        // The same frame may still determine whether Android left the list or entered another row.
        pending.frame = requestAnimationFrame(focusPendingItem);
        return;
      }
      pendingInitialFocus.current = null;
      if (store.select("open") && item && item.isConnected !== false &&
          listRef.current[activeIndex] === item) {
        focusListItem(item);
      }
    }
    pending.frame = requestAnimationFrame(focusPendingItem);
    return cancelInitialFocus;
  }, [activeIndex, cancelInitialFocus, enabled, focusItemOnHover, focusListItem, listRef, open, store, virtual]);`,
        );
        body.remove(
          "const anchorElement",
          "const storeContext",
          "const floatingFocusElement",
          "const typeableComboboxReference",
          "const floatingFocusElementRef",
          "const tree",
          "const focusItemOnOpenRef",
          "const indexRef",
          "const keyRef",
          "const isPointerModalityRef",
          "const onNavigate",
          "const previousMountedRef",
          "const previousOpenRef",
          "const forceSyncFocusRef",
          "const forceScrollIntoViewRef",
          "const cancelQueuedFocusRef",
          "const disabledIndicesRef",
          "const latestOpenRef",
          "const selectedIndexRef",
          "const resetOnPointerLeaveRef",
          "const focusFrame",
          "const waitForListPopulatedFrame",
          "const focusItem",
          "useIsoLayoutEffect ( ( ) => { storeContext",
          "useIsoLayoutEffect ( ( ) => { if ( ! open )",
          "useIsoLayoutEffect ( ( ) => { if ( ! open ||",
          "useIsoLayoutEffect ( ( ) => { if ( ! enabled ) { return ; } if ( open",
          "useIsoLayoutEffect ( ( ) => { if ( ! enabled ) { return ; } if ( !",
          "useIsoLayoutEffect ( ( ) => { if ( ! enabled ||",
          "useIsoLayoutEffect ( ( ) => { previousOpenRef",
          "const hasActiveIndex",
          "const syncCurrentTarget",
        );
        body.replace(
          "const getParentOrientation",
          `const getParentOrientation = () =>
    parentOrientation ??
    store.select("popupTree")?.getNode(store.select("popupParentNodeId"))?.context?.rootStore
      .context.orientation ??
    "vertical";`,
        );
        body.replace(
          "const getMinEnabledIndex",
          `const onListKeyDown = useStableCallback((event: React.KeyboardEvent) => {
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
    const gridMove = grid != null && isMainOrientationKey(
      key,
      orientation === "both" ? "both" : "vertical",
    );
    if (key !== "Home" && key !== "End" && !gridMove && !isMainOrientationKey(key, orientation)) {
      return;
    }
    const pendingIndex = pendingInitialFocus.current?.index;
    cancelInitialFocus();
    cancelMouseLeave();
    pointerModality.current = false;
    const items = listRef.current;
    const minIndex = getMinListIndex(listRef, navigableDisabledIndices);
    const maxIndex = getMaxListIndex(listRef, navigableDisabledIndices);
    if (gridMove) {
      const from = activeIndex ?? -1;
      const next = grid(
        nativeKeyboardEvent(event, key),
        from,
        listRef,
        orientation,
        loopFocus,
        rtl,
        navigableDisabledIndices,
        minIndex,
        maxIndex,
      );
      if (next != null && next !== from && hasNavigableIndex(next)) navigate(next, event);
      return;
    }
    const decrement = !isMainOrientationToEndKey(key, orientation, rtl);
    const from = activeIndex ?? (decrement ? items.length : -1);
    const next =
      key === "Home"
        ? minIndex
        : key === "End"
          ? maxIndex
          : getNextListIndex(items, from, {
              decrement,
              loopFocus,
              allowEscape,
              disabledIndices: navigableDisabledIndices,
              minIndex,
              maxIndex,
            }).index;
    stopEvent(event);
    if (pendingIndex === next && activeIndex === next) {
      focusListItem(items[next]);
    }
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

const onReferenceFocus = useStableCallback((event: React.FocusEvent) => {
    if (event.target === event.currentTarget && store.select("open") && activeIndex != null) {
      navigate(null, event);
    }
  });

const onItemFocus = useStableCallback((event: React.FocusEvent) => {
    const index = listRef.current.indexOf(event.currentTarget);
    if (store.select("open") && !virtual && index >= 0) {
      cancelInitialFocus();
      if (index !== activeIndex) navigate(index, event);
    }
  });

const onPointerMove = useStableCallback((event: React.PointerEvent) => {
    if (event.nativeEvent?.pointerType === "touch" || recordMousePosition(event) === false) return;
    onPointerEnter(event);
    pointerModality.current = true;
    const index = listRef.current.indexOf(event.currentTarget);
    if (index >= 0 && index !== activeIndex) {
      const native = event.nativeEvent;
      const hover = nativeInitialItem && !virtual && native.pointerType === "mouse" && native.buttons === 0;
      navigate(index, event, hover ? listRef.current[index] : null);
    }
  });

const settlePointerLeave = useStableCallback((item: HTMLElement, event: React.PointerEvent, deferred = false) => {
    if (!enabled || !resetOnPointerLeave || !store.select("open")) return;
    if (deferred && listRef.current[activeIndex ?? -1] !== item) return;
    if (onItemPointerLeave) {
      onItemPointerLeave(item, event);
      return;
    }
    if (virtual) {
      if (pointerModality.current) navigate(null, event);
    } else if (focusItemOnHover) {
      const pending = pendingInitialFocus.current?.index === activeIndex;
      if (!pending && (!focusOnPointerLeave || !pointerModality.current)) return;
      const activeItem = listRef.current[activeIndex ?? -1];
      if (activeItem !== item) return;
      cancelInitialFocus();
      navigate(null, event);
      // No focus had landed inside the list when this request was cancelled.
      if (!pending) focusOnPointerLeave?.();
    }
  });

const onPointerLeave = useStableCallback((event: React.PointerEvent) => {
    const native = event.nativeEvent;
    if (native?.pointerType === "touch") return;
    const related = getNativeFocusTarget(event.relatedTarget ?? native?.relatedTarget);
    if (related && listRef.current.some((item) => nativePortalContains(item, related))) return;

    const item = event.currentTarget;
    if (Platform.OS === "android" && native?.pointerType === "mouse" &&
        native.button === -1 && native.buttons === 0 &&
        event.relatedTarget === undefined && native.relatedTarget === undefined &&
        Number.isFinite(native.pointerId)) {
      // Android sends separate leave and enter events for one hit-path change, with no
      // related target. Give another item a chance to receive the same mouse before clearing.
      event.persist?.();
      pendingMouseLeave.current = native.pointerId;
      mouseLeaveFrame.request(() => {
        pendingMouseLeave.current = null;
        settlePointerLeave(item, event, true);
      });
      return;
    }
    settlePointerLeave(item, event);
  });`,
        );
        body.remove(
          "const commonOnKeyDown",
          "const item",
          "const ariaActiveDescendantProp",
          "const floating",
          "const trigger",
          "const reference",
        );
        body.replace(
          "return",
          `const item = React.useMemo(() => ({
    onFocus: onItemFocus,
    onPointerEnter: resetOnPointerLeave ? onPointerEnter : undefined,
    onPointerMove: focusItemOnHover ? onPointerMove : undefined,
    onPointerLeave: resetOnPointerLeave ? onPointerLeave : undefined,
  }), [focusItemOnHover, onItemFocus, onPointerEnter, onPointerLeave, onPointerMove, resetOnPointerLeave]);
  return React.useMemo(() => {
    if (!enabled) {
      return {};
    }
    const activeItem = activeIndex == null ? null : listRef.current[activeIndex];
    const ariaActiveDescendant =
      virtual && open && activeItem
        ? (nativePopupItemMetadata.get(activeItem)?.id ?? activeItem.id ?? id)
        : undefined;
    const trigger = { onKeyDown: onTriggerKeyDown, onPointerMove: recordMousePosition };
    const reference = {
      ...trigger,
      onFocus: virtual ? undefined : onReferenceFocus,
      // Filtering can move a row away from a stationary mouse while the editor holds focus.
      onChange: virtual ? () => { pointerModality.current = false; } : undefined,
      "aria-activedescendant": ariaActiveDescendant,
    };
    const floating = { onKeyDown: onListKeyDown, onPointerMove: onFloatingPointerMove };
    return { reference, trigger, floating, item };
  }, [
    activeIndex,
    enabled,
    id,
    item,
    listRef,
    onFloatingPointerMove,
    recordMousePosition,
    onListKeyDown,
    onReferenceFocus,
    onTriggerKeyDown,
    open,
    virtual,
  ]);`,
        );
      }
    });
  },
});
