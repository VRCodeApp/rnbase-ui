import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove(
        "import from @floating-ui/utils/dom",
        "import from @base-ui/utils/useForcedRerendering",
        "import from @base-ui/utils/owner",
        "import from #prehydration/tabs/indicator",
        "import from ../../internals/PrehydrationScript",
      );
      module.replace(
        "import from ../../utils/getCssDimensions",
        'import { useTabsListContext } from "../list/TabsListContext.native";',
      );
      module.remove(
        "import from ../../utils/getElementTransform",
        "import from ../../internals/types",
        "import from ../root/TabsRoot",
      );
      module.replace(
        "import from ../list/TabsListContext",
        `import { useTabsIndicatorLayout } from "./useTabsIndicatorLayout.native";

import type { TabsIndicatorProps, TabsIndicatorState } from "./TabsIndicator.tsx";

export type { TabsIndicatorProps, TabsIndicatorState } from "./TabsIndicator.tsx";`,
      );
      module.remove("import from ../tab/TabsTab", "import from ./TabsIndicatorCssVars");
      module.remove("const MAX_LAYOUT_ROUNDING_ERROR");
      {
        const body = module.body("export const TabsIndicator");
        body.replace(
          "const { className",
          `const {
    className: _className,
    render: _render,
    renderBeforeHydration: _renderBeforeHydration,
    style: _style,
    ...elementProps
  } = componentProps;`,
        );
        body.replace(
          "const { getTabElementBySelectedValue",
          `const { value, orientation, tabActivationDirection, getTabElementBySelectedValue } =
    useTabsRootContext();

const { layout: listLayout, layouts, listRef, translations } = useTabsListContext();

const [indicator, setIndicator] = React.useState<HTMLElement | null>(null);

const activeTab = value == null ? null : getTabElementBySelectedValue(value);

const layout = useTabsIndicatorLayout(
    activeTab,
    listRef,
    indicator,
    layouts.get(value),
    listLayout,
    layouts,
    translations.get(value),
  );`,
        );
        body.remove(
          "const { tabsListElement",
          "const rerender",
          "React . useEffect ( ( ) => {",
          "let left",
          "let right",
          "let top",
          "let bottom",
          "let width",
          "let height",
          "let isTabSelected",
          "if ( value !=",
        );
        body.replace(
          "const activeTabPosition",
          "const activeTabPosition = layout?.position ?? null;",
        );
        body.replace("const activeTabSize", "const activeTabSize = layout?.size ?? null;");
        body.remove("const style", "const displayIndicator", "const state");
        body.replace(
          "const element",
          `const element = useRenderElement("span", componentProps, {
    state: { orientation, tabActivationDirection, activeTabPosition, activeTabSize },
    ref: [forwardedRef, setIndicator],
    props: [
      {
        role: "presentation",
        "aria-hidden": true,
        pointerEvents: "none",
        hidden: !layout,
        style: layout && {
          position: "absolute",
          left: layout.left,
          top: layout.top,
          width: layout.size.width,
          height: layout.size.height,
        },
      },
      elementProps,
    ],
    stateAttributesMapping,
  });`,
        );
        body.remove("if ( value ==");
        body.replace("return", "return value == null ? null : element;");
      }
      module.remove("export interface TabsIndicatorState", "export interface TabsIndicatorProps");
      module.remove(
        "function getLayoutOffset",
        "function getCumulativeOffset",
        "function getActiveTabTranslation",
        "function resolveTranslateLength",
      );
    });
  },
});
