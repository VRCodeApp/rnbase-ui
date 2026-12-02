"use client";
import * as React from "react";
import { useRenderElement } from "../../internals/useRenderElement";
import type { BaseUIComponentProps } from "../../internals/types";
import { useNativeAnchoredLayout } from "../../internals/useNativeAnchoredLayout.native";
import type { NativePositionerAnchor } from "../../internals/useNativeAnchoredLayout.native";
import { useToastProviderContext } from "../provider/ToastProviderContext";
import { ToastPositionerContext } from "./ToastPositionerContext";
import { useToastIndex } from "../utils/ToastNativeParts.native";
import type {
  ToastPositionerProps as SharedToastPositionerProps,
  ToastPositionerState as SharedToastPositionerState,
} from "./ToastPositioner.tsx";

export interface ToastPositionerState extends SharedToastPositionerState {
  /** The stack index, including the retained position of an exiting toast. */
  index: number;
}

export interface ToastPositionerProps
  extends
    Omit<SharedToastPositionerProps, "anchor" | "className" | "render" | "style">,
    Pick<BaseUIComponentProps<"div", ToastPositionerState>, "className" | "render" | "style"> {
  anchor?: NativePositionerAnchor | undefined;
}

export const ToastPositioner = React.forwardRef(function ToastPositioner(
  componentProps: ToastPositioner.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const store = useToastProviderContext();
  const { toast } = componentProps;
  const visibleIndex = store.useState("toastVisibleIndex", toast.id);
  const index = useToastIndex(store, toast, visibleIndex);
  const managerProps = toast.positionerProps ?? {};
  const {
    className: _className,
    render: _render,
    style: _style,
    toast: _toast,
    anchor = managerProps.anchor,
    side = managerProps.side ?? "top",
    align = managerProps.align ?? "center",
    positionMethod = managerProps.positionMethod,
    collisionBoundary = managerProps.collisionBoundary,
    collisionAvoidance = managerProps.collisionAvoidance,
    arrowPadding = managerProps.arrowPadding,
    sticky = managerProps.sticky,
    sideOffset = managerProps.sideOffset,
    alignOffset = managerProps.alignOffset,
    collisionPadding = managerProps.collisionPadding,
    disableAnchorTracking = managerProps.disableAnchorTracking,
    ...elementProps
  } = componentProps;

  const layout = useNativeAnchoredLayout({
    anchor,
    side,
    align,
    sideOffset,
    alignOffset,
    positionMethod,
    collisionBoundary,
    collisionPadding,
    collisionAvoidance,
    arrowPadding,
    sticky,
    disableAnchorTracking,
    active: anchor != null,
  });
  const state: ToastPositionerState = {
    side: layout.side,
    align: layout.align,
    anchorHidden: layout.anchorHidden,
    index,
  };

  const element = useRenderElement("div", componentProps, {
    state,
    ref: [forwardedRef, layout.ref],
    props: [{ style: layout.style, onLayout: layout.onLayout }, elementProps],
  });
  const context = {
    side: layout.side,
    align: layout.align,
    arrowRef: layout.arrowRef,
    arrowUncentered: layout.arrowUncentered,
    arrowStyles: layout.arrowStyle,
  };
  return (
    <ToastPositionerContext.Provider value={context}>{element}</ToastPositionerContext.Provider>
  );
});

export namespace ToastPositioner {
  export type State = ToastPositionerState;
  export type Props = ToastPositionerProps;
}
