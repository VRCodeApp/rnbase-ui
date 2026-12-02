import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Scroll the mounted native viewport as Select navigation changes the active item.",
  `import * as React from "react";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { measureNativeRect, type NativeRect } from "../../internals/useNativeAnchoredLayout.native";
import { getMaxScrollOffset, normalizeScrollOffset } from "../../utils/scrollEdges";
import {
  revealNativeListItem,
  useNativeListViewport,
} from "../../utils/popups/viewport/nativeListViewport.native";
import type { SelectStore } from "../store";

type Viewport = {
  scrollBy: (direction: "up" | "down") => void;
  reveal: (item: HTMLElement) => void;
};

const viewports = new WeakMap<SelectStore, Viewport>();

function measure(node: unknown) {
  return new Promise<NativeRect | null>((resolve) => measureNativeRect(node, resolve));
}

export function scrollNativeSelect(store: SelectStore, direction: "up" | "down") {
  viewports.get(store)?.scrollBy(direction);
}

export function useNativeSelectScroll(store: SelectStore, enabled: boolean) {
  const activeIndex = store.useState("activeIndex");
  const open = store.useState("open");
  const { ref, props, viewport, publish } = useNativeListViewport(store, enabled, (metrics) => {
    if (!store.state.open) return;
    const { offset, height, content } = metrics;
    if (!height) return;
    const max = getMaxScrollOffset(content, height);
    const position = normalizeScrollOffset(offset, max);
    store.update({ scrollUpArrowVisible: position > 0, scrollDownArrowVisible: position < max });
  });

  const scrollBy = useStableCallback(async (direction: "up" | "down") => {
    const { offset, height } = viewport.metrics();
    const node = viewport.node;
    const step = (direction === "up" ? -1 : 1) * Math.max(1, height / 3);
    const items = store.context.listRef.current.filter((item) => item !== null);
    if (!node || items.length === 0) {
      viewport.scrollTo(offset + step);
      return;
    }
    const [bounds, ...rects] = await Promise.all([measure(node), ...items.map(measure)]);
    if (!store.state.open || node !== viewport.node || offset !== viewport.metrics().offset) {
      return;
    }
    if (!bounds || !rects.some(Boolean)) {
      viewport.scrollTo(offset + step);
      return;
    }
    const bottom = bounds.y + bounds.height;
    const target =
      direction === "up"
        ? rects.findLast((rect) => rect && rect.y < bounds.y)
        : rects.find((rect) => rect && rect.y + rect.height > bottom);
    const delta = target
      ? direction === "up"
        ? target.y - bounds.y
        : target.y + target.height - bottom
      : step;
    viewport.scrollTo(offset + delta);
  });

  const reveal = useStableCallback((item: HTMLElement) => {
    const node = viewport.node;
    revealNativeListItem(
      viewport,
      item,
      () =>
        node === viewport.node &&
        store.state.open &&
        store.context.listRef.current[store.state.activeIndex ?? -1] === item,
    );
  });

  React.useLayoutEffect(() => {
    if (!enabled) return undefined;
    const viewport = { scrollBy, reveal };
    viewports.set(store, viewport);
    publish();
    return () => {
      if (viewports.get(store) === viewport) viewports.delete(store);
    };
  }, [enabled, publish, reveal, scrollBy, store]);

  React.useLayoutEffect(() => {
    if (!enabled || !open) return;
    publish();
    const item = store.context.listRef.current[activeIndex ?? -1];
    if (item) viewports.get(store)?.reveal(item);
  }, [activeIndex, enabled, open, publish, store]);

  return { ref, props: { ...props, scrollEnabled: enabled } };
}
`,
);
