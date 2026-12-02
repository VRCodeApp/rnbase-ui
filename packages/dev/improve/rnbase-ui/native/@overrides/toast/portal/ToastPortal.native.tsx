"use client";
import * as React from "react";
import { FloatingPortal } from "../../utils/popups/portal/FloatingPortal.native";
import type {
  NativePortalContainer,
  PortalContextBridge,
} from "../../utils/popups/portal/NativePortalHost.native";
import { ToastContext } from "../provider/ToastProviderContext";
import type {
  ToastPortalProps as SharedToastPortalProps,
  ToastPortalState,
} from "./ToastPortal.tsx";

export type { ToastPortalState } from "./ToastPortal.tsx";

export interface ToastPortalProps extends Omit<SharedToastPortalProps, "container"> {
  container?: NativePortalContainer | undefined;
  contextBridge?: PortalContextBridge | undefined;
}

export const ToastPortal = React.forwardRef(function ToastPortal(
  props: ToastPortalProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const store = React.useContext(ToastContext);
  return (
    <FloatingPortal
      {...props}
      ref={forwardedRef}
      bridge={(children) => <ToastContext.Provider value={store}>{children}</ToastContext.Provider>}
    />
  );
});

export namespace ToastPortal {
  export type State = ToastPortalState;
  export type Props = ToastPortalProps;
}
