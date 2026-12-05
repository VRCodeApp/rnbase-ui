import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove(
        "import from @base-ui/utils/addEventListener",
        "import from @base-ui/utils/mergeCleanups",
        "import from @base-ui/utils/owner",
      );
      module.replace(
        "import from @base-ui/utils/useTimeout",
        `import { Platform } from "react-native";

import { isScopedNativeHardwareKey } from "../../../internals/NativeHardwareKeyScope.native";

import { isNativeEventPrevented } from "../../../internals/nativeEventPrevented.native";

import { getNativeMouseModifiers, getNativePrimaryPressRoute, isNativeNonPrimaryMouseRelease } from "../../../internals/nativeMouseModifiers.native";

import { REASONS } from "../../../internals/reasons";

import {
  dismissNativeKeyboardEscape,
  isNativePopupEditorEscape,
  NativeOverlayContext,
  registerNativeMouseDocument,
  registerNativeOverlay,
  requestNativeDismiss,
  setNativeUnfocusedEscape,
} from "../portal/NativeOverlayLayer.native";`,
      );
      module.remove(
        "import from @floating-ui/utils/dom",
        "import from @base-ui/utils/platform",
        "import from @base-ui/utils/shadowDom",
      );
      module.replace(
        "import from ../../../internals/createBaseUIEventDetails",
        `import type { UseDismissProps } from "./useDismiss.ts";

export type { UseDismissProps } from "./useDismiss.ts";

type NativeDismissProps = UseDismissProps & {
  backdropOnly?: boolean | undefined;
  hoverEscape?: boolean | undefined;
  inheritPortalHost?: boolean | undefined;
  dismissOnTouchDrag?: boolean | undefined;
  getOutsidePressTriggerId?: (() => string | undefined) | undefined;
};`,
      );
      module.remove(
        "import from ../../../internals/types",
        "import from ../../../internals/reasons",
        "import from ../createAttribute",
        "import from ../element",
        "import from ../event",
        "type PressType",
        "let openCount",
        "const escapeLayers",
        "const pressLayers",
        "function alwaysFalse",
        "export interface UseDismissProps",
      );
      module.signature(
        "export function useDismiss",
        `export function useDismiss(
  store: PopupInteractionStore,
  props: NativeDismissProps = {},
): ElementProps `,
      );
      {
        const body = module.body("export function useDismiss");
        body.replace(
          "const { enabled",
          `const {
    enabled = true,
    escapeKey = true,
    outsidePress = true,
    outsidePressEvent = "sloppy",
    referencePress,
    bubbles,
    backdropOnly,
    hoverEscape,
    inheritPortalHost,
    dismissOnTouchDrag,
    getOutsidePressTriggerId,
  } = props;`,
        );
        body.replace(
          "const positionerElement",
          `const { store: parent } = React.useContext(NativeOverlayContext);

const positioner = store.useState("positionerElement");
const mouseDocument = positioner && typeof positioner.dispatchEvent === "function"
  ? positioner.ownerDocument : null;
React.useEffect(() => {
    if (enabled && open && mouseDocument) return registerNativeMouseDocument(mouseDocument);
    return undefined;
  }, [enabled, open, mouseDocument]);

const { escapeKey: escapeBubbles, outsidePress: outsideBubbles } = normalizeProp(bubbles);

const escape = useStableCallback((event?: KeyboardEvent) => {
    if (!escapeKey) {
      return "blocked";
    }
    const details = requestNativeDismiss(store, REASONS.escapeKey, event);
    if (details.isCanceled) {
      return "blocked";
    }
    return details.isPropagationAllowed || escapeBubbles ? "bubble" : "dismissed";
  });

const outside = useStableCallback((event: MouseEvent | TouchEvent, modalBoundary: boolean) => {
    if (outsidePress === false || (backdropOnly && !modalBoundary)) {
      return false;
    }
    if (typeof outsidePress === "function" && !outsidePress(event)) return false;
    const details = requestNativeDismiss(store, REASONS.outsidePress, event);
    return !details.isCanceled && outsideBubbles;
  });

const outsideMousePhase = useStableCallback((): "click" | "pointerdown" => {
    const mode = typeof outsidePressEvent === "function" ? outsidePressEvent() : outsidePressEvent;
    return (typeof mode === "string" ? mode : mode.mouse) === "intentional" ? "click" : "pointerdown";
  });
const outsidePressTriggerId = useStableCallback(() => getOutsidePressTriggerId?.());

React.useLayoutEffect(() => {
    if (enabled && open) {
      return registerNativeOverlay({ store, parent, escape, outside, outsideMousePhase, outsidePressTriggerId, hoverEscape, inheritPortalHost, dismissOnTouchDrag });
    }
    return undefined;
  }, [dismissOnTouchDrag, enabled, escape, inheritPortalHost, open, outside, outsideMousePhase, outsidePressTriggerId, hoverEscape, parent, store]);
React.useLayoutEffect(() => {
    setNativeUnfocusedEscape(store, escapeKey && !hoverEscape);
  });

const onKeyDown = useStableCallback((event: React.KeyboardEvent) => {
    // This event is delivered to the editor, then its owning responder boundary.
    // Leave it available for callers on the intervening popup path to veto.
    if (isNativePopupEditorEscape(event.nativeEvent)) return;
    dismissNativeKeyboardEscape(event, isScopedNativeHardwareKey(event.nativeEvent) ? store : undefined);
  });

const closeOnTriggerPress = useStableCallback((event: React.MouseEvent | React.TouchEvent) => {
    if (store.select("open") && referencePress?.() && !isNativeEventPrevented(event)) {
      requestNativeDismiss(store, REASONS.triggerPress, event.nativeEvent);
    }
  });

const dismissesOnTriggerPress = referencePress !== undefined;
const android = Platform.OS === "android";
const mouseModifiers = android && enabled && dismissesOnTriggerPress ? getNativeMouseModifiers() : null;
const mouseDown = React.useRef<{ target: number; pointerId: number; timestamp: number; responder: boolean } | undefined>(undefined);

const clearMouseDown = useStableCallback(() => { mouseDown.current = undefined; });

const onTouchStart = useStableCallback((event: React.TouchEvent) => {
    clearMouseDown();
    if (getNativePrimaryPressRoute(mouseModifiers, event) !== "responder") return;
    const { target, identifier, timestamp } = event.nativeEvent as unknown as {
      target: number; identifier: number; timestamp: number;
    };
    mouseDown.current = { target, pointerId: identifier, timestamp, responder: true };
    closeOnTriggerPress(event);
  });

const onPointerDown = useStableCallback((event: React.PointerEvent) => {
    const { button, pointerType, pointerId, target, timestamp } = event.nativeEvent as {
      button: number; pointerType: string; pointerId?: number; target?: number; timestamp?: number;
    };
    const mouseLike = pointerType === "mouse" || pointerType === "pen";
    if (android) {
      mouseDown.current = pointerType === "mouse" && typeof target === "number" &&
        typeof pointerId === "number" && typeof timestamp === "number"
        ? { target, pointerId, timestamp, responder: false } : undefined;
    }
    if (button === 0 && mouseLike) {
      closeOnTriggerPress(event);
    }
  });

const onClick = useStableCallback((event: React.MouseEvent) => {
    if (android) {
      const native = event.nativeEvent as {
        pointerType?: string; pointerId?: number; target?: number; identifier?: number;
        timestamp?: number; changedTouches?: unknown[];
      };
      // Pressable can activate again on responder release after the down was
      // prevented or vetoed. The pointer stream can also deliver a click after
      // that release, so keep its identity until the pointer click arrives.
      const down = mouseDown.current;
      const pointerClick = native.pointerType === "mouse";
      const pointerId = pointerClick ? native.pointerId : native.changedTouches?.length ? native.identifier : undefined;
      if (down && native.target === down.target && pointerId === down.pointerId &&
          typeof native.timestamp === "number" && native.timestamp >= down.timestamp) {
        if (down.responder || pointerClick) mouseDown.current = undefined;
        return;
      }
      if (isNativeNonPrimaryMouseRelease(mouseModifiers, event)) return;
    }
    closeOnTriggerPress(event);
});`,
        );
        body.remove(
          "const storeContext",
          "const { events",
          "const tree",
          "const outsidePressFn",
          "const outsidePress",
          "const outsidePressEnabled",
          "const getOutsidePressEventProp",
          "const { escapeKey",
          "const pressStartedInsideRef",
          "const pressStartPreventedRef",
          "const suppressNextOutsideClickRef",
          "const sawPressWhileOpenRef",
          "const compositionEndPendingRef",
          "const currentPointerTypeRef",
          "const touchStateRef",
          "const cancelDismissOnEndTimeout",
          "const clearInsideReactTreeTimeout",
          "const compositionTimeout",
          "const clearInsideReactTree",
          "const isEventWithinOwnElements",
          "const closeOnReferencePress",
          "const closeOnEscapeKeyDown",
          "const layer",
          "const markInsideReactTree",
          "const markPressStartedInsideReactTree",
          "const markInsidePressStartPrevented",
          "React . useEffect ( ( ) => { function",
          "React . useEffect ( ( ) => clearInsideReactTree",
          "React . useEffect ( ( ) => { if",
          "const reference",
          "const floating",
        );
        body.replace(
          "return",
          `return React.useMemo(() => {
    if (!enabled) {
      return {};
    }
    const reference = dismissesOnTriggerPress
      ? {
          onClick, onKeyDown, onPointerDown,
          ...(android && { onTouchStart, onTouchCancel: clearMouseDown }),
        }
      : { onKeyDown };
    return { reference, trigger: reference, floating: { onKeyDown } };
  }, [android, clearMouseDown, dismissesOnTriggerPress, enabled, onClick, onKeyDown, onPointerDown, onTouchStart]);`,
        );
      }
    });
  },
});
