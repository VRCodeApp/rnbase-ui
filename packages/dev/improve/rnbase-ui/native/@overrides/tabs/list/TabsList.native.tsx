"use client";
import * as React from "react";
import type { LayoutChangeEvent, LayoutRectangle } from "react-native";
import { EMPTY_ARRAY } from "@base-ui/utils/empty";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { CompositeRoot } from "../../internals/composite/root/CompositeRoot";
import { makeEventPreventable } from "../../merge-props/mergeProps";
import type { BaseUIEvent } from "../../internals/types";
import { tabsStateAttributesMapping } from "../root/stateAttributesMapping";
import { useTabsRootContext } from "../root/TabsRootContext";
import { TabsListContext } from "./TabsListContext.native";
import type { TabsTab } from "../tab/TabsTab";
import type { TabTranslation } from "../indicator/tabsLayoutMeasurements.native";
import type { TabsListProps, TabsListState } from "./TabsList.tsx";

export type { TabsListProps, TabsListState } from "./TabsList.tsx";

export const TabsList = React.forwardRef(function TabsList(
  componentProps: TabsList.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    activateOnFocus = false,
    className,
    loopFocus = true,
    onKeyDown,
    render,
    style,
    ...elementProps
  } = componentProps;
  const { orientation, setTabMap, tabActivationDirection } = useTabsRootContext();

  const [highlightedIndex, setHighlightedIndex] = React.useState(0);
  const [layout, setLayout] = React.useState<LayoutRectangle | null>(null);
  const [layouts, setLayouts] = React.useState(() => new Map<TabsTab.Value, LayoutRectangle>());
  const [translations, setTranslations] = React.useState(
    () => new Map<TabsTab.Value, TabTranslation>(),
  );
  const focusedTab = React.useRef<TabsTab.Value>(null);
  const listRef = React.useRef<HTMLElement | null>(null);
  const dispatchedKeys = React.useRef(new WeakSet<React.KeyboardEvent>());
  const dispatchListKeyDown = useStableCallback((event: React.KeyboardEvent<HTMLElement>) => {
    if (!onKeyDown || dispatchedKeys.current.has(event)) {
      return;
    }
    dispatchedKeys.current.add(event);
    const currentTarget = event.currentTarget;
    try {
      if (listRef.current) event.currentTarget = listRef.current;
      onKeyDown(makeEventPreventable(event as BaseUIEvent<React.KeyboardEvent<HTMLDivElement>>));
    } finally {
      event.currentTarget = currentTarget;
    }
  });
  const setTabLayout = useStableCallback((value: TabsTab.Value, next: LayoutRectangle | null) => {
    setLayouts((previous) => {
      const old = previous.get(value);
      if (next ? old && sameLayout(next, old) : !old) {
        return previous;
      }
      const result = new Map(previous);
      if (next) {
        result.set(value, next);
      } else {
        result.delete(value);
      }
      return result;
    });
  });
  const setTabTranslation = useStableCallback(
    (value: TabsTab.Value, next: TabTranslation | null) => {
      setTranslations((previous) => {
        if (!next && !previous.has(value)) return previous;
        const result = new Map(previous);
        if (next) result.set(value, next);
        else result.delete(value);
        return result;
      });
    },
  );

  const context = React.useMemo<TabsListContext>(
    () => ({
      activateOnFocus,
      focusedTab,
      dispatchListKeyDown,
      layout,
      layouts,
      listRef,
      setTabLayout,
      translations,
      setTabTranslation,
    }),
    [
      activateOnFocus,
      dispatchListKeyDown,
      layout,
      layouts,
      setTabLayout,
      translations,
      setTabTranslation,
    ],
  );

  return (
    <TabsListContext.Provider value={context}>
      <CompositeRoot
        render={render}
        className={className}
        style={style}
        state={{ orientation, tabActivationDirection }}
        refs={[forwardedRef]}
        rootRef={listRef}
        props={[
          {
            role: "tablist",
            "aria-orientation": orientation === "vertical" ? "vertical" : undefined,
            onKeyDown: dispatchListKeyDown,
            onLayout(event: LayoutChangeEvent) {
              const next = event.nativeEvent.layout;
              setLayout((previous) => (previous && sameLayout(next, previous) ? previous : next));
            },
          },
          elementProps,
        ]}
        stateAttributesMapping={tabsStateAttributesMapping}
        highlightedIndex={highlightedIndex}
        onHighlightedIndexChange={setHighlightedIndex}
        onMapChange={setTabMap}
        enableHomeAndEndKeys
        disabledIndices={EMPTY_ARRAY}
        loopFocus={loopFocus}
        orientation={orientation}
      />
    </TabsListContext.Provider>
  );
});

function sameLayout(a: LayoutRectangle, b: LayoutRectangle) {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

export namespace TabsList {
  export type State = TabsListState;
  export type Props = TabsListProps;
}
