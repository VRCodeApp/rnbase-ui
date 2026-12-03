import type * as React from "react";
import type { PortalHost } from "@rnbase-ui/react/host";
import type { View, ViewProps } from "react-native";

export type HostHandle = React.ComponentRef<typeof PortalHost>;
export type PortalContainer = HostHandle | React.RefObject<HostHandle | null>;
type PortalProps = ViewProps & { container?: PortalContainer | undefined };
type Portal = React.ForwardRefExoticComponent<
  PortalProps & React.RefAttributes<React.ComponentRef<typeof View>>
>;

export const FloatingPortal: Portal;
export const FloatingPortalLite: Portal;
