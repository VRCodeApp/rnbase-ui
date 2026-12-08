import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from react-dom",
        `import { useRenderElement } from "../../internals/useRenderElement";

import { useCompositeItem } from "../../internals/composite/item/useCompositeItem";

import { useButton } from "../../internals/use-button";

import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";

import { REASONS } from "../../internals/reasons";

import { pressableTriggerOpenStateMapping } from "../../utils/popups/popupStateMapping";`,
      );
      module.remove(
        "import from @base-ui/utils/addEventListener",
        "import from @base-ui/utils/useIsoLayoutEffect",
        "import from @base-ui/utils/owner",
        "import from @base-ui/utils/useStableCallback",
        "import from @base-ui/utils/useTimeout",
        "import from @base-ui/utils/useAnimationFrame",
        "import from @base-ui/utils/useValueAsRef",
        "import from @base-ui/utils/empty",
        "import from @base-ui/utils/shadowDom",
        "import from ../../utils/popups/interactions/safePolygon",
        "import from ../../utils/popups/interactions/useClick",
        "import from ../../utils/popups/floating-root/useFloatingRootStore",
        "import from ../../utils/popups/tree/PopupTree",
        "import from ../../utils/popups/interactions/useHoverTriggerInteraction",
        "import from ../../utils/popups/interactions/hoverIntent",
        "import from ../../utils/popups/focus/tabbable",
        "import from ../../utils/popups/event",
        "import from ../../utils/popups/interactions/useHoverShared",
        "import from ../../internals/types",
      );
      module.replace(
        "import from ../root/NavigationMenuRootContext",
        `import { useNavigationMenuRootContext } from "../root/NavigationMenuRootContext";

import { NativeHardwareNavigationMenuTrigger, NativePopupViewFocusContext, useNativeHostFocusRef } from "../../internals/NativeHardwareKeyScope.native";

import { Platform } from "react-native";
import { getNativeMouseModifiers, isNativePrimaryResponderClick } from "../../internals/nativeMouseModifiers.native";

import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { isNativeReleaseLeave } from "../../utils/popups/portal/nativeReleaseLeave.native";`,
      );
      module.replace(
        "import from ../../internals/createBaseUIEventDetails",
        `import type {
  NavigationMenuTriggerProps,
  NavigationMenuTriggerState,
} from "./NavigationMenuTrigger.tsx";

export type {
  NavigationMenuTriggerProps,
  NavigationMenuTriggerState,
} from "./NavigationMenuTrigger.tsx";`,
      );
      module.remove(
        "import from ../../internals/reasons",
        "import from ../../internals/constants",
        "import from ../../utils/popups/focus/FocusGuard",
        "import from ../../utils/popups/popupStateMapping",
        "import from ../../internals/stateAttributesMapping",
        "import from ../utils/isOutsideMenuEvent",
        "import from ../../internals/composite/item/CompositeItem",
        "import from ../../internals/use-button",
        "import from ../../internals/useAnimationsFinished",
        "import from ../../utils/getCssDimensions",
        "import from ../root/NavigationMenuRoot",
        "import from ../utils/constants",
        "import from ../utils/setSharedFixedSize",
        "import from ../list/NavigationMenuDismissContext",
        "import from ../popup/NavigationMenuPopupCssVars",
        "import from ../positioner/NavigationMenuPositionerCssVars",
        "import from ../../merge-props",
        "const DEFAULT_SIZE",
      );
      {
        const body = module.body("export const NavigationMenuTrigger");
        body.replace(
          "const { render",
          `const {
    className: _className,
    render,
    style: _style,
    disabled = false,
    nativeButton = true,
    ...elementProps
  } = componentProps;`,
        );
        body.remove("const { value ,");
        body.replace(
          "const nodeId",
          `const {
    value,
    setValue,
    nested,
    orientation,
    contents,
    popupId,
    positionerElement,
    registerTrigger,
    requestHover,
    cancelHover,
    cancelHoverPath,
    shouldKeepHoverOpen,
  } = useNavigationMenuRootContext();

const open = value === itemValue;

const direction = useDirection();

const openKey = orientation === "horizontal" ? "ArrowDown" : direction === "rtl" ? "ArrowLeft" : "ArrowRight";

const focusPopupView = React.useContext(NativePopupViewFocusContext);

const popupFocusRef = useNativeHostFocusRef(!render);
const mouseModifiers = Platform.OS === "android" ? getNativeMouseModifiers() : null;

const hovered = React.useRef(false);

const pressedPointer = React.useRef<React.PointerEvent["nativeEvent"] | null>(null);

function updateHover(inside: boolean, event: React.SyntheticEvent) {
  if (hovered.current === inside || (inside && disabled)) {
    return;
  }
  const accepted = requestHover(inside ? itemValue : null, event);
  hovered.current = inside && accepted;
}

const metadata = React.useMemo(
    () => ({ active: open, disabled, focusableWhenDisabled: true }),
    [open, disabled],
  );

const { compositeProps, compositeRef } = useCompositeItem({ metadata });

const { buttonRef, getButtonProps } = useButton({
    disabled,
    native: nativeButton,
    focusableWhenDisabled: true,
    androidStockSpaceClick: nativeButton && !render ? "always" : undefined,
  });

const register = React.useCallback(
    (node: HTMLElement | null) => registerTrigger(itemValue, node),
    [itemValue, registerTrigger],
  );

const openContent = open
    ? [...contents.values()].find((entry) => entry.value === itemValue)
    : undefined;`,
        );
        body.remove(
          "const tree",
          "const dismissProps",
          "const direction",
          "const stickIfOpenTimeout",
          "const mutationFrame",
          "const resizeFrame",
          "const sizeFrame",
          "const [ triggerElement",
          "const [ stickIfOpen",
          "const [ pointerType",
          "const triggerElementRef",
          "const prevSizeRef",
          "const skipAutoSizeSyncRef",
          "const isActiveItem",
          "const isActiveItemRef",
          "const interactionsEnabled",
          "const hoverPopupElement",
          "const hoverInteractionsEnabled",
          "const runOnceAnimationsFinish",
          "const handleTriggerElement",
          "const cancelAutoSizeReset",
          "useIsoLayoutEffect ( ( ) => { if ( isActiveItem ) { return",
          "function setAutoSizes",
          "function clearFixedSizes",
          "function scheduleAutoSizeReset",
          "const handleValueChange",
          "const handleInterruptedMutationResize",
          "const syncCurrentSize",
          "const getMutationBaseline",
          "React . useEffect ( ( ) => { if ( ! open ) { stickIfOpenTimeout",
          "React . useEffect ( ( ) => { if ( ! mounted",
          "useIsoLayoutEffect ( ( ) => { if ( !",
          "React . useEffect ( ( ) => { if ( ! open ||",
          "React . useEffect ( ( ) => { const",
          "useIsoLayoutEffect ( ( ) => { if ( isActiveItemRef",
          "function handleOpenChange",
          "const floatingRootStore",
          "const hoverIntent",
          "const shouldBlockSafePolygonPointerEvents",
          "React . useEffect ( ( ) => { if ( ! open ) { floatingRootStore",
          "const getInlineHandleCloseContext",
          "function getScope",
          "const hoverProps",
          "const hover",
          "const click",
          "const referenceProps",
          "useIsoLayoutEffect ( ( ) => { if ( isActiveItem ) { setFloatingRootStore",
          "function handleActivation",
          "const handleOpenEvent",
          "const state",
          "function handleSetPointerType",
          "function handleTriggerPointerDown",
          "const defaultProps",
          "const { getButtonProps",
          "const referenceElement",
        );
        body.replace(
          "return",
          `const trigger = useRenderElement("button", componentProps, {
    state: { open, disabled },
    ref: [popupFocusRef, forwardedRef, buttonRef, compositeRef, register],
    props: [
      compositeProps,
      {
        "aria-expanded": open,
        "aria-controls": open ? (popupId ?? openContent?.id) : undefined,
        onKeyDown(event: React.KeyboardEvent) {
          if (nested || disabled || isNativeEventPrevented(event) || event.target !== event.currentTarget) {
            return;
          }
          const key = event.nativeEvent.key ?? event.key;
          if (key === openKey) {
            event.preventDefault();
            event.stopPropagation();
            setValue(itemValue, createChangeEventDetails(REASONS.listNavigation, event.nativeEvent));
          }
        },
        onPointerDown(event: React.PointerEvent) {
          cancelHoverPath();
          pressedPointer.current = event.nativeEvent;
        },
        onPointerCancel(event: React.PointerEvent) {
          if (pressedPointer.current?.pointerId === event.nativeEvent.pointerId) {
            pressedPointer.current = null;
          }
        },
        onClick(event: React.MouseEvent) {
          cancelHover();
          const pressed = pressedPointer.current;
          pressedPointer.current = null;
          const source = event.nativeEvent as Partial<React.PointerEvent["nativeEvent"]> & {
            identifier?: number;
          };
          // Stock Pressable activates from the responder release and ignores pointer-backed clicks.
          const mouse = source.pointerType === "mouse" && source.button === 0 ||
            (pressed?.pointerType === "mouse" && pressed.button === 0 && pressed.isPrimary &&
              source.identifier === pressed.pointerId) ||
            isNativePrimaryResponderClick(mouseModifiers, event);
          if (mouse && buttonRef.current && !isNativeEventPrevented(event)) {
            focusPopupView?.(buttonRef.current);
          }
          const isTouch = pressed?.pointerType === "touch";
          if (
            open &&
            (!positionerElement || (!isTouch && hovered.current && shouldKeepHoverOpen(itemValue)))
          ) {
            return;
          }
          setValue(
            open ? null : itemValue,
            createChangeEventDetails(REASONS.triggerPress, event.nativeEvent),
          );
        },
        onPointerEnter(event: React.PointerEvent) {
          if (event.nativeEvent.pointerType === "mouse" || event.nativeEvent.pointerType === "pen") {
            updateHover(true, event);
          }
        },
        onPointerLeave(event: React.PointerEvent) {
          if (isNativeReleaseLeave(event)) return;
          if (event.nativeEvent.pointerType === "mouse" || event.nativeEvent.pointerType === "pen") {
            updateHover(false, event);
          }
        },
        onPointerMove(event: React.PointerEvent) {
          if (event.nativeEvent.pointerType === "mouse" || event.nativeEvent.pointerType === "pen") {
            updateHover(true, event);
          }
        },
        onHoverIn(event: React.SyntheticEvent) {
          updateHover(true, event);
        },
        onHoverOut(event: React.SyntheticEvent) {
          updateHover(false, event);
        },
      },
      elementProps,
      getButtonProps,
    ],
    stateAttributesMapping: pressableTriggerOpenStateMapping,
  });
  return (
    <NativeHardwareNavigationMenuTrigger
      targetRef={buttonRef}
      openKey={!nested && !disabled && nativeButton && !render ? openKey : null}
    >
      {trigger}
    </NativeHardwareNavigationMenuTrigger>
  );`,
        );
      }
      module.remove(
        "export interface NavigationMenuTriggerState",
        "export interface NavigationMenuTriggerProps",
      );
      module.remove("function getPlacementFromElements", "function getHandleCloseContext");
    });
  },
});
