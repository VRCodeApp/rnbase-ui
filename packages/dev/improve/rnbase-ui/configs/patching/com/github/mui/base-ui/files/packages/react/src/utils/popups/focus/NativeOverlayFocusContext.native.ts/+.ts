import { createModule } from "#patch";

export default createModule(
  "Track focus ownership across nested native overlay roots.",
  `import * as React from "react";
import type { TextInput, View } from "react-native";
import type { PopupInteractionStore } from "../types";

export type NativeFocusTarget =
  | React.ComponentRef<typeof View>
  | React.ComponentRef<typeof TextInput>;

export interface NativeOverlayFocusScope {
  focused: NativeFocusTarget | null;
  interactions: number;
}

export const NativeOverlayFocusContext =
  React.createContext<React.RefObject<NativeOverlayFocusScope> | null>(null);

export function getNativeFocusTarget(value: unknown): NativeFocusTarget | null {
  const node = value as NativeFocusTarget | null;
  return typeof node?.focus === "function" && node.isConnected !== false ? node : null;
}

// React Native focus events do not provide a relatedTarget. Associate the preceding
// captured host with the incoming event without changing the current focus owner.
const lastCapturedFocus = new WeakMap<NativeOverlayFocusScope, NativeFocusTarget>();
const previousFocusByEvent = new WeakMap<object, NativeFocusTarget>();

export function captureNativeOverlayFocus(
  scope: NativeOverlayFocusScope,
  event: { target: unknown; nativeEvent: object },
) {
  const target = getNativeFocusTarget(event.target);
  const previous = lastCapturedFocus.get(scope);
  if (previous && previous !== target) {
    previousFocusByEvent.set(event.nativeEvent, previous);
  }
  if (target) {
    lastCapturedFocus.set(scope, target);
  } else {
    lastCapturedFocus.delete(scope);
  }
  scope.focused = target;
}

export function getPreviousNativeOverlayFocus(event: { nativeEvent: object }) {
  return previousFocusByEvent.get(event.nativeEvent);
}

// The popup can unmount before it is safe to focus its underlay. Let the root
// own that work so removing the whole subtree cancels it.
const pendingFocus = new WeakMap<object, (() => void) | null>();
const focusOwnerByEvent = new WeakSet<object>();
type PopupFocusOrigin = {
  store: PopupInteractionStore;
  anchor: NativeFocusTarget;
};
const popupOriginByTarget = new WeakMap<NativeFocusTarget, PopupFocusOrigin>();
const itemOriginByScope = new WeakMap<NativeOverlayFocusScope, PopupFocusOrigin>();
const modalFocusByContext = new WeakMap<object, { store: PopupInteractionStore; target: NativeFocusTarget }>();
const modalParentByStore = new WeakMap<object, object>();

export function recordNativeOverlayFocus(
  store: PopupInteractionStore,
  event: { target: unknown; nativeEvent: object },
  modal: boolean,
) {
  if (focusOwnerByEvent.has(event.nativeEvent)) return;
  focusOwnerByEvent.add(event.nativeEvent);
  const target = store.select("open") ? getNativeFocusTarget(event.target) : null;
  if (!target) return;
  const anchor = getNativeFocusTarget(store.select("anchorElement"));
  if (anchor) {
    popupOriginByTarget.set(target, { store, anchor });
  } else {
    popupOriginByTarget.delete(target);
  }
  if (modal) modalFocusByContext.set(store.context, { store, target });
}

export function getClosedNativeOverlayTrigger(target: NativeFocusTarget | null): NativeFocusTarget | null {
  const origin = target ? popupOriginByTarget.get(target) : undefined;
  // A source popup may be kept mounted but hidden when its item opens another overlay.
  return origin && !origin.store.select("open") ? getNativeFocusTarget(origin.anchor) : null;
}

export function recordNativeItemClose(
  scope: NativeOverlayFocusScope,
  store: PopupInteractionStore,
  trigger: unknown,
) {
  const anchor = getNativeFocusTarget(trigger);
  if (!anchor) return;
  const origin = { store, anchor };
  itemOriginByScope.set(scope, origin);
  // Limit this handoff to the commit caused by the accepted item activation.
  requestAnimationFrame(() => {
    if (itemOriginByScope.get(scope) === origin) itemOriginByScope.delete(scope);
  });
}

export function consumeNativeItemClose(
  scope: NativeOverlayFocusScope,
  store: PopupInteractionStore,
): NativeFocusTarget | null {
  const origin = itemOriginByScope.get(scope);
  if (!origin || origin.store === store || origin.store.select("open")) return null;
  itemOriginByScope.delete(scope);
  return getNativeFocusTarget(origin.anchor);
}

export function useNativeModalFocusParent(store: object, parentContext: object | undefined) {
  React.useLayoutEffect(() => {
    // The interaction component unmounts before focus can be restored.
    // The root owns this association until its own cleanup.
    if (parentContext) {
      modalParentByStore.set(store, parentContext);
    } else {
      modalParentByStore.delete(store);
    }
  }, [parentContext, store]);
}

export function getNativeParentModalFocus(store: object): NativeFocusTarget | null {
  const parent = modalParentByStore.get(store);
  const focus = parent ? modalFocusByContext.get(parent) : undefined;
  return focus?.store.select("open") ? getNativeFocusTarget(focus.target) : null;
}

export function hasNativeOverlayFocusOwner(store: object) {
  return pendingFocus.has(store);
}

export function useNativeOverlayFocusOwner(store: { context: object }, open: boolean) {
  React.useLayoutEffect(() => {
    pendingFocus.set(store, null);
    return () => {
      pendingFocus.get(store)?.();
      pendingFocus.delete(store);
      modalFocusByContext.delete(store.context);
      modalParentByStore.delete(store);
    };
  }, [store]);

  React.useLayoutEffect(() => {
    if (open) {
      pendingFocus.get(store)?.();
      pendingFocus.set(store, null);
    } else {
      modalFocusByContext.delete(store.context);
    }
  }, [open, store]);
}

export function deferNativeOverlayFocus(store: object, restore: () => void) {
  if (!pendingFocus.has(store)) {
    return false;
  }
  pendingFocus.get(store)?.();
  // The first frame can still precede the native underlay update. Wait one
  // more frame before issuing the focus command.
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(() => {
      pendingFocus.set(store, null);
      restore();
    });
  });
  pendingFocus.set(store, () => cancelAnimationFrame(frame));
  return true;
}
`,
);
