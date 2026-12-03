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

import { useTransitionStatus } from "../../internals/useTransitionStatus";`,
      );
      module.replace(
        "import from ../positioner/NavigationMenuPositionerCssVars",
        `import { useFloatingRootStore } from "../../utils/popups/floating-root/useFloatingRootStore";

import { focusNativeOverlayTarget } from "../../utils/popups/focus/FloatingFocusManager.native";

import { useDismiss } from "../../utils/popups/interactions/useDismiss.native";
import type { PopupInteractionStore } from "../../utils/popups/types";

import { popupTransitionStateMapping } from "../../utils/popups/popupStateMapping";

import {
  dismissNativeBack,
  getNativeDismissalStore,
  NativeOverlayContext,
} from "../../utils/popups/portal/NativeOverlayLayer.native";

import { markNativePortalTouch } from "../../utils/popups/portal/NativePortalHost.native";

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

const parentLayer = React.useContext(NativeOverlayContext);`,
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

const hoverOpenedAt = React.useRef<{ value: Value; time: number } | null>(null);

const { transitionStatus } = useTransitionStatus(open);

const [retainOnClose, setRetainOnClose] = React.useState(false);

const [lastOpenValue, setLastOpenValue] = React.useState(() => value);

const [activationDirection, setActivationDirection] =
    React.useState<NavigationMenuRootContext["activationDirection"]>(null);

const displayedValue = open ? value : retainOnClose ? lastOpenValue : null;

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
  });`,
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
      hover.clear();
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
    hover.clear();
    parent?.cancelHover();
  });

const requestHover = useStableCallback<NavigationMenuRootContext<Value>["requestHover"]>(
    (next, event, leavePortal = false) => {
      if (next != null) {
        parent?.cancelHover();
      }
      const details = createChangeEventDetails(REASONS.triggerHover, event.nativeEvent);
      hover.start(next == null ? closeDelay : open ? 0 : delay, () => {
        // A child menu shares its ancestor's hover region even when portaled.
        if (next != null || ownsHoveredMenu(store)) {
          setValue(next, details);
        }
      });
      if (next == null && leavePortal) {
        parent?.requestHover(null, event, true);
      }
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
      if (event.nativeEvent.pointerType === "mouse" || event.nativeEvent.pointerType === "pen") {
        requestHover(null, event);
      }
    },
  };

function handleBlur(event: React.FocusEvent) {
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

const mounted = open || retainOnClose;

const previouslyMounted = React.useRef(mounted);

const closeCompleted = useStableCallback(() => onOpenChangeComplete?.(false));

React.useLayoutEffect(() => {
    if (open) {
      setRetainOnClose(false);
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
      unmount() {
        if (!open) {
          setRetainOnClose(false);
        }
      },
    }),
    [open, setValue],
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
    transitionStatus: open ? transitionStatus : retainOnClose ? "ending" : undefined,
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
    positionerElement,
    setPositionerElement,
    viewport,
    setViewport,
    rootRef,
    requestHover,
    cancelHover,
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
