import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove(
        "import from @base-ui/utils/useIsoLayoutEffect",
        "import from @base-ui/utils/useId",
        "import from @base-ui/utils/inertValue",
        "import from @base-ui/utils/shadowDom",
        "import from ../../internals/types",
      );
      module.remove(
        "import from ../../utils/popups/focus/FocusGuard",
        "import from ../../utils/popups/focus/tabbable",
        "import from ../../utils/popups/floating-root/getEmptyRootStore",
      );
      module.replace(
        "const EMPTY_ROOT_STORE",
        `import type {
  NavigationMenuViewportProps,
  NavigationMenuViewportState,
} from "./NavigationMenuViewport.tsx";

export type {
  NavigationMenuViewportProps,
  NavigationMenuViewportState,
} from "./NavigationMenuViewport.tsx";`,
      );
      module.remove("function Guards");
      {
        const body = module.body("export const NavigationMenuViewport");
        body.replace(
          "const { render",
          `const {
    className: _className,
    render: _render,
    style: _style,
    children,
    ...elementProps
  } = componentProps;`,
        );
        body.remove("const id", "const { setViewportElement");
        body.replace(
          "const hasPositioner",
          `const { contents, displayedValue, viewport, setViewport, hoverProps, popupFocusProps, store } =
    useNavigationMenuRootContext();
  const measureParent = positioning?.store !== store ? positioning?.measureSize : undefined;

  // A retained panel can change participation without replacing the enclosing popup.
  React.useEffect(() => measureParent?.(), [displayedValue, measureParent]);`,
        );
        body.remove("const domReference", "useIsoLayoutEffect ( ( )", "const element");
        body.replace(
          "return",
          `return useRenderElement("div", componentProps, {
    ref: [forwardedRef, setViewport],
    props: [
      hoverProps,
      !positioning && popupFocusProps,
      elementProps,
      {
        children: (
          <>
            {children}
            {viewport &&
              [...contents.values()].map((entry) => entry.render(displayedValue === entry.value))}
          </>
        ),
      },
    ],
  });`,
        );
      }
      module.remove(
        "export interface NavigationMenuViewportState",
        "export interface NavigationMenuViewportProps",
      );
    });
  },
});
