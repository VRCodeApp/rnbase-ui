import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Expose the platform host adapter through the public host entry.",
  `"use client";

import * as React from "react";
import type { BaseUIComponentProps } from "../internals/types";
import { useRenderElement } from "../internals/useRenderElement";
export * from "../rn-host";

export type PortalHostHandle = HTMLDivElement;
export type PortalContainer = PortalHostHandle | React.RefObject<PortalHostHandle | null> | null;
export type PortalContextBridge = (children: React.ReactNode) => React.ReactNode;
export type PortalHostProps = BaseUIComponentProps<"div", Record<string, never>>;

/** React DOM already carries the source context through its portal. */
export function portalContextBridge(_bridge: PortalContextBridge) {
  return {};
}

/** An optional concrete destination for the existing React DOM portals. */
export const PortalHost = React.forwardRef(function PortalHost(
  componentProps: PortalHostProps,
  ref: React.ForwardedRef<PortalHostHandle>,
) {
  const { style, className, render, ...props } = componentProps;
  return useRenderElement("div", componentProps, { ref, props });
});
`,
);
