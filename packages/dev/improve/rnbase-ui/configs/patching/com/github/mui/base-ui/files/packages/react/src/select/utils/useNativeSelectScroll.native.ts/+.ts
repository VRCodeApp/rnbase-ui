import { createModule } from "#patch";

export default createModule(
  "Scroll the mounted native viewport as Select navigation changes the active item.",
  `import * as React from "react";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { measureNativeRect, type NativeRect } from "../../internals/useNativeAnchoredLayout.native";
import { getMaxScrollOffset, normalizeScrollOffset, SCROLL_EDGE_TOLERANCE_PX } from "../../utils/scrollEdges";
import {
  revealNativeListItem,
  useNativeListViewport,
} from "../../utils/popups/viewport/nativeListViewport.native";
import type { SelectStore } from "../store";
import { nativeSelectPointerIndex } from "./nativeSelect.native";
import {
  getNativeSelectViewportGrowth,
  getNativeSelectViewportResize,
  type NativeSelectScrollCorrection,
} from "./useNativeSelectAlignment.native";

type Viewport = {
  scrollBy: (direction: "up" | "down", isCurrent: () => boolean) => Promise<void>;
};

type ViewportPart = "list" | "popup";

const viewports = new WeakMap<SelectStore, Partial<Record<ViewportPart, Viewport>>>();

function activeViewport(store: SelectStore) {
  const mounted = viewports.get(store);
  return mounted?.list ?? mounted?.popup;
}

function measure(node: unknown) {
  return new Promise<NativeRect | null>((resolve) => measureNativeRect(node, resolve));
}

export function scrollNativeSelect(store: SelectStore, direction: "up" | "down", isCurrent: () => boolean) {
  const viewport = activeViewport(store);
  return viewport?.scrollBy(direction, () => isCurrent() && activeViewport(store) === viewport);
}

export function useNativeSelectScroll(store: SelectStore, part: ViewportPart, enabled: boolean) {
  const activeIndex = store.useState("activeIndex");
  const selectedIndex = store.useState("selectedIndex");
  const open = store.useState("open");
  const mounted = store.useState("mounted");
  const initialReveal = React.useRef(false);
  // The selection this opening started from, until the opening reveal settles.
  const openingSelection = React.useRef<number | null | undefined>(undefined);
  const needsReveal = React.useRef(false);
  const rewindOnShow = React.useRef(false);
  const userScroll = React.useRef(false);
  const correction = React.useRef<{
    previousHeight: number;
    result: NativeSelectScrollCorrection;
  } | null>(null);
  const geometry = React.useRef<{ height: number; content: number } | null>(null);
  const { ref, props, viewport, publish, reset, rewind } = useNativeListViewport(store, enabled, (metrics) => {
    if (!store.select("open")) return;
    const { offset, height, content } = metrics;
    if (!height) return;
    const geometryChanged = geometry.current?.height !== height || geometry.current?.content !== content;
    if (geometryChanged) geometry.current = { height, content };
    const max = getMaxScrollOffset(content, height);
    const position = normalizeScrollOffset(offset, max);
    store.update({
      scrollUpArrowVisible: position > 0,
      scrollDownArrowVisible: position < max,
      ...(part === "popup" && {
        popupScrollOffset: Math.max(0, offset),
        popupScrollRemaining: Math.max(0, max - offset),
      }),
    });
    applyScrollCorrection();
    if (geometryChanged && needsReveal.current) revealCurrentItem();
  });

  function applyScrollCorrection() {
    const pending = correction.current;
    if (!pending) return;
    const { height, content } = viewport.metrics();
    const { result, previousHeight } = pending;
    if (!result.isCurrent()) {
      correction.current = null;
      return;
    }
    // An iOS or Android scroll event can still contain the pre-resize viewport.
    if (height < result.height &&
        (height === previousHeight || result.height - height > SCROLL_EDGE_TOLERANCE_PX)) {
      return;
    }
    correction.current = null;
    viewport.scrollTo(result.offset === "end" ? getMaxScrollOffset(content, height) : result.offset);
  }

  const scrollBy = useStableCallback(async (direction: "up" | "down", isCurrent: () => boolean) => {
    const { offset, height, content } = viewport.metrics();
    const max = getMaxScrollOffset(content, height);
    const normalized = normalizeScrollOffset(offset, max);
    if (normalized !== offset) {
      viewport.scrollTo(normalized);
      return;
    }
    const edge = direction === "up" ? 0 : max;
    if (offset === edge) return;
    const node = viewport.node;
    const step = (direction === "up" ? -1 : 1) * Math.max(1, height / 3);
    const items = store.context.listRef.current.filter((item) => item !== null);
    if (!node || items.length === 0) {
      viewport.scrollTo(offset + step);
      return;
    }
    const [bounds, ...rects] = await Promise.all([measure(node), ...items.map(measure)]);
    if (!isCurrent() || !store.select("open") || node !== viewport.node || offset !== viewport.metrics().offset) {
      return;
    }
    if (!bounds || !rects.some(Boolean)) {
      viewport.scrollTo(offset + step);
      return;
    }
    const bottom = bounds.y + bounds.height;
    const target =
      direction === "up"
        ? rects.findLast((rect) => rect && rect.y < bounds.y - SCROLL_EDGE_TOLERANCE_PX)
        : rects.find((rect) => rect && rect.y + rect.height > bottom + SCROLL_EDGE_TOLERANCE_PX);
    const delta = target
      ? direction === "up"
        ? target.y - bounds.y
        : target.y + target.height - bottom
      : edge - offset;
    viewport.scrollTo(offset + delta);
  });

  const revealCurrentItem = useStableCallback(() => {
    if (!enabled || !store.select("open")) return;
    const activePart = viewports.get(store)?.list ? "list" : "popup";
    if (part !== activePart) return;
    // Keep the hovered row under the pointer, including in an unaligned list.
    if (nativeSelectPointerIndex.get(store) === store.state.activeIndex) {
      needsReveal.current = false;
      return;
    }
    const currentIndex = () => {
      // A controlled opening can replace the value after the list has already highlighted the old
      // row. Browser alignment leaves the list at the top then, so don't reveal that stale row.
      const dropped = openingSelection.current;
      const { activeIndex: active, selectedIndex: selected } = store.state;
      if (!initialReveal.current && dropped != null && selected === null && active === dropped) return null;
      return store.state.activeIndex ?? (initialReveal.current ? null : store.state.selectedIndex);
    };
    const currentItem = () => store.context.listRef.current[currentIndex() ?? -1];
    const item = currentItem();
    // The opening key can set the index before the row registers its host.
    needsReveal.current = currentIndex() != null;
    const { height, content } = viewport.metrics();
    if (!item || !height || !content) return;
    const node = viewport.node;
    const isCurrent = () => node === viewport.node && store.select("open") && currentItem() === item;
    const reveal = () => revealNativeListItem(viewport, item, isCurrent, () => {
      initialReveal.current = true;
      needsReveal.current = false;
    });
    const grow = part === "popup" ? getNativeSelectViewportGrowth(store) : undefined;
    if (!grow) {
      reveal();
      return;
    }
    const offset = viewport.metrics().offset;
    void Promise.all([measure(node), measure(item)]).then(([bounds, target]) => {
      if (!isCurrent() || offset !== viewport.metrics().offset) return;
      if (bounds && target && target.y >= bounds.y && target.height > 0) {
        const requiredHeight = target.y - bounds.y + target.height;
        if (
          requiredHeight > bounds.height &&
          offset + requiredHeight <= viewport.metrics().content + 1 &&
          grow(requiredHeight, bounds.height)
        ) return;
      }
      reveal();
    });
  });

  React.useLayoutEffect(() => {
    if (!enabled) return undefined;
    const viewport = { scrollBy };
    const mounted = viewports.get(store) ?? {};
    mounted[part] = viewport;
    viewports.set(store, mounted);
    publish();
    return () => {
      if (mounted[part] === viewport) delete mounted[part];
    };
  }, [enabled, part, publish, scrollBy, store]);

  React.useLayoutEffect(() => {
    if (!mounted && !open) {
      // The closed popup keeps its ScrollView, so rewind it along with the metrics. Otherwise the
      // next opening measures and aligns rows at the old offset.
      if (viewport.metrics().offset > 0) rewindOnShow.current = true;
      viewport.scrollTo(0);
      reset();
      if (enabled) store.update({
        scrollUpArrowVisible: false,
        scrollDownArrowVisible: false,
        ...(part === "popup" && { popupScrollOffset: 0, popupScrollRemaining: 0 }),
      });
    } else if (mounted && rewindOnShow.current) {
      // iOS recreates a hidden ScrollView at its previous offset and drops the command above.
      rewindOnShow.current = false;
      rewind();
    }
  }, [enabled, mounted, open, part, reset, rewind, store, viewport]);

  React.useLayoutEffect(() => {
    if (!open) {
      initialReveal.current = false;
      openingSelection.current = undefined;
      needsReveal.current = false;
      userScroll.current = false;
      correction.current = null;
      geometry.current = null;
      return;
    }
    if (openingSelection.current === undefined) openingSelection.current = store.state.selectedIndex;
    if (enabled) {
      publish();
      revealCurrentItem();
    }
  }, [activeIndex, enabled, open, publish, revealCurrentItem, selectedIndex]);

  return {
    ref,
    props: {
      ...props,
      scrollEnabled: enabled,
      onScrollBeginDrag() {
        props.onScrollBeginDrag();
        if (enabled) {
          userScroll.current = true;
          needsReveal.current = false;
        }
      },
      onScrollEndDrag() {
        userScroll.current = false;
      },
      onMomentumScrollBegin() {
        userScroll.current = enabled;
      },
      onMomentumScrollEnd() {
        userScroll.current = false;
      },
      onScroll(event: Parameters<typeof props.onScroll>[0]) {
        const wasCorrecting = correction.current !== null;
        props.onScroll(event);
        if (!enabled || !userScroll.current || wasCorrecting || activeViewport(store)?.scrollBy !== scrollBy) {
          return;
        }
        const metrics = viewport.metrics();
        const result = getNativeSelectViewportResize(store)?.(metrics);
        if (result) {
          correction.current = { previousHeight: metrics.height, result };
          applyScrollCorrection();
        }
      },
    },
  };
}
`,
);
