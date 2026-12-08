import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @base-ui/utils/useAnimationFrame",
        `import type { InteractionType } from "@base-ui/utils/useEnhancedClickHandler";

import { useStableCallback } from "@base-ui/utils/useStableCallback";`,
      );
      module.replace(
        "import from @base-ui/utils/empty",
        `import { createChangeEventDetails } from "../../../internals/createBaseUIEventDetails";

import { isNativeEventPrevented } from "../../../internals/nativeEventPrevented.native";

import { getNativeMouseModifiers, getNativePrimaryPressRoute, isNativePrimaryResponderClick } from "../../../internals/nativeMouseModifiers.native";

import { isNativeKeyboardActivation } from "../../../internals/nativeKeyboardEvent.native";

import { NativeOverlayFocusContext, getNativeFocusBeforePress, type NativeFocusTarget } from "../focus/NativeOverlayFocusContext.native";

import { NativePopupViewFocusContext } from "../../../internals/NativeHardwareKeyScope.native";

import { isMouseLikePointerType } from "../event";

import { nativePopupItemPressType } from "./nativePopupItemMetadata.native";

import { nativeHoverOpenEvents } from "./useHoverTriggerInteraction.native";

import { REASONS } from "../../../internals/reasons";`,
      );
      module.remove("import from @base-ui/utils/shadowDom");
      module.replace(
        "import from ../element",
        `import type { UseClickProps } from "./useClick.ts";

export type { UseClickProps } from "./useClick.ts";

export const nativeMouseTriggerFallback = new WeakMap<Event, NativeFocusTarget>();
export const nativePopupTriggerPressType = new WeakMap<Event, InteractionType>();

type NativePopupPress = PointerEvent & { identifier?: number; timestamp?: number };`,
      );
      module.remove(
        "import from ../event",
        "import from ../../../internals/createBaseUIEventDetails",
        "import from ../../../internals/reasons",
        "export interface UseClickProps",
      );
      module.signature(
        "export function useClick",
        `export function useClick(
  store: PopupInteractionStore,
  props: UseClickProps & {
    triggerElementRef?: React.RefObject<Element | null>;
    focusTriggerOnMouseDown?: boolean;
    singleAnchor?: boolean;
  } = {},
): ElementProps `,
      );
      {
        const body = module.body("export function useClick");
        body.replace(
          "const { enabled",
          `const {
    enabled = true,
    event: eventOption = "click",
    toggle = true,
    stickIfOpen = true,
    touchOpenDelay = 0,
    ignoreMouse = false,
    reason = REASONS.triggerPress,
    triggerElementRef,
    focusTriggerOnMouseDown = false,
    singleAnchor = false,
  } = props;`,
        );
        body.replace(
          "const storeContext",
          `const timeout = useTimeout();
const focusPopupView = React.useContext(NativePopupViewFocusContext);
const mouse = enabled && focusTriggerOnMouseDown && focusPopupView ? getNativeMouseModifiers() : null;
const pointerType = React.useRef<string | undefined>(undefined);
const focusScope = React.useContext(NativeOverlayFocusContext);
const mouseOrigin = React.useRef<{ target: NativeFocusTarget; pointer: number } | null>(null);
const mouseContact = React.useRef<PointerEvent | undefined>(undefined);
const editorPress = React.useRef<NativePopupPress | undefined>(undefined);
const activateOnMouseDown = eventOption !== "click";
const trackPointer = activateOnMouseDown || reason === REASONS.triggerPress || ignoreMouse;

const activate = useStableCallback((event: React.MouseEvent, activation?: string) => {
    const trigger = triggerElementRef?.current ?? event.currentTarget;
    const open = store.select("open");
    const preserve = typeof stickIfOpen === "function" ? stickIfOpen() : stickIfOpen;
    const openEvent = store.context.openEvent;
    const openType = openEvent?.type;
    // Fabric pointer payloads carry no event type, so hover requests are also known by identity.
    const openedByHover = openType === "pointerenter" || openType === "pointermove" ||
      (openEvent != null && nativeHoverOpenEvents.has(openEvent));
    // Single-anchor comboboxes can be positioned on the input even when a trigger is pressed.
    const inactiveTrigger =
      !singleAnchor && trigger != null && store.select("anchorElement") !== trigger;
    const nextOpen =
      !open ||
      !toggle ||
      inactiveTrigger ||
      (preserve && openedByHover);
    if (!nextOpen && reason === REASONS.triggerPress &&
        (activation === "mouse" || activation === "touch" ||
         activation === "pen" || activation === "keyboard")) {
      nativePopupTriggerPressType.set(event.nativeEvent, activation);
    }
    const origin = mouseOrigin.current;
    mouseOrigin.current = null;
    if (nextOpen && origin) {
      const native = event.nativeEvent as NativePopupPress;
      if ((native.pointerType === "mouse" && native.button === 0 && native.pointerId === origin.pointer) ||
          (native.identifier === origin.pointer && (activation === "mouse" || isNativePrimaryResponderClick(mouse, event)))) {
        nativeMouseTriggerFallback.set(native, origin.target);
      }
    }
    const details = createChangeEventDetails(reason, event.nativeEvent, trigger ?? undefined);
    timeout.clear();
    if (nextOpen && activation === "touch" && touchOpenDelay > 0) {
      timeout.start(touchOpenDelay, () => store.setOpen(true, details));
    } else {
      store.setOpen(nextOpen, details);
    }
  });

// A stock Android mouse enters touch mode through the responder when pointer dispatch is off.
const focusMouseTrigger = useStableCallback((event: React.SyntheticEvent) => {
    if (!focusTriggerOnMouseDown || store.select("open")) return;
    const native = event.nativeEvent as NativePopupPress;
    const target = focusScope && getNativeFocusBeforePress(focusScope.current, native.timeStamp);
    const pointer = native.pointerId ?? native.identifier;
    mouseOrigin.current = target && target !== event.currentTarget && typeof pointer === "number" ? { target, pointer } : null;
    if (!isNativeEventPrevented(event)) focusPopupView?.(event.currentTarget as HTMLElement);
  });
const onTouchStart = useStableCallback((event: React.TouchEvent) => {
    mouseOrigin.current = null;
    if (getNativePrimaryPressRoute(mouse, event) === "responder") {
      focusMouseTrigger(event);
    }
  });

const onPointerDown = useStableCallback((event: React.PointerEvent) => {
    const native = event.nativeEvent as NativePopupPress;
    const priorEditorPress = editorPress.current;
    editorPress.current = undefined;
    pointerType.current = native.pointerType;
    mouseContact.current = undefined;
    mouseOrigin.current = null;
    if (native.pointerType === "mouse" && native.button === 0 && native.isPrimary !== false) {
      focusMouseTrigger(event);
    }
    // Only a full primary mouse contact can own activation before release. Older
    // bridge events and touch still reach the regular activation handler.
    if (activateOnMouseDown && native.pointerType === "mouse" && native.isPrimary !== false &&
        native.button === 0 && native.buttons === 1 && Number.isFinite(native.pointerId)) {
      mouseContact.current = native;
      // Android can dispatch the editor's Pressability press-in before the pointer
      // down from the same MotionEvent. A veto of that request still owns the contact.
      const alreadyRequested = priorEditorPress && priorEditorPress.timestamp === native.timestamp &&
        priorEditorPress.identifier === native.pointerId &&
        priorEditorPress.pageX === native.pageX && priorEditorPress.pageY === native.pageY;
      if (!alreadyRequested && !ignoreMouse && !isNativeEventPrevented(event)) activate(event, "mouse");
    }
  });

const onPointerUp = useStableCallback((event: React.PointerEvent) => {
    const native = event.nativeEvent;
    const contact = mouseContact.current;
    if (contact && native.pointerType === "mouse" && native.button === 0 &&
        native.pointerId === contact.pointerId) {
      mouseContact.current = native;
    }
  });

const onPointerCancel = useStableCallback(() => {
    mouseOrigin.current = null;
    pointerType.current = undefined;
  });

const onClick = useStableCallback((event: React.MouseEvent) => {
    const native = event.nativeEvent as NativePopupPress;
    const pendingPointer = pointerType.current;
    const contact = mouseContact.current;
    // Keyboard and accessibility activation can have no preceding pointer event.
    const explicitType = isNativeKeyboardActivation(native)
      ? "keyboard"
      : (nativePopupItemPressType.get(native) ?? native.pointerType);
    if (activateOnMouseDown && explicitType === "mouse" && Number.isFinite(native.pointerId) &&
        (native.button > 0 || native.isPrimary === false || native.pointerId === contact?.pointerId ||
         (eventOption === "mousedown-only" && typeof native.buttons === "number"))) {
      return;
    }
    pointerType.current = undefined;
    const responder = "changedTouches" in native;
    // Menu items can identify the responder release as a mouse before forwarding it here.
    // The down event already handled this pointer, including a caller veto.
    if (activateOnMouseDown && responder && contact && pendingPointer === "mouse" &&
        ((explicitType === "mouse" && native.identifier === contact.pointerId) ||
         (!explicitType && Number.isFinite(native.pageX) && native.pageX === contact.pageX && native.pageY === contact.pageY))) {
      return;
    }
    if (isNativeEventPrevented(event) ||
        (ignoreMouse && isMouseLikePointerType(explicitType ?? pendingPointer, true))) {
      return;
    }
    if (activateOnMouseDown && reason === REASONS.inputPress && responder && !explicitType &&
        Number.isFinite(native.timestamp)) {
      editorPress.current = native;
    }
    // An untyped responder is touch unless pointer tracking identified its source.
    // A stock non-pointer click has no touch payload and carries no stale modality.
    activate(event, explicitType || (responder ? pendingPointer || "touch" : undefined));
  });`,
        );
        body.remove(
          "const pointerTypeRef",
          "const frame",
          "const touchOpenTimeout",
          "const reference",
        );
        body.replace(
          "return",
          `return React.useMemo(
    () => (enabled ? { reference: {
      onClick,
      ...(mouse?.getPrimaryPressRoute && { onTouchStart }),
      ...(trackPointer && { onPointerDown, onPointerCancel }),
      ...(activateOnMouseDown && { onPointerUp }),
    } } : {}),
    [enabled, trackPointer, activateOnMouseDown, mouse, onTouchStart, onClick, onPointerCancel, onPointerDown, onPointerUp],
  );`,
        );
      }
    });
  },
});
