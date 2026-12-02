"use client";
import * as React from "react";
import type { ViewStyle } from "react-native";
import type { Align, Side } from "../../internals/useAnchorPositioning";

export interface NavigationMenuPositionerContext {
  side: Side;
  align: Align;
  anchorHidden: boolean;
  arrowRef: React.RefCallback<Element>;
  arrowUncentered: boolean;
  arrowStyles?: ViewStyle | undefined;
}

export const NavigationMenuPositionerContext = React.createContext<
  NavigationMenuPositionerContext | undefined
>(undefined);

export function useNavigationMenuPositionerContext(
  optional: true,
): NavigationMenuPositionerContext | undefined;
export function useNavigationMenuPositionerContext(
  optional?: false,
): NavigationMenuPositionerContext;
export function useNavigationMenuPositionerContext(optional = false) {
  const context = React.useContext(NavigationMenuPositionerContext);
  if (!context && !optional) {
    throw new Error(
      "Base UI: NavigationMenuPositionerContext is missing. NavigationMenuPositioner parts must be placed within <NavigationMenu.Positioner>.",
    );
  }
  return context;
}
