import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from ../../utils/popups/portal/FloatingPortal",
        `import { mergeProps } from "../../merge-props";

import { FloatingPortal } from "../../utils/popups/portal/FloatingPortal.native";
import { isNativeReleaseLeave } from "../../utils/popups/portal/nativeReleaseLeave.native";

import type {
  NativePortalContainer,
  PortalContextBridge,
} from "../../utils/popups/portal/NativePortalHost.native";`,
      );
      module.remove("import from ../../internals/types");
      module.replace(
        "import from ../root/NavigationMenuRootContext",
        `import {
  NavigationMenuRootContext,
  useNavigationMenuRootContext,
} from "../root/NavigationMenuRootContext";`,
      );
      module.before(
        "export const NavigationMenuPortal",
        `import type {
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
}`,
      );
      module.signature(
        "export const NavigationMenuPortal",
        `export const NavigationMenuPortal = React.forwardRef(function NavigationMenuPortal(
  { keepMounted = false, onPointerEnter, onPointerLeave, ...props }: NavigationMenuPortalProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) `,
      );
      {
        const body = module.body("export const NavigationMenuPortal");
        body.replace(
          "const { keepMounted",
          `const root = useNavigationMenuRootContext();

if (!root.mounted && !keepMounted) {
    return null;
  }

const pointerProps = mergeProps<"div">(
    {
      onPointerEnter: root.hoverProps.onPointerEnter,
      onPointerLeave(event) {
        if (isNativeReleaseLeave(event)) return;
        if (event.nativeEvent.pointerType === "mouse" || event.nativeEvent.pointerType === "pen") {
          root.requestHover(null, event, true);
        }
      },
    },
    { onPointerEnter, onPointerLeave },
  );`,
        );
        body.remove("const { mounted", "const shouldRender", "if ( ! shouldRender");
        body.replace(
          "return",
          `return (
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
  );`,
        );
      }
      module.remove(
        "export interface NavigationMenuPortalState",
        "export interface NavigationMenuPortalProps",
      );
    });
  },
});
