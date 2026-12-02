import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove("import from ../../internals/types");
      module.before(
        "import from ./drawerContentAttribute",
        `import type { NativeHostRef, NativeHostRenderProps } from "../../rn-host.native";

import { useDrawerRootContext } from "../root/DrawerRootContext";`,
      );
      module.before(
        "export const DrawerContent",
        `import type {
  DrawerContentProps as SharedDrawerContentProps,
  DrawerContentState,
} from "./DrawerContent.tsx";

import { adaptDrawerKeyboardScrollViews } from "./NativeDrawerKeyboardScrollView.native";

export type { DrawerContentState } from "./DrawerContent.tsx";

type DrawerContentRenderProps = Omit<NativeHostRenderProps<"div">, "ref"> & {
  // The render callback receives a merged ref callback. A ScrollView can pass its host subtype.
  ref?: React.RefCallback<NativeHostRef<"div">> | null | undefined;
};

export interface DrawerContentProps extends Omit<SharedDrawerContentProps, "render"> {
  render?:
    | React.ReactElement
    | ((props: DrawerContentRenderProps, state: DrawerContentState) => React.ReactElement)
    | undefined;
}`,
      );
      module.signature(
        "export const DrawerContent",
        `export const DrawerContent = React.forwardRef(function DrawerContent(
  componentProps: DrawerContentProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) `,
      );
      {
        const body = module.body("export const DrawerContent");
        body.before(
          "return",
          `useDrawerRootContext();

const element = useRenderElement("div", componentProps, {
    ref: forwardedRef,
    props: [{ [DRAWER_CONTENT_ATTRIBUTE]: "" }, elementProps],
  });`,
        );
        body.replace("return", "return adaptDrawerKeyboardScrollViews(element);");
      }
      module.remove("export interface DrawerContentProps", "export interface DrawerContentState");
    });
  },
});
