"use client";
import * as React from "react";
import { useRenderElement } from "../../internals/useRenderElement";
import { useCompositeItem } from "../../internals/composite/item/useCompositeItem";
import { useButton } from "../../internals/use-button";
import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";
import { REASONS } from "../../internals/reasons";
import { pressableTriggerOpenStateMapping } from "../../utils/popups/popupStateMapping";
import { useNavigationMenuItemContext } from "../item/NavigationMenuItemContext";
import { useNavigationMenuRootContext } from "../root/NavigationMenuRootContext";
import type {
  NavigationMenuTriggerProps,
  NavigationMenuTriggerState,
} from "./NavigationMenuTrigger.tsx";

export type {
  NavigationMenuTriggerProps,
  NavigationMenuTriggerState,
} from "./NavigationMenuTrigger.tsx";

export const NavigationMenuTrigger = React.forwardRef(function NavigationMenuTrigger(
  componentProps: NavigationMenuTrigger.Props,
  forwardedRef: React.ForwardedRef<HTMLButtonElement>,
) {
  const {
    className: _className,
    render: _render,
    style: _style,
    disabled = false,
    nativeButton = true,
    ...elementProps
  } = componentProps;
  const { value: itemValue } = useNavigationMenuItemContext();
  const {
    value,
    setValue,
    contents,
    popupId,
    positionerElement,
    registerTrigger,
    requestHover,
    cancelHover,
    shouldKeepHoverOpen,
  } = useNavigationMenuRootContext();
  const open = value === itemValue;
  const hovered = React.useRef(false);
  const pointerType = React.useRef<string | undefined>(undefined);
  const metadata = React.useMemo(
    () => ({ active: open, disabled, focusableWhenDisabled: true }),
    [open, disabled],
  );
  const { compositeProps, compositeRef } = useCompositeItem({ metadata });
  const { buttonRef, getButtonProps } = useButton({
    disabled,
    native: nativeButton,
    focusableWhenDisabled: true,
  });
  const register = React.useCallback(
    (node: HTMLElement | null) => registerTrigger(itemValue, node),
    [itemValue, registerTrigger],
  );
  const openContent = open
    ? [...contents.values()].find((entry) => entry.value === itemValue)
    : undefined;
  return useRenderElement("button", componentProps, {
    state: { open, disabled },
    ref: [forwardedRef, buttonRef, compositeRef, register],
    props: [
      compositeProps,
      {
        "aria-expanded": open,
        "aria-controls": open ? (popupId ?? openContent?.id) : undefined,
        onPointerDown(event: React.PointerEvent) {
          pointerType.current = event.nativeEvent.pointerType;
        },
        onClick(event: React.MouseEvent) {
          cancelHover();
          const isTouch = pointerType.current === "touch";
          pointerType.current = undefined;
          if (
            open &&
            (!positionerElement || (!isTouch && hovered.current && shouldKeepHoverOpen(itemValue)))
          ) {
            return;
          }
          setValue(
            open ? null : itemValue,
            createChangeEventDetails(REASONS.triggerPress, event.nativeEvent),
          );
        },
        onHoverIn(event: React.SyntheticEvent) {
          if (!disabled) {
            hovered.current = true;
            requestHover(itemValue, event);
          }
        },
        onHoverOut(event: React.SyntheticEvent) {
          if (hovered.current) {
            hovered.current = false;
            requestHover(null, event);
          }
        },
      },
      elementProps,
      getButtonProps,
    ],
    stateAttributesMapping: pressableTriggerOpenStateMapping,
  });
});

export namespace NavigationMenuTrigger {
  export type State = NavigationMenuTriggerState;
  export type Props = NavigationMenuTriggerProps;
}
