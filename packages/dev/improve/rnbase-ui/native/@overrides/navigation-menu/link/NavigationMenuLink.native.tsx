"use client";
import * as React from "react";
import { CompositeItem } from "../../internals/composite/item/CompositeItem";
import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";
import { REASONS } from "../../internals/reasons";
import { useCompositeRootContext } from "../../internals/composite/root/CompositeRootContext";
import { useRenderElement } from "../../internals/useRenderElement";
import { useNavigationMenuRootContext } from "../root/NavigationMenuRootContext";
import type { NavigationMenuLinkProps, NavigationMenuLinkState } from "./NavigationMenuLink.tsx";

export type { NavigationMenuLinkProps, NavigationMenuLinkState } from "./NavigationMenuLink.tsx";

export const NavigationMenuLink = React.forwardRef(function NavigationMenuLink(
  componentProps: NavigationMenuLink.Props,
  forwardedRef: React.ForwardedRef<HTMLAnchorElement>,
) {
  const {
    className,
    render,
    style,
    active = false,
    closeOnClick = false,
    ...elementProps
  } = componentProps;
  const { setValue } = useNavigationMenuRootContext();
  const inComposite = Boolean(useCompositeRootContext(true));
  const props = [
    {
      "aria-current": active ? "page" : undefined,
      "aria-selected": active || undefined,
      onClick(event: React.MouseEvent) {
        if (closeOnClick) {
          setValue(null, createChangeEventDetails(REASONS.linkPress, event.nativeEvent));
        }
      },
    },
    elementProps,
  ];
  const element = useRenderElement("a", componentProps, {
    enabled: !inComposite,
    state: { active },
    ref: forwardedRef,
    props,
  });
  return inComposite ? (
    <CompositeItem
      tag="a"
      render={render}
      className={className}
      style={style}
      refs={[forwardedRef]}
      state={{ active }}
      props={props}
    />
  ) : (
    element
  );
});

export namespace NavigationMenuLink {
  export type State = NavigationMenuLinkState;
  export type Props = NavigationMenuLinkProps;
}
