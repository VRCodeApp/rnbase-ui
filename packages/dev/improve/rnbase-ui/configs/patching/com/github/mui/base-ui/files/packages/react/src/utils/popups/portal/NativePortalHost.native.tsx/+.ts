import { createModule } from "#patch";

export default createModule(
  "Register mounted native portal destinations and coordinate their overlays.",
  `"use client";

import * as React from "react";
import { useIsoLayoutEffect } from "@base-ui/utils/useIsoLayoutEffect";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { recordNativeMouseRelease } from "./nativeReleaseLeave.native";
import {
  Dimensions,
  findNodeHandle,
  Platform,
  StyleSheet,
  TurboModuleRegistry,
  View,
  type GestureResponderEvent,
  type KeyDownEvent,
  type PointerEvent,
  type TurboModule,
  type ViewProps,
} from "react-native";
import { isNativeEventPrevented } from "../../../internals/nativeEventPrevented.native";
import { getNativeMouseModifiers, getNativePrimaryPressRoute, isNativePrimaryResponderClick, isNativeNonPrimaryMousePress, isNativeNonPrimaryMouseRelease } from "../../../internals/nativeMouseModifiers.native";
import { createChangeEventDetails } from "../../../internals/createBaseUIEventDetails";
import { measureNativeRect } from "../../../internals/useNativeAnchoredLayout.native";
import { NativeAccessibilityBoundary } from "../../../internals/NativeAccessibilityBoundary.native";
import { hasNativeUnfocusedEscape, NativeToastKeyboardHost } from "../../../internals/NativeHardwareKeyScope.native";
import {
  captureNativeOverlayBlur,
  captureNativeOverlayFocus,
  getNativeFocusTarget,
  getPreviousNativeOverlayFocus,
  recordNativePopupMouseOpener,
  NativeOverlayFocusContext,
  type NativeFocusTarget,
  type NativeOverlayFocusScope,
} from "../focus/NativeOverlayFocusContext.native";
import type { PopupInteractionStore } from "../types";
import {
  dismissNativeKeyboardEscape,
  dismissNativeOutside,
  getNativeDismissalLayer,
  getNativeDismissalStore,
  getNativePositionerStore,
  NativeAccessibilityActivationContext,
  nativePressScopeOf,
  nativeOverlayDescendantContains,
  nativeOverlayOwnsStore,
  registerNativeMouseScope,
  subscribeToNativeDismissalLayer,
} from "./NativeOverlayLayer.native";

const TAP_DISTANCE = 8;
const DISMISS_TOUCH_DRAG_DISTANCE = 10;
// Match the total gutter allowed by the browser's anchored popup scroll lock.
const VIEWPORT_WIDTH_TOLERANCE = 20;

const scrollBoundaries = new WeakSet<object>();
const scrollContacts = new WeakMap<HTMLElement, { count: number; release: () => void }>();

function registerScrollBoundary(view: React.ComponentRef<typeof View> | null) {
  if (view) scrollBoundaries.add(view);
}

const scrollBoundaryProps = Platform.OS === "ios"
  ? { ref: registerScrollBoundary, collapsable: false }
  : undefined;

function holdNativePortalScrollForTouch(target: HTMLElement) {
  let hasScrollView = false;
  let boundary: HTMLElement | undefined;
  for (let host = target.parentElement; host; host = host.parentElement) {
    if (host.tagName === "RN:ScrollView") hasScrollView = true;
    if (hasScrollView && scrollBoundaries.has(host)) {
      boundary = host;
      hasScrollView = false;
    }
  }
  if (!boundary) return undefined;

  let contact = scrollContacts.get(boundary);
  if (!contact) {
    const manager = Reflect.get(globalThis, "nativeFabricUIManager") as
      | {
          findShadowNodeByTag_DEPRECATED?: (tag: number) => object | null;
          setIsJSResponder?: (node: object, enabled: boolean, blockNativeResponder: boolean) => void;
        }
      | undefined;
    const tag = findNodeHandle(boundary as unknown as React.Component);
    const node = tag == null ? null : manager?.findShadowNodeByTag_DEPRECATED?.(tag);
    if (!node || !manager?.setIsJSResponder) return undefined;

    // iOS Fabric ScrollView checks its native ancestors before taking a pan.
    // Mark a host-owned ancestor so the actual control retains its native interaction.
    const setResponder = manager.setIsJSResponder.bind(manager, node);
    setResponder(true, true);
    contact = { count: 0, release: () => setResponder(false, true) };
    scrollContacts.set(boundary, contact);
  }
  const heldBoundary = boundary;
  const heldContact = contact;
  heldContact.count += 1;
  return () => {
    heldContact.count -= 1;
    if (heldContact.count === 0) {
      scrollContacts.delete(heldBoundary);
      heldContact.release();
    }
  };
}

type ScrollHold = TurboModule & {
  hold: (viewTag: number) => void;
  release: (viewTag: number) => void;
};

function holdAndroidScrollForTouch(target: HTMLElement) {
  const module = TurboModuleRegistry.get<ScrollHold>("RnbaseScrollHold");
  const tag = findNodeHandle(target as unknown as React.Component);
  if (!module || tag == null) return undefined;
  module.hold(tag);
  return () => module.release(tag);
}

export function useNativePortalTouchScrollLock(
  owner: PopupInteractionStore,
  enabled: boolean,
  cutout: HTMLElement | null,
  positioner: HTMLElement | null,
) {
  const positionerFor = React.useCallback(
    (active: PopupInteractionStore) => active === owner ? positioner : null,
    [owner, positioner],
  );
  return useNativeCutoutTouchScrollLock(enabled, cutout, positionerFor);
}

export function useNativeCutoutTouchScrollLock(
  enabled: boolean,
  cutout: HTMLElement | null,
  positionerFor: (active: PopupInteractionStore) => HTMLElement | null,
) {
  const held = React.useRef<{ id: number; release: () => void } | null>(null);
  const release = useStableCallback(() => {
    const previous = held.current;
    held.current = null;
    previous?.release();
  });
  useIsoLayoutEffect(() => release, [enabled, cutout, positionerFor, release]);

  function finish(event: React.TouchEvent<HTMLElement>) {
    const contact = held.current;
    if (contact && Array.from(event.nativeEvent.changedTouches).some((touch) => touch.identifier === contact.id)) {
      release();
    }
  }

  if ((Platform.OS !== "ios" && Platform.OS !== "android") || !enabled) return undefined;
  return {
    onTouchStartCapture(event: React.TouchEvent<HTMLElement>) {
      const { touches, changedTouches } = event.nativeEvent;
      if (held.current || touches.length !== 1 || changedTouches.length !== 1) return;
      const active = getNativeDismissalStore();
      const positioner = active && positionerFor(active);
      if (!positioner || nativePortalContains(positioner, event.currentTarget) ||
          nativePortalContains(positioner, event.target)) return;

      const viewportWidth = Dimensions.get("window").width;
      const popupWidth = positioner?.offsetWidth ?? 0;
      if (!(viewportWidth > 0 && popupWidth > 0 && popupWidth >= viewportWidth - VIEWPORT_WIDTH_TOLERANCE)) return;

      const releaseScroll = Platform.OS === "android"
        ? holdAndroidScrollForTouch(event.currentTarget)
        : holdNativePortalScrollForTouch(event.currentTarget);
      if (releaseScroll) held.current = { id: changedTouches[0].identifier, release: releaseScroll };
    },
    onTouchEndCapture: finish,
    onTouchCancelCapture: finish,
  };
}

type PortalEntry = {
  key: string;
  node: React.ReactNode;
  store?: PopupInteractionStore | undefined;
  modal: boolean;
  visible: boolean;
};

type InsideElements = () => Array<Element | null | undefined>;

export const NativePortalAccessibilityContext = React.createContext<{
  store: PopupInteractionStore | undefined;
  registerInside: (get: InsideElements) => () => void;
  refreshInside: () => void;
} | null>(null);

type PortalInput =
  | { kind: "touchStart"; event: GestureResponderEvent }
  | { kind: "pointerOver"; event: PointerEvent };

type PointerRelease = (event: PointerEvent, owner: PopupInteractionStore | undefined) => void;
type PointerReleaseCapture = (event: PointerEvent["nativeEvent"] | undefined) => void;
type PointerMoveListener = (event: PointerEvent["nativeEvent"], scope: {
  locallyRouted: boolean;
  host: NativeFocusTarget | null;
  target: NativeFocusTarget | null;
  prevented: boolean;
}) => void;
const routedPointerMoves = new WeakSet<PointerEvent["nativeEvent"]>();

type PortalFocusEvent = Parameters<NonNullable<ViewProps["onFocus"]>>[0];
type AcceptedFocusListener = (
  event: PortalFocusEvent,
  owner: PopupInteractionStore | undefined,
  previousOwner: PopupInteractionStore | undefined,
) => void;

function createDestination() {
  const slots = new Map<string, PortalEntry>();
  const accessibilityRoots = new Map<string, Element>();
  const insideElements = new Map<string, InsideElements>();
  const childHosts = new Set<(store: PopupInteractionStore) => boolean>();
  const listeners = new Set<() => void>();
  const inputListeners = new Set<(input: PortalInput) => void>();
  const pointerReleases = new WeakMap<object, {
    release: PointerRelease;
    capture: PointerReleaseCapture | undefined;
  }>();
  const nextMouseReleases = new Set<PointerRelease>();
  const pointerListeners = new Set<PointerMoveListener>();
  const focusListeners = new Set<(event: PortalFocusEvent) => void>();
  const acceptedFocusListeners = new Set<AcceptedFocusListener>();
  let focusedOwner: PopupInteractionStore | undefined;
  let entries: Array<PortalEntry & { accessibilityHidden: boolean }> = [];

  function update(slotsChanged: boolean) {
    const ordered = Array.from(slots.values());
    const modalIndex = ordered.findLastIndex((entry) => entry.modal);
    const modal = ordered[modalIndex];
    const inside = modal && insideElements.get(modal.key)?.();
    const next = ordered.map((entry, index) => {
      // A descendant ref cannot safely exempt its enclosing entry and other children.
      const root = accessibilityRoots.get(entry.key);
      // A popup's other portals are part of it, such as the list under a later portal of the same Select.
      const exempt = entry.visible && ((modal?.store != null && entry.store === modal.store) ||
        (!entry.modal && root != null && inside?.includes(root)));
      return { ...entry, accessibilityHidden: index < modalIndex && !exempt };
    });
    if (!slotsChanged && !next.some((entry, index) =>
      entry.accessibilityHidden !== entries[index]?.accessibilityHidden
    )) return;
    entries = next;
    listeners.forEach((onChange) => onChange());
  }

  return {
    registerInside(key: string, get: InsideElements) {
      insideElements.set(key, get);
      update(false);
      return () => {
        if (insideElements.get(key) === get) {
          insideElements.delete(key);
          update(false);
        }
      };
    },
    refreshInside: () => update(false),
    setAccessibilityRoot(key: string, node: Element | null) {
      if (node == null) accessibilityRoots.delete(key);
      else accessibilityRoots.set(key, node);
      update(false);
    },
    subscribeToInput(listener: (input: PortalInput) => void) {
      inputListeners.add(listener);
      return () => {
        inputListeners.delete(listener);
      };
    },
    notifyInput(input: PortalInput) {
      inputListeners.forEach((listener) => listener(input));
    },
    subscribeToUnderlayFocus(listener: (event: PortalFocusEvent) => void) {
      focusListeners.add(listener);
      return () => {
        focusListeners.delete(listener);
      };
    },
    notifyUnderlayFocus(event: PortalFocusEvent) {
      focusListeners.forEach((listener) => listener(event));
    },
    subscribeToAcceptedFocus(listener: AcceptedFocusListener) {
      acceptedFocusListeners.add(listener);
      return () => {
        acceptedFocusListeners.delete(listener);
      };
    },
    notifyAcceptedFocus(event: PortalFocusEvent, owner?: PopupInteractionStore) {
      const previousOwner = focusedOwner;
      focusedOwner = owner;
      acceptedFocusListeners.forEach((listener) => listener(event, owner, previousOwner));
    },
    subscribe(onChange: () => void) {
      listeners.add(onChange);
      return () => {
        listeners.delete(onChange);
      };
    },
    snapshot: () => entries,
    containsStore(store: PopupInteractionStore): boolean {
      if (entries.some((entry) => entry.store === store)) return true;
      for (const contains of childHosts) {
        if (contains(store)) return true;
      }
      return false;
    },
    attachChild(contains: (store: PopupInteractionStore) => boolean) {
      childHosts.add(contains);
      return () => { childHosts.delete(contains); };
    },
    watchNextMouseRelease(listener: PointerRelease) {
      nextMouseReleases.add(listener);
      return () => { nextMouseReleases.delete(listener); };
    },
    notifyMouseRelease(event: PointerEvent, owner: PopupInteractionStore | undefined) {
      if (!nextMouseReleases.size) return;
      const listeners = [...nextMouseReleases];
      nextMouseReleases.clear();
      if (!isNativeEventPrevented(event)) {
        for (const listener of listeners) listener(event, owner);
      }
    },
    watchPointerRelease(opening: object, release: PointerRelease, capture?: PointerReleaseCapture) {
      pointerReleases.set(opening, { release, capture });
      return () => { pointerReleases.delete(opening); };
    },
    hasPointerRelease(opening: object) {
      return pointerReleases.has(opening);
    },
    takePointerRelease(opening: object, event?: PointerEvent["nativeEvent"]) {
      const watcher = pointerReleases.get(opening);
      pointerReleases.delete(opening);
      watcher?.capture?.(event);
      return watcher?.release;
    },
    subscribePointerMove(listener: PointerMoveListener) {
      pointerListeners.add(listener);
      return () => { pointerListeners.delete(listener); };
    },
    publishPointerMove(event: PointerEvent) {
      const sample = event.nativeEvent;
      // The first bubbling host owns the target's local pointer stream.
      const locallyRouted = !routedPointerMoves.has(sample);
      routedPointerMoves.add(sample);
      if (pointerListeners.size === 0) return;
      const scope = {
        locallyRouted,
        host: getNativeFocusTarget(event.currentTarget),
        target: getNativeFocusTarget(event.target),
        prevented: isNativeEventPrevented(event),
      };
      for (const listener of pointerListeners) listener(sample, scope);
    },
    set(entry: PortalEntry) {
      if (entry.visible && slots.get(entry.key)?.visible === false) {
        slots.delete(entry.key);
      }
      slots.set(entry.key, entry);
      update(true);
    },
    remove(key: string) {
      if (slots.delete(key)) {
        update(true);
      }
    },
  };
}

type PortalDestination = ReturnType<typeof createDestination>;
export interface PortalHostHandle {
  readonly destination: PortalDestination;
}
export type NativePortalContainer =
  | PortalHostHandle
  | React.RefObject<PortalHostHandle | null>
  | null;
export type PortalContextBridge = (children: React.ReactNode) => React.ReactNode;

export const NativePortalDestinationContext = React.createContext<PortalDestination | null>(null);

export function nativePortalContains(element: unknown, target: NativeFocusTarget) {
  const host = getNativeFocusTarget(element);
  if (!host) return false;
  if (host.contains?.(target)) return true;
  for (let node = target; node; node = node.parentElement as typeof target) {
    if (node === host) return true;
  }
  return false;
}

export function useAcceptedNativePortalFocusOut(
  store: PopupInteractionStore,
  enabled: boolean,
  directlyOwnsFocus: (target: NativeFocusTarget) => boolean,
  isFocusHandoff?: (owner: PopupInteractionStore | undefined, target: NativeFocusTarget) => boolean,
) {
  const destination = React.useContext(NativePortalDestinationContext);
  const onFocus = useStableCallback<AcceptedFocusListener>((event, owner, previousOwner) => {
    if (!store.select("open")) return;
    const previous = getPreviousNativeOverlayFocus(event);
    const target = getNativeFocusTarget(event.target);
    const ownsFocus = (host: NativeFocusTarget, portalOwner: PopupInteractionStore | undefined) =>
      nativeOverlayOwnsStore(store, portalOwner) ||
      directlyOwnsFocus(host) ||
      nativeOverlayDescendantContains(store, (element) => nativePortalContains(element, host));
    if (previous && target && ownsFocus(previous, previousOwner) &&
        !ownsFocus(target, owner) && !isFocusHandoff?.(owner, target)) {
      store.setOpen(false, createChangeEventDetails("focus-out", event.nativeEvent as unknown as FocusEvent));
    }
  });
  React.useLayoutEffect(() => {
    if (Platform.OS === "android" && enabled) {
      return destination?.subscribeToAcceptedFocus(onFocus);
    }
    return undefined;
  }, [destination, enabled, onFocus]);
}

const hostListeners = new Set<() => void>();
// Capture visits every enclosing host. Only the nearest one can act for a nested destination.
const clickDestinations = new WeakMap<object, PortalDestination>();
const portalEvents = new WeakMap<object, PopupInteractionStore>();
const backdropEvents = new WeakSet<object>();

export function subscribeToNativePortalHosts(listener: () => void) {
  hostListeners.add(listener);
  return () => {
    hostListeners.delete(listener);
  };
}

function notifyPortalHostsChanged() {
  hostListeners.forEach((listener) => listener());
}

export function markNativeBackdropEvent(event: { nativeEvent: object }) {
  backdropEvents.add(event.nativeEvent);
}

export function isNativeBackdropEvent(event: object) {
  return backdropEvents.has(event);
}

export function markNativePortalEvent(
  event: { nativeEvent: object },
  store: PopupInteractionStore,
  capture = false,
) {
  // Click ownership is captured from outer to inner. Bubble handlers mark from inner to outer.
  if (capture || !portalEvents.has(event.nativeEvent)) {
    portalEvents.set(event.nativeEvent, store);
  }
}

export function markNativePortalTouch(event: GestureResponderEvent, store: PopupInteractionStore) {
  markNativePortalEvent(event, store);
}

type DismissalLayer = NonNullable<ReturnType<typeof getNativeDismissalLayer>>;
type PortalClick = Parameters<NonNullable<ViewProps["onClick"]>>[0];

function isMousePointer(sample: Partial<PointerEvent["nativeEvent"]>) {
  return sample.pointerType === "mouse" || sample.pointerType === "pen";
}

function matchesTouchStart(sample: PointerEvent["nativeEvent"], x: number, y: number, time: number) {
  return sample.pageX === x && sample.pageY === y &&
    (!("timestamp" in sample) || sample.timestamp === time);
}

function pressOwner(event: { nativeEvent: object; target: unknown }, sample = event.nativeEvent) {
  const portaled = portalEvents.get(sample);
  const inline = getNativePositionerStore(event.target);
  // A portal marks its whole surface. Its inline child owns hits within the
  // child's positioner, including when the physical target is the positioner.
  return portaled && !nativeOverlayOwnsStore(portaled, inline) ? portaled : inline;
}

function isAnchorTarget(
  layer: DismissalLayer,
  target: unknown,
  point?: { clientX?: number; clientY?: number },
) {
  const anchor = layer.store.select("anchorElement");
  if (!anchor) return false;
  if (anchor === target || anchor.contains?.(target as Node)) return true;
  // A disabled reference can give its hit to an ancestor. Only the part of
  // that ancestor covered by the reference belongs to the reference.
  if (point?.clientX == null || point.clientY == null || !(target as Node | null)?.contains?.(anchor)) return false;
  const rect = anchor.getBoundingClientRect?.();
  return rect != null && point.clientX >= rect.left && point.clientX < rect.right &&
    point.clientY >= rect.top && point.clientY < rect.bottom;
}

export interface PortalHostProps extends ViewProps {
  onFocusCapture?: ViewProps["onFocus"];
  onBlurCapture?: ViewProps["onBlur"];
  onKeyDownCapture?: (event: KeyDownEvent) => void;
}

/** Application-level native portal destination. Its overlay surface ignores empty space. */
export const PortalHost = React.forwardRef(function PortalHost(
  {
    children,
    style,
    onFocusCapture,
    onBlurCapture,
    onKeyDownCapture,
    onKeyDown,
    onPointerDownCapture,
    onPointerDown,
    onPointerUpCapture,
    onPointerUp,
    onPointerCancelCapture,
    onClickCapture,
    onClick,
    onPointerOver,
    onPointerMove,
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    onTouchCancel,
    ...props
  }: PortalHostProps,
  ref: React.ForwardedRef<PortalHostHandle>,
) {
  const parentDestination = React.useContext(NativePortalDestinationContext);
  const [destination] = React.useState(createDestination);
  React.useLayoutEffect(
    () => parentDestination?.attachChild(destination.containsStore),
    [parentDestination, destination],
  );
  const registerSurface = React.useCallback(
    (view: React.ComponentRef<typeof View> | null) => registerNativeMouseScope(view, destination),
    [destination],
  );
  const registerUnderlay = React.useCallback((view: React.ComponentRef<typeof View> | null) => {
    if (Platform.OS === "ios") registerScrollBoundary(view);
    return registerSurface(view);
  }, [registerSurface]);
  const entries = React.useSyncExternalStore(destination.subscribe, destination.snapshot);
  const openModal = entries.findLastIndex((entry) => entry.modal);
  const focusScope = React.useRef<NativeOverlayFocusScope>({
    focused: null,
    interactions: 0,
  });
  React.useImperativeHandle(ref, () => ({ destination }), [destination]);
  React.useLayoutEffect(() => {
    if (!ref) {
      return undefined;
    }
    // Publish after the imperative ref attaches or clears, including forwarded callback refs.
    notifyPortalHostsChanged();
    return notifyPortalHostsChanged;
  }, [ref]);

  const touch = React.useRef<{
    x: number;
    y: number;
    timestamp: number;
    identifier: GestureResponderEvent["nativeEvent"]["identifier"];
    layer: DismissalLayer;
    store: PopupInteractionStore;
    anchor: Element | null;
    triggerId?: string | undefined;
    dismissOnDrag: boolean;
    inside: boolean;
    insideStore?: PopupInteractionStore | undefined;
  } | null>(null);

  const pointer = React.useRef<{
    sample: PointerEvent["nativeEvent"];
    layer: DismissalLayer | undefined;
    triggerId?: string | undefined;
    inside: boolean;
    accepted: boolean;
    capturedDown?: PointerEvent | undefined;
    release: "pending" | "blocked" | "completed";
  } | null>(null);
  const releases = React.useRef(new WeakMap<object, PointerRelease>());
  const clickLayers = React.useRef(new WeakMap<object, {
    layer: NonNullable<DismissalLayer>;
    triggerId?: string | undefined;
    throughChild: boolean;
  }>());

  function dismissAfterPress(
    layer: NonNullable<DismissalLayer>,
    triggerId: string | undefined,
    event: MouseEvent | TouchEvent,
    owner: PopupInteractionStore | undefined,
    enclosingSurface = false,
  ) {
    if (triggerId === undefined) {
      dismissNativeOutside(layer.store, event, undefined, owner, enclosingSurface);
      return;
    }
    // A controlled Popover can be moved by the outside control's own activation.
    // Let that commit land before dismissing the trigger that was active at press time.
    requestAnimationFrame(() => {
      if (layer === getNativeDismissalLayer() && triggerId === layer.outsidePressTriggerId?.()) {
        dismissNativeOutside(layer.store, event, undefined, owner, enclosingSurface);
      }
    });
  }

  const parentActivation = React.useContext(NativeAccessibilityActivationContext);
  // The same outside rules as a click that no pointer made.
  const announceActivation = useStableCallback(
    (target: unknown, owner: PopupInteractionStore | undefined) => {
      const layer = hostedOrInlineLayer() ?? getNativeDismissalLayer(destination.containsStore);
      if (!layer) return parentActivation?.(target, owner);
      const triggerId = layer.outsidePressTriggerId?.();
      return (sample: object) => {
        if (layer !== getNativeDismissalLayer() || isAnchorTarget(layer, target)) return;
        if (owner) portalEvents.set(sample, owner);
        dismissAfterPress(layer, triggerId, sample as MouseEvent, pressOwner({ nativeEvent: sample, target }));
      };
    },
  );

  function hostedLayer() {
    const hosted = destination.snapshot();
    // An inline overlay shares the portal entry of its nearest hosted ancestor.
    return getNativeDismissalLayer((candidate) => hosted.some((entry) => entry.store === candidate));
  }

  function hostedOrInlineLayer() {
    return hostedLayer() ?? getNativeDismissalLayer(
      (store) => nativePressScopeOf(store.select("positionerElement")) === destination,
    );
  }
  const hoverEscapeId = React.useSyncExternalStore(
    subscribeToNativeDismissalLayer,
    () => hostedLayer()?.hoverEscapeId,
  );
  const unfocusedEscapeId = React.useSyncExternalStore(
    subscribeToNativeDismissalLayer,
    () => hasNativeUnfocusedEscape ? hostedOrInlineLayer()?.unfocusedEscapeId : undefined,
  );

  function handleKeyDown(event: KeyDownEvent) {
    onKeyDown?.(event);
    const native = event.nativeEvent as KeyDownEvent["nativeEvent"] & {
      rnbaseHoverEscape?: number;
      rnbaseWindowEscape?: number;
    };
    if (native.rnbaseHoverEscape == null && native.rnbaseWindowEscape == null) return;
    const layer = native.rnbaseWindowEscape != null ? hostedOrInlineLayer() : hostedLayer();
    if (layer && (
      (native.rnbaseHoverEscape != null && layer.hoverEscapeId === native.rnbaseHoverEscape) ||
      (native.rnbaseWindowEscape != null && layer.unfocusedEscapeId === native.rnbaseWindowEscape)
    )) {
      dismissNativeKeyboardEscape(event as unknown as React.KeyboardEvent, layer.store,
        native.rnbaseWindowEscape == null ? undefined : (store) =>
          destination.snapshot().some((entry) => entry.store === store) ||
          nativePressScopeOf(store.select("positionerElement")) === destination);
    }
  }

  function handlePointerDownCapture(event: PointerEvent) {
    onPointerDownCapture?.(event);
    const { nativeEvent } = event;
    if (pointer.current) destination.takePointerRelease(pointer.current.sample);
    if (!isMousePointer(nativeEvent)) {
      pointer.current = null;
      return;
    }
    const layer = hostedOrInlineLayer();
    pointer.current = {
      sample: nativeEvent, layer, triggerId: layer?.outsidePressTriggerId?.(),
      inside: false, accepted: false, release: "pending",
    };
    if (nativeEvent.button === 0 && layer) {
      // A child can stop the down from bubbling while the same native click still completes.
      // Keep its final cancellation state until the host sees the down or the gesture ends.
      event.persist?.();
      pointer.current.capturedDown = event;
    }
    const start = touch.current;
    if (start && matchesTouchStart(nativeEvent, start.x, start.y, start.timestamp)) {
      touch.current = null;
    }
  }

  function handlePointerDown(event: PointerEvent) {
    onPointerDown?.(event);
    const press = pointer.current;
    if (!press || press.sample !== event.nativeEvent || !press.layer) return;
    press.capturedDown = undefined;
    if (press.sample.button !== 0 || isNativeEventPrevented(event)) return;

    const { layer } = press;
    const owner = pressOwner(event);
    press.inside = owner === layer.store || isAnchorTarget(layer, event.target, event.nativeEvent);
    press.accepted = true;
    if (!press.inside && layer === getNativeDismissalLayer() &&
        layer.outsideMousePhase?.() === "pointerdown") {
      dismissNativeOutside(layer.store, event.nativeEvent as unknown as MouseEvent, undefined, owner);
    }
  }

  function handlePointerUpCapture(event: PointerEvent) {
    onPointerUpCapture?.(event);
    recordNativeMouseRelease(event.nativeEvent);
    const press = pointer.current;
    if (press && press.sample.pointerId === event.nativeEvent.pointerId) {
      // A release stopped before it bubbles cannot authorize a later native click.
      press.release = "blocked";
      if (press.sample.button === event.nativeEvent.button && press.sample.pointerType === event.nativeEvent.pointerType) {
        // Consume the contact in capture even when a descendant stops the release in bubble.
        const listener = destination.takePointerRelease(press.sample, event.nativeEvent);
        if (listener) releases.current.set(event.nativeEvent, listener);
      }
    }
  }

  function handlePointerUp(event: PointerEvent) {
    onPointerUp?.(event);
    if (event.nativeEvent.pointerType === "mouse") {
      destination.notifyMouseRelease(event, portalEvents.get(event.nativeEvent));
    }
    const release = releases.current.get(event.nativeEvent);
    if (release) {
      releases.current.delete(event.nativeEvent);
      if (!isNativeEventPrevented(event)) release(event, portalEvents.get(event.nativeEvent));
    }
    const press = pointer.current;
    if (!press || press.sample.pointerId !== event.nativeEvent.pointerId || !press.layer) return;
    if (press.capturedDown?.target !== event.target || press.sample.button !== event.nativeEvent.button ||
        press.sample.pointerType !== event.nativeEvent.pointerType) press.capturedDown = undefined;
    // A cancelled or secondary press stays ineligible, even if the click reports button zero.
    press.release = isNativeEventPrevented(event) ? "blocked" : "completed";
    press.inside ||= pressOwner(event) === press.layer.store ||
      isAnchorTarget(press.layer, event.target, event.nativeEvent);
  }

  function handlePointerCancelCapture(event: PointerEvent) {
    onPointerCancelCapture?.(event);
    const press = pointer.current;
    if (press && press.sample.pointerId === event.nativeEvent.pointerId &&
        press.sample.pointerType === event.nativeEvent.pointerType) {
      destination.takePointerRelease(press.sample, event.nativeEvent);
      pointer.current = null;
    }
  }

  function handleClickCapture(event: PortalClick) {
    focusScope.current.interactions += 1;
    onClickCapture?.(event);
    clickDestinations.set(event.nativeEvent, destination);
    const sample = event.nativeEvent as Partial<PointerEvent["nativeEvent"]>;
    if (sample.pointerType != null || sample.pointerId != null ||
        pointer.current?.release === "pending" || touch.current) return;
    pointer.current = null;
    const direct = hostedOrInlineLayer();
    const layer = direct ?? getNativeDismissalLayer(destination.containsStore);
    if (layer) {
      clickLayers.current.set(event.nativeEvent, {
        layer, triggerId: layer.outsidePressTriggerId?.(), throughChild: !direct,
      });
    }
  }

  function handleClick(event: PortalClick) {
    onClick?.(event);
    const sample = event.nativeEvent as Partial<PointerEvent["nativeEvent"]>;
    const press = pointer.current;
    const matchesPress = press && press.sample.pointerId === sample.pointerId;
    if (matchesPress) pointer.current = null;
    if (isNativeEventPrevented(event)) return;

    // Native pointer-backed clicks carry a pointer identity, including when detail is zero.
    // Android ViewGroup activation sends a separate click without pointer fields.
    const mousePointer = isMousePointer(sample);
    // When down never bubbled here, require a completed click on its original target.
    // Cancellation, retargeting and layer replacement still disqualify the gesture.
    const down = mousePointer && matchesPress ? press.capturedDown : undefined;
    const stoppedDown = down && press?.release === "completed" && down.target === event.target &&
      sample.button === 0 && sample.pointerType === press.sample.pointerType && !isNativeEventPrevented(down)
      ? down.nativeEvent : undefined;
    if (Platform.OS === "android" && matchesPress && press.layer && press.release === "completed" &&
        (press.accepted || stoppedDown) && sample.button === 0 && sample.pointerType === "mouse" &&
        press.sample.target === sample.target) {
      recordNativePopupMouseOpener(focusScope.current, press.layer.store.select("positionerElement"), event.target);
    }
    const activation = clickLayers.current.get(event.nativeEvent);
    const inScope = !activation?.throughChild || clickDestinations.get(event.nativeEvent) === destination;
    const layer = mousePointer && matchesPress
      ? ((press.accepted || stoppedDown) && press.release !== "blocked" && !press.inside ? press.layer : undefined)
      : inScope ? activation?.layer : undefined;
    // An activation without a pointer has no pointer-down phase to dismiss in.
    if (!layer || layer !== getNativeDismissalLayer() ||
        (mousePointer && layer.outsideMousePhase?.() !== (stoppedDown ? "pointerdown" : "click")) ||
        isAnchorTarget(layer, event.target, sample)) return;
    const dismissEvent = stoppedDown ?? event.nativeEvent;
    const owner = pressOwner(event, dismissEvent);
    // A click on the enclosing surface can dismiss a modal. A control whose
    // click merely bubbles through this surface still needs the owning backdrop.
    const enclosingSurface = !mousePointer && event.target != null && event.target === event.currentTarget;
    const triggerId = mousePointer && matchesPress ? press.triggerId : activation?.triggerId;
    dismissAfterPress(layer, triggerId, dismissEvent as unknown as MouseEvent, owner, enclosingSurface);
  }

  function handleTouchStart(event: GestureResponderEvent) {
    focusScope.current.interactions += 1;
    onTouchStart?.(event);
    destination.notifyInput({ kind: "touchStart", event });
    touch.current = null;
    const layer = hostedOrInlineLayer();
    const store = layer?.store;
    const { pageX: x, pageY: y, touches, timestamp } = event.nativeEvent;
    if (
      event.defaultPrevented ||
      (pointer.current?.release === "pending" && matchesTouchStart(pointer.current.sample, x, y, timestamp)) ||
      !layer ||
      !store ||
      isNativeBackdropEvent(event.nativeEvent) ||
      (touches?.length ?? 1) !== 1 ||
      (layer.dismissOnTouchDrag && Platform.OS === "android" &&
        isNativeNonPrimaryMousePress(getNativeMouseModifiers(), event))
    ) {
      return;
    }
    const insideStore = pressOwner(event);
    // Stock Android can send a primary mouse down through the touch responder.
    // Honor its configured mouse phase once, even when the caller vetoes dismissal.
    if (Platform.OS === "android" && layer.outsideMousePhase?.() === "pointerdown" &&
        getNativePrimaryPressRoute(getNativeMouseModifiers(), event) === "responder") {
      if (!isAnchorTarget(layer, event.target, { clientX: x, clientY: y })) {
        dismissNativeOutside(store, event.nativeEvent as unknown as MouseEvent, undefined, insideStore);
      }
      return;
    }
    const gesture = {
      x,
      y,
      timestamp,
      identifier: touches?.[0]?.identifier ?? event.nativeEvent.identifier,
      layer,
      store,
      anchor: store.select("anchorElement"),
      triggerId: layer.outsidePressTriggerId?.(),
      dismissOnDrag: layer.dismissOnTouchDrag === true,
      inside: insideStore === store,
      insideStore,
    };
    touch.current = gesture;
    measureNativeRect(gesture.anchor, (anchor) => {
      if (
        anchor &&
        x >= anchor.x &&
        y >= anchor.y &&
        x <= anchor.x + anchor.width &&
        y <= anchor.y + anchor.height
      ) {
        gesture.inside = true;
      }
    });
  }

  function handleTouchMove(event: GestureResponderEvent) {
    onTouchMove?.(event);
    const start = touch.current;
    if (!start?.dismissOnDrag) {
      return;
    }
    const { nativeEvent } = event;
    const contact = nativeEvent.touches[0];
    if (
      event.defaultPrevented ||
      nativeEvent.touches.length !== 1 ||
      contact?.identifier !== start.identifier
    ) {
      touch.current = null;
      return;
    }
    if (
      !start.inside &&
      pressOwner(event) !== start.store &&
      start.anchor === start.store.select("anchorElement") &&
      Math.hypot(contact.pageX - start.x, contact.pageY - start.y) > DISMISS_TOUCH_DRAG_DISTANCE &&
      getNativeDismissalLayer() === start.layer
    ) {
      touch.current = null;
      dismissNativeOutside(start.store, nativeEvent as unknown as TouchEvent);
    }
  }

  function handleTouchEnd(event: GestureResponderEvent) {
    onTouchEnd?.(event);
    // With pointer dispatch off, the Window matches the primary mouse down and release.
    const mouseLayer = Platform.OS === "android" && !pointer.current && !isNativeEventPrevented(event)
      ? hostedOrInlineLayer() : undefined;
    if (mouseLayer && isNativePrimaryResponderClick(getNativeMouseModifiers(), event)) {
      recordNativePopupMouseOpener(focusScope.current, mouseLayer.store.select("positionerElement"), event.target);
    }
    const start = touch.current;
    touch.current = null;
    const { nativeEvent } = event;
    if (
      !start ||
      event.defaultPrevented ||
      (nativeEvent.touches?.length ?? 0) !== 0 ||
      (nativeEvent.changedTouches?.length ?? 1) !== 1 ||
      Math.hypot(nativeEvent.pageX - start.x, nativeEvent.pageY - start.y) >
        (start.dismissOnDrag ? DISMISS_TOUCH_DRAG_DISTANCE : TAP_DISTANCE) ||
      nativeEvent.timestamp - start.timestamp > 600 ||
      (Platform.OS === "android" && isNativeNonPrimaryMouseRelease(getNativeMouseModifiers(), event))
    ) {
      return;
    }
    // Let the target's native press run before considering outside dismissal.
    queueMicrotask(() => {
      const insideStore = pressOwner(event) ?? start.insideStore;
      if (
        !start.inside &&
        insideStore !== start.store &&
        getNativeDismissalLayer() === start.layer &&
        start.anchor === start.store.select("anchorElement")
      ) {
        dismissAfterPress(start.layer, start.triggerId, nativeEvent as unknown as TouchEvent, insideStore);
      }
    });
  }

  const focusEvents = {
    onFocusCapture(event: Parameters<NonNullable<PortalHostProps["onFocus"]>>[0]) {
      // The underlay or portal entry below identifies the destination before dispatch.
      captureNativeOverlayFocus(focusScope.current, event);
      onFocusCapture?.(event);
    },
    onBlurCapture(event: Parameters<NonNullable<PortalHostProps["onBlur"]>>[0]) {
      captureNativeOverlayBlur(focusScope.current, event);
      onBlurCapture?.(event);
    },
    onKeyDownCapture(event: KeyDownEvent) {
      focusScope.current.interactions += 1;
      onKeyDownCapture?.(event);
    },
  };

  return (
    <NativeAccessibilityActivationContext.Provider value={announceActivation}>
    <NativePortalDestinationContext.Provider value={destination}>
      <NativeToastKeyboardHost
        {...props}
        {...focusEvents}
        toastShortcutsEnabled={openModal < 0}
        hoverEscapeId={hoverEscapeId}
        unfocusedEscapeId={unfocusedEscapeId}
        onKeyDown={handleKeyDown}
        style={[styles.root, style]}
        onPointerDownCapture={handlePointerDownCapture}
        onPointerDown={handlePointerDown}
        onPointerUpCapture={handlePointerUpCapture}
        onPointerUp={handlePointerUp}
        onPointerCancelCapture={handlePointerCancelCapture}
        onClickCapture={handleClickCapture}
        onClick={handleClick}
        onPointerOver={(event) => {
          onPointerOver?.(event);
          destination.notifyInput({ kind: "pointerOver", event });
        }}
        onPointerMove={(event) => {
          onPointerMove?.(event);
          if (!event.defaultPrevented) destination.publishPointerMove(event);
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={(event) => {
          touch.current = null;
          onTouchCancel?.(event);
        }}
      >
        <View
          // The modal accessibility props below make this a native view only while a popup is open.
          // Flattening it again on close would move all app content and drop the returned focus.
          collapsable={false}
          ref={registerUnderlay}
          style={styles.root}
          onFocusCapture={(event: PortalFocusEvent) => {
            destination.notifyAcceptedFocus(event);
            if (!touch.current) destination.notifyUnderlayFocus(event);
          }}
          accessibilityElementsHidden={openModal >= 0 || undefined}
          importantForAccessibility={openModal >= 0 ? "no-hide-descendants" : undefined}
        >
          <NativeOverlayFocusContext.Provider value={focusScope}>
            <NativeAccessibilityBoundary hidden={openModal >= 0}>{children}</NativeAccessibilityBoundary>
          </NativeOverlayFocusContext.Provider>
        </View>
        <View ref={registerSurface} pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.surface]}>
          {entries.map(({ key, node, store, accessibilityHidden }, index) => (
            <View
              key={key}
              {...scrollBoundaryProps}
              pointerEvents="box-none"
              onFocusCapture={(event: PortalFocusEvent) => {
                destination.notifyAcceptedFocus(event, store);
              }}
              accessibilityElementsHidden={accessibilityHidden || undefined}
              importantForAccessibility={accessibilityHidden ? "no-hide-descendants" : undefined}
              style={[StyleSheet.absoluteFill, { zIndex: index }]}
            >
              <NativeAccessibilityBoundary hidden={accessibilityHidden}>{node}</NativeAccessibilityBoundary>
            </View>
          ))}
        </View>
      </NativeToastKeyboardHost>
    </NativePortalDestinationContext.Provider>
    </NativeAccessibilityActivationContext.Provider>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1 },
  surface: { zIndex: 1 },
});
`,
);
