"use client";
import * as React from "react";
import { CompositeRoot } from "../../internals/composite/root/CompositeRoot";
import { useNavigationMenuRootContext } from "../root/NavigationMenuRootContext";
import type { NavigationMenuListProps, NavigationMenuListState } from "./NavigationMenuList.tsx";

export type { NavigationMenuListProps, NavigationMenuListState } from "./NavigationMenuList.tsx";

export const NavigationMenuList = React.forwardRef(function NavigationMenuList(
  componentProps: NavigationMenuList.Props,
  forwardedRef: React.ForwardedRef<HTMLUListElement>,
) {
  const { className, render, style, ...elementProps } = componentProps;
  const { open, orientation } = useNavigationMenuRootContext();
  return (
    <CompositeRoot
      tag="ul"
      className={className}
      render={render}
      style={style}
      refs={[forwardedRef]}
      state={{ open }}
      props={[elementProps]}
      orientation={orientation}
      loopFocus={false}
      enableHomeAndEndKeys
    />
  );
});

export namespace NavigationMenuList {
  export type State = NavigationMenuListState;
  export type Props = NavigationMenuListProps;
}
