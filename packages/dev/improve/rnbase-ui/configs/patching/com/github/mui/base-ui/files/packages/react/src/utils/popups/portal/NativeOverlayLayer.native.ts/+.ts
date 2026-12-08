import { createModule } from "#patch";

export default createModule(
  "Route Android back and Escape to the topmost registered native overlay.",
  `"use client";

import * as React from "react";
import { BackHandler, Platform, TextInput, TurboModuleRegistry, View, findNodeHandle, type HostComponent, type KeyDownEvent, type TurboModule, type ViewProps } from "react-native";
import { isNativeEventPrevented } from "../../../internals/nativeEventPrevented.native";
import { getNativeTabbableChildren, NativeOverlayFocusContext } from "../focus/NativeOverlayFocusContext.native";
import { createChangeEventDetails } from "../../../internals/createBaseUIEventDetails";
import { hasNativeUnfocusedEscape } from "../../../internals/NativeHardwareKeyScope.native";
import type { REASONS } from "../../../internals/reasons";
import type { PopupInteractionStore } from "../types";

export const NativeOverlayContext = React.createContext<{
  store?: PopupInteractionStore | undefined;
  insideModal: boolean;
}>({ insideModal: false });

// An accessibility service can activate a Button without a click that bubbles. The Button asks the
// nearest portal host before it runs, then hands it the activation as a click would have arrived.
export const NativeAccessibilityActivationContext = React.createContext<
  ((target: unknown, owner: PopupInteractionStore | undefined) => ((sample: object) => void) | undefined) | null
>(null);

interface Layer {
  store: PopupInteractionStore;
  parent?: PopupInteractionStore | undefined;
  inheritPortalHost?: boolean | undefined;
  hoverEscape?: boolean | undefined;
  escape: (event?: KeyboardEvent) => "blocked" | "dismissed" | "bubble";
  outside: (event: MouseEvent | TouchEvent, modalBoundary: boolean) => boolean;
  outsideMousePhase?: () => "click" | "pointerdown";
  outsidePressTriggerId?: () => string | undefined;
  dismissOnTouchDrag?: boolean | undefined;
}

type RegisteredLayer = Layer & {
  hoverEscapeId?: number | undefined;
  unfocusedEscapeId?: number | undefined;
};

const layers = new Map<PopupInteractionStore, RegisteredLayer>();
const dismissalListeners = new Set<() => void>();
let nextHoverEscapeId = 0;
let nextUnfocusedEscapeId = 0;

export function subscribeToNativeDismissalLayer(listener: () => void) {
  dismissalListeners.add(listener);
  return () => { dismissalListeners.delete(listener); };
}
const hardwareEscapeHandlers = new WeakMap<PopupInteractionStore, React.KeyboardEventHandler>();
const outsideTouches = new WeakSet<MouseEvent | TouchEvent>();
let subscription: ReturnType<typeof BackHandler.addEventListener> | undefined;

// A private PopupTree supplies node IDs rather than a native portal context.
// Resolve the current parent after the layout effects have registered both layers.
function parentStore(layer: Layer | undefined): PopupInteractionStore | undefined {
  if (!layer || layer.parent) return layer?.parent;
  const id = layer.store.select("popupParentNodeId");
  const tree = layer.store.select("popupTree");
  if (id && tree) {
    for (const { store } of layers.values()) {
      if (store.select("popupNodeId") === id && store.select("popupTree") === tree) return store;
    }
  }
  return undefined;
}

function parentLayer(layer: Layer) {
  const store = parentStore(layer);
  return store ? layers.get(store) : undefined;
}

function getTopLayer(candidates: Iterable<RegisteredLayer> = layers.values()) {
  const openLayers = Array.from(candidates).filter(({ store }) => store.select("open"));
  const parents = new Set(openLayers.map(parentStore));
  const leaves = openLayers.filter((layer) => !parents.has(layer.store));
  if (leaves.length < 2) return leaves[0];
  // Inline popups can nest without a portal or popup tree. A parent's layout
  // effect can register after its child even though the child is on top.
  for (const layer of openLayers) {
    if (!parentStore(layer)) {
      const enclosing = getNativePositionerStore(layer.store.select("positionerElement")?.parentElement);
      if (enclosing) parents.add(enclosing);
    }
  }
  return leaves.findLast((layer) => !parents.has(layer.store));
}

// Fabric surfaces with imperative events enabled can dispatch a standalone mouse
// event. Stock pointer and responder delivery continues through the portal host.
const mouseScopes = new WeakMap<object, object>();

export function registerNativeMouseScope(view: object | null, scope: object) {
  if (!view) return undefined;
  mouseScopes.set(view, scope);
  return () => { mouseScopes.delete(view); };
}

export function nativePressScopeOf(node: Node | null | undefined) {
  for (let current = node; current; current = current.parentNode) {
    const scope = mouseScopes.get(current);
    if (scope) return scope;
  }
  return undefined;
}

const mouseDocuments = new WeakMap<Document, { listeners: number; remove(): void }>();

export function registerNativeMouseDocument(doc: Document) {
  let registration = mouseDocuments.get(doc);
  if (!registration) {
    const pending = new WeakMap<MouseEvent, Layer>();
    let pointer: { id: number; target: EventTarget | null } | undefined;
    type FabricPointer = PointerEvent & { nativeEvent?: PointerEvent };
    function pointerDown(event: FabricPointer) {
      const sample = event.nativeEvent ?? event;
      if (sample.isPrimary !== false && sample.button === 0) {
        pointer = { id: sample.pointerId, target: event.target };
      }
    }
    function pointerEnd(event: FabricPointer) {
      if (pointer?.id === (event.nativeEvent ?? event).pointerId) pointer = undefined;
    }
    function capture(event: MouseEvent) {
      if (event.button !== 0 || (pointer && pointer.target === event.target)) return;
      const layer = getTopLayer();
      const positioner = layer?.store.select("positionerElement");
      if (!layer || positioner?.ownerDocument !== doc || layer.outsideMousePhase?.() !== "pointerdown") return;
      const scope = nativePressScopeOf(positioner);
      if (!scope || event.composedPath().some((node) => mouseScopes.get(node) === scope)) {
        pending.set(event, layer);
      }
    }
    function bubble(event: MouseEvent) {
      const layer = pending.get(event);
      pending.delete(event);
      if (!layer || layer !== getTopLayer() || event.defaultPrevented) return;
      for (const node of event.composedPath()) {
        for (const { store } of layers.values()) {
          if (node === store.select("anchorElement") || node === store.select("positionerElement")) {
            dismissNativeOutside(layer.store, event, undefined, store);
            return;
          }
        }
      }
      dismissNativeOutside(layer.store, event);
    }
    doc.addEventListener("pointerdown", pointerDown, true);
    doc.addEventListener("pointerup", pointerEnd, true);
    doc.addEventListener("pointercancel", pointerEnd, true);
    doc.addEventListener("mousedown", capture, true);
    doc.addEventListener("mousedown", bubble);
    registration = { listeners: 0, remove() {
      doc.removeEventListener("pointerdown", pointerDown, true);
      doc.removeEventListener("pointerup", pointerEnd, true);
      doc.removeEventListener("pointercancel", pointerEnd, true);
      doc.removeEventListener("mousedown", capture, true);
      doc.removeEventListener("mousedown", bubble);
    } };
    mouseDocuments.set(doc, registration);
  }
  registration.listeners += 1;
  return () => {
    if (--registration.listeners === 0) {
      registration.remove();
      mouseDocuments.delete(doc);
    }
  };
}

// A storeless portal has no layer of its own. Its declaration can be inside
// an inline positioner even though its contents mount under another host.
export function getNativePortalSourceStore(source: React.ComponentRef<typeof View> | null) {
  return getNativePositionerStore(source?.parentElement);
}

export function getNativePositionerStore(target: unknown) {
  for (let node = target as Element | null; node; node = node.parentElement) {
    for (const { store } of layers.values()) {
      const positioner: unknown = store.select("positionerElement");
      if (node === positioner && store.select("open")) return store;
    }
  }
  return undefined;
}

export function getNativeDismissalLayer(isHosted?: (store: PopupInteractionStore) => boolean) {
  const top = getTopLayer();
  if (!isHosted) {
    return top;
  }
  for (
    let layer = top;
    layer;
    layer = layer.inheritPortalHost ? parentLayer(layer) : undefined
  ) {
    if (isHosted(layer.store)) {
      return top;
    }
  }
  return undefined;
}

export function getNativeDismissalStore() {
  return getTopLayer()?.store;
}

export function nativeOverlayOwnsStore(
  owner: PopupInteractionStore,
  store: PopupInteractionStore | undefined,
) {
  for (let layer = store; layer; layer = parentStore(layers.get(layer))) {
    if (layer === owner) return true;
  }
  return false;
}

export function nativeOverlayDescendantContains(
  owner: PopupInteractionStore,
  contains: (element: unknown) => boolean,
) {
  for (const layer of layers.values()) {
    const { store } = layer;
    if (store.select("open") && nativeOverlayOwnsStore(owner, parentStore(layer)) &&
        (contains(store.select("positionerElement")) || contains(store.select("anchorElement")))) {
      return true;
    }
  }
  return false;
}

export function registerNativeOverlay(layer: Layer) {
  const { store } = layer;
  const { events } = store.context;
  const registration: RegisteredLayer = {
    ...layer,
    hoverEscapeId: layer.hoverEscape ? ++nextHoverEscapeId : undefined,
  };
  layers.set(store, registration);
  dismissalListeners.forEach((listener) => listener());
  // A close and reopen can be batched without unregistering the layer.
  // Give the next gesture a new identity while preserving registration order.
  function resetTouchOwnership(details: { open: boolean }) {
    const current = layers.get(store);
    if (!details.open && current) {
      layers.set(store, {
        ...current,
        unfocusedEscapeId: current.unfocusedEscapeId == null ? undefined : ++nextUnfocusedEscapeId,
      });
      if (current.unfocusedEscapeId != null) dismissalListeners.forEach((listener) => listener());
    }
  }
  events.on("openChange", resetTouchOwnership);
  subscription ??= BackHandler.addEventListener("hardwareBackPress", () => dismissNativeBack());
  return () => {
    events.off("openChange", resetTouchOwnership);
    layers.delete(store);
    dismissalListeners.forEach((listener) => listener());
    if (!layers.size) {
      subscription?.remove();
      subscription = undefined;
    }
  };
}

export function setNativeUnfocusedEscape(store: PopupInteractionStore, enabled: boolean) {
  if (!hasNativeUnfocusedEscape) return;
  const layer = layers.get(store);
  if (!layer || (layer.unfocusedEscapeId != null) === enabled) return;
  // Toggling Escape must preserve the layer identity of a held outside press.
  layer.unfocusedEscapeId = enabled ? ++nextUnfocusedEscapeId : undefined;
  dismissalListeners.forEach((listener) => listener());
}

export function dismissNativeBack(event?: KeyboardEvent) {
  const { accepted, stop } = dismissEscapeLayer(getTopLayer(), event);
  return accepted || stop;
}

function dismissEscapeLayer(
  layer: RegisteredLayer | undefined,
  event?: KeyboardEvent,
  windowOwns?: (store: PopupInteractionStore) => boolean,
) {
  // Unfocused Window Escape can reach independent layers. Snapshot the open
  // registrations so a caller opening another popup cannot dismiss it with the same key.
  const pending = windowOwns && new Set([...layers.values()].filter((entry) => entry.store.select("open")));
  let accepted = false;
  while (layer) {
    pending?.delete(layer);
    const result = layer.escape(event);
    accepted ||= result !== "blocked";
    if (result !== "bubble") {
      return { accepted, stop: true };
    }
    layer = parentLayer(layer);
    if (pending && windowOwns && (!layer || !pending.has(layer))) {
      layer = getTopLayer([...pending].filter((entry) => layers.get(entry.store) === entry &&
        entry.unfocusedEscapeId != null && windowOwns(entry.store)));
    }
  }
  return { accepted, stop: false };
}

// A key delivered to one popup goes first to the popup open on top of it in the same popup tree,
// as upstream's tree keeps a parent from taking Escape while a nested popup is open.
function keyboardEscapeLayer(store: PopupInteractionStore) {
  const tree = store.select("popupTree");
  const nested = tree && Array.from(layers.values()).filter((layer) => {
    if (layer.store.select("popupTree") !== tree) return false;
    for (let current = parentStore(layer); current; current = parentStore(layers.get(current))) {
      if (current === store) return true;
    }
    return false;
  });
  return (nested && getTopLayer(nested)) || layers.get(store);
}

export function dismissNativeKeyboardEscape(
  event: React.KeyboardEvent,
  store?: PopupInteractionStore,
  windowOwns?: (owner: PopupInteractionStore) => boolean,
) {
  const native = event.nativeEvent;
  if (
    (event.key ?? native.key) !== "Escape" ||
    native.isComposing || native.keyCode === 229 || event.keyCode === 229 ||
    isNativeEventPrevented(event) ||
    event.altKey || event.ctrlKey || event.shiftKey || event.metaKey ||
    native.altKey || native.ctrlKey || native.shiftKey || native.metaKey
  ) {
    return;
  }
  const layer = store ? keyboardEscapeLayer(store) : getTopLayer();
  const { accepted, stop } = dismissEscapeLayer(layer, native, windowOwns);
  if (accepted) event.preventDefault?.();
  if (stop) event.stopPropagation?.();
}

export function registerNativeHardwareEscape(
  store: PopupInteractionStore,
  handler: React.KeyboardEventHandler,
) {
  hardwareEscapeHandlers.set(store, handler);
  return () => {
    if (hardwareEscapeHandlers.get(store) === handler) {
      hardwareEscapeHandlers.delete(store);
    }
  };
}

export function dispatchNativeHardwareEscape(
  store: PopupInteractionStore,
  event: React.KeyboardEvent,
) {
  const handler = hardwareEscapeHandlers.get(store);
  if (handler) {
    handler(event);
  } else {
    dismissNativeKeyboardEscape(event, store);
  }
}

export function dismissNativeOutside(
  store: PopupInteractionStore,
  event: MouseEvent | TouchEvent,
  backdrop?: { owner: PopupInteractionStore | undefined },
  insideStore?: PopupInteractionStore,
  enclosingSurface = false,
) {
  let layer = getTopLayer();
  if (!layer || layer.store !== store || outsideTouches.has(event)) {
    return;
  }
  const owner = backdrop?.owner;
  if (owner && owner !== store) {
    let ancestor = parentStore(layer);
    while (ancestor && ancestor !== owner) {
      ancestor = parentStore(layers.get(ancestor));
    }
    if (ancestor !== owner) {
      return;
    }
  }
  outsideTouches.add(event);
  while (layer && layer.store !== insideStore) {
    const appliedToBackdrop = Boolean(backdrop && (!owner || owner === layer.store));
    const modalBoundary = appliedToBackdrop || (enclosingSurface && layer.store === store);
    if (!layer.outside(event, modalBoundary) || layer.store === owner) break;
    layer = parentLayer(layer);
  }
}

export function requestNativeDismiss(
  store: PopupInteractionStore,
  reason: typeof REASONS.outsidePress | typeof REASONS.escapeKey | typeof REASONS.triggerPress,
  event?: MouseEvent | TouchEvent | KeyboardEvent,
) {
  const details = createChangeEventDetails(reason, event);
  store.setOpen(false, details);
  return details;
}

interface EscapeModule extends TurboModule {
  prepare(): string | null;
  bindListEditor?(owner: string, tag: number): void;
  bindEditor(owner: string, tag: number | null): void;
}

let EscapeScope: HostComponent<ViewProps> | undefined;
const subscribeToNothing = () => () => {};

export function isNativePopupEditorEscape(event: object) {
  return "rnbasePopupEditorEscape" in event && event.rnbasePopupEditorEscape === true;
}

function prepare() {
  const runtime = globalThis as typeof globalThis & { RN$Bridgeless?: boolean };
  if (Platform.OS !== "ios" || runtime.RN$Bridgeless !== true) return null;
  const bridge = TurboModuleRegistry.get<EscapeModule>("RnbasePopupEditorEscape");
  if (typeof bridge?.prepare !== "function") return null;
  try {
    const token = bridge.prepare();
    return token ? { token, bridge } : null;
  } catch {
    return null;
  }
}

type TrapTarget = { focus(): void };

// Moves iPhone focus the way Tab does inside a focus trap. A View accepts focus only with React
// Native's imperative focus, so an editor that keeps focus passes Tab on to the next control.
function moveNativeTrapFocus(candidates: TrapTarget[], current: unknown, direction: 1 | -1) {
  const total = candidates.length;
  const from = candidates.indexOf(current as TrapTarget);
  const start = from < 0 && direction < 0 ? total : from;
  const editor = TextInput.State.currentlyFocusedInput();
  function visit(step: number) {
    const target = candidates[(((start + direction * step) % total) + total) % total];
    if (!target || target === current) return;
    target.focus();
    if (!editor || step >= total) return;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (TextInput.State.currentlyFocusedInput() === editor) visit(step + 1);
    }));
  }
  if (total > 0) visit(1);
}

export function NativePopupEditorEscapeScope({
  store,
  enabled,
  editor,
  listNavigation = false,
  dismisses = true,
  trapsTab = false,
  children,
}: {
  store: PopupInteractionStore;
  enabled: boolean;
  editor?: Element | null | undefined;
  listNavigation?: boolean;
  /** False for an editor inside the popup, whose portal scope already dismisses. */
  dismisses?: boolean;
  /** Keep hardware Tab inside this popup. */
  trapsTab?: boolean;
  children: React.ReactNode;
}) {
  const [native] = React.useState(prepare);
  const owner = React.useId();
  const external = editor !== undefined;
  const focusScope = React.useContext(NativeOverlayFocusContext);
  const active = React.useSyncExternalStore(
    native && enabled ? subscribeToNativeDismissalLayer : subscribeToNothing,
    () => enabled && getNativeDismissalStore() === store,
    () => false,
  );
  React.useLayoutEffect(() => {
    if (!native || !active || !editor || typeof native.bridge.bindEditor !== "function") return;
    let tag: number | null;
    try {
      tag = findNodeHandle(editor as unknown as React.Component);
    } catch {
      return;
    }
    if (tag == null) return;
    if (listNavigation && typeof native.bridge.bindListEditor === "function") {
      native.bridge.bindListEditor(owner, tag);
    } else {
      native.bridge.bindEditor(owner, tag);
    }
    return () => native.bridge.bindEditor(owner, null);
  }, [active, editor, listNavigation, native, owner]);
  if (!native) return children;

  if (!EscapeScope) {
    const { get } = require("react-native/Libraries/NativeComponent/NativeComponentRegistry");
    EscapeScope = get("RnbasePopupEditorEscapeScope", () => ({
      uiViewClassName: "RnbasePopupEditorEscapeScope",
      bubblingEventTypes: {
        topKeyDown: {
          phasedRegistrationNames: { captured: "onKeyDownCapture", bubbled: "onKeyDown" },
        },
      },
      validAttributes: { onKeyDown: true },
    })) as HostComponent<ViewProps>;
    // The external editor uses its existing native host. Register the event
    // even if this scope does not need to mount the native responder view.
    require("react-native/Libraries/Renderer/shims/ReactNativeViewConfigRegistry").get("RnbasePopupEditorEscapeScope");
  }

  function onKeyDown(event: KeyDownEvent) {
    // The editor and popup callers saw this event on its original Fabric path.
    if (!enabled || getNativeDismissalStore() !== store) return;
    if (isNativePopupEditorEscape(event.nativeEvent)) {
      dismissNativeKeyboardEscape(event as unknown as React.KeyboardEvent, store);
      return;
    }
    const { key, shiftKey } = event.nativeEvent as { key?: string; shiftKey?: boolean };
    if (!trapsTab || key !== "Tab" || isNativeEventPrevented(event)) return;
    const popup = (store as unknown as { select(key: "popupElement"): object | null }).select("popupElement");
    if (!popup || !focusScope) return;
    moveNativeTrapFocus(
      getNativeTabbableChildren(focusScope, popup as never) as unknown as TrapTarget[],
      TextInput.State.currentlyFocusedInput() ?? focusScope.current.focused,
      shiftKey ? -1 : 1,
    );
  }
  if (external) return React.createElement(View, { style: { display: "contents" }, onKeyDown: dismisses ? onKeyDown : undefined }, children);
  return React.createElement(EscapeScope, {
    collapsable: false,
    accessible: false,
    style: { display: "contents" },
    nativeID: active ? (trapsTab ? native.token + "|trap" : native.token) : undefined,
    onKeyDown,
    children,
  });
}
`,
);
