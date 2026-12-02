"use client";
import * as React from "react";
import { useBaseUiId } from "../../internals/useBaseUiId";
import { resolveRenderedId } from "../../internals/resolveRenderedId";
import { useRenderElement } from "../../internals/useRenderElement";
import { popupTransitionStateMapping } from "../../utils/popups/popupStateMapping";
import { useNavigationMenuPositionerContext } from "../positioner/NavigationMenuPositionerContext";
import { useNavigationMenuRootContext } from "../root/NavigationMenuRootContext";
import type { NavigationMenuPopupProps, NavigationMenuPopupState } from "./NavigationMenuPopup.tsx";

export type { NavigationMenuPopupProps, NavigationMenuPopupState } from "./NavigationMenuPopup.tsx";

export const NavigationMenuPopup = React.forwardRef(function NavigationMenuPopup(
  componentProps: NavigationMenuPopup.Props,
  forwardedRef: React.ForwardedRef<HTMLElement>,
) {
  const {
    render: _render,
    className: _className,
    style: _style,
    id: idProp,
    ...elementProps
  } = componentProps;
  const { open, transitionStatus, setPopupId, setPopupElement, popupFocusProps } =
    useNavigationMenuRootContext();
  const positioning = useNavigationMenuPositionerContext(true);
  const id = resolveRenderedId(componentProps, useBaseUiId(idProp)) || undefined;
  React.useLayoutEffect(() => {
    setPopupId(id);
    return () => setPopupId((previous) => (previous === id ? undefined : previous));
  }, [id, setPopupId]);
  const state: NavigationMenuPopupState = {
    open,
    transitionStatus,
    side: positioning?.side ?? "bottom",
    align: positioning?.align ?? "center",
    anchorHidden: positioning?.anchorHidden ?? false,
  };
  return useRenderElement("nav", componentProps, {
    state,
    ref: [forwardedRef, setPopupElement],
    props: [{ id, ...popupFocusProps }, elementProps],
    stateAttributesMapping: popupTransitionStateMapping,
  });
});

export namespace NavigationMenuPopup {
  export type State = NavigationMenuPopupState;
  export type Props = NavigationMenuPopupProps;
}
