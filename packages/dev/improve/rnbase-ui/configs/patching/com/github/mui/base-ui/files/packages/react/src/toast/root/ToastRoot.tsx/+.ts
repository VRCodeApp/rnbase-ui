import { patchPointerCapture } from "#pointer-capture";
import { definePatch, editStatements } from "#patch";

export default definePatch({
  shared(root, file, context) {
    const declaration = patchPointerCapture(
      root,
      file,
      context.edits,
      ["element.setPointerCapture?.(event.pointerId)"],
      context.uniqueName,
    );
    if (declaration) context.declarations.push(declaration);
  },
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from react-dom",
        `import { AccessibilityInfo, Platform } from "react-native";

import type { GestureResponderEvent, LayoutChangeEvent, PointerEvent } from "react-native";`,
      );
      module.remove(
        "import from @base-ui/utils/addEventListener",
        "import from @base-ui/utils/owner",
        "import from @base-ui/utils/inertValue",
        "import from @base-ui/utils/useIsoLayoutEffect",
      );
      module.replace(
        "import from @base-ui/utils/shadowDom",
        'import { useRenderElement } from "../../internals/useRenderElement";',
      );
      module.replace(
        "import from ../../internals/types",
        'import type { BaseUIComponentProps } from "../../internals/types";',
      );
      module.replace(
        "import from ../useToastManager",
        `import { transitionStatusMapping } from "../../internals/stateAttributesMapping";

import { focusNativeHardwareMenuTarget, isScopedNativeHardwareKey, NativeHardwareViewTarget, NativeToastKeyboardContext } from "../../internals/NativeHardwareKeyScope.native";

import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";

import {
  getNativeMouseModifiers,
  getNativePrimaryPressRoute,
  isNativeNonPrimaryMousePress,
  isNativePrimaryResponderClick,
} from "../../internals/nativeMouseModifiers.native";

import { getNativeLabelText } from "../../internals/labelable-provider/NativeLabelContext.native";

import { useToastProviderContext } from "../provider/ToastProviderContext";`,
      );
      module.replace(
        "import from ../../internals/stateAttributesMapping",
        `import { useToastExit } from "../provider/ToastNativeLifecycle.native";

import {
  ToastNativeLabelsContext,
  isToastMouseFocusTarget,
  isToastSwipeIgnored,
  protectToastSwipeTargets,
  updateToastHostFocus,
  useToastFocusHost,
  useToastIndex,
} from "../utils/ToastNativeParts.native";

import { useToastSwipe } from "./useToastSwipe.native";

import type {
  ToastRootProps as SharedToastRootProps,
  ToastRootState as SharedToastRootState,
  ToastRootToastObject,
} from "./ToastRoot.tsx";

export type { ToastRootToastObject } from "./ToastRoot.tsx";`,
      );
      module.remove(
        "import from ../../internals/useTransitionStatus",
        "import from ../provider/ToastProviderContext",
        "import from ../../internals/useRenderElement",
        "import from ../../internals/useOpenChangeComplete",
        "import from ../../internals/constants",
        "import from ../../utils/useSwipeDismiss",
        "import from ../../utils/getElementTransform",
        "import from ./ToastRootCssVars",
        "const SWIPE_THRESHOLD",
        "const MIN_DRAG_THRESHOLD",
        "const TOAST_SWIPE_IGNORE_SELECTOR",
        "export const ToastRoot",
        "export type ToastRootToastObject",
      );
      module.replace(
        "export interface ToastRootState",
        `export interface ToastRootState extends SharedToastRootState {
  /** The stack index, including the retained position of an exiting toast. */
  index: number;
  /** The combined height of the preceding toasts, in native layout points. */
  offsetY: number;
  /** The measured height of an active toast, in native layout points. */
  height: number | undefined;
}`,
      );
      module.replace(
        "export interface ToastRootProps",
        `export interface ToastRootProps
  extends
    Omit<SharedToastRootProps, "className" | "render" | "style">,
    Pick<BaseUIComponentProps<"div", ToastRootState>, "className" | "render" | "style"> {
  /** Run an exit animation for this toast and call complete when it finishes. */
  onExit?: ((complete: () => void) => void | (() => void)) | undefined;
}`,
      );
      module.before(
        "export namespace ToastRoot",
        `const defaultDirections = ["down", "right"] as const;

const escapeKeys = ["Escape", "ToastDescendantEscape"] as const;
const noKeys = [] as const;

const stateAttributesMapping = {
  ...toastRootStateAttributesMapping,
  type: (type: string | undefined) => ({ "data-type": type }),
};

export const ToastRoot = React.forwardRef(function ToastRoot(
  componentProps: ToastRoot.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    className: _className,
    render: _render,
    style: _style,
    swipeDirection,
    onExit,
    toast,
    ...elementProps
  } = componentProps;
  const store = useToastProviderContext();
  const visibleIndex = store.useState("toastVisibleIndex", toast.id);
  const expanded = store.useState("expanded");
  const index = useToastIndex(store, toast, visibleIndex);
  const offsetY = store.useState("toastOffsetY", toast.id);
  const [titleId, setTitleId] = React.useState<string>();
  const [descriptionId, setDescriptionId] = React.useState<string>();
  const ending = toast.transitionStatus === "ending";
  const hidden = Boolean(toast.limited || (ending && !onExit));
  const inactive = hidden || ending;
  const keyboard = React.useContext(NativeToastKeyboardContext);
  const focusHost = useToastFocusHost(store, toast.id, !inactive);
  const responderPress = React.useRef<{ toastId: string; target: unknown } | null>(null);
  const measuredHeight = React.useRef<number | undefined>(undefined);
  useToastExit(store, toast.id, ending, onExit);
  const allowed = swipeDirection
    ? Array.isArray(swipeDirection)
      ? swipeDirection
      : [swipeDirection]
    : defaultDirections;

  const swipe = useToastSwipe(
    toast.id,
    toast.transitionStatus === "starting",
    !inactive && toast.positionerProps?.anchor === undefined,
    allowed,
    () => store.closeToast(toast.id),
  );

  React.useLayoutEffect(() => {
    if (toast.transitionStatus === "starting") {
      const frame = requestAnimationFrame(() => {
        store.updateToastInternal(toast.id, {
          height: measuredHeight.current,
          transitionStatus: undefined,
        });
      });
      return () => cancelAnimationFrame(frame);
    }
    return undefined;
  }, [store, toast.id, toast.transitionStatus]);

  const [labels, setLabels] = React.useState(() => new Map<string, string>());
  const registerLabel = useStableCallback((id: string, text: string) => {
    setLabels((current) => new Map(current).set(id, text));
    return () => {
      setLabels((current) => {
        if (current.get(id) !== text) {
          return current;
        }
        const next = new Map(current);
        next.delete(id);
        return next;
      });
    };
  });
  const announcement = [
    labels.get(titleId ?? "") ?? getNativeLabelText(toast.title),
    labels.get(descriptionId ?? "") ?? getNativeLabelText(toast.description),
  ]
    .filter(Boolean)
    .join(". ");
  React.useEffect(() => {
    if (Platform.OS === "ios" && !inactive && announcement) {
      const frame = requestAnimationFrame(() => {
        AccessibilityInfo.announceForAccessibilityWithOptions(announcement, {
          queue: toast.priority !== "high",
        });
      });
      return () => cancelAnimationFrame(frame);
    }
    return undefined;
  }, [announcement, inactive, toast.id, toast.priority]);

  const recalculateHeight = useStableCallback(() => {});
  const context: ToastRootContext = React.useMemo(
    () => ({ toast, setTitleId, setDescriptionId, visibleIndex, expanded, recalculateHeight }),
    [expanded, recalculateHeight, toast, visibleIndex],
  );
  const state: ToastRootState = {
    transitionStatus: toast.transitionStatus,
    expanded,
    limited: toast.limited ?? false,
    type: toast.type,
    swiping: !ending && swipe.offset !== null,
    swipeDirection: swipe.direction,
    index,
    offsetY,
    height: ending ? undefined : toast.height || undefined,
  };
  const element = useRenderElement("div", componentProps, {
    state,
    ref: [forwardedRef, focusHost],
    stateAttributesMapping,
    props: [
      {
        role: toast.priority === "high" ? "alert" : "status",
        "aria-live": toast.priority === "high" ? "assertive" : "polite",
        "aria-labelledby": titleId,
        "aria-describedby": descriptionId,
        "aria-hidden": inactive || undefined,
        hidden,
        tabIndex: inactive ? -1 : 0,
        collapsable: false,
        pointerEvents: inactive ? "none" : undefined,
        onFocus() {
          if (!inactive) {
            updateToastHostFocus(store, focusHost.current, true);
          }
        },
        onBlur() {
          updateToastHostFocus(store, focusHost.current, false);
        },
        onTouchStart(event: GestureResponderEvent) {
          const mouse = Platform.OS === "android" ? getNativeMouseModifiers() : null;
          const skip = (event.nativeEvent.touches?.length ?? 1) > 1 ||
            isNativeNonPrimaryMousePress(mouse, event) || isToastSwipeIgnored(event, focusHost.current);
          swipe.startTouch(skip);
          responderPress.current = mouse?.isPrimaryResponderClick && !inactive && !skip &&
            !isNativeEventPrevented(event) &&
            isToastMouseFocusTarget(event, focusHost.current, titleId, descriptionId) &&
            getNativePrimaryPressRoute(mouse, event) === "responder"
            ? { toastId: toast.id, target: event.target } : null;
        },
        onTouchMove(event: GestureResponderEvent) {
          if (isNativeEventPrevented(event)) responderPress.current = null;
          swipe.outsideTouch(event, "move");
        },
        onTouchEnd(event: GestureResponderEvent) {
          swipe.outsideTouch(event, "end");
          const press = responderPress.current;
          responderPress.current = null;
          if (press && press.toastId === toast.id && press.target === event.target && !inactive &&
            !isNativeEventPrevented(event) &&
            isToastMouseFocusTarget(event, focusHost.current, titleId, descriptionId) &&
            isNativePrimaryResponderClick(getNativeMouseModifiers(), event)) {
            focusNativeHardwareMenuTarget(focusHost.current);
          }
        },
        onTouchCancel(event: GestureResponderEvent) {
          responderPress.current = null;
          swipe.outsideTouch(event, "cancel");
        },
        onPointerDown(event: PointerEvent) {
          swipe.startPointer(
            event,
            isNativeEventPrevented(event) || isToastSwipeIgnored(event, focusHost.current),
            Platform.OS === "android" && !inactive && event.nativeEvent.pointerType === "mouse" &&
              isToastMouseFocusTarget(event, focusHost.current, titleId, descriptionId),
          );
        },
        onPointerMove: swipe.movePointer,
        onPointerUp(event: PointerEvent) {
          if (swipe.releasePointer(event) && !inactive && !isNativeEventPrevented(event)) {
            focusNativeHardwareMenuTarget(focusHost.current);
          }
        },
        onPointerCancel: swipe.cancelPointer,
        onPointerLeave: swipe.cancelPointer,
        onKeyDown(event: React.KeyboardEvent) {
          const native = event.nativeEvent as KeyboardEvent & { rnbaseToastEscape?: boolean };
          if (
            !inactive &&
            !isNativeEventPrevented(event) &&
            (native?.key ?? event.key) === "Escape"
          ) {
            event.preventDefault();
            event.stopPropagation();
            // The Android scope has verified keyboard focus even if the View
            // did not deliver a separate focus event.
            if (native?.rnbaseToastEscape || isScopedNativeHardwareKey(event.nativeEvent)) {
              updateToastHostFocus(store, focusHost.current, true);
            }
            store.closeToast(toast.id);
          }
        },
        onAccessibilityEscape() {
          if (!inactive) {
            store.closeToast(toast.id);
          }
        },
        onLayout(event: LayoutChangeEvent) {
          if (hidden) {
            return;
          }
          const { height } = event.nativeEvent.layout;
          // A retained exit can resize without another layout event on reopen.
          measuredHeight.current = height;
          if (!ending && height !== toast.height) {
            store.updateToastInternal(toast.id, { height });
          }
        },
        style: swipe.offset && {
          transform: [{ translateX: swipe.offset.x }, { translateY: swipe.offset.y }],
        },
        ...swipe.handlers,
      },
      elementProps,
    ],
  });
  return (
    <ToastRootContext.Provider value={context}>
      <ToastNativeLabelsContext.Provider value={registerLabel}>
        <NativeHardwareViewTarget
          keys={inactive ? noKeys : escapeKeys}
          menuFocus={!inactive}
          imperativeFocus={!inactive && keyboard !== null}
          targetRef={focusHost}
          onKeyDown={(event) => {
            const keyDown = (element.props as React.HTMLAttributes<HTMLElement>).onKeyDown;
            keyDown?.(event);
          }}
        >
          {protectToastSwipeTargets(element)}
        </NativeHardwareViewTarget>
      </ToastNativeLabelsContext.Provider>
    </ToastRootContext.Provider>
  );
});`,
      );
    });
  },
});
