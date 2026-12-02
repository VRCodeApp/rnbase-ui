"use client";
import * as React from "react";
import { mergeProps } from "../../merge-props";
import { FloatingPortal } from "../../utils/popups/portal/FloatingPortal.native";
import type {
  NativePortalContainer,
  PortalContextBridge,
} from "../../utils/popups/portal/NativePortalHost.native";
import {
  NavigationMenuRootContext,
  useNavigationMenuRootContext,
} from "../root/NavigationMenuRootContext";
import { NavigationMenuPortalContext } from "./NavigationMenuPortalContext";
import type {
  NavigationMenuPortalProps as SharedNavigationMenuPortalProps,
  NavigationMenuPortalState,
} from "./NavigationMenuPortal.tsx";

export type { NavigationMenuPortalState } from "./NavigationMenuPortal.tsx";

export interface NavigationMenuPortalProps extends Omit<
  SharedNavigationMenuPortalProps,
  "container"
> {
  container?: NativePortalContainer | undefined;
  contextBridge?: PortalContextBridge | undefined;
}

export const NavigationMenuPortal = React.forwardRef(function NavigationMenuPortal(
  { keepMounted = false, onPointerEnter, onPointerLeave, ...props }: NavigationMenuPortalProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const root = useNavigationMenuRootContext();
  if (!root.mounted && !keepMounted) {
    return null;
  }
  const pointerProps = mergeProps<"div">(
    {
      onPointerEnter: root.hoverProps.onPointerEnter,
      onPointerLeave(event) {
        if (event.nativeEvent.pointerType === "mouse" || event.nativeEvent.pointerType === "pen") {
          root.requestHover(null, event, true);
        }
      },
    },
    { onPointerEnter, onPointerLeave },
  );
  return (
    <FloatingPortal
      {...props}
      {...pointerProps}
      ref={forwardedRef}
      store={root.store}
      hidden={!root.mounted}
      pointerEvents={root.open ? "box-none" : "none"}
      bridge={(children) => (
        <NavigationMenuRootContext.Provider value={root}>
          <NavigationMenuPortalContext.Provider value={keepMounted}>
            {children}
          </NavigationMenuPortalContext.Provider>
        </NavigationMenuRootContext.Provider>
      )}
    />
  );
});

export namespace NavigationMenuPortal {
  export type State = NavigationMenuPortalState;
  export type Props = NavigationMenuPortalProps;
}
