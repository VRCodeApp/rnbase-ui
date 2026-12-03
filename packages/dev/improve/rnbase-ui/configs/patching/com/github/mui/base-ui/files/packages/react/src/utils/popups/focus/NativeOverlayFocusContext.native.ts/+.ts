import { createModule } from "#patch";

export default createModule(
  "Track focus ownership across nested native overlay roots.",
  `import * as React from "react";
import { StyleSheet, type StyleProp, type TextInput, type View, type ViewStyle } from "react-native";
import type { InteractionType } from "@base-ui/utils/useEnhancedClickHandler";
import type { PopupInteractionStore } from "../types";
import { nativeCompositeOrder } from "../../../internals/composite/list/compareNativeOrder.native";

export type NativeFocusTarget =
  | React.ComponentRef<typeof View>
  | React.ComponentRef<typeof TextInput>;

export interface NativeOverlayFocusScope {
  focused: NativeFocusTarget | null;
  interactions: number;
}

export const NativeOverlayFocusContext =
  React.createContext<React.RefObject<NativeOverlayFocusScope> | null>(null);

export const NativeInitialFocusContext = React.createContext<Set<NativeFocusTarget> | null>(null);
const initialFocusRadioSelection = new WeakMap<NativeFocusTarget, boolean>();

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

export function useNativeInitialFocusRef(
  tag: string | undefined,
  props: React.HTMLAttributes<unknown> & {
    disabled?: boolean;
    editable?: boolean;
    focusable?: boolean;
    accessibilityElementsHidden?: boolean;
    accessibilityState?: { disabled?: boolean };
    importantForAccessibility?: string;
    href?: string;
  },
) {
  const candidates = React.useContext(NativeInitialFocusContext);
  const radio = props.role === "radio";
  const checked = props["aria-checked"] === true || props["aria-checked"] === "true";
  const register = React.useCallback((node: unknown) => {
    const target = node as NativeFocusTarget | null;
    if (!candidates || typeof target?.focus !== "function") return;
    candidates.add(target);
    if (radio) initialFocusRadioSelection.set(target, checked);
    return () => {
      candidates.delete(target);
      if (radio) initialFocusRadioSelection.delete(target);
    };
  }, [candidates, checked, radio]);
  if (!candidates) return null;
  const input = tag === "input" || tag === "textarea";
  const normallyFocusable = input || tag === "button" || (tag === "a" && !!props.href);
  const eligible = props.tabIndex == null
    ? props.focusable ?? normallyFocusable
    : props.tabIndex >= 0;
  const disabled = props.disabled || props.accessibilityState?.disabled ||
    props["aria-disabled"] === true || props["aria-disabled"] === "true" ||
    (input && props.editable === false);
  const hidden = props.hidden || props.accessibilityElementsHidden ||
    props["aria-hidden"] === true || props["aria-hidden"] === "true" ||
    props.importantForAccessibility === "no-hide-descendants";
  return eligible && !disabled && !hidden &&
    StyleSheet.flatten(props.style as StyleProp<ViewStyle>)?.display !== "none" ? register : null;
}

export function firstNativeInitialFocus(candidates: ReadonlySet<NativeFocusTarget>, popup: unknown) {
  const root = getNativeFocusTarget(popup);
  const eligible: NativeFocusTarget[] = [];
  const selectedGroups = new Set<object>();
  for (const candidate of candidates) {
    if (!getNativeFocusTarget(candidate) ||
        (root?.contains && !root.contains(candidate))) continue;
    eligible.push(candidate);
    const group = nativeCompositeOrder.get(candidate as unknown as Element)?.collection;
    if (group && initialFocusRadioSelection.get(candidate)) selectedGroups.add(group);
  }

  let first: NativeFocusTarget | null = null;
  for (const candidate of eligible) {
    // A registered group with an eligible selection contributes that radio to tab order.
    if (initialFocusRadioSelection.get(candidate) === false) {
      const group = nativeCompositeOrder.get(candidate as unknown as Element)?.collection;
      if (group && selectedGroups.has(group)) continue;
    }
    const position: number = first ? candidate.compareDocumentPosition?.(first) ?? 0 : 0;
    // A connected node that precedes the current first host owns the default.
    if (!first || (position & 4 && !(position & 1))) first = candidate;
  }
  return first;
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
type ItemCloseOrigin = PopupFocusOrigin & { interactionType: InteractionType };
const itemOriginByScope = new WeakMap<NativeOverlayFocusScope, ItemCloseOrigin>();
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
  interactionType: InteractionType,
) {
  const anchor = getNativeFocusTarget(trigger);
  if (!anchor) return;
  const origin = { store, anchor, interactionType };
  itemOriginByScope.set(scope, origin);
  // Limit this handoff to the commit caused by the accepted item activation.
  requestAnimationFrame(() => {
    if (itemOriginByScope.get(scope) === origin) itemOriginByScope.delete(scope);
  });
}

export function consumeNativeItemClose(
  scope: NativeOverlayFocusScope,
  store: PopupInteractionStore,
): ItemCloseOrigin | null {
  const origin = itemOriginByScope.get(scope);
  if (!origin || origin.store === store || origin.store.select("open")) return null;
  itemOriginByScope.delete(scope);
  return getNativeFocusTarget(origin.anchor) ? origin : null;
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
