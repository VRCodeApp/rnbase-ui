import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.before(
        "export interface TabsListContext",
        `import type { LayoutRectangle } from "react-native";

import type { TabsTab } from "../tab/TabsTab";

import type { TabTranslation } from "../indicator/tabsLayoutMeasurements.native";`,
      );
      module.replace(
        "export interface TabsListContext",
        `export interface TabsListContext {
  activateOnFocus: boolean;
  focusedTab: React.RefObject<TabsTab.Value>;
  dispatchListKeyDown: (event: React.KeyboardEvent<HTMLElement>) => void;
  layout: LayoutRectangle | null;
  layouts: ReadonlyMap<TabsTab.Value, LayoutRectangle>;
  translations: ReadonlyMap<TabsTab.Value, TabTranslation>;
  setTabLayout: (value: TabsTab.Value, layout: LayoutRectangle | null) => void;
  setTabTranslation: (value: TabsTab.Value, translation: TabTranslation | null) => void;
  listRef: React.RefObject<HTMLElement | null>;
}`,
      );
      {
        const body = module.body("export function useTabsListContext");
        body.replace(
          "if ( context ===",
          `if (!context) {
    throw new Error(
      "Base UI: TabsListContext is missing. TabsList parts must be placed within <Tabs.List>.",
    );
  }`,
        );
      }
    });
  },
});
