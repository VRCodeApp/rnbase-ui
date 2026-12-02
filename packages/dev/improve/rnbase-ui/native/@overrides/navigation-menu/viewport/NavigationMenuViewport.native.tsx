"use client";
import * as React from "react";
import { useRenderElement } from "../../internals/useRenderElement";
import { useNavigationMenuRootContext } from "../root/NavigationMenuRootContext";
import { useNavigationMenuPositionerContext } from "../positioner/NavigationMenuPositionerContext";
import type {
  NavigationMenuViewportProps,
  NavigationMenuViewportState,
} from "./NavigationMenuViewport.tsx";

export type {
  NavigationMenuViewportProps,
  NavigationMenuViewportState,
} from "./NavigationMenuViewport.tsx";

export const NavigationMenuViewport = React.forwardRef(function NavigationMenuViewport(
  componentProps: NavigationMenuViewport.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    className: _className,
    render: _render,
    style: _style,
    children,
    ...elementProps
  } = componentProps;
  const positioning = useNavigationMenuPositionerContext(true);
  const { contents, displayedValue, viewport, setViewport, hoverProps, popupFocusProps } =
    useNavigationMenuRootContext();

  return useRenderElement("div", componentProps, {
    ref: [forwardedRef, setViewport],
    props: [
      hoverProps,
      !positioning && popupFocusProps,
      elementProps,
      {
        children: (
          <>
            {children}
            {viewport &&
              [...contents.values()].map((entry) => entry.render(displayedValue === entry.value))}
          </>
        ),
      },
    ],
  });
});

export namespace NavigationMenuViewport {
  export type State = NavigationMenuViewportState;
  export type Props = NavigationMenuViewportProps;
}
