import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @floating-ui/utils/dom",
        'import type { GestureResponderEvent } from "react-native";',
      );
      module.replace(
        "import from @base-ui/utils/useIsoLayoutEffect",
        `import { useTimeout } from "@base-ui/utils/useTimeout";

import { useDirection } from "../../internals/direction-context/DirectionContext";`,
      );
      module.remove(
        "import from @base-ui/utils/owner",
        "import from @base-ui/utils/shadowDom",
        "import from ../../utils/popups/tree/PopupTree",
        "import from ../../utils/popups/floating-root/FloatingRootStore",
      );
      module.remove(
        'import { NavigationMenuRootContext , NavigationMenuTreeContext , useNavigationMenuRootContext , } from "./NavigationMenuRootContext" ;',
        'import type { NavigationMenuPopupAutoSizeResetState } from "./NavigationMenuRootContext" ;',
        "import from ../../internals/types",
        "import from ../../internals/useOpenChangeComplete",
        "import from ../../internals/useUnmountAfterClose",
      );
      module.replace(
        'import type { BaseUIChangeEventDetails } from "../../internals/createBaseUIEventDetails" ;',
        `import { compareNativeOrder } from "../../internals/composite/list/compareNativeOrder.native";

import { PATIENT_CLICK_THRESHOLD } from "../../internals/constants";

import { NativeNavigationMenuTabContext, nativeHardwareMenuTag } from "../../internals/NativeHardwareKeyScope.native";

import { useNativeAnimation, type NativeAnimation } from "../../internals/useNativeAnimation.native";

import { useTransitionStatus } from "../../internals/useTransitionStatus";`,
      );
      module.replace(
        "import from ../positioner/NavigationMenuPositionerCssVars",
        `import { useFloatingRootStore } from "../../utils/popups/floating-root/useFloatingRootStore";

import { focusNativeOverlayTarget } from "../../utils/popups/focus/FloatingFocusManager.native";

import { useDismiss } from "../../utils/popups/interactions/useDismiss.native";
import { isNativeReleaseLeave } from "../../utils/popups/portal/nativeReleaseLeave.native";
import type { PopupInteractionStore } from "../../utils/popups/types";

import { popupTransitionStateMapping } from "../../utils/popups/popupStateMapping";

import {
  dismissNativeBack,
  getNativeDismissalStore,
  NativeOverlayContext,
} from "../../utils/popups/portal/NativeOverlayLayer.native";

import { markNativePortalEvent, markNativePortalTouch, nativePortalContains, NativePortalDestinationContext, useAcceptedNativePortalFocusOut } from "../../utils/popups/portal/NativePortalHost.native";

import {
  NavigationMenuRootContext,
  useNavigationMenuRootContext,
} from "./NavigationMenuRootContext.native";

import type { ContentEntry } from "./NavigationMenuRootContext.native";

import type {
  NavigationMenuRootActions,
  NavigationMenuRootChangeEventDetails,
  NavigationMenuRootChangeEventReason,
  NavigationMenuRootProps,
  NavigationMenuRootState,
} from "./NavigationMenuRoot.tsx";

export type {
  NavigationMenuRootActions,
  NavigationMenuRootChangeEventDetails,
  NavigationMenuRootChangeEventReason,
  NavigationMenuRootProps,
  NavigationMenuRootState,
} from "./NavigationMenuRoot.tsx";`,
      );
      module.remove("import from ../utils/setSharedFixedSize", "function getPositionerFixedSize");
      module.signature(
        "export const NavigationMenuRoot",
        `export const NavigationMenuRoot = React.forwardRef(function NavigationMenuRoot<Value>(
  componentProps: NavigationMenuRootProps<Value>,
  forwardedRef: React.ForwardedRef<HTMLElement>,
) `,
      );
      module.replace(
        "const blockedReturnFocusReasons",
        `const parentMenus = new WeakMap<
  PopupInteractionStore,
  { store: PopupInteractionStore; sharesFocusScope: boolean }
>();

function ownsHoveredMenu(store: PopupInteractionStore) {
  for (let current = getNativeDismissalStore(); current; current = parentMenus.get(current)?.store) {
    if (current === store) return true;
  }
  return false;
}

function getMenuFocusOwner() {
  // Inline lists share the containing panel's focus boundary.
  let store = getNativeDismissalStore();
  while (store) {
    const parent = parentMenus.get(store);
    if (!parent?.sharesFocusScope) break;
    store = parent.store;
  }
  return store;
}

type HoverPointer = Pick<
  React.PointerEvent["nativeEvent"],
  "clientX" | "clientY" | "pageX" | "pageY" | "pointerType" | "pointerId"
>;

function getHoverPath(
  trigger: HTMLElement,
  popup: HTMLElement,
  leave: HoverPointer,
) {
  const from = trigger.getBoundingClientRect?.();
  const to = popup.getBoundingClientRect?.();
  if (!from?.width || !from.height || !to?.width || !to.height) {
    return undefined;
  }

  const horizontalGap = Math.max(to.left - from.right, from.left - to.right);
  const verticalGap = Math.max(to.top - from.bottom, from.top - to.bottom);
  if (horizontalGap <= 0 && verticalGap <= 0) {
    return undefined;
  }

  const horizontal = horizontalGap >= verticalGap;
  const viewport = trigger.ownerDocument?.documentElement?.getBoundingClientRect?.();
  function position(sample: HoverPointer) {
    // Client coordinates are surface-relative. A native leave can carry offsets
    // from the newly hit view, so those offsets cannot locate the old trigger.
    return {
      x: (sample.clientX ?? sample.pageX) + (viewport?.left ?? 0),
      y: (sample.clientY ?? sample.pageY) + (viewport?.top ?? 0),
    };
  }

  const start = position(leave);
  if (!Number.isFinite(start.x) || !Number.isFinite(start.y)) return undefined;

  const main = horizontal ? "x" : "y";
  const cross = horizontal ? "y" : "x";
  const edge = horizontal
    ? to.left > from.right ? to.left : to.right
    : to.top > from.bottom ? to.top : to.bottom;
  const startEdge = horizontal
    ? to.left > from.right ? from.right : from.left
    : to.top > from.bottom ? from.bottom : from.top;
  const triggerMin = horizontal ? from.top : from.left;
  const triggerMax = horizontal ? from.bottom : from.right;
  const startCross = Math.max(triggerMin, Math.min(start[cross], triggerMax));
  const crossMin = horizontal ? to.top : to.left;
  const crossMax = horizontal ? to.bottom : to.right;
  const distance = edge - startEdge;

  return (sample: HoverPointer) => {
    const point = position(sample);
    const travel = (point[main] - startEdge) / distance;
    return travel >= 0 && travel <= 1 &&
      point[cross] >= startCross + travel * (crossMin - startCross) - 1 &&
      point[cross] <= startCross + travel * (crossMax - startCross) + 1;
  };
}`,
      );
      module.ending(
        "export const NavigationMenuRoot",
        `) as {
  <Value = any>(
    props: NavigationMenuRootProps<Value> & React.RefAttributes<HTMLElement>,
  ): React.JSX.Element;
};`,
      );
      {
        const body = module.body("export const NavigationMenuRoot");
        body.replace(
          "const { defaultValue",
          `const {
    actionsRef,
    onOpenChangeComplete,
    onValueChange,
    defaultValue = null,
    value: controlled,
    orientation = "horizontal",
    delay = 50,
    closeDelay = 50,
    render: _render,
    style: _style,
    className: _className,
    ...elementProps
  } = componentProps;

const parent = useNavigationMenuRootContext(true);

const parentLayer = React.useContext(NativeOverlayContext);

const portalDestination = React.useContext(NativePortalDestinationContext);`,
        );
        body.replace("const nested", "const nested = parent !== undefined;");
        body.replace("const parentRootContext", 'const rtl = useDirection() === "rtl";');
        body.replace(
          "const [ value",
          `const [value, setControlledValue] = useControlled({
    controlled,
    default: defaultValue,
    name: "NavigationMenu",
    state: "value",
  });`,
        );
        body.replace(
          "const closeReasonRef",
          `const hover = useTimeout();

const hoverPath = React.useRef<{
  contains: (sample: HoverPointer) => boolean;
  move: (sample: HoverPointer) => void;
  unsubscribe?: () => void;
} | null>(null);

const cancelHoverPath = useStableCallback(() => {
  hoverPath.current?.unsubscribe?.();
  hoverPath.current = null;
});

function clearHover() {
  cancelHoverPath();
  hover.clear();
}

React.useLayoutEffect(() => cancelHoverPath, [cancelHoverPath, portalDestination]);

const hoverOpenedAt = React.useRef<{ value: Value; time: number } | null>(null);

const { transitionStatus } = useTransitionStatus(open);

const [retainOnClose, setRetainOnClose] = React.useState(false);

const [lastOpenValue, setLastOpenValue] = React.useState(() => value);

const [exitAnimation, setExitAnimation] = React.useState<NativeAnimation>();
// A caller-owned hold can outlast the registered animation.
const [exitFinished, setExitFinished] = React.useState(false);
const pendingExit = !open && lastOpenValue != null && !exitFinished ? exitAnimation : undefined;
const mounted = open || retainOnClose || pendingExit != null;

useNativeAnimation(pendingExit, () => setExitFinished(true));

const [activationDirection, setActivationDirection] =
    React.useState<NavigationMenuRootContext["activationDirection"]>(null);

const displayedValue = open ? value : mounted ? lastOpenValue : null;

const [contents, setContents] = React.useState(() => new Map<string, ContentEntry>());

const [triggers, setTriggers] = React.useState(() => new Map<unknown, HTMLElement>());

const [viewport, setViewport] = React.useState<HTMLElement | null>(null);

const [popupElement, setPopupElement] = React.useState<HTMLElement | null>(null);

const [positionerElement, setPositionerElement] = React.useState<HTMLElement | null>(null);

const [popupId, setPopupId] = React.useState<string>();`,
        );
        body.replace("const rootRef", "const rootRef = React.useRef<HTMLElement | null>(null);");
        body.replace(
          "const [ positionerElement",
          `const closeFocusRef = React.useRef<HTMLElement | null | undefined>(undefined);

const popupFocused = React.useRef(false);

const activeTrigger = triggers.get(displayedValue) ?? null;

const registerTab = React.useContext(NativeNavigationMenuTabContext);
React.useLayoutEffect(() => {
    if (!open || !registerTab) return;
    const triggerTag = nativeHardwareMenuTag(activeTrigger);
    const popupTag = nativeHardwareMenuTag(viewport ?? popupElement);
    if (triggerTag != null && popupTag != null) return registerTab({ triggerTag, popupTag });
  }, [activeTrigger, open, popupElement, registerTab, viewport]);

if (open && lastOpenValue !== value) {
    setLastOpenValue(() => value);
  }

const previousValue = React.useRef(value);
React.useLayoutEffect(() => {
    const previous = previousValue.current;
    previousValue.current = value;
    if (previous === value) return;

    const from = triggers.get(previous);
    const to = triggers.get(value);
    if (!from || !to) {
      setActivationDirection(null);
      return;
    }

    const fromRect = from.getBoundingClientRect?.();
    const toRect = to.getBoundingClientRect?.();
    const vertical = orientation === "vertical";
    let delta: number;
    if (fromRect && toRect && (fromRect.width || fromRect.height) && (toRect.width || toRect.height)) {
      delta = vertical ? toRect.top - fromRect.top : toRect.left - fromRect.left;
      // Coincident triggers preserve the previous physical direction, as on the web.
      if (delta === 0) return;
    } else {
      // Hosts without measurable bounds use their logical order.
      const ordered = [...triggers.values()];
      const order = compareNativeOrder(from, to) || ordered.indexOf(from) - ordered.indexOf(to);
      delta = !vertical && rtl ? order : -order;
    }
    const forward = vertical ? "down" : "right";
    const backward = vertical ? "up" : "left";
    setActivationDirection(delta > 0 ? forward : delta < 0 ? backward : null);
  }, [value, triggers, orientation, rtl]);

const registerContent = useStableCallback((key: string, entry: ContentEntry) => {
    setContents((previous) => new Map(previous).set(key, entry));
    return () => {
      setContents((previous) => {
        if (previous.get(key) !== entry) {
          return previous;
        }
        const next = new Map(previous);
        next.delete(key);
        return next;
      });
    };
  });

const registerTrigger = useStableCallback((itemValue: unknown, node: HTMLElement | null) => {
    setTriggers((previous) => {
      if ((previous.get(itemValue) ?? null) === node) {
        return previous;
      }
      const next = new Map(previous);
      if (node) {
        next.set(itemValue, node);
      } else {
        next.delete(itemValue);
      }
      return next;
    });
  });

const currentTrigger = useStableCallback((itemValue: unknown) => triggers.get(itemValue));`,
        );
        body.remove(
          "const [ popupElement",
          "const [ viewportElement",
          "const [ viewportTargetElement",
          "const [ activationDirection",
          "const [ floatingRootStore",
          "const [ viewportInert",
          "const prevTriggerElementRef",
          "const currentContentRef",
          "const beforeInsideRef",
          "const afterInsideRef",
          "const beforeOutsideRef",
          "const afterOutsideRef",
          "const popupAutoSizeResetRef",
          "const [ preventUnmountOnClose",
          "const { mounted",
          "useOpenChangeComplete ( { enabled",
          "useIsoLayoutEffect ( ( )",
          "React . useEffect ( ( ) => {",
        );
        body.replace(
          "const setValue",
          `const setValue = useStableCallback<NavigationMenuRootContext<Value>["setValue"]>(
    (next, details) => {
      if (value === next) {
        return;
      }
      let retain = false;
      const eventDetails = details as NavigationMenuRoot.ChangeEventDetails;
      eventDetails.preventUnmountOnClose = () => {
        retain = true;
      };
      onValueChange?.(next, eventDetails);
      if (eventDetails.isCanceled) {
        return;
      }
      clearHover();
      if (next == null) {
        hoverOpenedAt.current = null;
        setRetainOnClose(retain);
        const returnFocus =
          details.reason === REASONS.escapeKey ||
          details.reason === REASONS.imperativeAction ||
          (details.reason === REASONS.linkPress && popupFocused.current);
        closeFocusRef.current = returnFocus ? activeTrigger : null;
      } else {
        hoverOpenedAt.current =
          details.reason === REASONS.triggerHover ? { value: next, time: Date.now() } : null;
        setRetainOnClose(false);
        closeFocusRef.current = undefined;
        if (!open) {
          setActivationDirection(null);
        }
      }
      setControlledValue(() => next);
      if (nested && next == null && details.reason === REASONS.linkPress) {
        parent.setValue(null, details);
      }
    },
  );`,
        );
        body.before(
          "React . useImperativeHandle",
          `const store = useFloatingRootStore({
    open,
    elements: { anchor: activeTrigger, positionerElement: popupElement ?? viewport },
    onOpenChange(next, details) {
      if (!next) {
        setValue(null, details as NavigationMenuRoot.ChangeEventDetails);
      }
    },
  });

const layer = React.useMemo(() => ({ ...parentLayer, store }), [parentLayer, store]);

const parentMenuStore = parent?.store;
const hasMenuParent = parentMenuStore != null && parentMenuStore === parentLayer.store;
const sharesParentFocusScope = hasMenuParent && !positionerElement;
const handledBlurDestination = React.useRef<EventTarget | null>(null);

useAcceptedNativePortalFocusOut(
  store,
  open && !sharesParentFocusScope,
  (target) => [rootRef.current, popupElement, viewport].some((element) => nativePortalContains(element, target)),
  (_owner, target) => {
    const handled = handledBlurDestination.current === target;
    handledBlurDestination.current = null;
    return handled || getMenuFocusOwner() !== store;
  },
);

React.useLayoutEffect(() => {
  if (hasMenuParent) {
    parentMenus.set(store, { store: parentMenuStore, sharesFocusScope: sharesParentFocusScope });
    return () => { parentMenus.delete(store); };
  }
}, [hasMenuParent, parentMenuStore, sharesParentFocusScope, store]);

const dismiss = useDismiss(store, {
  bubbles: { outsidePress: hasMenuParent },
  inheritPortalHost: sharesParentFocusScope,
});

const cancelHover = useStableCallback(() => {
    clearHover();
    parent?.cancelHover();
  });

const requestHover = useStableCallback<NavigationMenuRootContext<Value>["requestHover"]>(
    (next, event, leavePortal = false) => {
      const path = hoverPath.current;
      const pointer = (event as React.PointerEvent).nativeEvent;
      if (next != null && next !== value && path?.contains(pointer)) {
        path.move(pointer);
        return false;
      }
      clearHover();
      if (next != null) {
        parent?.cancelHover();
      }
      const details = createChangeEventDetails(REASONS.triggerHover, event.nativeEvent);
      const trigger = currentTrigger(next);
      const complete = () => {
        cancelHoverPath();
        // A child menu shares its ancestor's hover region even when portaled.
        if (next == null ? ownsHoveredMenu(store) : trigger && currentTrigger(next) === trigger) {
          setValue(next, details);
        }
      };
      hover.start(next == null ? closeDelay : open ? 0 : delay, complete);

      const destination = positionerElement ?? viewport;
      if (next == null && activeTrigger && destination &&
          event.currentTarget === activeTrigger) {
        const bridge = getHoverPath(activeTrigger, destination, pointer);
        if (bridge) {
          const samePointer = (sample: HoverPointer) =>
            sample.pointerType === pointer.pointerType && sample.pointerId === pointer.pointerId;
          let lastMove: HoverPointer | undefined;
          const path = {
            contains: (sample: HoverPointer) => samePointer(sample) && bridge(sample),
            move(sample: HoverPointer) {
              // A move inside the root also bubbles to its portal host.
              if (sample === lastMove || !samePointer(sample)) {
                return;
              }
              lastMove = sample;
              const stillCrossing = bridge(sample);
              if (!stillCrossing) {
                cancelHoverPath();
              }
              // A cursor still crossing the gap gets the upstream safe polygon's
              // 40 ms idle window in addition to the menu's usual close delay.
              hover.start(closeDelay + (stillCrossing ? 40 : 0), complete);
            },
          };
          hoverPath.current = {
            ...path,
            unsubscribe: portalDestination?.subscribePointerMove(path.move),
          };
        }
      }
      if (next == null && leavePortal) {
        parent?.requestHover(null, event, true);
      }
      return true;
    },
  );

const shouldKeepHoverOpen = useStableCallback((next: NavigationMenuRoot.Value<Value>) => {
    const last = hoverOpenedAt.current;
    return last !== null && last.value === next && Date.now() - last.time < PATIENT_CLICK_THRESHOLD;
  });

const hoverProps: NavigationMenuRootContext["hoverProps"] = {
    onPointerEnter(event) {
      if (event.nativeEvent.pointerType === "mouse" || event.nativeEvent.pointerType === "pen") {
        cancelHover();
      }
    },
    onPointerLeave(event) {
      if (isNativeReleaseLeave(event)) return;
      if (event.nativeEvent.pointerType === "mouse" || event.nativeEvent.pointerType === "pen") {
        requestHover(null, event);
      }
    },
  };

function handleBlur(event: React.FocusEvent) {
    handledBlurDestination.current = null;
    const related = event.relatedTarget ?? event.nativeEvent?.relatedTarget;
    if (sharesParentFocusScope || !related || typeof related !== "object") {
      return;
    }
    const isInPopup = [popupElement, viewport].some(
      (node) => node === related || node?.contains?.(related),
    );
    popupFocused.current = isInPopup;
    if (
      !isInPopup &&
      related !== rootRef.current &&
      !rootRef.current?.contains?.(related) &&
      (!open || getMenuFocusOwner() === store)
    ) {
      // Custom renderers can name the next host on blur. One focus transfer should
      // request dismissal once, including when the consumer cancels the request.
      handledBlurDestination.current = related;
      closeFocusRef.current = null;
      setValue(null, createChangeEventDetails(REASONS.focusOut, event.nativeEvent));
    }
  }

const popupFocusProps: NavigationMenuRootContext["popupFocusProps"] = {
    onKeyDown: dismiss.floating?.onKeyDown,
    onFocus: () => {
      popupFocused.current = true;
    },
    onBlur: handleBlur,
  };

const previouslyMounted = React.useRef(mounted);

const unmount = useStableCallback(() => {
    if (!open && mounted) {
      setRetainOnClose(false);
      setExitFinished(true);
    }
  });

const closeCompleted = useStableCallback(() => onOpenChangeComplete?.(false));

React.useLayoutEffect(() => {
    if (open) {
      handledBlurDestination.current = null;
      setRetainOnClose(false);
      setExitFinished(false);
      closeFocusRef.current = undefined;
    }
  }, [open, value]);

React.useLayoutEffect(() => {
    if (!mounted && previouslyMounted.current) {
      const closeTarget = closeFocusRef.current;
      focusNativeOverlayTarget(
        closeTarget === undefined && popupFocused.current
          ? triggers.get(lastOpenValue)
          : closeTarget,
      );
      closeFocusRef.current = undefined;
      popupFocused.current = false;
      setLastOpenValue(null);
      closeCompleted();
    }
    previouslyMounted.current = mounted;
  }, [closeCompleted, lastOpenValue, mounted, triggers]);`,
        );
        body.replace(
          "React . useImperativeHandle",
          `React.useImperativeHandle(
    actionsRef,
    () => ({
      close() {
        setValue(null, createChangeEventDetails(REASONS.imperativeAction));
      },
      unmount,
    }),
    [setValue, unmount],
  );`,
        );
        body.replace(
          "const contextActivationDirection",
          `const context: NavigationMenuRootContext<Value> = {
    open,
    value,
    displayedValue,
    setValue,
    mounted,
    store,
    nested,
    orientation,
    transitionStatus: !open && mounted
      ? "ending"
      : open && transitionStatus !== "ending" ? transitionStatus : undefined,
    activationDirection: open ? activationDirection : null,
    delay,
    closeDelay,
    activeTrigger,
    contents,
    registerContent,
    registerTrigger,
    popupId,
    setPopupId,
    setPopupElement,
    setExitAnimation,
    positionerElement,
    setPositionerElement,
    viewport,
    setViewport,
    rootRef,
    requestHover,
    cancelHover,
    cancelHoverPath,
    shouldKeepHoverOpen,
    hoverProps,
    popupFocusProps,
  };

const markTouch = (event: GestureResponderEvent) => markNativePortalTouch(event, store);

const element = useRenderElement("nav", componentProps, {
    state: { open, nested },
    ref: [forwardedRef, rootRef],
    stateAttributesMapping: popupTransitionStateMapping,
    props: [
      {
        onKeyDown: dismiss.reference?.onKeyDown,
        onAccessibilityEscape() {
          dismissNativeBack();
        },
        onBlur: handleBlur,
        onPointerMove(event: React.PointerEvent) {
          hoverPath.current?.move(event.nativeEvent);
        },
        onClickCapture(event: React.MouseEvent) {
          markNativePortalEvent(event, store, true);
        },
        onTouchStart: markTouch,
        onTouchEnd: markTouch,
      },
      elementProps,
    ],
  });`,
        );
        body.remove("const contextValue", "const jsx", "if ( ! nested");
        body.replace(
          "return",
          `return (
    <NavigationMenuRootContext.Provider value={context}>
      <NativeOverlayContext.Provider value={layer}>{element}</NativeOverlayContext.Provider>
    </NavigationMenuRootContext.Provider>
  );`,
        );
      }
      module.remove(
        "function TreeContext",
        "export interface NavigationMenuRootState",
        "export interface NavigationMenuRootProps",
        "export interface NavigationMenuRootActions",
        "export type NavigationMenuRootChangeEventReason",
        "export type NavigationMenuRootChangeEventDetails",
      );
      module.replace(
        "export namespace NavigationMenuRoot",
        `export namespace NavigationMenuRoot {
  export type State = NavigationMenuRootState;
  export type Props<Value = any> = NavigationMenuRootProps<Value>;
  export type Value<TValue = any> = TValue | null;
  export type Actions = NavigationMenuRootActions;
  export type ChangeEventReason = NavigationMenuRootChangeEventReason;
  export type ChangeEventDetails = NavigationMenuRootChangeEventDetails;
}`,
      );
    });
  },
});
