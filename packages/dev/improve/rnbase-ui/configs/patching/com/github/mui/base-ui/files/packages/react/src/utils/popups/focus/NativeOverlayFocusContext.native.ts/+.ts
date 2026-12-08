import { createModule } from "#patch";

export default createModule(
  "Track focus ownership across nested native overlay roots.",
  `import * as React from "react";
import { Platform, StyleSheet, type StyleProp, type TextInput, type View, type ViewStyle } from "react-native";
import type { InteractionType } from "@base-ui/utils/useEnhancedClickHandler";
import type { PopupInteractionStore } from "../types";
import { getNativeHostDisabledState } from "../../../rn-host.native";
import { NativeFocusHiddenContext } from "../../../native-focus-visibility.native";
import { compareNativeOrder, nativeCompositeOrder } from "../../../internals/composite/list/compareNativeOrder.native";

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
const initialFocusPopups = new WeakSet<NativeFocusTarget>();

type NativeFocusProps = React.HTMLAttributes<unknown> & {
  disabled?: boolean;
  editable?: boolean;
  focusable?: boolean;
  accessibilityElementsHidden?: boolean;
  accessibilityState?: { disabled?: boolean };
  importantForAccessibility?: string;
  href?: string;
};

function isHiddenForInitialFocus(props: NativeFocusProps) {
  return props.hidden || props.accessibilityElementsHidden ||
    props["aria-hidden"] === true || props["aria-hidden"] === "true" ||
    props.importantForAccessibility === "no-hide-descendants" ||
    StyleSheet.flatten(props.style as StyleProp<ViewStyle>)?.display === "none";
}

function isDisabledForInitialFocus(props: NativeFocusProps) {
  return props.disabled || props.accessibilityState?.disabled ||
    props["aria-disabled"] === true || props["aria-disabled"] === "true";
}

export function registerNativeInitialFocusPopup(node: unknown) {
  const popup = node as NativeFocusTarget | null;
  if (typeof popup?.focus === "function") {
    initialFocusPopups.add(popup);
    return () => { initialFocusPopups.delete(popup); };
  }
  return undefined;
}

type NativeFocusNode = NativeFocusTarget & {
  children?: ArrayLike<NativeFocusNode>;
  __internalInstanceHandle?: { stateNode?: { canonical?: { currentProps?: NativeFocusProps } } };
};

function visitDisplayedDescendants(
  parent: NativeFocusNode,
  visit: (node: NativeFocusNode, props: NativeFocusProps | undefined) => void,
) {
  for (const node of Array.from(parent.children ?? [])) {
    if (initialFocusPopups.has(node) || node.isConnected === false) continue;
    const props = node.__internalInstanceHandle?.stateNode?.canonical?.currentProps;
    if (props && isHiddenForInitialFocus(props)) continue;
    visit(node, props);
    visitDisplayedDescendants(node, visit);
  }
}

export function firstNativePopupInitialFocus(
  candidates: ReadonlySet<NativeFocusTarget>,
  popup: NativeFocusTarget | null,
  includeNativeViews = false,
) {
  const root = popup as NativeFocusNode | null;
  if (!root?.children) return firstNativeInitialFocus(candidates, popup);

  const eligible = new Set<NativeFocusTarget>();
  visitDisplayedDescendants(root, (node, props) => {
    const editor = typeof (node as React.ComponentRef<typeof TextInput>).clear === "function";
    const eligibleNativeHost = props && (props.tabIndex ?? 0) >= 0 &&
      !isDisabledForInitialFocus(props) &&
      (editor ? props.editable !== false && props.focusable !== false
        : includeNativeViews && props.focusable === true);
    if (candidates.has(node) || eligibleNativeHost) eligible.add(node);
  });
  return firstNativeInitialFocus(eligible, root);
}

type ScopeFocusChange =
  | { kind: "focus"; target: NativeFocusTarget; previous: NativeFocusTarget | undefined; nativeEvent: object }
  | { kind: "blur" | "remove"; target: NativeFocusTarget };
type ScopeFocusListener = (change: ScopeFocusChange) => void;
const listenersByScope = new WeakMap<NativeOverlayFocusScope, Set<ScopeFocusListener>>();
const candidatesByScope = new WeakMap<NativeOverlayFocusScope, Map<NativeFocusTarget, number>>();

export function subscribeNativeOverlayFocus(scope: NativeOverlayFocusScope, listener: ScopeFocusListener) {
  let listeners = listenersByScope.get(scope);
  if (!listeners) {
    listeners = new Set();
    listenersByScope.set(scope, listeners);
  }
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function notifyFocus(scope: NativeOverlayFocusScope, change: ScopeFocusChange) {
  listenersByScope.get(scope)?.forEach((listener) => listener(change));
}

export function getNativeFocusTarget(value: unknown): NativeFocusTarget | null {
  const node = value as NativeFocusTarget | null;
  return typeof node?.focus === "function" && node.isConnected !== false ? node : null;
}

function getDisplayedFocusTarget(value: unknown): NativeFocusTarget | null {
  const target = getNativeFocusTarget(value);
  // A stock View can hide its subtree without changing its children's registered refs.
  for (let node = target as NativeFocusNode | null; node; node = node.parentElement as NativeFocusNode | null) {
    const props = node.__internalInstanceHandle?.stateNode?.canonical?.currentProps;
    if (StyleSheet.flatten(props?.style as StyleProp<ViewStyle>)?.display === "none") return null;
  }
  return target;
}

// React Native focus events do not provide a relatedTarget. Associate the preceding
// captured host with the incoming event without changing the current focus owner.
const lastCapturedFocus = new WeakMap<NativeOverlayFocusScope, NativeFocusTarget>();
const blurredBeforePress = new WeakMap<NativeOverlayFocusScope, { target: NativeFocusTarget; time: number }>();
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
  if (target) notifyFocus(scope, { kind: "focus", target, previous, nativeEvent: event.nativeEvent });
}

export function captureNativeOverlayBlur(scope: NativeOverlayFocusScope, event: { target: unknown; nativeEvent: object }) {
  const target = scope.focused;
  if (target && target === event.target) {
    scope.focused = null;
    // Android can blur the focused View while entering touch mode, before JS receives the press.
    const time = (event.nativeEvent as { timeStamp?: number }).timeStamp;
    if (Platform.OS === "android" && typeof time === "number") {
      const blur = { target, time };
      blurredBeforePress.set(scope, blur);
      requestAnimationFrame(() => {
        if (blurredBeforePress.get(scope) === blur) blurredBeforePress.delete(scope);
      });
    }
    notifyFocus(scope, { kind: "blur", target });
  }
}

export function getNativeFocusBeforePress(scope: NativeOverlayFocusScope, downTime: number): NativeFocusTarget | null {
  if (Platform.OS !== "android") return null;
  const blur = blurredBeforePress.get(scope);
  // Fabric timestamps the pointer down from the MotionEvent and the resulting blur during dispatch.
  return getNativeFocusTarget(scope.focused ?? (blur && blur.time >= downTime ? blur.target : null));
}

export function getPreviousNativeOverlayFocus(event: { nativeEvent: object }) {
  return previousFocusByEvent.get(event.nativeEvent);
}

export function wasLastNativeOverlayFocus(scope: NativeOverlayFocusScope, target: NativeFocusTarget) {
  const last = lastCapturedFocus.get(scope);
  return last != null && (last === target || last.contains?.(target) === true);
}

export function getLastNativeOverlayFocus(
  scope: NativeOverlayFocusScope,
  target: unknown,
): NativeFocusTarget | null {
  const last = lastCapturedFocus.get(scope);
  return last && (last === target || last.contains?.(target)) ? last : null;
}

export function useNativeInitialFocusRef(
  tag: string | undefined,
  props: NativeFocusProps,
) {
  const ancestorHidden = React.useContext(NativeFocusHiddenContext);
  const candidates = React.useContext(NativeInitialFocusContext);
  const scopeRef = React.useContext(NativeOverlayFocusContext);
  const radio = props.role === "radio";
  const checked = props["aria-checked"] === true || props["aria-checked"] === "true";
  const register = React.useCallback((node: unknown) => {
    const target = node as NativeFocusTarget | null;
    if (typeof target?.focus !== "function") return;
    const scope = scopeRef?.current;
    let scoped = scope ? candidatesByScope.get(scope) : undefined;
    if (scope && !scoped) {
      scoped = new Map();
      candidatesByScope.set(scope, scoped);
    }
    candidates?.add(target);
    if (scoped) scoped.set(target, (scoped.get(target) ?? 0) + 1);
    if (radio) initialFocusRadioSelection.set(target, checked);
    return () => {
      candidates?.delete(target);
      if (radio) initialFocusRadioSelection.delete(target);
      if (!scope || !scoped) return;
      const count = scoped.get(target) ?? 0;
      if (count > 1) {
        scoped.set(target, count - 1);
      } else if (scoped.delete(target)) {
        notifyFocus(scope, { kind: "remove", target });
      }
    };
  }, [candidates, checked, radio, scopeRef]);
  if (ancestorHidden || (!candidates && !scopeRef)) return null;
  const input = tag === "input" || tag === "textarea";
  const normallyFocusable = input || tag === "button" || (tag === "a" && !!props.href);
  const eligible = props.tabIndex == null
    ? props.focusable ?? normallyFocusable
    : props.tabIndex >= 0;
  // An explicit tab stop can expose disabled accessibility state and still take
  // keyboard focus. Composite items without a tab index keep their roving policy.
  const explicitTabStop = props.tabIndex != null && props.tabIndex >= 0;
  const disabled = props.disabled || (input && props.editable === false) ||
    (isDisabledForInitialFocus(props) && !explicitTabStop);
  return eligible && !disabled && !isHiddenForInitialFocus(props) ? register : null;
}

function compareFocusOrder(a: NativeFocusTarget, b: NativeFocusTarget) {
  return compareNativeOrder(a as unknown as Element, b as unknown as Element);
}

export function getNativeFocusCandidates(scope: NativeOverlayFocusScope, element: NativeFocusTarget): NativeFocusTarget[] {
  const candidates = new Set(Array.from(candidatesByScope.get(scope)?.keys() ?? [])
    .filter((target) => target !== element && getDisplayedFocusTarget(target) && element.contains?.(target)));
  // Plain React Native Views do not register with useRenderElement. Fabric
  // resolves their tabIndex to focusable on the committed View.
  if (getDisplayedFocusTarget(element)) {
    visitDisplayedDescendants(element as NativeFocusNode, (node, props) => {
      if (props?.focusable !== true || props.disabled || props.editable === false ||
          (props.tabIndex ?? 0) < 0 || nativeCompositeOrder.has(node as unknown as Element)) return;
      const disabled = getNativeHostDisabledState(node);
      // The adapter retains keyboard focus for accessibility-only disablement.
      // Stock Android Views expose the same accessibility state but lose their tab stop.
      if (disabled === "native" || (disabled !== "accessibility" && isDisabledForInitialFocus(props))) return;
      candidates.add(node);
    });
  }
  return Array.from(candidates).sort(compareFocusOrder);
}

function radioGroupOf(target: NativeFocusTarget) {
  return initialFocusRadioSelection.has(target)
    ? nativeCompositeOrder.get(target as unknown as Element)?.collection
    : undefined;
}

function radioTabStops(ordered: NativeFocusTarget[]) {
  const groups = new Map<object, NativeFocusTarget>();
  for (const target of ordered) {
    const group = radioGroupOf(target);
    if (!group) continue;
    const current = groups.get(group);
    if (!current || (initialFocusRadioSelection.get(target) && !initialFocusRadioSelection.get(current))) {
      groups.set(group, target);
    }
  }
  return groups.size ? ordered.filter((target) => {
    const group = radioGroupOf(target);
    return !group || groups.get(group) === target;
  }) : ordered;
}

export function getNativeTabbableChildren(scope: NativeOverlayFocusScope, element: NativeFocusTarget): NativeFocusTarget[] {
  return radioTabStops(getNativeFocusCandidates(scope, element));
}

export function getNativeReferenceFocusTarget(scope: NativeOverlayFocusScope | undefined, value: unknown): NativeFocusTarget | null {
  const reference = getDisplayedFocusTarget(value);
  if (!scope || !reference || candidatesByScope.get(scope)?.has(reference)) return reference;
  const descendants = getNativeTabbableChildren(scope, reference);
  return descendants[0] ?? reference;
}

export function firstNativeInitialFocus(candidates: ReadonlySet<NativeFocusTarget>, popup: unknown) {
  const root = getNativeFocusTarget(popup);
  const ordered = Array.from(candidates)
    .filter((target) => getDisplayedFocusTarget(target) && (!root?.contains || root.contains(target)))
    .sort(compareFocusOrder);
  return radioTabStops(ordered)[0] ?? null;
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
const lastPopupFocusEvent = new WeakMap<PopupInteractionStore, object>();
type ItemCloseOrigin = PopupFocusOrigin & { interactionType: InteractionType };
const itemOriginByScope = new WeakMap<NativeOverlayFocusScope, ItemCloseOrigin>();
const modalFocusByContext = new WeakMap<object, { store: PopupInteractionStore; target: NativeFocusTarget }>();
const modalParentByStore = new WeakMap<object, object>();

export function getLastNativePopupFocusEvent(store: PopupInteractionStore) {
  return lastPopupFocusEvent.get(store);
}

export function recordNativeOverlayFocus(
  store: PopupInteractionStore,
  event: { target: unknown; nativeEvent: object },
  modal: boolean,
) {
  if (focusOwnerByEvent.has(event.nativeEvent)) return;
  focusOwnerByEvent.add(event.nativeEvent);
  const target = store.select("open") ? getNativeFocusTarget(event.target) : null;
  if (!target) return;
  lastPopupFocusEvent.set(store, event.nativeEvent);
  const anchor = getNativeFocusTarget(store.select("anchorElement"));
  if (anchor) {
    popupOriginByTarget.set(target, { store, anchor });
  } else {
    popupOriginByTarget.delete(target);
  }
  if (modal) modalFocusByContext.set(store.context, { store, target });
}

export function getClosedNativeOverlayTrigger(
  target: NativeFocusTarget | null,
  owner?: PopupInteractionStore,
): NativeFocusTarget | null {
  const origin = target ? popupOriginByTarget.get(target) : undefined;
  // A source popup may be kept mounted but hidden when its item opens another overlay.
  return origin && (!owner || origin.store === owner) && !origin.store.select("open")
    ? getNativeFocusTarget(origin.anchor)
    : null;
}

// Android mouse activation can open a child popup without focusing the Pressable.
type PopupMouseOpener = { popup: NativeFocusTarget; opener: NativeFocusTarget; interaction: number };
const mouseOpenerByScope = new WeakMap<NativeOverlayFocusScope, PopupMouseOpener>();

export function recordNativePopupMouseOpener(scope: NativeOverlayFocusScope, container: unknown, clicked: unknown) {
  const popup = getNativeFocusTarget(container);
  let node = getNativeFocusTarget(clicked) as NativeFocusNode | null;
  if (!node || !popup?.contains?.(node)) return;
  while (node && node !== popup) {
    const props = node.__internalInstanceHandle?.stateNode?.canonical?.currentProps;
    if (props && (isDisabledForInitialFocus(props) || isHiddenForInitialFocus(props))) return;
    if (props?.focusable === true) {
      const origin = { popup, opener: node, interaction: scope.interactions };
      mouseOpenerByScope.set(scope, origin);
      requestAnimationFrame(() => {
        if (mouseOpenerByScope.get(scope) === origin) mouseOpenerByScope.delete(scope);
      });
      return;
    }
    node = node.parentElement as NativeFocusNode | null;
  }
}

export function consumeNativePopupMouseOpener(scope: NativeOverlayFocusScope, anchor: unknown): NativeFocusTarget | null {
  const origin = mouseOpenerByScope.get(scope);
  const reference = getNativeFocusTarget(anchor);
  if (!origin || scope.interactions !== origin.interaction || !reference || !origin.popup.contains?.(reference)) return null;
  mouseOpenerByScope.delete(scope);
  return getNativeFocusTarget(origin.opener);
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
