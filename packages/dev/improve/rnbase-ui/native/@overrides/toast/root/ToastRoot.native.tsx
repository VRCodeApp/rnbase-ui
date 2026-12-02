"use client";
import * as React from "react";
import { AccessibilityInfo, Platform } from "react-native";
import type { GestureResponderEvent, LayoutChangeEvent } from "react-native";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { useRenderElement } from "../../internals/useRenderElement";
import type { BaseUIComponentProps } from "../../internals/types";
import { transitionStatusMapping } from "../../internals/stateAttributesMapping";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { getNativeLabelText } from "../../internals/labelable-provider/NativeLabelContext.native";
import { useToastProviderContext } from "../provider/ToastProviderContext";
import { ToastRootContext } from "./ToastRootContext";
import { useToastExit } from "../provider/ToastNativeLifecycle.native";
import {
  ToastNativeLabelsContext,
  isToastControlTouch,
  useToastIndex,
} from "../utils/ToastNativeParts.native";
import { useToastSwipe } from "./useToastSwipe.native";
import type {
  ToastRootProps as SharedToastRootProps,
  ToastRootState as SharedToastRootState,
  ToastRootToastObject,
} from "./ToastRoot.tsx";

export type { ToastRootToastObject } from "./ToastRoot.tsx";

export interface ToastRootState extends SharedToastRootState {
  /** The stack index, including the retained position of an exiting toast. */
  index: number;
  /** The measured height of an active toast, in native layout points. */
  height: number | undefined;
}

export interface ToastRootProps
  extends
    Omit<SharedToastRootProps, "className" | "render" | "style">,
    Pick<BaseUIComponentProps<"div", ToastRootState>, "className" | "render" | "style"> {
  /** Run an exit animation for this toast and call complete when it finishes. */
  onExit?: ((complete: () => void) => void | (() => void)) | undefined;
}

const defaultDirections = ["down", "right"] as const;
const stateAttributesMapping = {
  ...transitionStatusMapping,
  type: (type: string | undefined) => ({ "data-type": type }),
  swipeDirection: (direction: ToastRootState["swipeDirection"]) => ({
    "data-swipe-direction": direction,
  }),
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
  const [titleId, setTitleId] = React.useState<string>();
  const [descriptionId, setDescriptionId] = React.useState<string>();
  const ending = toast.transitionStatus === "ending";
  const hidden = Boolean(toast.limited || (ending && !onExit));
  const inactive = hidden || ending;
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
    height: ending ? undefined : toast.height || undefined,
  };
  const element = useRenderElement("div", componentProps, {
    state,
    ref: forwardedRef,
    stateAttributesMapping,
    props: [
      {
        role: toast.priority === "high" ? "alert" : "status",
        "aria-live": toast.priority === "high" ? "assertive" : "polite",
        "aria-labelledby": titleId,
        "aria-describedby": descriptionId,
        "aria-hidden": inactive || undefined,
        hidden,
        pointerEvents: inactive ? "none" : undefined,
        onTouchStart(event: GestureResponderEvent) {
          swipe.start((event.nativeEvent.touches?.length ?? 1) > 1 || isToastControlTouch(event));
        },
        onKeyDown(event: React.KeyboardEvent) {
          if (
            !inactive &&
            !isNativeEventPrevented(event) &&
            (event.nativeEvent?.key ?? event.key) === "Escape"
          ) {
            event.preventDefault();
            event.stopPropagation();
            store.closeToast(toast.id);
          }
        },
        onAccessibilityEscape() {
          if (!inactive) {
            store.closeToast(toast.id);
          }
        },
        onLayout(event: LayoutChangeEvent) {
          if (inactive) {
            return;
          }
          const { height } = event.nativeEvent.layout;
          measuredHeight.current = height;
          if (height !== toast.height) {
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
        {element}
      </ToastNativeLabelsContext.Provider>
    </ToastRootContext.Provider>
  );
});

export namespace ToastRoot {
  export type ToastObject<Data extends object = any> = ToastRootToastObject<Data>;
  export type State = ToastRootState;
  export type Props = ToastRootProps;
}
