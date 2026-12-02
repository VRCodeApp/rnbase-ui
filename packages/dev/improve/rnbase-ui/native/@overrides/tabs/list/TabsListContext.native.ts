"use client";
import * as React from "react";
import type { LayoutRectangle } from "react-native";
import type { TabsTab } from "../tab/TabsTab";
import type { TabTranslation } from "../indicator/tabsLayoutMeasurements.native";

export interface TabsListContext {
  activateOnFocus: boolean;
  focusedTab: React.RefObject<TabsTab.Value>;
  dispatchListKeyDown: (event: React.KeyboardEvent<HTMLElement>) => void;
  layout: LayoutRectangle | null;
  layouts: ReadonlyMap<TabsTab.Value, LayoutRectangle>;
  translations: ReadonlyMap<TabsTab.Value, TabTranslation>;
  setTabLayout: (value: TabsTab.Value, layout: LayoutRectangle | null) => void;
  setTabTranslation: (value: TabsTab.Value, translation: TabTranslation | null) => void;
  listRef: React.RefObject<HTMLElement | null>;
}

export const TabsListContext = React.createContext<TabsListContext | undefined>(undefined);

export function useTabsListContext() {
  const context = React.useContext(TabsListContext);
  if (!context) {
    throw new Error(
      "Base UI: TabsListContext is missing. TabsList parts must be placed within <Tabs.List>.",
    );
  }
  return context;
}
