import { createModule } from "#patch";

export default createModule(
  "Register mounted native portal destinations and coordinate their overlays.",
  `"use client";

import * as React from "react";
import {
  StyleSheet,
  View,
  type GestureResponderEvent,
  type KeyDownEvent,
  type PointerEvent,
  type ViewProps,
} from "react-native";
import { measureNativeRect } from "../../../internals/useNativeAnchoredLayout.native";
import { NativeToastKeyboardHost } from "../../../internals/NativeHardwareKeyScope.native";
import {
  getNativeFocusTarget,
  NativeOverlayFocusContext,
  type NativeOverlayFocusScope,
} from "../focus/NativeOverlayFocusContext.native";
import type { PopupInteractionStore } from "../types";
import {
  dismissNativeOutside,
  getNativeDismissalLayer,
} from "./NativeOverlayLayer.native";

const TAP_DISTANCE = 8;
const DISMISS_TOUCH_DRAG_DISTANCE = 10;

type PortalEntry = {
  key: string;
  node: React.ReactNode;
  store?: PopupInteractionStore | undefined;
  modal: boolean;
  visible: boolean;
};

type PortalInput =
  | { kind: "touchStart"; event: GestureResponderEvent }
  | { kind: "pointerOver"; event: PointerEvent };

type PortalFocusEvent = Parameters<NonNullable<ViewProps["onFocus"]>>[0];

function createDestination() {
  const slots = new Map<string, PortalEntry>();
  const listeners = new Set<() => void>();
  const inputListeners = new Set<(input: PortalInput) => void>();
  const pointerListeners = new Set<(event: PointerEvent["nativeEvent"]) => void>();
  const focusListeners = new Set<(event: PortalFocusEvent) => void>();
  let entries: PortalEntry[] = [];

  function update() {
    entries = Array.from(slots.values());
    listeners.forEach((onChange) => onChange());
  }

  return {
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
    subscribe(onChange: () => void) {
      listeners.add(onChange);
      return () => {
        listeners.delete(onChange);
      };
    },
    snapshot: () => entries,
    subscribePointerMove(listener: (event: PointerEvent["nativeEvent"]) => void) {
      pointerListeners.add(listener);
      return () => { pointerListeners.delete(listener); };
    },
    publishPointerMove(event: PointerEvent["nativeEvent"]) {
      for (const listener of pointerListeners) listener(event);
    },
    set(entry: PortalEntry) {
      if (entry.visible && slots.get(entry.key)?.visible === false) {
        slots.delete(entry.key);
      }
      slots.set(entry.key, entry);
      update();
    },
    remove(key: string) {
      if (slots.delete(key)) {
        update();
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
const hostListeners = new Set<() => void>();
const portalTouches = new WeakMap<object, PopupInteractionStore>();
const backdropTouches = new WeakSet<object>();

export function subscribeToNativePortalHosts(listener: () => void) {
  hostListeners.add(listener);
  return () => {
    hostListeners.delete(listener);
  };
}

function notifyPortalHostsChanged() {
  hostListeners.forEach((listener) => listener());
}

export function markNativeBackdropTouch(event: React.TouchEvent) {
  backdropTouches.add(event.nativeEvent);
}

export function markNativePortalTouch(event: GestureResponderEvent, store: PopupInteractionStore) {
  if (!portalTouches.has(event.nativeEvent)) {
    portalTouches.set(event.nativeEvent, store);
  }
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
  const [destination] = React.useState(createDestination);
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
    layer: NonNullable<ReturnType<typeof getNativeDismissalLayer>>;
    store: PopupInteractionStore;
    anchor: Element | null;
    dismissOnDrag: boolean;
    inside: boolean;
    insideStore?: PopupInteractionStore | undefined;
  } | null>(null);

  function handleTouchStart(event: GestureResponderEvent) {
    focusScope.current.interactions += 1;
    onTouchStart?.(event);
    destination.notifyInput({ kind: "touchStart", event });
    touch.current = null;
    const hosted = destination.snapshot();
    // An inline overlay shares the portal entry of its nearest hosted ancestor.
    const layer = getNativeDismissalLayer((candidate) => hosted.some((entry) => entry.store === candidate));
    const store = layer?.store;
    const { pageX: x, pageY: y, touches, timestamp } = event.nativeEvent;
    if (
      event.defaultPrevented ||
      !layer ||
      !store ||
      backdropTouches.has(event.nativeEvent) ||
      (touches?.length ?? 1) !== 1
    ) {
      return;
    }
    const insideStore = portalTouches.get(event.nativeEvent);
    const gesture = {
      x,
      y,
      timestamp,
      identifier: touches?.[0]?.identifier ?? event.nativeEvent.identifier,
      layer,
      store,
      anchor: store.select("anchorElement"),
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
      portalTouches.get(nativeEvent) !== start.store &&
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
      nativeEvent.timestamp - start.timestamp > 600
    ) {
      return;
    }
    // Let the target's native press run before considering outside dismissal.
    queueMicrotask(() => {
      const insideStore = portalTouches.get(nativeEvent) ?? start.insideStore;
      if (
        !start.inside &&
        insideStore !== start.store &&
        getNativeDismissalLayer() === start.layer &&
        start.anchor === start.store.select("anchorElement")
      ) {
        dismissNativeOutside(start.store, nativeEvent as unknown as TouchEvent, undefined, insideStore);
      }
    });
  }

  const focusEvents = {
    onFocusCapture(event: Parameters<NonNullable<PortalHostProps["onFocus"]>>[0]) {
      focusScope.current.focused = getNativeFocusTarget(event.target);
      onFocusCapture?.(event);
    },
    onBlurCapture(event: Parameters<NonNullable<PortalHostProps["onBlur"]>>[0]) {
      if (focusScope.current.focused === event.target) {
        focusScope.current.focused = null;
      }
      onBlurCapture?.(event);
    },
    onKeyDownCapture(event: KeyDownEvent) {
      focusScope.current.interactions += 1;
      onKeyDownCapture?.(event);
    },
  };

  return (
    <NativePortalDestinationContext.Provider value={destination}>
      <NativeToastKeyboardHost
        {...props}
        {...focusEvents}
        toastShortcutsEnabled={openModal < 0}
        style={[styles.root, style]}
        onPointerOver={(event) => {
          onPointerOver?.(event);
          destination.notifyInput({ kind: "pointerOver", event });
        }}
        onPointerMove={(event) => {
          onPointerMove?.(event);
          if (!event.defaultPrevented) destination.publishPointerMove(event.nativeEvent);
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
          style={styles.root}
          onFocusCapture={(event: PortalFocusEvent) => {
            if (!touch.current) destination.notifyUnderlayFocus(event);
          }}
          accessibilityElementsHidden={openModal >= 0 || undefined}
          importantForAccessibility={openModal >= 0 ? "no-hide-descendants" : undefined}
        >
          <NativeOverlayFocusContext.Provider value={focusScope}>
            {children}
          </NativeOverlayFocusContext.Provider>
        </View>
        <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.surface]}>
          {entries.map(({ key, node }, index) => (
            <View
              key={key}
              pointerEvents="box-none"
              accessibilityElementsHidden={index < openModal || undefined}
              importantForAccessibility={index < openModal ? "no-hide-descendants" : undefined}
              style={[StyleSheet.absoluteFill, { zIndex: index }]}
            >
              {node}
            </View>
          ))}
        </View>
      </NativeToastKeyboardHost>
    </NativePortalDestinationContext.Provider>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1 },
  surface: { zIndex: 1 },
});
`,
);
