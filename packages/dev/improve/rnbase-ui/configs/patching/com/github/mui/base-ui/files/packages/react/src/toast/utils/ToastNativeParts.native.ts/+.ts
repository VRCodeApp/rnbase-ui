import { createModule } from "#patch";

export default createModule(
  "Coordinate toast control touches, positions and accessible labels across native parts.",
  `"use client";
import * as React from "react";
import type { GestureResponderEvent, PointerEvent } from "react-native";
import { closest } from "@base-ui/utils/shadowDom";
import { nativeHardwareMenuTag, type NativeToastMouseOrigin } from "../../internals/NativeHardwareKeyScope.native";
import { getNativeLabelText } from "../../internals/labelable-provider/NativeLabelContext.native";
import { focusNativeOverlayTarget } from "../../utils/popups/focus/FloatingFocusManager.native";
import { getNativeFocusTarget } from "../../utils/popups/focus/NativeOverlayFocusContext.native";
import type { ToastStore } from "../store";
import type { ToastRootToastObject } from "../root/ToastRoot.tsx";

type SwipeStartEvent = GestureResponderEvent | PointerEvent;
const controlEvents = new WeakSet<object>();

const mouseOrigins = new WeakMap<ToastStore, { toast: string; origin: NativeToastMouseOrigin }>();

export function rememberToastMouseOrigin(
  store: ToastStore,
  previous: ToastStore["state"]["toasts"],
  button: HTMLElement,
  event: GestureResponderEvent,
) {
  const toast = store.state.toasts[0];
  if (!toast || toast.limited || toast.transitionStatus === "ending" ||
      previous.some(({ id }) => id === toast.id)) return;
  const { changedTouches, target, identifier, timestamp } = event.nativeEvent;
  const buttonTag = nativeHardwareMenuTag(button);
  if (buttonTag != null && changedTouches?.length === 1 && Number.isFinite(target) &&
      Number.isFinite(identifier) && Number.isFinite(timestamp)) {
    // Only the window can distinguish a mouse from the stock compatibility touch payload.
    mouseOrigins.set(store, { toast: toast.id, origin: { buttonTag, target, pointer: identifier, time: timestamp } });
  }
}

export function toastMouseOrigin(store: ToastStore) {
  const recorded = mouseOrigins.get(store);
  const first = store.state.toasts[0];
  return recorded && first?.id === recorded.toast && !first.limited &&
    first.transitionStatus !== "ending" ? recorded.origin : undefined;
}

export function markToastControlEvent(event: SwipeStartEvent) {
  controlEvents.add(event.nativeEvent);
}

type SwipeIgnoreProps = {
  children?: React.ReactNode;
  "data-base-ui-swipe-ignore"?: unknown;
  "data-swipe-ignore"?: unknown;
  onTouchStart?: (event: GestureResponderEvent) => void;
  onPointerDown?: (event: PointerEvent) => void;
};

export function isToastMouseFocusTarget(
  event: SwipeStartEvent, root: HTMLDivElement | null, titleId?: string, descriptionId?: string,
) {
  const target = event.target as unknown as HTMLElement | null;
  if (!target || !root) return false;
  if (target === root) return true;
  if (!target.id || (target.id !== titleId && target.id !== descriptionId)) return false;
  // A nested control or a label rendered as a button keeps its own activation and focus.
  return closest(target, "h2,p") === target &&
    closest(target, "button,a[href],input,textarea,[role=button],[role=link],[tabindex]") === root;
}

export function isToastSwipeIgnored(event: SwipeStartEvent, root: HTMLDivElement | null) {
  if (controlEvents.has(event.nativeEvent)) return true;
  if (!root || !event.target || typeof event.target !== "object") return false;
  // An adapted host can publish the marker inside an opaque render override.
  const target = event.target as unknown as HTMLDivElement;
  const ignored = closest(target, "[data-base-ui-swipe-ignore]");
  return ignored !== null && (ignored === root || root.contains?.(ignored) === true);
}

// A native target cannot expose arbitrary data props. Mark the same bubbled
// event at a declared descendant that forwards its native event props.
export function protectToastSwipeTargets(node: React.ReactNode): React.ReactNode {
  if (Array.isArray(node)) {
    let changed = false;
    const children = React.Children.map(node, (child) => {
      const next = protectToastSwipeTargets(child);
      changed ||= next !== child;
      return next;
    });
    return changed ? children : node;
  }
  if (!React.isValidElement<SwipeIgnoreProps>(node)) return node;
  if (node.props["data-base-ui-swipe-ignore"] != null || node.props["data-swipe-ignore"] != null) {
    const { onTouchStart, onPointerDown } = node.props;
    return React.cloneElement(node, {
      onTouchStart(event: GestureResponderEvent) {
        markToastControlEvent(event);
        onTouchStart?.(event);
      },
      onPointerDown(event: PointerEvent) {
        markToastControlEvent(event);
        onPointerDown?.(event);
      },
    });
  }
  const children = protectToastSwipeTargets(node.props.children);
  return children === node.props.children ? node : React.cloneElement(node, { children });
}

type ToastHost = React.RefObject<HTMLDivElement | null>;
type ToastFocusScope = {
  focused: HTMLDivElement | null;
  roots: Map<string, { ref: ToastHost; eligible: boolean }>;
  keyboardTag: number;
  restoreBeforeClose?: ((tag: number) => void) | undefined;
};
const focusScopes = new WeakMap<ToastStore, ToastFocusScope>();

function getFocusScope(store: ToastStore) {
  let scope = focusScopes.get(store);
  if (!scope) {
    scope = { focused: null, roots: new Map(), keyboardTag: 0 };
    focusScopes.set(store, scope);
  }
  return scope;
}

export function registerToastKeyboardRestore(store: ToastStore, restore: (tag: number) => void) {
  const scope = getFocusScope(store);
  scope.restoreBeforeClose = restore;
  return () => {
    if (scope.restoreBeforeClose === restore) {
      scope.restoreBeforeClose = undefined;
      scope.keyboardTag = 0;
    }
  };
}

export function restoreToastKeyboardFocusBeforeClose(store: ToastStore) {
  const scope = focusScopes.get(store);
  if (scope?.keyboardTag) {
    scope.restoreBeforeClose?.(scope.keyboardTag);
  }
}

export function useToastFocusHost(store: ToastStore, id: string, eligible: boolean) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const scope = getFocusScope(store);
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
    scope.keyboardTag = 0;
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

export function endingToastKeyboardTags(store: ToastStore) {
  const roots = focusScopes.get(store)?.roots;
  return store.state.toasts.flatMap((toast) => {
    const tag = toast.transitionStatus === "ending"
      ? nativeHardwareMenuTag(roots?.get(toast.id)?.ref.current ?? null)
      : null;
    return tag == null ? [] : [tag];
  });
}

export function setToastKeyboardFocus(store: ToastStore, tag: number) {
  const scope = focusScopes.get(store);
  if (scope) {
    scope.keyboardTag = tag;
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
