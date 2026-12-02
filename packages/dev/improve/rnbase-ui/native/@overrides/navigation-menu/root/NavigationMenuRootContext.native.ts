"use client";
import * as React from "react";
import type { TransitionStatus } from "../../internals/useTransitionStatus";
import type { PopupInteractionStore } from "../../utils/popups/types";
import type { NavigationMenuRoot } from "./NavigationMenuRoot";

export interface ContentEntry {
  id: string | undefined;
  value: unknown;
  render: (open: boolean) => React.ReactNode;
}

export interface NavigationMenuRootContext<Value = any> {
  open: boolean;
  value: NavigationMenuRoot.Value<Value>;
  displayedValue: NavigationMenuRoot.Value<Value>;
  setValue: (
    value: NavigationMenuRoot.Value<Value>,
    eventDetails: Omit<NavigationMenuRoot.ChangeEventDetails, "preventUnmountOnClose">,
  ) => void;
  transitionStatus: TransitionStatus;
  mounted: boolean;
  store: PopupInteractionStore;
  nested: boolean;
  orientation: "horizontal" | "vertical";
  activationDirection: "left" | "right" | "up" | "down" | null;
  delay: number;
  closeDelay: number;
  activeTrigger: HTMLElement | null;
  contents: ReadonlyMap<string, ContentEntry>;
  registerContent: (key: string, entry: ContentEntry) => () => void;
  registerTrigger: (value: unknown, node: HTMLElement | null) => void;
  popupId: string | undefined;
  setPopupId: React.Dispatch<React.SetStateAction<string | undefined>>;
  setPopupElement: React.RefCallback<HTMLElement>;
  positionerElement: HTMLElement | null;
  setPositionerElement: React.RefCallback<HTMLElement>;
  viewport: HTMLElement | null;
  setViewport: React.RefCallback<HTMLElement>;
  rootRef: React.RefObject<HTMLElement | null>;
  requestHover: (
    value: NavigationMenuRoot.Value<Value>,
    event: React.SyntheticEvent,
    leavePortal?: boolean,
  ) => void;
  cancelHover: () => void;
  shouldKeepHoverOpen: (value: NavigationMenuRoot.Value<Value>) => boolean;
  hoverProps: Pick<React.HTMLAttributes<HTMLElement>, "onPointerEnter" | "onPointerLeave">;
  popupFocusProps: Pick<React.HTMLAttributes<HTMLElement>, "onKeyDown" | "onFocus" | "onBlur">;
}

export const NavigationMenuRootContext = React.createContext<NavigationMenuRootContext | undefined>(
  undefined,
);

export function useNavigationMenuRootContext<Value = any>(
  optional?: false,
): NavigationMenuRootContext<Value>;
export function useNavigationMenuRootContext<Value = any>(
  optional: true,
): NavigationMenuRootContext<Value> | undefined;
export function useNavigationMenuRootContext(optional = false) {
  const context = React.useContext(NavigationMenuRootContext);
  if (!context && !optional) {
    throw new Error(
      "Base UI: NavigationMenuRootContext is missing. Navigation Menu parts must be placed within <NavigationMenu.Root>.",
    );
  }
  return context;
}
