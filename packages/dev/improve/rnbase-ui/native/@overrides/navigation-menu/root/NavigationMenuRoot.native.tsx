"use client";
import * as React from "react";
import type { GestureResponderEvent } from "react-native";
import { useControlled } from "@base-ui/utils/useControlled";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { useTimeout } from "@base-ui/utils/useTimeout";
import { useDirection } from "../../internals/direction-context/DirectionContext";
import { useRenderElement } from "../../internals/useRenderElement";
import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";
import { compareNativeOrder } from "../../internals/composite/list/compareNativeOrder.native";
import { PATIENT_CLICK_THRESHOLD } from "../../internals/constants";
import { useTransitionStatus } from "../../internals/useTransitionStatus";
import { REASONS } from "../../internals/reasons";
import { useFloatingRootStore } from "../../utils/popups/floating-root/useFloatingRootStore";
import { focusNativeOverlayTarget } from "../../utils/popups/focus/FloatingFocusManager.native";
import { useDismiss } from "../../utils/popups/interactions/useDismiss.native";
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
} from "./NavigationMenuRoot.tsx";

export const NavigationMenuRoot = React.forwardRef(function NavigationMenuRoot<Value>(
  componentProps: NavigationMenuRootProps<Value>,
  forwardedRef: React.ForwardedRef<HTMLElement>,
) {
  const {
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
  const nested = parent !== undefined;
  const rtl = useDirection() === "rtl";
  const [value, setControlledValue] = useControlled({
    controlled,
    default: defaultValue,
    name: "NavigationMenu",
    state: "value",
  });
  const open = value != null;
  const hover = useTimeout();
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
  const [popupId, setPopupId] = React.useState<string>();
  const rootRef = React.useRef<HTMLElement | null>(null);
  const closeFocusRef = React.useRef<HTMLElement | null | undefined>(undefined);
  const popupFocused = React.useRef(false);
  const activeTrigger = triggers.get(displayedValue) ?? null;

  if (open && lastOpenValue !== value) {
    setLastOpenValue(() => value);
    const from = triggers.get(lastOpenValue);
    const to = triggers.get(value);
    const ordered = [...triggers.values()];
    const difference =
      from && to ? compareNativeOrder(from, to) || ordered.indexOf(from) - ordered.indexOf(to) : 0;
    setActivationDirection(
      difference === 0
        ? null
        : orientation === "vertical"
          ? difference < 0
            ? "down"
            : "up"
          : difference < 0 !== rtl
            ? "right"
            : "left",
    );
  }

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

  const setValue = useStableCallback<NavigationMenuRootContext<Value>["setValue"]>(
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
  );

  const store = useFloatingRootStore({
    open,
    elements: { anchor: activeTrigger, positionerElement: popupElement ?? viewport },
    onOpenChange(next, details) {
      if (!next) {
        setValue(null, details as NavigationMenuRoot.ChangeEventDetails);
      }
    },
  });
  const layer = React.useMemo(() => ({ ...parentLayer, store }), [parentLayer, store]);
  const dismiss = useDismiss(store);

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
        // A nested popup has its own hover region and can live in a separate host.
        if (next != null || getNativeDismissalStore() === store) {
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
    if (!related || typeof related !== "object") {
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
      (!open || getNativeDismissalStore() === store)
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
  }, [closeCompleted, lastOpenValue, mounted, triggers]);

  React.useImperativeHandle(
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
  );

  const context: NavigationMenuRootContext<Value> = {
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
  });
  return (
    <NavigationMenuRootContext.Provider value={context}>
      <NativeOverlayContext.Provider value={layer}>{element}</NativeOverlayContext.Provider>
    </NavigationMenuRootContext.Provider>
  );
}) as {
  <Value = any>(
    props: NavigationMenuRootProps<Value> & React.RefAttributes<HTMLElement>,
  ): React.JSX.Element;
};

export namespace NavigationMenuRoot {
  export type State = NavigationMenuRootState;
  export type Props<Value = any> = NavigationMenuRootProps<Value>;
  export type Value<TValue = any> = TValue | null;
  export type Actions = NavigationMenuRootActions;
  export type ChangeEventReason = NavigationMenuRootChangeEventReason;
  export type ChangeEventDetails = NavigationMenuRootChangeEventDetails;
}
