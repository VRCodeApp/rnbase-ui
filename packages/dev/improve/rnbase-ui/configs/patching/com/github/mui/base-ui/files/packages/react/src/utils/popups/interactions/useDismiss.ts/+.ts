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
        `import { isScopedNativeHardwareKey } from "../../../internals/NativeHardwareKeyScope.native";

import { isNativeEventPrevented } from "../../../internals/nativeEventPrevented.native";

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

const closeOnTriggerPress = useStableCallback((event: React.MouseEvent) => {
    if (store.select("open") && referencePress?.() && !isNativeEventPrevented(event)) {
      requestNativeDismiss(store, REASONS.triggerPress, event.nativeEvent);
    }
  });

const onPointerDown = useStableCallback((event: React.PointerEvent) => {
    const { button, pointerType } = event.nativeEvent;
    if (button === 0 && (pointerType === "mouse" || pointerType === "pen")) {
      closeOnTriggerPress(event);
    }
  });

const dismissesOnTriggerPress = referencePress !== undefined;`,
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
      ? { onClick: closeOnTriggerPress, onKeyDown, onPointerDown }
      : { onKeyDown };
    return { reference, trigger: reference, floating: { onKeyDown } };
  }, [closeOnTriggerPress, dismissesOnTriggerPress, enabled, onKeyDown, onPointerDown]);`,
        );
      }
    });
  },
});
