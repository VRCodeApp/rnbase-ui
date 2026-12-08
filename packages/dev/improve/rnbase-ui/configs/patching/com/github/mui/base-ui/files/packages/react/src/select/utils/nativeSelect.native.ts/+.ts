import { createModule } from "#patch";

export default createModule(
  "Connect native option registration, activation and input modality to Select.",
  `import * as React from "react";
import { findNodeHandle, Platform, requireNativeComponent, StyleSheet, UIManager, type NativeSyntheticEvent, type ViewProps } from "react-native";
import { useIsoLayoutEffect } from "@base-ui/utils/useIsoLayoutEffect";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import type { InteractionType } from "@base-ui/utils/useEnhancedClickHandler";
import type { CompositeMetadata } from "../../internals/composite/list/CompositeList";
import { nativeCompositeOrder } from "../../internals/composite/list/compareNativeOrder.native";
import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";
import { compareItemEquality, findItemIndex, findSelectionIndex } from "../../internals/itemEquality";
import { flattenLeafItems, stringifyAsLabel, stringifyAsValue } from "../../internals/resolveValueLabel";
import { focusNativeMenuTabTarget, nativeHardwareMenuTag, hasNativeMenuTab, type NativeHardwareKey } from "../../internals/NativeHardwareKeyScope.native";
import type { NativePortalMenuHardware } from "../../utils/popups/portal/FloatingPortal.native";
import { hasAndroidViewClickPayload, isNativeKeyboardActivation, nativeKeyboardEvent } from "../../internals/nativeKeyboardEvent.native";
import { REASONS } from "../../internals/reasons";
import type { HTMLProps } from "../../internals/types";
import { nativePopupTriggerPressType } from "../../utils/popups/interactions/useClick.native";
import { nativePopupItemMetadata } from "../../utils/popups/interactions/nativePopupItemMetadata.native";
import { NativeOverlayFocusContext } from "../../utils/popups/focus/NativeOverlayFocusContext.native";
import { getNativeDismissalStore, nativeOverlayDescendantContains, nativeOverlayOwnsStore } from "../../utils/popups/portal/NativeOverlayLayer.native";
import { isNativeBackdropEvent, useNativePortalTouchScrollLock, type PortalHostHandle } from "../../utils/popups/portal/NativePortalHost.native";
import { SelectItemIndicator } from "../item-indicator/SelectItemIndicator";
import { getNativeMouseModifiers, responderIdentity, useResponderMousePress } from "../../internals/nativeMouseModifiers.native";
import { useSelectRootContext, useSelectSelectionContext } from "../root/SelectRootContext";
import type { SelectStore } from "../store";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { measureNativeRect } from "../../internals/useNativeAnchoredLayout.native";

interface AutofillOption {
  id: string;
  label: string;
  value: unknown;
}

interface AutofillAttempt {
  optionId: string;
  triggerTag: number;
}

interface AutofillTargetProps extends ViewProps {
  autofillConfiguration: { hint: string; ids: string[]; labels: string[]; locked: boolean; selected: number };
  onSelectAutofill: (event: NativeSyntheticEvent<AutofillAttempt>) => void;
}

const autofillManager = "RnbaseSelectAutofill";
const SelectAutofillTarget = Platform.OS === "android" && Platform.Version >= 26 &&
  UIManager.hasViewManagerConfig?.(autofillManager)
  ? requireNativeComponent<AutofillTargetProps>(autofillManager) : null;
export const hasNativeSelectAutofill = SelectAutofillTarget !== null;

export function NativeSelectAutofill({ triggerRef, disabled }: {
  triggerRef: React.RefObject<HTMLElement | null>;
  disabled: boolean;
}) {
  const store = useSelectRootContext();
  const hint = store.useState("autoComplete")?.trim();
  const items = store.useState("items");
  const value = store.useState("selectedValue");
  const multiple = store.useState("multiple");
  const readOnly = store.useState("readOnly");
  const valueAsString = store.useState("itemToStringValue");
  const labelAsString = store.useState("itemToStringLabel");
  const comparer = store.useState("isItemEqualToValue");
  if (!hint || hint === "off" || !items) return null;

  type Choice = { value: unknown; label: React.ReactNode; disabled?: boolean };
  const catalog = Array.isArray(items) ? flattenLeafItems<Choice>(items) :
    Object.entries(items).map(([key, label]): Choice => ({ value: key, label }));
  const options: AutofillOption[] = [];
  const identities = new Set<string>();
  for (const item of catalog) {
    if (item?.value == null || item.disabled) continue;
    const id = stringifyAsValue(item.value, valueAsString);
    if (!id || identities.has(id)) return null;
    identities.add(id);
    const label = typeof item.label === "string" && item.label.trim() ? item.label :
      stringifyAsLabel(item.value, labelAsString) || id;
    options.push({ id, label, value: item.value });
  }
  if (!options.length) return null;

  // AutofillValue.forList carries only an index. A different catalog gets a new native view
  // and AutofillId so an old dataset cannot select a different item at the same index.
  const key = JSON.stringify([hint, options.map(({ id, label }) => [id, label])]);
  return React.createElement(SelectAutofillRegistration, {
    key, triggerRef, hint, options, store, locked: disabled || readOnly || multiple,
    selected: options.findIndex((option) => compareItemEquality(option.value, value, comparer)),
  });
}

function SelectAutofillRegistration({ triggerRef, hint, options, store, locked, selected }: {
  triggerRef: React.RefObject<HTMLElement | null>;
  hint: string;
  options: AutofillOption[];
  store: SelectStore;
  locked: boolean;
  selected: number;
}) {
  const mounted = React.useRef(false);
  useIsoLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const onSelectAutofill = useStableCallback((event: NativeSyntheticEvent<AutofillAttempt>) => {
    const { triggerTag, optionId } = event.nativeEvent;
    const root = store.state;
    if (!mounted.current || locked || root.disabled || root.readOnly || root.selectionMode === "multiple" ||
        triggerTag !== findNodeHandle(triggerRef.current as unknown as React.Component | null)) return;
    const option = options.find(({ id }) => id === optionId);
    if (!option) return;
    const registeredIndex = findItemIndex(store.context.valuesRef.current, option.value, root.isItemEqualToValue);
    const registeredItem = store.context.listRef.current[registeredIndex];
    if (registeredItem && selectItemDisabled(registeredItem)) return;
    store.context.setValue(option.value, createChangeEventDetails(REASONS.none, event.nativeEvent as unknown as Event));
  });
  if (!SelectAutofillTarget) return null;
  return React.createElement(SelectAutofillTarget, {
    autofillConfiguration: { hint, locked, selected, ids: options.map(({ id }) => id), labels: options.map(({ label }) => label) },
    style: StyleSheet.absoluteFill,
    accessible: false,
    focusable: false,
    importantForAccessibility: "no-hide-descendants",
    pointerEvents: "none",
    onSelectAutofill,
  });
}

const SELECTED_DELAY = 400;
const DRAG_THRESHOLD = 8;
const TRIGGER_TOLERANCE = 5;
export function useNativeSelectTouchScrollLock(store: SelectStore) {
  const open = store.useState("open");
  const modal = store.useState("modal");
  const openMethod = store.useState("openMethod");
  const trigger = store.useState("triggerElement");
  const positioner = store.useState("positionerElement");
  return useNativePortalTouchScrollLock(store, open && modal && openMethod === "touch", trigger, positioner);
}

type MousePointer = React.PointerEvent<HTMLElement>;
type NativeMouseSample = PointerEvent & { timestamp?: number };
type Position = { pageX: number; pageY: number };
type OpeningMouse = {
  opening: Event & { timestamp?: number; pointerId?: number };
  responder?: NonNullable<ReturnType<typeof responderIdentity>>;
  trigger: HTMLElement;
  openedAt: number;
  lastY: number;
  enteredItem: boolean;
  dragY: number;
  forgetRelease?: (() => void) | undefined;
  capturedRelease?: PointerEvent | null;
  release?: Position & { target: unknown };
};
const openingMouse = new WeakMap<SelectStore, OpeningMouse>();

function matchingMouse(store: SelectStore, event: PointerEvent) {
  const gesture = openingMouse.get(store);
  return gesture && !gesture.responder && event.pointerType === "mouse" && gesture.opening.pointerId === event.pointerId ? gesture : undefined;
}

function matchesResponder(gesture: OpeningMouse, native: Event) {
  const source = gesture.responder;
  const identity = responderIdentity(native);
  return source && identity && source[0] === identity[0] && source[1] === identity[1] &&
    source[2] === identity[2] && source[3] <= identity[3] ? identity : undefined;
}

export function startNativeSelectResponderDrag(store: SelectStore, event: React.TouchEvent<HTMLElement>, disabled: boolean) {
  if (!store.context.filterable) return;
  if (openingMouse.get(store)?.responder) resetNativeSelectMouse(store);
  const mouse = getNativeMouseModifiers();
  const native = event.nativeEvent;
  const identity = responderIdentity(native);
  if (disabled || store.select("open") || isNativeEventPrevented(event) || !identity ||
      !mouse?.getPrimaryMouseDragPath || !mouse.beginPrimaryMouseDrag?.(...identity)) return;
  const trigger = event.currentTarget;
  const gesture: OpeningMouse = {
    opening: native, responder: identity, trigger, openedAt: Date.now(), lastY: 0, enteredItem: false, dragY: 0,
  };
  openingMouse.set(store, gesture);
  nativePopupTriggerPressType.set(native, "mouse");
  const details = createChangeEventDetails(REASONS.triggerPress, native, trigger);
  store.setOpen(true, details);
  if (details.isCanceled) gesture.capturedRelease = null;
}

// With Android pointer dispatch off, touch move and end keep targeting the opening trigger.
// The native module supplies the hit path for this exact mouse sample.
type DragHover = (index: number | null, event: TouchEvent) => void;
const responderHoverEvents = new WeakSet<Event>();
function updateNativeSelectResponderDrag(store: SelectStore, event: React.TouchEvent<HTMLElement>, phase: "move" | "release" | "cancel", onHover?: DragHover) {
  const gesture = openingMouse.get(store);
  if (!gesture?.responder || gesture.trigger !== event.currentTarget || gesture.release ||
      gesture.capturedRelease === null || !store.select("open")) return;
  const native = event.nativeEvent;
  const identity = matchesResponder(gesture, native);
  if (!identity) return;
  if (phase === "cancel") {
    gesture.capturedRelease = null;
    if (!isNativeEventPrevented(event)) store.setOpen(false, createChangeEventDetails(REASONS.cancelOpen, native));
    return;
  }
  const release = phase === "release";
  const path = getNativeMouseModifiers()?.getPrimaryMouseDragPath?.(...identity, release);
  if (!path?.length) return;
  const index = store.context.listRef.current.findIndex((row) => row && path.includes(nativeHardwareMenuTag(row) ?? -1));
  const item = store.context.listRef.current[index];
  const point = native as TouchEvent & { pageX: number; pageY: number };
  if (!release) {
    if (isNativeEventPrevented(event)) return;
    if (onHover && (item || gesture.enteredItem)) {
      responderHoverEvents.add(native);
      onHover(item && !selectItemDisabled(item) ? index : null, native);
    }
    if (item && Number.isFinite(point.pageY)) {
      if (gesture.enteredItem) gesture.dragY += point.pageY - gesture.lastY;
      gesture.lastY = point.pageY;
      gesture.enteredItem = true;
    }
    return;
  }
  gesture.release = { target: item ?? gesture.trigger, pageX: point.pageX, pageY: point.pageY };
  if (isNativeEventPrevented(event)) return;
  if (item) {
    const selected = store.select("isSelected", store.context.valuesRef.current[index]);
    if (!selectItemDisabled(item) && canSelectOnRelease(gesture, selected, identity[3] - gesture.responder[3])) {
      activateNativeSelectItem(item, event);
    }
  } else if (getNativeDismissalStore() === store &&
      ![gesture.trigger, store.state.positionerElement, store.state.listElement].some(
        (host) => host && path.includes(nativeHardwareMenuTag(host) ?? -1))) {
    cancelNativeSelectMouseOutside(store, gesture, gesture.trigger, point);
  }
}

export function startNativeSelectMouse(
  store: SelectStore,
  event: MousePointer,
  disabled: boolean,
  destination: PortalHostHandle["destination"] | null,
) {
  resetNativeSelectMouse(store);
  const native = event.nativeEvent;
  if (disabled || store.select("open") || isNativeEventPrevented(event) ||
      native.pointerType !== "mouse" || native.isPrimary === false || native.button !== 0 || native.buttons !== 1 ||
      !Number.isFinite(native.pointerId) || !Number.isFinite(native.screenY)) {
    return;
  }
  const trigger = event.currentTarget;
  const gesture: OpeningMouse = {
    opening: native,
    trigger,
    openedAt: Date.now(),
    lastY: native.screenY,
    enteredItem: false,
    dragY: 0,
  };
  openingMouse.set(store, gesture);
  gesture.forgetRelease = destination?.watchPointerRelease(native, (release, owner) => {
    const sample = release.nativeEvent as unknown as PointerEvent;
    if (openingMouse.get(store) !== gesture || !finishNativeSelectMouse(store, sample, release.target) ||
        // A portal marks its whole surface, but a release on its own backdrop is outside the popup.
        (nativeOverlayOwnsStore(store, owner) &&
          !(owner === store && isNativeBackdropEvent(release.nativeEvent))) ||
        selectContains(trigger, release.target) || selectPopupContains(store, release.target)) return;
    cancelNativeSelectMouseOutside(store, gesture, trigger, sample);
  }, (release) => {
    // Preserve direct handlers for this event even though the enclosing host captured it first.
    // If bubble is prevented or stopped, later events still cannot claim the opening.
    gesture.capturedRelease = (release as unknown as PointerEvent | undefined) ?? null;
  });
  const details = createChangeEventDetails(REASONS.triggerPress, native, trigger);
  store.setOpen(true, details);
  if (details.isCanceled) {
    gesture.forgetRelease?.();
    // End drag and outside-release tracking, but retain the press for compatibility click matching.
    gesture.capturedRelease = null;
  }
}

export function isNativeSelectOpeningMouse(store: SelectStore, event?: PointerEvent) {
  const gesture = event ? matchingMouse(store, event) : openingMouse.get(store);
  return gesture != null && gesture.capturedRelease === undefined && gesture.release === undefined;
}

export function resetNativeSelectMouse(store: SelectStore, preserveRelease = false) {
  const gesture = openingMouse.get(store);
  gesture?.forgetRelease?.();
  if (preserveRelease && gesture?.release) {
    // Pressability can report a compatibility click after the popup has closed.
    gesture.capturedRelease = null;
  } else {
    openingMouse.delete(store);
  }
}

export function moveNativeSelectMouse(store: SelectStore, event: MousePointer, entering = false) {
  const native = event.nativeEvent;
  const gesture = matchingMouse(store, native);
  if (!gesture || gesture.capturedRelease !== undefined || gesture.release ||
      native.buttons !== 1 || !Number.isFinite(native.screenY)) return;
  if (entering) {
    // The popup can be placed under a stationary pointer. Rebase on the first option,
    // then let pointer moves account for travel across rows as well as within them.
    if (!gesture.enteredItem) gesture.lastY = native.screenY;
    gesture.enteredItem = true;
  } else {
    gesture.dragY += native.screenY - gesture.lastY;
    gesture.lastY = native.screenY;
    gesture.enteredItem = true;
  }
}

function finishNativeSelectMouse(store: SelectStore, event: PointerEvent, target: unknown, canceled = false) {
  const gesture = matchingMouse(store, event);
  if (!gesture || gesture.release || (!canceled && event.button !== 0) ||
      (gesture.capturedRelease !== undefined && gesture.capturedRelease !== event)) return undefined;
  const { pageX, pageY } = event;
  gesture.release = { target, pageX, pageY };
  gesture.forgetRelease?.();
  return gesture;
}

export function releaseNativeSelectMouseItem(store: SelectStore, event: MousePointer, selected: boolean, canceled = false) {
  const gesture = finishNativeSelectMouse(store, event.nativeEvent, event.currentTarget, canceled);
  if (canceled || !gesture || !store.select("open") || isNativeEventPrevented(event)) return false;
  const start = gesture.opening.timestamp;
  const end = (event.nativeEvent as NativeMouseSample).timestamp;
  // Android reports input uptime. Compare samples from that clock when the JS thread
  // received the opening and release with different amounts of dispatch latency.
  const duration = start != null && end != null && Number.isFinite(end - start) && end >= start
    ? end - start
    : Date.now() - gesture.openedAt;
  return canSelectOnRelease(gesture, selected, duration);
}

function canSelectOnRelease(gesture: OpeningMouse, selected: boolean, duration: number) {
  return duration >= SELECTED_DELAY || (!selected && Math.abs(gesture.dragY) >= DRAG_THRESHOLD);
}

export function releaseNativeSelectMouseTrigger(store: SelectStore, event: MousePointer, canceled = false) {
  const native = event.nativeEvent;
  const trigger = event.currentTarget;
  const gesture = finishNativeSelectMouse(store, native, trigger, canceled);
  if (!gesture || !store.select("open") || isNativeEventPrevented(event)) return;
  if (canceled) {
    store.setOpen(false, createChangeEventDetails(REASONS.cancelOpen, native));
    return;
  }
  cancelNativeSelectMouseOutside(store, gesture, trigger, native);
}

function cancelNativeSelectMouseOutside(store: SelectStore, gesture: OpeningMouse, trigger: HTMLElement, event: Event & { pageX: number; pageY: number; clientX?: number; clientY?: number; screenX?: number; screenY?: number }) {
  const x = event.clientX ?? event.pageX ?? event.screenX;
  const y = event.clientY ?? event.pageY ?? event.screenY;
  if (!store.select("open") || !Number.isFinite(x) || !Number.isFinite(y)) return;
  measureNativeRect(trigger, (bounds) => {
    if (!bounds || openingMouse.get(store) !== gesture || gesture.capturedRelease === null ||
        store.state.triggerElement !== trigger ||
        store.context.openEvent !== gesture.opening || !store.select("open")) return;
    if (x < bounds.x - TRIGGER_TOLERANCE || x > bounds.x + bounds.width + TRIGGER_TOLERANCE ||
        y < bounds.y - TRIGGER_TOLERANCE || y > bounds.y + bounds.height + TRIGGER_TOLERANCE) {
      store.setOpen(false, createChangeEventDetails(REASONS.cancelOpen, event));
    }
  });
}

export function suppressNativeSelectOpeningPress(store: SelectStore, event: React.MouseEvent) {
  const gesture = openingMouse.get(store);
  if (!gesture) return false;
  if (gesture.responder) return event.currentTarget === gesture.trigger && !!matchesResponder(gesture, event.nativeEvent);
  const native = event.nativeEvent as PointerEvent & { actionName?: string; key?: string; identifier?: number };
  // PointerUp owns this activation. Never suppress a separate keyboard or accessibility request.
  if (native.type === "pointerup" || native.actionName || native.key) return false;
  if (native.pointerType) return matchingMouse(store, native) != null;
  // Android Pressability can activate the down target from its touch-end payload before
  // the mouse pointer-up reaches the row or the surrounding portal surface.
  if (native.identifier === gesture.opening.pointerId && event.currentTarget === gesture.trigger) return true;
  const release = gesture.release;
  return release?.target === event.currentTarget && Number.isFinite(native.pageX) &&
    native.pageX === release.pageX && native.pageY === release.pageY;
}

type TabHandler = React.KeyboardEventHandler<HTMLElement>;
const tabOptions = new WeakMap<SelectStore, { defaultFocus: boolean; keyDown: TabHandler }>();
const listKeyDown = new WeakMap<HTMLElement, TabHandler>();
const viewportKeys = ["ArrowDown", "ArrowUp", "Typeahead"] as const;

export function useNativeSelectListKeyDown(store: SelectStore, onKeyDown?: TabHandler) {
  const list = store.useState("listElement");
  const deliver = useStableCallback(onKeyDown);
  useIsoLayoutEffect(() => {
    if (!list) return;
    listKeyDown.set(list, deliver);
    return () => { if (listKeyDown.get(list) === deliver) listKeyDown.delete(list); };
  }, [deliver, list]);
}

export function useNativeSelectTabOptions(store: SelectStore, defaultFocus: boolean, onKeyDown?: TabHandler) {
  const keyDown = useStableCallback(onKeyDown);
  useIsoLayoutEffect(() => {
    if (!hasNativeMenuTab) return;
    const options = { defaultFocus, keyDown };
    tabOptions.set(store, options);
    return () => { if (tabOptions.get(store) === options) tabOptions.delete(store); };
  }, [store, defaultFocus, keyDown]);
}

export function useNativeSelectPortalKeyboard(store: SelectStore): NativePortalMenuHardware | undefined {
  const open = store.useState("open");
  const typing = store.useState("typing");
  const anchor = store.useState("triggerElement");
  const index = store.useState("activeIndex");
  const list = store.useState("listElement");
  const popup = store.useState("popupElement");
  if (!hasNativeMenuTab || !open) return undefined;
  if (store.context.filterable) {
    const listTag = nativeHardwareMenuTag(list);
    if (!list || listTag == null || Platform.OS !== "android") return undefined;
    const triggerTag = nativeHardwareMenuTag(anchor);
    // Traverse independent popup controls, then continue after the trigger. The
    // list and its virtual options never take the filter editor's Tab stop.
    const filterExcludedTags = [popup, list, ...store.context.listRef.current]
      .flatMap((element) => nativeHardwareMenuTag(element) ?? []);
    return {
      targets: [{ element: list, tag: listTag, keys: ["FilterListNavigation"] }],
      tabAnchor: triggerTag == null ? undefined : { tag: triggerTag, backwardOnly: true, filterExcludedTags, dispatchFilterTab: true },
      onKeyDown: (event) => event,
    };
  }
  if (!anchor) return undefined;
  const viewport = Platform.OS === "android" ? list ?? popup : null;
  const viewportTag = nativeHardwareMenuTag(viewport);
  const item = index == null ? null : store.context.listRef.current[index];
  const disabledItem = selectItemDisabled(item);
  const tag = item ? nativeHardwareMenuTag(item) : null;
  const anchorTag = nativeHardwareMenuTag(anchor);
  if (anchorTag == null || (tag == null && viewportTag == null)) return undefined;
  // Android focus search can move straight from the last option into the underlay.
  // Let Select apply its own list boundaries before the window handles the arrows.
  const itemKeys: NativeHardwareKey[] = ["ArrowUp", "ArrowDown", "Home", "End", "Typeahead"];
  if (!disabledItem) {
    itemKeys.push("Tab");
    if (typing) itemKeys.push(" ");
  }
  return {
    targets: [
      ...(viewport && viewportTag != null ? [{ element: viewport, tag: viewportTag, keys: viewportKeys }] : []),
      ...(item && tag != null ? [{
        element: item,
        tag,
        keys: itemKeys,
      }] : []),
    ],
    tabAnchor: tag == null || disabledItem ? undefined : { tag: anchorTag, backwardOnly: false },
    onKeyDown(event, focusedTag) {
      const options = tabOptions.get(store);
      if (viewport && popup && focusedTag === viewportTag &&
          (event.key === "ArrowDown" || event.key === "ArrowUp")) {
        // The ScrollView can move Android input focus before JS runs. Route the key
        // from the viewport once through the public handlers and list navigation.
        const delivered = nativeKeyboardEvent(event, event.key, viewport, viewport);
        listKeyDown.get(viewport)?.(delivered);
        if (isNativeEventPrevented(delivered) || delivered.isPropagationStopped()) return null;
        const popupEvent = nativeKeyboardEvent(delivered, event.key, viewport, popup);
        options?.keyDown(popupEvent);
        if (!isNativeEventPrevented(popupEvent) && !popupEvent.isPropagationStopped()) {
          store.state.popupProps.onKeyDown?.(popupEvent);
        }
        return null;
      }
      if (focusedTag !== tag || !item) return event;
      const rowArrow = event.key === "ArrowUp" || event.key === "ArrowDown";
      if (rowArrow || event.key === "Home" || event.key === "End" || event.key === " ") {
        // RN's generic Android key event loses MOVE_HOME and MOVE_END. Deliver the scoped
        // event through the ordinary key handlers. While typing, the scope also keeps the
        // row's default Space release from selecting it.
        const delivered = nativeKeyboardEvent(event, event.key, item, item);
        nativeSelectItems.get(item)?.keyDown(delivered);
        if (rowArrow && list && !isNativeEventPrevented(delivered) && !delivered.isPropagationStopped()) {
          const listEvent = nativeKeyboardEvent(delivered, event.key, item, list);
          listKeyDown.get(list)?.(listEvent);
          if (isNativeEventPrevented(listEvent) || listEvent.isPropagationStopped()) return null;
        }
        const popup = store.state.popupElement;
        if (popup && !isNativeEventPrevented(delivered) && !delivered.isPropagationStopped()) {
          const popupEvent = nativeKeyboardEvent(delivered, event.key, item, popup);
          options?.keyDown(popupEvent);
          if (!isNativeEventPrevented(popupEvent) && !popupEvent.isPropagationStopped()) {
            store.state.popupProps.onKeyDown?.(popupEvent);
          }
        }
        return null;
      }
      const destination = (event.nativeEvent as KeyboardEvent & { menuTabTarget?: number }).menuTabTarget;
      if (event.key !== "Tab" || destination == null) return event;
      const delivered = nativeKeyboardEvent(event, "Tab", item, item);
      nativeSelectItems.get(item)?.keyDown(delivered);
      if (isNativeEventPrevented(delivered) || delivered.isPropagationStopped()) return null;
      if (store.state.popupElement) {
        const popupEvent = nativeKeyboardEvent(delivered, "Tab", item, store.state.popupElement);
        options?.keyDown(popupEvent);
        if (isNativeEventPrevented(popupEvent) || popupEvent.isPropagationStopped()) return null;
      }
      const details = createChangeEventDetails(REASONS.focusOut, event.nativeEvent);
      store.setOpen(false, details);
      if (!details.isCanceled && options?.defaultFocus) {
        const move = () => focusNativeMenuTabTarget(anchor, tag, destination);
        if (!store.select("open")) move();
        else requestAnimationFrame(() => {
          if (!store.select("open") && store.state.openChangeReason === REASONS.focusOut) move();
        });
      }
      return null;
    },
  };
}

const nativeSelectItems = new WeakMap<
  Element,
  {
    activate: (event: React.SyntheticEvent) => void;
    keyDown: TabHandler;
  }
>();
export const nativeSelectInputMethod = new WeakMap<SelectStore, string>();
export const nativeSelectPointerIndex = new WeakMap<SelectStore, number>();
const filteredCollections = new WeakMap<SelectStore, { nextOrdinal: number }>();

export function useNativeSelectFilterItemOrder() {
  const store = useSelectRootContext();
  const order = React.useRef<{ collection: object; ordinal: number } | null>(null);
  return React.useCallback(
    (item: HTMLElement | null) => {
      if (!item) return;
      let collection = filteredCollections.get(store);
      if (!collection) {
        collection = { nextOrdinal: 0 };
        filteredCollections.set(store, collection);
      }
      if (order.current?.collection !== collection) {
        order.current = { collection, ordinal: collection.nextOrdinal++ };
      }
      nativeCompositeOrder.set(item, order.current);
    },
    [store],
  );
}

export function getNativeSelectItemText(children: React.ReactNode): string | undefined {
  const parts = React.Children.toArray(children).map((child) => {
    if (
      !React.isValidElement<
        React.AriaAttributes & {
          children?: React.ReactNode;
          accessibilityElementsHidden?: boolean;
        }
      >(child)
    ) {
      return typeof child === "string" || typeof child === "number" ? String(child) : undefined;
    }
    if (
      child.type === SelectItemIndicator ||
      child.props["aria-hidden"] ||
      child.props.accessibilityElementsHidden
    )
      return undefined;
    return getNativeSelectItemText(child.props.children);
  });
  return parts.filter(Boolean).join(" ") || undefined;
}

export function activateNativeSelectItem(item: HTMLElement, source: React.KeyboardEvent | React.PointerEvent | React.TouchEvent) {
  let prevented = false;
  const event = {
    ...source,
    nativeEvent: source.nativeEvent,
    type: "click",
    currentTarget: item,
    target: item,
    get defaultPrevented() {
      return prevented;
    },
    baseUIHandlerPrevented: false,
    preventDefault() {
      prevented = true;
    },
    isDefaultPrevented: () => prevented,
    stopPropagation: () => source.stopPropagation(),
    isPropagationStopped: () => source.isPropagationStopped?.(),
  };
  nativeSelectItems.get(item)?.activate(event);
}

export function useNativeSelectItemRef(
  id: string | undefined,
  disabled: boolean,
  onActivate: (event: React.SyntheticEvent) => void,
  onKeyDown?: TabHandler,
) {
  const keyDown = useStableCallback(onKeyDown);
  const activate = useStableCallback(onActivate);
  return React.useCallback(
    (node: HTMLElement | null) => {
      if (node) {
        nativeSelectItems.set(node, { activate, keyDown });
        nativePopupItemMetadata.set(node, { id, disabled });
      }
    },
    [activate, disabled, id, keyDown],
  );
}

export function selectItemDisabled(item: HTMLElement | null | undefined) {
  return !item || nativePopupItemMetadata.get(item)?.disabled === true;
}

export function selectContains(parent: HTMLElement | null, child: unknown) {
  return child != null && (parent === child || parent?.contains?.(child as Node) === true);
}

export function useNativeSelectBlurTarget() {
  const scope = React.useContext(NativeOverlayFocusContext);
  const generation = React.useRef(0);
  React.useLayoutEffect(() => () => { generation.current += 1; }, [scope]);
  return (event: React.FocusEvent, resolve: (target: unknown) => void) => {
    const related = event.relatedTarget ?? event.nativeEvent.relatedTarget;
    const request = ++generation.current;
    if (related != null || !scope) {
      resolve(related);
      return;
    }
    // Android sends blur before the focus or pointer-down event for the same interaction.
    queueMicrotask(() => {
      if (request === generation.current) resolve(scope.current.focused);
    });
  };
}

export function selectPopupContains(store: SelectStore, target: unknown) {
  const { positionerElement, popupElement, listElement } = store.state;
  return [positionerElement, popupElement, listElement].some((part) => selectContains(part, target)) ||
    store.context.listRef.current.some((item) => selectContains(item, target)) ||
    nativeOverlayDescendantContains(store, (part) => selectContains(part, target));
}

export function normalizeSelectKeyboardEvent<T extends Element>(event: React.KeyboardEvent<T>) {
  return nativeKeyboardEvent(event, event.key ?? event.nativeEvent?.key);
}

export function normalizeSelectKeyEvent(props: HTMLProps): HTMLProps {
  return {
    ...props,
    onKeyDown(event) {
      props.onKeyDown?.(normalizeSelectKeyboardEvent(event));
    },
  };
}

export function selectHighlightReason(event: Event | undefined) {
  if (!event) return REASONS.none;
  if (responderHoverEvents.has(event)) return REASONS.pointer;
  if (event.type?.startsWith("key") || "key" in event) return REASONS.keyboard;
  if (
    event.type?.startsWith("pointer") ||
    event.type?.startsWith("mouse") ||
    "pointerType" in event
  ) {
    return REASONS.pointer;
  }
  return REASONS.none;
}

export function useSettledNativeSelectHighlight(
  filterable: boolean,
  eventRef: React.RefObject<Event | undefined>,
  flush: () => void,
) {
  const sync = useStableCallback(flush);
  const pending = React.useRef<object | null>(null);
  React.useLayoutEffect(
    () => () => {
      pending.current = null;
    },
    [],
  );

  return useStableCallback(() => {
    if (!filterable || eventRef.current) {
      pending.current = null;
      sync();
      return;
    }
    if (pending.current) return;

    // The query can change the active index before the filtered refs commit.
    const update = {};
    pending.current = update;
    queueMicrotask(() => {
      if (pending.current !== update) return;
      pending.current = null;
      sync();
    });
  });
}

export function useNativeSelectOpenMethod(store: SelectStore, open: boolean, onDragHover: DragHover) {
  const hover = useStableCallback(onDragHover);
  const mouse = useResponderMousePress();
  const [openMethod, setOpenMethod] = React.useState<InteractionType | null>(null);
  const onPointerDown = useStableCallback((event: React.PointerEvent) => {
    if (isNativeSelectOpeningMouse(store, event.nativeEvent)) setOpenMethod("mouse");
  });
  const onTouchStart = useStableCallback((event: React.TouchEvent) => {
    mouse.touchProps.onTouchStart?.(event);
    const gesture = openingMouse.get(store);
    if (gesture?.responder && gesture.opening === event.nativeEvent && gesture.capturedRelease !== null) setOpenMethod("mouse");
  });
  const onClick = useStableCallback((event: React.MouseEvent) => {
    const responderMouse = mouse.takeMouse(event);
    const recorded = nativeSelectInputMethod.get(store);
    nativeSelectInputMethod.delete(store);
    if (suppressNativeSelectOpeningPress(store, event)) {
      event.preventDefault();
      return;
    }
    if (open) return;
    const native = event.nativeEvent as PointerEvent;
    const pointer = native.pointerType || recorded || responderMouse;
    const type = "key" in native || isNativeKeyboardActivation(native) || (Platform.OS === "android" && hasAndroidViewClickPayload(native)) ? "keyboard" : pointer;
    const method = type === "mouse" || type === "pen" || type === "keyboard" ? type : "touch";
    nativePopupTriggerPressType.set(native, method);
    setOpenMethod(method);
  });
  return React.useMemo(() => ({ openMethod, triggerProps: {
    ...mouse.touchProps,
    ...(store.context.filterable && mouse.touchProps.onTouchStart && {
      onTouchStart,
      onTouchMove(event: React.TouchEvent<HTMLElement>) {
        updateNativeSelectResponderDrag(store, event, "move", hover);
      },
      onTouchEnd(event: React.TouchEvent<HTMLElement>) {
        updateNativeSelectResponderDrag(store, event, "release");
      },
      onTouchCancel(event: React.TouchEvent<HTMLElement>) {
        mouse.touchProps.onTouchCancel?.();
        updateNativeSelectResponderDrag(store, event, "cancel");
      },
    }),
    onClick, onPointerDown,
  } }), [mouse, store, hover, onTouchStart, onClick, onPointerDown, openMethod]);
}

interface ItemMetadata {
  value: unknown;
  disabled: boolean;
}

export function useNativeSelectCollection() {
  const store = useSelectRootContext();
  const { value, multiple } = useSelectSelectionContext();
  const lastReconciliation = React.useRef<{ value: unknown; values: unknown[] } | null>(null);

  return useStableCallback((map: Map<Element, CompositeMetadata<ItemMetadata>>) => {
    const hadItems = store.context.valuesRef.current.length > 0;
    const values: unknown[] = [];
    for (const { index, value: itemValue } of map.values()) {
      values[index] = itemValue;
    }
    store.context.valuesRef.current = values;

    const isEqual = store.context.isItemEqualToValue;
    const selectedIndex = findSelectionIndex(values, value, isEqual, multiple);
    store.set("selectedIndex", selectedIndex);
    store.context.syncHighlight();

    if (!hadItems || store.context.filterable || value == null) return;

    const previous = lastReconciliation.current;
    if (
      previous &&
      Object.is(previous.value, value) &&
      previous.values.length === values.length &&
      previous.values.every((item, index) => Object.is(item, values[index]))
    )
      return;
    lastReconciliation.current = { value, values };

    if (multiple && Array.isArray(value)) {
      const next = value.filter((item) => findItemIndex(values, item, isEqual) !== -1);
      if (next.length !== value.length) {
        store.context.setValue(next, createChangeEventDetails(REASONS.none));
      }
    } else if (!multiple && selectedIndex === null) {
      const initial = store.context.initialValueRef.current;
      const next =
        initial != null && findItemIndex(values, initial, isEqual) !== -1 ? initial : null;
      store.context.setValue(next, createChangeEventDetails(REASONS.none));
    }
  });
}
`,
);
