import { definePatch, editStatements } from "#patch";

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
      );
      {
        const body = module.body("export const NavigationMenuList");
        body.replace(
          "const { render",
          `const { className, render, style, ...elementProps } = componentProps;

const { open, orientation, nested } = useNavigationMenuRootContext();`,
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
          `const state = { open };
  const nestedList = useRenderElement("ul", componentProps, {
    enabled: nested,
    ref: forwardedRef,
    state,
    props: [elementProps],
  });
  if (nested) {
    return nestedList;
  }

  function containNavigationKey(event: React.KeyboardEvent) {
    const key = event.nativeEvent.key ?? event.key;
    const onListAxis = orientation === "vertical"
      ? key === "ArrowUp" || key === "ArrowDown"
      : key === "ArrowLeft" || key === "ArrowRight";
    if (onListAxis) {
      event.stopPropagation();
    }
  }

  return (
    <CompositeRoot
      tag="ul"
      className={className}
      render={render}
      style={style}
      refs={[forwardedRef]}
      state={state}
      props={[{ onKeyDown: containNavigationKey }, elementProps]}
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
