import { createModule } from "#patch";

export default createModule(
  "Subscribe native indicators to shared tab measurement invalidation.",
  `"use client";

import * as React from "react";
import type { LayoutRectangle } from "react-native";
import {
  cancelTabsLayout,
  getTabsScrollPosition,
  isScrollHost,
  requestTabsLayout,
  subscribeToTabsScroll,
  type LayoutHost,
  type TabTranslation,
} from "./tabsLayoutMeasurements.native";

interface IndicatorLayout {
  position: { left: number; right: number; top: number; bottom: number };
  size: { width: number; height: number };
  left: number;
  top: number;
}

function parentsUntil(start: LayoutHost, ancestor: LayoutHost) {
  const parents: LayoutHost[] = [];
  for (let host = start; host !== ancestor;) {
    if (!host.parentElement) return null;
    host = host.parentElement;
    if (host !== ancestor) parents.push(host);
  }
  return parents;
}

function scrollingOffset(hosts: LayoutHost[]) {
  let x = 0;
  let y = 0;
  for (const host of hosts) {
    const offset = getTabsScrollPosition(host);
    x += offset.x;
    y += offset.y;
  }
  return { x, y };
}

function equal(a: IndicatorLayout, b: IndicatorLayout) {
  return (
    a.left === b.left &&
    a.top === b.top &&
    a.size.width === b.size.width &&
    a.size.height === b.size.height &&
    a.position.left === b.position.left &&
    a.position.top === b.position.top &&
    a.position.right === b.position.right &&
    a.position.bottom === b.position.bottom
  );
}

export function useTabsIndicatorLayout(
  tab: LayoutHost | null,
  listRef: React.RefObject<LayoutHost | null>,
  indicator: LayoutHost | null,
  tabLayout: LayoutRectangle | undefined,
  listLayout: LayoutRectangle | null,
  layouts: ReadonlyMap<unknown, LayoutRectangle>,
  translation: TabTranslation | undefined,
): IndicatorLayout | null {
  const [measured, setMeasured] = React.useState<{
    tab: LayoutHost;
    layout: IndicatorLayout | null;
  }>();
  const latest = React.useRef({ tabLayout, listLayout, translation });
  const invalidateRef = React.useRef<(() => void) | null>(null);
  // Fabric can resolve the containing block once the hidden indicator is laid out.
  const placed = measured?.tab === tab && measured.layout != null;

  React.useLayoutEffect(() => {
    if (!tab?.measureLayout || !tab.getBoundingClientRect) {
      return undefined;
    }
    const activeTab = tab;
    let revision = 0;
    const subscriptions = new Map<LayoutHost, () => void>();
    function observeScroll(hosts: LayoutHost[]) {
      const relevant = new Set(hosts);
      for (const [host, unsubscribe] of subscriptions) {
        if (!relevant.has(host)) {
          unsubscribe();
          subscriptions.delete(host);
        }
      }
      for (const host of relevant) {
        if (!subscriptions.has(host)) {
          subscriptions.set(host, subscribeToTabsScroll(host, invalidate));
        }
      }
    }

    function publish(layout: IndicatorLayout | null) {
      setMeasured((previous) => {
        if (
          previous?.tab === activeTab &&
          (previous.layout === layout ||
            (previous.layout && layout && equal(previous.layout, layout)))
        ) {
          return previous;
        }
        return { tab: activeTab, layout };
      });
    }

    const update: Parameters<typeof requestTabsLayout>[0] = (read) => {
      const version = revision;
      const list = listRef.current?.getNativeScrollRef?.() ?? listRef.current;
      if (!list?.getBoundingClientRect) {
        observeScroll([]);
        publish(null);
        return;
      }

      // Ref registration can precede the Fabric tree or follow a reparent.
      // Resolve the current ancestry on each invalidation before measuring.
      const parent = indicator?.offsetParent ?? indicator?.parentElement ?? list;
      const tabParents = parentsUntil(tab, list);
      const parentInList = parentsUntil(parent, list);
      const listInParent = parentInList ? null : parentsUntil(list, parent);
      if (!tabParents || (!parentInList && !listInParent)) {
        observeScroll([]);
        publish(null);
        return;
      }
      const tabScrollHosts = tabParents.filter(isScrollHost);
      const parentScrollHosts = (parentInList ?? [list, ...(listInParent ?? [])]).filter(
        isScrollHost,
      );
      observeScroll([...tabScrollHosts, ...parentScrollHosts]);
      const flatLayout = tab.parentElement === list && parent === list;
      const { tabLayout, listLayout, translation } = latest.current;
      const place = (tabRect: LayoutRectangle | null, relativeParent: LayoutRectangle | null) => {
        if (version !== revision) return;

        // Fabric measures in untransformed layout space. Ancestor transforms
        // affect the tab and indicator together, including a collapsed scale.
        let layout: IndicatorLayout | null = null;
        if (
          tabRect &&
          relativeParent &&
          tabRect.width > 0 &&
          tabRect.height > 0 &&
          tab.isConnected !== false &&
          list.isConnected !== false
        ) {
          const tabScroll = scrollingOffset(tabScrollHosts);
          const parentScroll = scrollingOffset(parentScrollHosts);
          const tabX =
            tabRect.x -
            tabScroll.x +
            (translation?.x ?? 0) +
            (translation?.widthRatio ?? 0) * tabRect.width;
          const tabY =
            tabRect.y -
            tabScroll.y +
            (translation?.y ?? 0) +
            (translation?.heightRatio ?? 0) * tabRect.height;
          const parentDirection = parentInList ? -1 : 1;
          const left = tabX - (list.clientLeft ?? 0);
          const top = tabY - (list.clientTop ?? 0);
          layout = {
            left:
              tabX + parentDirection * relativeParent.x + parentScroll.x - (parent.clientLeft ?? 0),
            top:
              tabY + parentDirection * relativeParent.y + parentScroll.y - (parent.clientTop ?? 0),
            position: {
              left,
              top,
              right: (list.scrollWidth || listLayout?.width || 0) - left - tabRect.width,
              bottom: (list.scrollHeight || listLayout?.height || 0) - top - tabRect.height,
            },
            size: { width: tabRect.width, height: tabRect.height },
          };
        }
        publish(layout);
      };
      const placeWithParent = (tabRect: LayoutRectangle | null) => {
        if (parent === list || !tabRect) {
          place(tabRect, { x: 0, y: 0, width: 0, height: 0 });
        } else if (parentInList) {
          read(parent, list, (parentRect) => place(tabRect, parentRect));
        } else {
          read(list, parent, (listRect) => place(tabRect, listRect));
        }
      };
      read(tab, list, (rect) => placeWithParent(rect ?? (flatLayout ? (tabLayout ?? null) : null)));
    };

    function invalidate() {
      revision += 1;
      requestTabsLayout(update);
    }
    invalidateRef.current = invalidate;
    invalidate();
    return () => {
      revision += 1;
      invalidateRef.current = null;
      cancelTabsLayout(update);
      subscriptions.forEach((unsubscribe) => unsubscribe());
    };
  }, [tab, indicator, listRef]);

  React.useLayoutEffect(() => {
    latest.current = { tabLayout, listLayout, translation };
    invalidateRef.current?.();
  }, [tabLayout, listLayout, layouts, translation, placed]);

  React.useLayoutEffect(() => {
    if (!invalidateRef.current) return undefined;
    // A transform can change the list's overflow without a layout event.
    // Measure again after Fabric publishes the new scroll extent.
    const frame = requestAnimationFrame(() => invalidateRef.current?.());
    return () => cancelAnimationFrame(frame);
  }, [tab, translation]);

  const list = listRef.current?.getNativeScrollRef?.() ?? listRef.current;
  if (tab?.measureLayout && tab.getBoundingClientRect && list?.getBoundingClientRect) {
    return measured?.tab === tab ? measured.layout : null;
  }
  // Test and custom renderers can supply layout events without Fabric host refs.
  if (!tab || !tabLayout || tabLayout.width <= 0 || tabLayout.height <= 0) return null;
  const { x, y, width, height } = tabLayout;
  const left = x + (translation?.x ?? 0) + (translation?.widthRatio ?? 0) * width;
  const top = y + (translation?.y ?? 0) + (translation?.heightRatio ?? 0) * height;
  return {
    left,
    top,
    position: {
      left,
      top,
      right: listLayout ? listLayout.width - left - width : 0,
      bottom: listLayout ? listLayout.height - top - height : 0,
    },
    size: { width, height },
  };
}
`,
);
