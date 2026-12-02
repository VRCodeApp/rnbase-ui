"use client";

import * as React from "react";
import { DialogPortalContext } from "../../dialog/portal/DialogPortalContext";
import { useDialogRootContext } from "../../dialog/root/DialogRootContext";
import { FloatingPortal } from "../../utils/popups/portal/FloatingPortal";
import type { NativeFloatingPortalProps } from "../../utils/popups/portal/FloatingPortal.native";
import { InternalBackdrop } from "../../utils/popups/InternalBackdrop";
import type { DrawerPortalState } from "./DrawerPortal.tsx";

export type { DrawerPortalState } from "./DrawerPortal.tsx";
export interface DrawerPortalProps extends Omit<
  NativeFloatingPortalProps<DrawerPortalState>,
  "store" | "modal" | "trapFocus" | "hidden" | "bridge" | "retainContent"
> {
  /** Whether to keep the portal mounted while the drawer is hidden. */
  keepMounted?: boolean | undefined;
}

export const DrawerPortal = React.forwardRef(function DrawerPortal(
  { keepMounted = false, children, ...props }: DrawerPortalProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const store = useDialogRootContext();
  const mounted = store.useState("mounted");
  const modal = store.useState("modal");
  const open = store.useState("open");
  if (!mounted && !keepMounted) {
    return null;
  }

  return (
    <DialogPortalContext.Provider value={keepMounted}>
      <FloatingPortal
        ref={forwardedRef}
        {...props}
        store={store}
        modal={modal === true}
        trapFocus={modal === "trap-focus"}
        hidden={!mounted}
        retainContent={keepMounted}
      >
        {mounted && modal === true && (
          <InternalBackdrop ref={store.context.internalBackdropRef} inert={!open} />
        )}
        {children}
      </FloatingPortal>
    </DialogPortalContext.Provider>
  );
});

export namespace DrawerPortal {
  export type Props = DrawerPortalProps;
  export type State = DrawerPortalState;
}
