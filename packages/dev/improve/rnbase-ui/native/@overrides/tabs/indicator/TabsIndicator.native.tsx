"use client";
import * as React from "react";
import { useRenderElement } from "../../internals/useRenderElement";
import { useTabsListContext } from "../list/TabsListContext.native";
import { useTabsRootContext } from "../root/TabsRootContext";
import { tabsStateAttributesMapping } from "../root/stateAttributesMapping";
import { useTabsIndicatorLayout } from "./useTabsIndicatorLayout.native";
import type { TabsIndicatorProps, TabsIndicatorState } from "./TabsIndicator.tsx";

export type { TabsIndicatorProps, TabsIndicatorState } from "./TabsIndicator.tsx";

const stateAttributesMapping = {
  ...tabsStateAttributesMapping,
  activeTabPosition: () => null,
  activeTabSize: () => null,
};

export const TabsIndicator = React.forwardRef(function TabsIndicator(
  componentProps: TabsIndicator.Props,
  forwardedRef: React.ForwardedRef<HTMLSpanElement>,
) {
  const {
    className: _className,
    render: _render,
    renderBeforeHydration: _renderBeforeHydration,
    style: _style,
    ...elementProps
  } = componentProps;
  const { value, orientation, tabActivationDirection, getTabElementBySelectedValue } =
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
  );
  const activeTabPosition = layout?.position ?? null;
  const activeTabSize = layout?.size ?? null;

  const element = useRenderElement("span", componentProps, {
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
  });

  return value == null ? null : element;
});

export namespace TabsIndicator {
  export type State = TabsIndicatorState;
  export type Props = TabsIndicatorProps;
}
