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

type Viewport = {
  scrollBy: (direction: "up" | "down") => void;
  reveal: (item: HTMLElement) => void;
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

export function scrollNativeSelect(store: SelectStore, direction: "up" | "down") {
  activeViewport(store)?.scrollBy(direction);
}

export function useNativeSelectScroll(store: SelectStore, part: ViewportPart, enabled: boolean) {
  const activeIndex = store.useState("activeIndex");
  const open = store.useState("open");
  const { ref, props, viewport, publish } = useNativeListViewport(store, enabled, (metrics) => {
    if (!store.select("open")) return;
    const { offset, height, content } = metrics;
    if (!height) return;
    const max = getMaxScrollOffset(content, height);
    const position = normalizeScrollOffset(offset, max);
    store.update({ scrollUpArrowVisible: position > 0, scrollDownArrowVisible: position < max });
  });

  const scrollBy = useStableCallback(async (direction: "up" | "down") => {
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
    if (!store.select("open") || node !== viewport.node || offset !== viewport.metrics().offset) {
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

  const reveal = useStableCallback((item: HTMLElement) => {
    const node = viewport.node;
    revealNativeListItem(
      viewport,
      item,
      () =>
        node === viewport.node &&
        store.select("open") &&
        store.context.listRef.current[store.state.activeIndex ?? -1] === item,
    );
  });

  React.useLayoutEffect(() => {
    if (!enabled) return undefined;
    const viewport = { scrollBy, reveal };
    const mounted = viewports.get(store) ?? {};
    mounted[part] = viewport;
    viewports.set(store, mounted);
    publish();
    return () => {
      if (mounted[part] === viewport) delete mounted[part];
    };
  }, [enabled, part, publish, reveal, scrollBy, store]);

  React.useLayoutEffect(() => {
    if (!enabled || !open) return;
    publish();
    const item = store.context.listRef.current[activeIndex ?? -1];
    if (item) activeViewport(store)?.reveal(item);
  }, [activeIndex, enabled, open, publish, store]);

  return { ref, props: { ...props, scrollEnabled: enabled } };
}
`,
);
