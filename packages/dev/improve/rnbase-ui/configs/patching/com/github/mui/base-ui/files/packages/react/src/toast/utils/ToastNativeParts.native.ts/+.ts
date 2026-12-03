import { createModule } from "#patch";

export default createModule(
  "Coordinate toast control touches, positions and accessible labels across native parts.",
  `"use client";
import * as React from "react";
import type { GestureResponderEvent } from "react-native";
import { nativeHardwareMenuTag } from "../../internals/NativeHardwareKeyScope.native";
import { getNativeLabelText } from "../../internals/labelable-provider/NativeLabelContext.native";
import { focusNativeOverlayTarget } from "../../utils/popups/focus/FloatingFocusManager.native";
import { getNativeFocusTarget } from "../../utils/popups/focus/NativeOverlayFocusContext.native";
import type { ToastStore } from "../store";
import type { ToastRootToastObject } from "../root/ToastRoot.tsx";

const controlTouches = new WeakSet<object>();

export function markToastControlTouch(event: GestureResponderEvent) {
  controlTouches.add(event.nativeEvent);
}

export function isToastControlTouch(event: GestureResponderEvent) {
  return controlTouches.has(event.nativeEvent);
}

type ToastHost = React.RefObject<HTMLDivElement | null>;
type ToastFocusScope = {
  focused: HTMLDivElement | null;
  roots: Map<string, { ref: ToastHost; eligible: boolean }>;
};
const focusScopes = new WeakMap<ToastStore, ToastFocusScope>();

export function useToastFocusHost(store: ToastStore, id: string, eligible: boolean) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    let scope = focusScopes.get(store);
    if (!scope) {
      scope = { focused: null, roots: new Map() };
      focusScopes.set(store, scope);
    }
    const root = { ref, eligible };
    scope.roots.set(id, root);
    return () => {
      if (scope.roots.get(id) === root) {
        scope.roots.delete(id);
      }
    };
  }, [eligible, id, store]);
  return ref;
}

export function updateToastHostFocus(store: ToastStore, host: HTMLDivElement | null, focused: boolean) {
  const scope = focusScopes.get(store);
  if (host && scope && (focused || scope.focused === host)) {
    scope.focused = focused ? host : null;
  }
}

export function clearToastHostFocus(store: ToastStore) {
  const scope = focusScopes.get(store);
  if (scope) {
    scope.focused = null;
  }
}

export function firstToastKeyboardTag(store: ToastStore) {
  const roots = focusScopes.get(store)?.roots;
  for (const toast of store.state.toasts) {
    const candidate = roots?.get(toast.id);
    if (candidate?.eligible && toast.transitionStatus !== "ending" && !toast.limited) {
      const tag = nativeHardwareMenuTag(candidate.ref.current);
      if (tag != null) return tag;
    }
  }
  return 0;
}

export function setToastKeyboardFocus(store: ToastStore, tag: number) {
  const scope = focusScopes.get(store);
  if (scope) {
    const root = tag
      ? [...scope.roots.values()].find(({ ref }) => nativeHardwareMenuTag(ref.current) === tag)
      : undefined;
    scope.focused = root?.ref.current ?? null;
  }
  const focused = tag !== 0 && store.state.toasts.some((toast) => toast.transitionStatus !== "ending");
  store.set("focused", focused);
  if (focused) {
    store.pauseTimers();
  } else if (!store.select("expandedOrOutOfFocus")) {
    store.resumeTimers();
  }
}

export function handOffToastFocus(store: ToastStore, closedId: string | undefined) {
  const scope = focusScopes.get(store);
  if (!store.state.viewport || !scope?.focused) {
    return;
  }
  const owner = [...scope.roots].find(([, root]) => root.ref.current === scope.focused)?.[0];
  if (owner === undefined || (closedId !== undefined && closedId !== owner)) {
    return;
  }
  scope.focused = null;

  const { toasts } = store.state;
  const index = store.select("toastIndex", owner);
  // Only a committed, active host can accept focus. onClose may close other
  // toasts, promote a limited toast or add a root that has yet to mount.
  const scan = (from: number, direction: number) => {
    for (let i = from; i >= 0 && i < toasts.length; i += direction) {
      const toast = toasts[i];
      const root = scope.roots.get(toast.id);
      if (root?.eligible && toast.transitionStatus !== "ending" && !toast.limited) {
        const target = getNativeFocusTarget(root.ref.current);
        if (target) {
          return target;
        }
      }
    }
    return null;
  };
  const next = index >= 0 && (scan(index + 1, 1) ?? scan(index - 1, -1));
  if (next) {
    focusNativeOverlayTarget(next);
  } else {
    store.set("focused", false);
    if (!store.select("expandedOrOutOfFocus")) {
      store.resumeTimers();
    }
  }
}

export function useToastIndex(
  store: ToastStore,
  toast: ToastRootToastObject,
  visibleIndex: number,
) {
  const index = store.useState("toastIndex", toast.id);
  return toast.transitionStatus === "ending" ? index : visibleIndex;
}

export const ToastNativeLabelsContext = React.createContext<
  ((id: string, text: string) => () => void) | undefined
>(undefined);

export function useToastNativeLabel(
  element: React.ReactElement<{
    "aria-label"?: string;
    accessibilityLabel?: string;
    children?: React.ReactNode;
  }> | null,
  id: string | undefined,
  visible: boolean,
) {
  const registerLabel = React.useContext(ToastNativeLabelsContext);
  const text = visible
    ? (element?.props["aria-label"] ??
      element?.props.accessibilityLabel ??
      getNativeLabelText(element))
    : undefined;
  React.useLayoutEffect(() => {
    if (text && id) {
      return registerLabel?.(id, text);
    }
    return undefined;
  }, [id, registerLabel, text]);
}
`,
);
