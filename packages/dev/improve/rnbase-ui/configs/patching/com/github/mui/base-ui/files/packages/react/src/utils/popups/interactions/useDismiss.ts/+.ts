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
  dismissNativeBack,
  dismissNativeEscape,
  NativeOverlayContext,
  registerNativeOverlay,
  requestNativeDismiss,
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
  inheritPortalHost?: boolean | undefined;
  dismissOnTouchDrag?: boolean | undefined;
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
        "export function normalizeProp",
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
    referencePress,
    bubbles,
    backdropOnly,
    inheritPortalHost,
    dismissOnTouchDrag,
  } = props;`,
        );
        body.replace(
          "const positionerElement",
          `const { store: parent } = React.useContext(NativeOverlayContext);

const escape = useStableCallback((event?: KeyboardEvent) => {
    if (!escapeKey) {
      return true;
    }
    const details = requestNativeDismiss(store, REASONS.escapeKey, event);
    const bubble = typeof bubbles === "boolean" ? bubbles : bubbles?.escapeKey;
    return details.isCanceled || (!details.isPropagationAllowed && !bubble);
  });

const outside = useStableCallback((event: MouseEvent | TouchEvent, backdrop: boolean) => {
    if (outsidePress === false || (backdropOnly && !backdrop)) {
      return false;
    }
    if (typeof outsidePress === "function" && !outsidePress(event)) return false;
    const details = requestNativeDismiss(store, REASONS.outsidePress, event);
    return !details.isCanceled && typeof bubbles === "object" && bubbles.outsidePress === true;
  });

React.useLayoutEffect(() => {
    if (enabled && open) {
      return registerNativeOverlay({ store, parent, escape, outside, inheritPortalHost, dismissOnTouchDrag });
    }
    return undefined;
  }, [dismissOnTouchDrag, enabled, escape, inheritPortalHost, open, outside, parent, store]);

const onKeyDown = useStableCallback((event: React.KeyboardEvent) => {
    if (
      (event.key ?? event.nativeEvent.key) === "Escape" &&
      !isNativeEventPrevented(event) &&
      !(event.altKey || event.ctrlKey || event.shiftKey || event.metaKey) &&
      !(
        event.nativeEvent.altKey ||
        event.nativeEvent.ctrlKey ||
        event.nativeEvent.shiftKey ||
        event.nativeEvent.metaKey
      )
    ) {
      const handled = isScopedNativeHardwareKey(event.nativeEvent)
        ? dismissNativeEscape(store, event.nativeEvent)
        : dismissNativeBack(event.nativeEvent);
      if (handled) {
        event.stopPropagation();
      }
    }
  });

const onClick = useStableCallback((event: React.MouseEvent) => {
    if (store.select("open") && referencePress?.() && !isNativeEventPrevented(event)) {
      requestNativeDismiss(store, REASONS.triggerPress, event.nativeEvent);
    }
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
    const reference = { onClick, onKeyDown };
    return { reference, trigger: reference, floating: { onKeyDown } };
  }, [enabled, onClick, onKeyDown]);`,
        );
      }
    });
  },
});
