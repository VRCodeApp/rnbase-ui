import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from ../../utils/popups/portal/FloatingPortalLite",
        `import { FloatingPortal } from "../../utils/popups/portal/FloatingPortal.native";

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
}`,
      );
      module.remove("import from ../../internals/types");
      module.signature(
        "export const ToastPortal",
        `export const ToastPortal = React.forwardRef(function ToastPortal(
  props: ToastPortalProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) `,
      );
      {
        const body = module.body("export const ToastPortal");
        body.before("return", "const store = React.useContext(ToastContext);");
        body.replace(
          "return",
          `return (
    <FloatingPortal
      {...props}
      ref={forwardedRef}
      bridge={(children) => <ToastContext.Provider value={store}>{children}</ToastContext.Provider>}
    />
  );`,
        );
      }
      module.remove("export interface ToastPortalState", "export interface ToastPortalProps");
    });
  },
});
