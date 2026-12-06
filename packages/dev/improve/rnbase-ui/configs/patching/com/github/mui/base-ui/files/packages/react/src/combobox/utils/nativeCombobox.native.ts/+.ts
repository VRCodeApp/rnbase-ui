import { createModule } from "#patch";

export default createModule(
  "Coordinate virtualized option refs, editor focus and highlight ownership without a DOM list.",
  `import * as React from "react";
import { TextInput } from "react-native";
import type { GestureResponderEvent } from "react-native";
import { nativeCompositeOrder } from "../../internals/composite/list/compareNativeOrder.native";
import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";
import { getNativeMouseModifiers, responderIdentity } from "../../internals/nativeMouseModifiers.native";
import { nativeHardwareMenuTag } from "../../internals/NativeHardwareKeyScope.native";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { measureNativeRect } from "../../internals/useNativeAnchoredLayout.native";
import { REASONS } from "../../internals/reasons";
import { getHighlightReason } from "../../utils/getHighlightReason";
import { nativePopupItemMetadata, nativePopupItemPressType } from "../../utils/popups/interactions/nativePopupItemMetadata.native";
import { getNativeDismissalStore, nativeOverlayOwnsStore } from "../../utils/popups/portal/NativeOverlayLayer.native";
import { markNativePortalTouch, useNativePortalTouchScrollLock, type PortalHostHandle } from "../../utils/popups/portal/NativePortalHost.native";
import type { DialogStore } from "../../dialog/store/DialogStore";
import type { ComboboxStore } from "../store";

export const nativeComboboxDialog = new WeakMap<ComboboxStore, DialogStore<unknown>>();
// A responder release activates only the innermost Pressable. The owning chip
// can observe that same native event when the touch end bubbles through it.
export const propagatedChipReleases = new WeakSet<object>();

type NativeComboboxPointerEvent = React.PointerEvent<HTMLElement>;
type OpeningDrag = { pointerId: number; held: boolean; hovered?: HTMLElement; forgetRelease?: () => void };
const openingDrags = new WeakMap<ComboboxStore, OpeningDrag>();
// Pressability can deliver a press after the pointer handler has already committed or vetoed it.
const consumedReleases = new WeakMap<ComboboxStore, { target: HTMLElement; event: PointerEvent }>();

type ResponderIdentity = NonNullable<ReturnType<typeof responderIdentity>>;
type ResponderDrag = { trigger: HTMLElement; start: ResponderIdentity; ownsPress: boolean; released: boolean; hovered?: HTMLElement };
const responderDrags = new WeakMap<ComboboxStore, ResponderDrag>();
// Pressability can deliver the trigger press after selection has already closed the popup.
const responderPresses = new WeakMap<ComboboxStore, ResponderDrag>();

const responderItems = new WeakMap<ComboboxStore, Map<number, HTMLElement>>();

export function registerComboboxResponderItem(store: ComboboxStore, item: HTMLElement) {
  if (!getNativeMouseModifiers()?.beginPrimaryMouseDrag) return;
  const tag = nativeHardwareMenuTag(item);
  if (tag == null) return;
  let rows = responderItems.get(store);
  if (!rows) {
    rows = new Map();
    responderItems.set(store, rows);
  }
  rows.set(tag, item);
  return () => { if (rows.get(tag) === item) rows.delete(tag); };
}

function matchesResponder(drag: ResponderDrag, identity: ResponderIdentity) {
  return drag.start[0] === identity[0] && drag.start[1] === identity[1] &&
    drag.start[2] === identity[2] && identity[3] >= drag.start[3];
}

export function beginNativeComboboxResponderDrag(store: ComboboxStore, event: React.TouchEvent<HTMLElement>, disabled: boolean) {
  responderPresses.delete(store);
  responderDrags.delete(store);
  const mouse = getNativeMouseModifiers();
  const identity = responderIdentity(event.nativeEvent);
  if (disabled || store.select("open") || store.state.inline || isNativeEventPrevented(event) || !identity) return false;
  const drag = { trigger: event.currentTarget, start: identity, released: false, ownsPress: false };
  responderPresses.set(store, drag);
  if (!mouse?.getPrimaryMouseDragPath || !mouse.beginPrimaryMouseDrag?.(...identity)) return false;
  clearNativeComboboxOpeningDrag(store);
  drag.ownsPress = true;
  responderDrags.set(store, drag);
  return true;
}

export function updateNativeComboboxResponderDrag(store: ComboboxStore, event: React.TouchEvent<HTMLElement>, release: boolean) {
  const drag = responderDrags.get(store);
  const identity = responderIdentity(event.nativeEvent);
  if (!drag || drag.released || !identity || !matchesResponder(drag, identity) || drag.trigger !== event.currentTarget) return;
  if (!store.select("open") || store.state.triggerElement !== drag.trigger || isNativeEventPrevented(event)) return;
  const path = getNativeMouseModifiers()?.getPrimaryMouseDragPath?.(...identity, release);
  if (!path?.length) return;
  const rows = responderItems.get(store);
  const item = path.map(tag => rows?.get(tag)).find(row => row != null);
  if (!release) {
    drag.hovered = item;
    if (item && !nativePopupItemMetadata.get(item)?.disabled) {
      nativeComboboxItemActivation.get(item)?.hover?.(event);
    }
    return;
  }
  drag.released = true;
  if (item) {
    if (drag.hovered === item && store.context.listRef.current[store.state.activeIndex ?? -1] === item &&
        nativeComboboxItemActivation.get(item)?.dragSelectable) {
      nativePopupItemPressType.set(event.nativeEvent, "mouse");
      activateNativeComboboxItem(item, event);
    }
    return;
  }
  if (getNativeDismissalStore() === store.interactions &&
      ![drag.trigger, store.state.positionerElement, store.state.listElement].some(
        host => host && path.includes(nativeHardwareMenuTag(host) ?? -1))) {
    cancelWhenOutside(store, drag, drag.trigger, event.nativeEvent);
  }
}

export function cancelNativeComboboxResponderDrag(store: ComboboxStore, event: React.TouchEvent<HTMLElement>) {
  const drag = responderPresses.get(store);
  const identity = responderIdentity(event.nativeEvent);
  if (!drag || drag.trigger !== event.currentTarget || !identity || !matchesResponder(drag, identity)) return;
  responderPresses.delete(store);
  if (responderDrags.get(store) !== drag) return;
  responderDrags.delete(store);
  if (!drag.released && store.select("open") && store.state.triggerElement === drag.trigger && !isNativeEventPrevented(event)) {
    store.setOpen(false, createChangeEventDetails(REASONS.cancelOpen, event.nativeEvent));
  }
}

function mouseDrag(store: ComboboxStore, event: PointerEvent) {
  const drag = openingDrags.get(store);
  return event.pointerType === "mouse" && event.isPrimary !== false && drag?.pointerId === event.pointerId ? drag : undefined;
}

export function hasNativeComboboxOpeningDrag(store: ComboboxStore) {
  return openingDrags.has(store) || responderDrags.has(store);
}

export function clearNativeComboboxOpeningDrag(store: ComboboxStore) {
  openingDrags.get(store)?.forgetRelease?.();
  openingDrags.delete(store);
  responderDrags.delete(store);
}

function cancelWhenOutside(store: ComboboxStore, drag: OpeningDrag | ResponderDrag, trigger: HTMLElement, sample: PointerEvent | TouchEvent) {
  const point = sample as Partial<PointerEvent>;
  const x = point.clientX ?? point.pageX ?? point.screenX;
  const y = point.clientY ?? point.pageY ?? point.screenY;
  if (x == null || y == null || !Number.isFinite(x) || !Number.isFinite(y)) return;
  measureNativeRect(trigger, (bounds) => {
    if (!bounds || (openingDrags.get(store) !== drag && responderDrags.get(store) !== drag) || store.state.triggerElement !== trigger || !store.select("open")) return;
    const tolerance = 5;
    if (x < bounds.x - tolerance || x > bounds.x + bounds.width + tolerance ||
        y < bounds.y - tolerance || y > bounds.y + bounds.height + tolerance) {
      store.setOpen(false, createChangeEventDetails(REASONS.cancelOpen, sample));
    }
  });
}

export function beginNativeComboboxOpeningDrag(
  store: ComboboxStore,
  event: NativeComboboxPointerEvent,
  destination: PortalHostHandle["destination"] | null,
) {
  const native = event.nativeEvent;
  if (native.isPrimary === false) return false;
  consumedReleases.delete(store);
  if (store.select("open") || store.state.inline) return false;
  clearNativeComboboxOpeningDrag(store);
  if (isNativeEventPrevented(event) ||
      native.pointerType !== "mouse" || native.button !== 0 || native.buttons !== 1 || !Number.isFinite(native.pointerId)) {
    return false;
  }
  const trigger = event.currentTarget;
  // On Android the responder release can activate the trigger before pointer-up reaches the hit View.
  const press = responderPresses.get(store);
  const sample = native as unknown as { target?: number; timestamp?: number };
  if (press?.trigger === trigger && press.start[1] === sample.target && press.start[2] === native.pointerId &&
      press.start[3] === sample.timestamp) {
    press.ownsPress = true;
  }
  const drag: OpeningDrag = { pointerId: native.pointerId, held: true };
  openingDrags.set(store, drag);
  if (destination) {
    drag.forgetRelease = destination.watchPointerRelease(native, (release, owner) => {
      if (!drag.held || openingDrags.get(store) !== drag) return;
      drag.held = false;
      const target = release.target as unknown as Element;
      if (store.state.triggerElement !== trigger || !store.select("open") ||
          nativeOverlayOwnsStore(store.interactions, owner) || nativeComboboxContains(trigger, target) ||
          nativeComboboxContains(store.state.positionerElement, target) || nativeComboboxContains(store.state.listElement, target)) return;
      cancelWhenOutside(store, drag, trigger, release.nativeEvent as unknown as PointerEvent);
    });
  }
  consumedReleases.set(store, { target: event.currentTarget, event: native });
  return true;
}

export function recordNativeComboboxItemPointer(store: ComboboxStore, event: NativeComboboxPointerEvent) {
  // Only the primary touch can own the press that follows a compatibility release.
  if (event.nativeEvent.isPrimary === false || event.nativeEvent.button !== 0) return;
  consumedReleases.delete(store);
  store.context.pointerDownItemRef.current = event.currentTarget;
}

export function hoverNativeComboboxDrag(store: ComboboxStore, event: NativeComboboxPointerEvent) {
  const drag = mouseDrag(store, event.nativeEvent);
  if (drag?.held && event.nativeEvent.buttons === 1) drag.hovered = event.currentTarget;
}

function consumeNativeComboboxDrag(store: ComboboxStore, event: NativeComboboxPointerEvent) {
  const drag = mouseDrag(store, event.nativeEvent);
  if (!drag?.held) return undefined;
  drag.held = false;
  return drag;
}

export function releaseNativeComboboxDragItem(store: ComboboxStore, event: NativeComboboxPointerEvent, highlighted: boolean) {
  const native = event.nativeEvent;
  const drag = native.button === 0 ? consumeNativeComboboxDrag(store, event) : undefined;
  if (!drag) return false;
  const startedOnItem = store.context.pointerDownItemRef.current === event.currentTarget;
  store.context.pointerDownItemRef.current = null;
  if (startedOnItem) return false;
  consumedReleases.set(store, { target: event.currentTarget, event: native });
  return store.select("open") && highlighted && drag.hovered === event.currentTarget && !isNativeEventPrevented(event);
}

export function releaseNativeComboboxDragTrigger(store: ComboboxStore, event: NativeComboboxPointerEvent, canceled = false) {
  const native = event.nativeEvent;
  const drag = canceled || native.button === 0 ? consumeNativeComboboxDrag(store, event) : undefined;
  if (!drag) return;
  const trigger = event.currentTarget;
  consumedReleases.set(store, { target: trigger, event: native });
  if (isNativeEventPrevented(event) || !store.select("open")) return;
  if (canceled) {
    store.setOpen(false, createChangeEventDetails(REASONS.cancelOpen, native));
  } else {
    cancelWhenOutside(store, drag, trigger, native);
  }
}

export function suppressNativeComboboxDragPress(store: ComboboxStore, event: React.MouseEvent) {
  const responder = responderPresses.get(store);
  const identity = responderIdentity(event.nativeEvent);
  if (responder?.ownsPress && responder.trigger === event.currentTarget && identity && matchesResponder(responder, identity)) return true;
  const release = consumedReleases.get(store);
  const native = event.nativeEvent as PointerEvent & { actionName?: string; key?: string };
  if (!release || release.target !== event.currentTarget || release.event === native || native.actionName || native.key) {
    return false;
  }
  if (native.pointerType) return native.pointerType === "mouse" && native.pointerId === release.event.pointerId;
  return Number.isFinite(native.pageX) && native.pageX === release.event.pageX && native.pageY === release.event.pageY;
}

const NativeComboboxOrder = React.createContext<{ collection: object; ordinal: number } | null>(null);

function NativeComboboxCollectionItem({ collection, ordinal, children }: {
  collection: object;
  ordinal: number;
  children?: React.ReactNode;
}) {
  const order = React.useMemo(() => ({ collection, ordinal }), [collection, ordinal]);
  return React.createElement(NativeComboboxOrder.Provider, { value: order }, children);
}

export function useNativeComboboxCollectionOrder(items: React.ReactNode[]) {
  const collection = React.useRef({}).current;
  return React.Children.map(items, (child, ordinal) =>
    child == null ? child : React.createElement(NativeComboboxCollectionItem, { collection, ordinal }, child),
  );
}

export function useNativeComboboxItemOrder() {
  const order = React.useContext(NativeComboboxOrder);
  return React.useCallback((item: HTMLElement | null) => {
    if (!item) return;
    if (order) nativeCompositeOrder.set(item, order);
    else nativeCompositeOrder.delete(item);
  }, [order]);
}

export const nativeComboboxItemActivation = new WeakMap<
  Element,
  {
    dragSelectable: boolean;
    hover?: ((event: React.TouchEvent<HTMLElement>) => void) | undefined;
    onClick?: React.MouseEventHandler | undefined;
    onPress?: ((event: GestureResponderEvent) => void) | undefined;
  }
>();

export function activateNativeComboboxItem(item: HTMLElement, source: React.KeyboardEvent | React.PointerEvent | React.TouchEvent<HTMLElement>) {
  if (nativePopupItemMetadata.get(item)?.disabled) {
    return;
  }
  if (source.type?.startsWith("key")) {
    nativePopupItemPressType.set(source.nativeEvent, "keyboard");
  }
  let prevented = false;
  const event = {
    ...source,
    type: "click",
    currentTarget: item,
    target: item,
    nativeEvent: source.nativeEvent,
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
    persist: () => source.persist?.(),
  };
  const handlers = nativeComboboxItemActivation.get(item);
  handlers?.onPress?.(event as unknown as GestureResponderEvent);
  if (!isNativeEventPrevented(event)) {
    handlers?.onClick?.(event as unknown as React.MouseEvent);
  }
}

export function nativeComboboxContains(parent?: Element | null, target?: Element | null) {
  return (
    target != null &&
    (parent === target || (typeof target === "object" && parent?.contains?.(target) === true))
  );
}

export function nativeComboboxBoundaryProps(store: ComboboxStore) {
  const markTouch = (event: GestureResponderEvent) =>
    markNativePortalTouch(event, store.interactions);
  return { onTouchStart: markTouch, onTouchEnd: markTouch };
}

export function useNativeComboboxTouchScrollLock(
  store: ComboboxStore,
  source: "group" | "input" | "trigger",
) {
  const open = store.useState("open");
  const modal = store.useState("modal");
  const openMethod = store.useState("openMethod");
  const group = store.useState("inputGroupElement");
  const input = store.useState("inputElement");
  const trigger = store.useState("triggerElement");
  const positioner = store.useState("positionerElement");
  // Follow the Combobox backdrop's cutout, which normally exposes the external editor.
  const cutout = group ?? input ?? trigger;
  const ownsCutout = source === (group ? "group" : input ? "input" : "trigger");
  return useNativePortalTouchScrollLock(
    store.interactions, open && modal && openMethod === "touch" && ownsCutout, cutout, positioner,
  );
}

export function nativeComboboxHighlightReason(event?: Event | React.SyntheticEvent) {
  return typeof event?.type === "string" ? getHighlightReason(event) : REASONS.none;
}

const focusedInputs = new WeakSet<HTMLInputElement>();

export function setNativeComboboxInputFocused(input: HTMLInputElement | null, focused: boolean) {
  if (input) {
    if (focused) {
      focusedInputs.add(input);
    } else {
      focusedInputs.delete(input);
    }
  }
}

export function isNativeComboboxInputFocused(input: HTMLInputElement) {
  return focusedInputs.has(input) || TextInput.State.currentlyFocusedInput() === (input as unknown);
}

export { nativeKeyboardEvent as nativeComboboxKeyEvent } from "../../internals/nativeKeyboardEvent.native";
`,
);
