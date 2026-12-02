export * from "../rn-host";
export { PortalHost } from "../utils/popups/portal/NativePortalHost.native";
export type {
  NativePortalContainer as PortalContainer,
  PortalContextBridge,
  PortalHostHandle,
  PortalHostProps,
} from "../utils/popups/portal/NativePortalHost.native";
import type { PortalContextBridge } from "../utils/popups/portal/NativePortalHost.native";

export function portalContextBridge(contextBridge: PortalContextBridge) {
  return { contextBridge };
}
