import { createModule } from "#patch";

export default createModule(
  "Track native Menu press modality and held primary mouse activation.",
  `import * as React from "react";
import { getNativeMouseModifiers, responderIdentity, useFilterMousePress } from "../../internals/nativeMouseModifiers.native";
import { nativeHardwareMenuTag } from "../../internals/NativeHardwareKeyScope.native";
import { nativeMenuItems } from "./nativeMenuHardware.native";
import { Platform } from "react-native";
import type { GestureResponderEvent } from "react-native";
import type { InteractionType } from "@base-ui/utils/useEnhancedClickHandler";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { hasAndroidViewClickPayload, isNativeKeyboardActivation } from "../../internals/nativeKeyboardEvent.native";
import { REASONS } from "../../internals/reasons";
import { useValueChanged } from "../../internals/useValueChanged";
import { measureNativeRect } from "../../internals/useNativeAnchoredLayout.native";
import { NativePortalDestinationContext } from "../../utils/popups/portal/NativePortalHost.native";
import { nativeOverlayOwnsStore } from "../../utils/popups/portal/NativeOverlayLayer.native";
import { nativePopupItemPressType } from "../../utils/popups/interactions/nativePopupItemMetadata.native";

import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";
import type { MenuHandleStore, MenuStore } from "../store/MenuStore";
import { getMenuTreeEvents } from "./menuTreeEvents";

const HELD_MOUSE_DELAY = 200;
type MenuMouseStore = MenuHandleStore<unknown>;
type MouseReleaseEvent = React.PointerEvent<HTMLElement>;
type TouchSample = GestureResponderEvent["nativeEvent"];
type OpeningMouse = {
  sample: PointerEvent;
  store: MenuMouseStore;
  trigger: HTMLElement;
  startedAt: number;
};
type ReleaseKey = MenuStore<unknown>["context"]["allowMouseUpTriggerRef"];
// A real submenu shares this ref with its root. Independent menus never share an opening press.
const heldMouseByTree = new WeakMap<ReleaseKey, OpeningMouse>();

function matchingHeldMouse(store: MenuMouseStore, sample: PointerEvent) {
  const held = heldMouseByTree.get(store.context.allowMouseUpTriggerRef);
  return sample.pointerType === "mouse" && held?.sample.pointerId === sample.pointerId ? held : undefined;
}

export function cancelNativeMenuHeldMouse(store: MenuMouseStore, sample: PointerEvent) {
  const held = matchingHeldMouse(store, sample);
  if (held) heldMouseByTree.delete(store.context.allowMouseUpTriggerRef);
}

export function isNativeMenuPrimaryPress(event: Event | undefined) {
  const sample = event as PointerEvent | undefined;
  return sample?.pointerType === "mouse" &&
    sample.button === 0 &&
    sample.buttons === 1 &&
    Number.isFinite(sample.pointerId) &&
    Number.isFinite(sample.pageX) &&
    Number.isFinite(sample.pageY);
}

function startNativeMenuHeldMouse(store: MenuMouseStore, event: MouseReleaseEvent) {
  const sample = event.nativeEvent;
  if (store.select("open") || !isNativeMenuPrimaryPress(sample)) return undefined;
  const key = store.context.allowMouseUpTriggerRef;
  const trigger = event.currentTarget;
  const held = { store, trigger, sample, startedAt: Date.now() };
  heldMouseByTree.set(key, held);
  const details = createChangeEventDetails(REASONS.triggerPress, sample, trigger);
  store.setOpen(true, details);
  if (store.context.openEvent !== sample) {
    if (heldMouseByTree.get(key) === held) heldMouseByTree.delete(key);
    // A veto ends held-release ownership. Its compatibility click still belongs to the same press.
    return details.isCanceled ? held : undefined;
  }
  return held;
}

export function takeNativeMenuHeldRelease(store: MenuMouseStore, sample: PointerEvent) {
  if (sample.button !== 0 || (sample.buttons & 1) !== 0) return undefined;
  const held = matchingHeldMouse(store, sample);
  if (!held) return undefined;
  heldMouseByTree.delete(store.context.allowMouseUpTriggerRef);
  const root = held.store;
  return root.select("open") && root.context.openEvent === held.sample &&
    root.select("activeTriggerElement") === held.trigger ? held : undefined;
}

export function hasNativeMenuHeldOpening(store: MenuStore<unknown>) {
  const held = heldMouseByTree.get(store.context.allowMouseUpTriggerRef);
  return held?.store === store && store.context.openEvent === held.sample;
}

export function canActivateNativeMenuHeldRelease(held: OpeningMouse) {
  return Date.now() - held.startedAt >= HELD_MOUSE_DELAY;
}

export function matchesNativeMenuMouseClick(click: MouseEvent, sample: PointerEvent | undefined) {
  if (!sample || isNativeMenuKeyboardPress(click)) return false;
  const pointer = click as PointerEvent;
  if (pointer.pointerType != null) {
    return pointer.pointerType === "mouse" && pointer.pointerId === sample.pointerId;
  }
  return pointer.pointerId == null && Number.isFinite(click.pageX) &&
    click.pageX === sample.pageX && click.pageY === sample.pageY;
}

function matchesOpeningMouseResponder(
  opening: PointerEvent | undefined,
  start: TouchSample | undefined,
  release: MouseEvent,
) {
  const touch = release as unknown as Partial<TouchSample>;
  const pointer = opening as (PointerEvent & { timestamp?: number }) | undefined;
  return Platform.OS === "android" && opening?.pointerType === "mouse" && start &&
    start.changedTouches?.length === 1 && start.touches?.length === 1 &&
    start.identifier === opening.pointerId && start.timestamp === (pointer?.timestamp ?? opening.timeStamp) &&
    start.pageX === opening.pageX && start.pageY === opening.pageY &&
    touch.changedTouches?.length === 1 && touch.touches?.length === 0 &&
    touch.identifier === start.identifier && touch.target === start.target &&
    typeof touch.timestamp === "number" && touch.timestamp >= start.timestamp;
}

export function releaseNativeMenuHeldBackdrop(store: MenuStore<unknown>, event: MouseReleaseEvent) {
  const release = event.nativeEvent;
  const held = takeNativeMenuHeldRelease(store, release);
  // The trigger can move as the menu opens beneath a stationary pointer.
  if (
    held?.store === store &&
    !isNativeEventPrevented(event) &&
    Number.isFinite(release.pageX) &&
    Number.isFinite(release.pageY) &&
    (release.pageX !== held.sample.pageX || release.pageY !== held.sample.pageY)
  ) {
    getMenuTreeEvents(store.select("popupTree")).emit("treeClose", {
      domEvent: release,
      reason: REASONS.cancelOpen,
    });
  }
}

// Match the drift tolerance used by isMouseWithinBounds on the trigger.
const TRIGGER_BOUNDARY_OFFSET = 5;

export function useNativeMenuHoverRelease(
  store: MenuMouseStore,
  openByTrigger: boolean,
  triggerRef: React.RefObject<HTMLElement | null>,
) {
  const destination = React.useContext(NativePortalDestinationContext);
  React.useEffect(() => {
    if (!destination || !openByTrigger || store.select("lastOpenChangeReason") !== REASONS.triggerHover) {
      return undefined;
    }
    const opening = store.context.openEvent;
    let active = true;
    const unsubscribe = destination.watchNextMouseRelease((event, owner) => {
      const trigger = triggerRef.current;
      const sample = event.nativeEvent;
      const target = event.target as unknown as Node;
      if (!trigger || nativeOverlayOwnsStore(store, owner) ||
          trigger === target || trigger.contains?.(target) ||
          !Number.isFinite(sample.clientX) || !Number.isFinite(sample.clientY)) return;
      measureNativeRect(trigger, (bounds) => {
        if (!bounds || !active || triggerRef.current !== trigger ||
            !store.select("open") || store.context.openEvent !== opening) return;
        const { x, y, width, height } = bounds;
        if (width <= 0 || height <= 0) return;
        if (sample.clientX >= x - TRIGGER_BOUNDARY_OFFSET && sample.clientX <= x + width + TRIGGER_BOUNDARY_OFFSET &&
            sample.clientY >= y - TRIGGER_BOUNDARY_OFFSET && sample.clientY <= y + height + TRIGGER_BOUNDARY_OFFSET) return;
        getMenuTreeEvents(store.select("popupTree")).emit("treeClose", {
          domEvent: sample as unknown as MouseEvent, reason: REASONS.cancelOpen,
        });
      });
    });
    return () => { active = false; unsubscribe(); };
  }, [destination, store, openByTrigger, triggerRef]);
}

const touchPresses = new WeakSet<Event>();
const virtualMouseActivations = new WeakSet<Event>();

function isVirtualMouseDown(sample: PointerEvent) {
  return sample.pointerType === "mouse" && sample.button === 0 && sample.buttons === 0 &&
    ((sample.width === 0 && sample.height === 0) ||
      (sample.width === 1 && sample.height === 1 && sample.pressure === 0));
}

export function isNativeMenuTouchPress(event: Event | undefined): boolean {
  return event != null && (touchPresses.has(event) || (event as PointerEvent).pointerType === "touch");
}

export function isNativeMenuKeyboardPress(event: Event | undefined): boolean {
  if (event && (virtualMouseActivations.has(event) ||
      nativePopupItemPressType.get(event) === "keyboard" || isNativeKeyboardActivation(event))) {
    return true;
  }
  return Platform.OS === "android" && hasAndroidViewClickPayload(event);
}

export function isNativeMenuKeyboardClick(reason: string | null, event: Event | undefined): boolean {
  return (reason === REASONS.triggerPress || reason === REASONS.itemPress) &&
    isNativeMenuKeyboardPress(event);
}

export function getNativeMenuPressType(event: Event, pointerType?: string): InteractionType {
  if (isNativeMenuKeyboardPress(event)) return "keyboard";
  const pointer = (event as PointerEvent).pointerType || pointerType;
  return pointer === "mouse" || pointer === "pen" ? pointer : "touch";
}

export function useNativeMenuPressCancellation(
  store: MenuMouseStore,
  enableHeldMouse: boolean,
  disabled: boolean,
) {
  const canceledMousePress = React.useRef(false);
  const virtualMouseDown = React.useRef(false);
  const openingClick = React.useRef<PointerEvent | undefined>(undefined);
  const latestTouchStart = React.useRef<TouchSample | undefined>(undefined);
  const responderOpening = React.useRef<{ start: TouchSample; trigger: HTMLElement; released: boolean } | undefined>(undefined);
  const opening = React.useRef<OpeningMouse | undefined>(undefined);
  React.useEffect(() => () => {
    const key = store.context.allowMouseUpTriggerRef;
    if (opening.current && heldMouseByTree.get(key) === opening.current) {
      heldMouseByTree.delete(key);
    }
  }, [store]);
  const trackPointerPress = React.useCallback((props: React.HTMLAttributes<HTMLElement>) => ({
    ...props,
    onTouchStart(event: React.TouchEvent<HTMLElement>) {
      const start = event.nativeEvent as unknown as TouchSample;
      latestTouchStart.current = start;
      responderOpening.current = undefined;
      props.onTouchStart?.(event);
      if (Platform.OS !== "android" || !enableHeldMouse || disabled || store.select("open") ||
          !store.context.virtualFocusRef || isNativeEventPrevented(event)) return;
      const mouse = getNativeMouseModifiers();
      const identity = responderIdentity(start);
      if (!identity || !mouse?.getMenuMouseReleasePath || !mouse.beginMenuMouseDrag?.(...identity)) return;
      const trigger = event.currentTarget;
      responderOpening.current = { start, trigger, released: false };
      store.setOpen(true, createChangeEventDetails(REASONS.triggerPress, event.nativeEvent, trigger));
    },
    onTouchCancel(event: React.TouchEvent<HTMLElement>) {
      responderOpening.current = undefined;
      props.onTouchCancel?.(event);
    },
    onTouchEnd(event: React.TouchEvent<HTMLElement>) {
      props.onTouchEnd?.(event);
      const held = responderOpening.current;
      if (!held || held.released) return;
      held.released = true;
      const end = event.nativeEvent as unknown as TouchSample;
      const identity = responderIdentity(end);
      if (!identity || end.identifier !== held.start.identifier || end.target !== held.start.target ||
          end.timestamp - held.start.timestamp < HELD_MOUSE_DELAY || isNativeEventPrevented(event) ||
          !store.select("open") || store.context.openEvent !== (held.start as unknown as Event) ||
          store.select("activeTriggerElement") !== held.trigger) return;
      const path = getNativeMouseModifiers()?.getMenuMouseReleasePath?.(...identity);
      if (!path?.length) return;
      const rows = new Map<number, HTMLElement>();
      for (const row of store.context.itemDomElements.current) {
        if (!row) continue;
        const tag = nativeHardwareMenuTag(row);
        if (tag != null) rows.set(tag, row);
      }
      for (const tag of path) {
        const row = rows.get(tag);
        if (!row) continue;
        const item = nativeMenuItems.get(row);
        if (item && !item.opensSubmenu && !item.nativeDisabled) item.activate(event, "mouse");
        break;
      }
    },
    onPointerDown(event: React.PointerEvent<HTMLElement>) {
      canceledMousePress.current = false;
      openingClick.current = undefined;
      cancelNativeMenuHeldMouse(store, event.nativeEvent);
      props.onPointerDown?.(event);
      canceledMousePress.current =
        event.nativeEvent.pointerType === "mouse" && isNativeEventPrevented(event);
      virtualMouseDown.current = enableHeldMouse && !disabled && !canceledMousePress.current &&
        isVirtualMouseDown(event.nativeEvent);
      if (enableHeldMouse && !disabled && !canceledMousePress.current) {
        opening.current = startNativeMenuHeldMouse(store, event);
        openingClick.current = opening.current?.sample;
      }
    },
    onPointerUp(event: React.PointerEvent<HTMLElement>) {
      props.onPointerUp?.(event);
      const held = takeNativeMenuHeldRelease(store, event.nativeEvent);
      if (held?.trigger === event.currentTarget) openingClick.current = event.nativeEvent;
    },
    onPointerCancel(event: React.PointerEvent<HTMLElement>) {
      canceledMousePress.current = false;
      virtualMouseDown.current = false;
      cancelNativeMenuHeldMouse(store, event.nativeEvent);
      props.onPointerCancel?.(event);
    },
  }), [disabled, enableHeldMouse, store]);
  const allowsClick = useStableCallback((event: React.MouseEvent) => {
    // Pressability delivers activation in a separate event from the pointer down.
    const canceled = canceledMousePress.current;
    canceledMousePress.current = false;
    const virtual = virtualMouseDown.current;
    virtualMouseDown.current = false;
    const sample = openingClick.current;
    const native = event.nativeEvent;
    const responder = responderOpening.current;
    const end = native as unknown as Partial<TouchSample>;
    if (responder && end.touches?.length === 0 && end.changedTouches?.length === 1 &&
        end.identifier === responder.start.identifier && end.target === responder.start.target &&
        typeof end.timestamp === "number" && end.timestamp >= responder.start.timestamp) return false;
    // Android can end the compatibility responder and then send a pointer click for the same press.
    if (sample && matchesOpeningMouseResponder(opening.current?.sample, latestTouchStart.current, native)) {
      return false;
    }
    openingClick.current = undefined;
    const pointerType = (native as PointerEvent).pointerType;
    // The responder activation is separate from pointer down. Keep its original payload
    // and carry the classification to MenuStore and the initial focus handler by identity.
    if (virtual && (!pointerType || pointerType === "mouse") && !isNativeEventPrevented(event)) {
      virtualMouseActivations.add(native);
    }
    return !matchesNativeMenuMouseClick(native, sample) && (!canceled || isNativeMenuKeyboardPress(native));
  });
  return { trackPointerPress, allowsClick };
}

export function useNativeMenuOpenMethod(open: boolean, filterable: boolean) {
  const mouse = useFilterMousePress(filterable);
  const [openMethod, setOpenMethod] = React.useState<InteractionType | null>(null);
  const pointerType = React.useRef<string | undefined>(undefined);
  const onPointerDown = useStableCallback((event: React.PointerEvent) => {
    pointerType.current = event.nativeEvent.pointerType;
  });
  const onPointerCancel = useStableCallback(() => {
    pointerType.current = undefined;
  });
  const onClick = useStableCallback((event: React.MouseEvent) => {
    const native = event.nativeEvent;
    const responderMouse = mouse.takeMouse(event);
    const pointer = (native as PointerEvent).pointerType || pointerType.current || responderMouse;
    pointerType.current = undefined;
    if (pointer === "touch" || (!pointer && Array.isArray((native as unknown as TouchEvent).changedTouches))) {
      touchPresses.add(native);
    }
    if (!open) {
      setOpenMethod(getNativeMenuPressType(native, pointer));
    }
  });
  useValueChanged(open, (previous) => {
    if (previous && !open) {
      setOpenMethod(null);
    }
  });
  const triggerProps = React.useMemo(
    () => ({ ...mouse.touchProps, onClick, onPointerDown, onPointerCancel }),
    [mouse, onClick, onPointerDown, onPointerCancel],
  );
  return { openMethod, triggerProps };
}
`,
);
