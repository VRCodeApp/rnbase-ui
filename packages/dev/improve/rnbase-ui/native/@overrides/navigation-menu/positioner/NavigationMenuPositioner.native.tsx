"use client";
import * as React from "react";
import { useRenderElement } from "../../internals/useRenderElement";
import { useNativeAnchoredLayout } from "../../internals/useNativeAnchoredLayout.native";
import type { NativePositionerAnchor } from "../../internals/useNativeAnchoredLayout.native";
import { popupTransitionStateMapping } from "../../utils/popups/popupStateMapping";
import { useNavigationMenuRootContext } from "../root/NavigationMenuRootContext";
import { NavigationMenuPositionerContext } from "./NavigationMenuPositionerContext";
import type {
  NavigationMenuPositionerProps as SharedNavigationMenuPositionerProps,
  NavigationMenuPositionerState,
} from "./NavigationMenuPositioner.tsx";

export type { NavigationMenuPositionerState } from "./NavigationMenuPositioner.tsx";

export interface NavigationMenuPositionerProps extends Omit<
  SharedNavigationMenuPositionerProps,
  "anchor"
> {
  anchor?: NativePositionerAnchor | undefined;
}

export const NavigationMenuPositioner = React.forwardRef(function NavigationMenuPositioner(
  componentProps: NavigationMenuPositioner.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    className: _className,
    render: _render,
    style: _style,
    anchor,
    side = "bottom",
    align = "center",
    positionMethod,
    sideOffset,
    alignOffset,
    collisionBoundary,
    collisionPadding,
    collisionAvoidance,
    arrowPadding,
    sticky,
    disableAnchorTracking,
    ...elementProps
  } = componentProps;
  const { open, activeTrigger, mounted, setPositionerElement } = useNavigationMenuRootContext();
  const layout = useNativeAnchoredLayout({
    anchor: anchor ?? activeTrigger,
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
    active: mounted,
  });
  const state: NavigationMenuPositionerState = {
    open,
    side: layout.side,
    align: layout.align,
    anchorHidden: layout.anchorHidden,
    instant: false,
  };

  const element = useRenderElement("div", componentProps, {
    state,
    ref: [forwardedRef, layout.ref, setPositionerElement],
    props: [
      {
        style: layout.style,
        onLayout: layout.onLayout,
        hidden: !mounted,
        "aria-hidden": !mounted || undefined,
      },
      elementProps,
    ],
    stateAttributesMapping: popupTransitionStateMapping,
  });

  const context = {
    side: layout.side,
    align: layout.align,
    anchorHidden: layout.anchorHidden,
    arrowRef: layout.arrowRef,
    arrowUncentered: layout.arrowUncentered,
    arrowStyles: layout.arrowStyle,
  };
  return (
    <NavigationMenuPositionerContext.Provider value={context}>
      {element}
    </NavigationMenuPositionerContext.Provider>
  );
});

export namespace NavigationMenuPositioner {
  export type State = NavigationMenuPositionerState;
  export type Props = NavigationMenuPositionerProps;
}
