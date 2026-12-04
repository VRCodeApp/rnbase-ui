import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.before(
        "import from @base-ui/utils/useStableCallback",
        `import type { LayoutChangeEvent, LayoutRectangle } from "react-native";

import { EMPTY_ARRAY } from "@base-ui/utils/empty";`,
      );
      module.replace(
        "import from @base-ui/utils/useIsoLayoutEffect",
        `import { CompositeRoot } from "../../internals/composite/root/CompositeRoot";

import { makeEventPreventable } from "../../merge-props/mergeProps";`,
      );
      module.remove("import from @base-ui/utils/empty");
      module.replace(
        "import from ../../internals/types",
        'import type { BaseUIEvent } from "../../internals/types";',
      );
      module.remove(
        "import from ../root/TabsRoot",
        "import from ../../internals/composite/root/CompositeRoot",
      );
      module.replace(
        "import from ./TabsListContext",
        `import { TabsListContext } from "./TabsListContext.native";

import type { TabsTab } from "../tab/TabsTab";

import type { TabTranslation } from "../indicator/tabsLayoutMeasurements.native";

import type { TabsListProps, TabsListState } from "./TabsList.tsx";

export type { TabsListProps, TabsListState } from "./TabsList.tsx";`,
      );
      {
        const body = module.body("export const TabsList");
        body.replace(
          "const { activateOnFocus",
          `const {
    activateOnFocus = false,
    className,
    loopFocus = true,
    onKeyDown,
    render,
    style,
    ...elementProps
  } = componentProps;`,
        );
        body.replace(
          "const [ highlightedTabIndex",
          `const [highlightedIndex, setHighlightedIndex] = React.useState(0);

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
  );`,
        );
        body.remove(
          "const [ tabsListElement",
          "const indicatorUpdateListenersRef",
          "const tabResizeObserverElementsRef",
          "const resizeObserverRef",
          "useIsoLayoutEffect ( ( )",
          "const registerIndicatorUpdateListener",
          "const registerTabResizeObserverElement",
          "const state",
          "const defaultProps",
          "const tabsListContextValue",
        );
        body.replace(
          "return",
          `return (
    <TabsListContext.Provider value={context}>
      <CompositeRoot
        render={render}
        className={className}
        style={style}
        state={{ orientation, tabActivationDirection }}
        refs={[forwardedRef, listRef]}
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
        nativeEndpointKeys
        nativeRovingTabs
        disabledIndices={EMPTY_ARRAY}
        loopFocus={loopFocus}
        orientation={orientation}
      />
    </TabsListContext.Provider>
  );`,
        );
      }
      module.replace(
        "export interface TabsListState",
        `function sameLayout(a: LayoutRectangle, b: LayoutRectangle) {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}`,
      );
      module.remove("export interface TabsListProps");
    });
  },
});
