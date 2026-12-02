import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove(
        "import from @base-ui/utils/empty",
        "import from @base-ui/utils/shadowDom",
        "import from ../../utils/popups/interactions/useDismiss",
        "import from ../../utils/popups/interactions/useHoverPopupInteraction",
        "import from ../../internals/types",
      );
      module.replace(
        "import from ../utils/constants",
        `import type { NavigationMenuListProps, NavigationMenuListState } from "./NavigationMenuList.tsx";

export type { NavigationMenuListProps, NavigationMenuListState } from "./NavigationMenuList.tsx";`,
      );
      module.remove(
        "import from ./NavigationMenuDismissContext",
        "import from ../../utils/popups/floating-root/getEmptyRootStore",
        "import from ../../internals/useRenderElement",
      );
      {
        const body = module.body("export const NavigationMenuList");
        body.replace(
          "const { render",
          `const { className, render, style, ...elementProps } = componentProps;

const { open, orientation } = useNavigationMenuRootContext();`,
        );
        body.remove(
          "const { orientation",
          "const fallbackStore",
          "const store",
          "const interactionsEnabled",
          "const hoverInteractionsEnabled",
          "useHoverPopupInteraction ( store ,",
          "const dismiss",
          "const dismissProps",
          "const state",
          "const defaultProps",
          "const props",
          "const element",
          "if ( nested )",
        );
        body.replace(
          "return",
          `return (
    <CompositeRoot
      tag="ul"
      className={className}
      render={render}
      style={style}
      refs={[forwardedRef]}
      state={{ open }}
      props={[elementProps]}
      orientation={orientation}
      loopFocus={false}
      enableHomeAndEndKeys
    />
  );`,
        );
      }
      module.remove(
        "export interface NavigationMenuListState",
        "export interface NavigationMenuListProps",
      );
    });
  },
});
