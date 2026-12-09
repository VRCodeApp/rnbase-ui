import { createModule } from "#patch";

export default createModule(
  "Measure the selected native item to align the popup with its trigger.",
  `import * as React from "react";
import { Dimensions, Platform, StatusBar, TurboModuleRegistry, useWindowDimensions } from "react-native";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { measureNativeRect, type NativeRect } from "../../internals/useNativeAnchoredLayout.native";
import { useDirection } from "../../internals/direction-context/DirectionContext";
import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";
import { REASONS } from "../../internals/reasons";
import { getMaxScrollOffset, SCROLL_EDGE_TOLERANCE_PX } from "../../utils/scrollEdges";
import type { SelectStore } from "../store";

type GrowViewport = (requiredHeight: number, measuredHeight: number) => boolean;
const viewportGrowth = new WeakMap<SelectStore, GrowViewport>();
interface ScrollGeometry {
  offset: number;
  height: number;
  content: number;
}
export interface NativeSelectScrollCorrection {
  height: number;
  offset: number | "end";
  isCurrent(): boolean;
}
type ResizeViewport = (metrics: ScrollGeometry) => NativeSelectScrollCorrection | undefined;
const viewportResize = new WeakMap<SelectStore, ResizeViewport>();
const popupHeightLimits = new WeakMap<SelectStore, number>();
const VIEWPORT_MARGIN = 10;
const HORIZONTAL_PADDING = 5;
const TRIGGER_COLLISION_THRESHOLD = 20;
const MIN_ALIGNED_HEIGHT = 100;

interface AlignedSpace {
  /** From the aligned popup's top to the bottom margin. */
  ideal: number;
  /** The window between the two margins, below the status bar. */
  viewport: number;
  popup: number;
  content: number;
  limit: number;
}

/** The height the web's aligned popup would get, from the same inputs as its layout pass. */
function getAlignedHeight({ ideal, viewport, popup, content, limit }: AlignedSpace) {
  const height = Math.min(viewport, ideal);
  const scrollTop = ideal - height;
  const maxScrollTop = Math.max(0, content - Math.min(height, limit));
  return scrollTop >= maxScrollTop - SCROLL_EDGE_TOLERANCE_PX
    ? Math.min(viewport, popup) - (scrollTop - maxScrollTop)
    : height;
}
interface StatusBarHeightModule {
  getHeight?(callback: (frame: { height: number }) => void): void;
}

/** The height the status bar covers at the top of the window. React Native reports no other inset. */
function useNativeTopInset(width: number, height: number) {
  const [inset, setInset] = React.useState(() =>
    Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) : 0);
  React.useEffect(() => {
    if (Platform.OS !== "ios") return;
    (TurboModuleRegistry.get("StatusBarManager") as StatusBarHeightModule | null)?.getHeight?.(
      (frame) => setInset(frame.height));
  }, [width, height]);
  return inset;
}

export function getNativeSelectViewportGrowth(store: SelectStore) {
  return viewportGrowth.get(store);
}

export function getNativeSelectViewportResize(store: SelectStore) {
  return viewportResize.get(store);
}

export function useNativeSelectPopupHeightLimit(store: SelectStore, maxHeight: unknown) {
  React.useLayoutEffect(() => {
    if (typeof maxHeight !== "number" || !Number.isFinite(maxHeight) || maxHeight <= 0) {
      return undefined;
    }
    popupHeightLimits.set(store, maxHeight);
    return () => { popupHeightLimits.delete(store); };
  }, [maxHeight, store]);
}

export const NativeSelectPopupOriginContext = React.createContext<string | undefined>(undefined);

export function useNativeSelectAlignment(
  store: SelectStore,
  active: boolean,
  positioner: HTMLElement | null,
  trigger: HTMLElement | null,
  style: React.CSSProperties,
  setControlledActive: (active: boolean) => void,
): { positionerStyles: React.CSSProperties; popupOrigin: string | undefined } | null {
  const { width, height } = useWindowDimensions();
  const topInset = useNativeTopInset(width, height);
  const rtl = useDirection() === "rtl";
  const open = store.useState("open");
  const keyboardOpen = store.useState("openMethod") === "keyboard";
  const selected = store.useState("selectedIndex");
  const [offset, setOffset] = React.useState<{ left: number; top: number; height?: number; popupOrigin?: string } | null>(null);
  const growth = React.useRef<{
    positioner: HTMLElement;
    selected: number;
    bottom: number;
    limit: number;
    height: number;
  } | null>(null);
  const scrollBounds = React.useRef<{
    positioner: HTMLElement;
    selected: number | null;
    edge: "top" | "bottom";
    inset: number;
    height: number;
    saturated: boolean;
    resized: boolean;
  } | null>(null);
  const positioned = offset !== null;
  const canGrow = growth.current !== null && offset?.height !== undefined;
  const placed = React.useRef(false);
  const { left, top, opacity } = style;

  const grow = useStableCallback((requiredHeight: number, measuredHeight: number) => {
    const bounds = growth.current;
    if (!bounds) return false;
    const nextHeight = Math.min(Math.max(requiredHeight, bounds.height), bounds.limit);
    // Two native measurements of one layout can differ by a fraction of a point.
    if (nextHeight - measuredHeight <= SCROLL_EDGE_TOLERANCE_PX) return false;
    if (nextHeight > bounds.height) {
      bounds.height = nextHeight;
      setOffset((previous) => previous && {
        ...previous,
        height: nextHeight,
        top: bounds.bottom - nextHeight,
      });
    }
    // The viewport reports the new layout before we decide whether it still needs to scroll.
    return true;
  });

  const resize = useStableCallback((metrics: ScrollGeometry): NativeSelectScrollCorrection | undefined => {
    const bounds = scrollBounds.current;
    if (!bounds || bounds.saturated || growth.current || !store.select("open")) {
      return undefined;
    }
    const { offset, height: viewportHeight, content } = metrics;
    const maxOffset = getMaxScrollOffset(content, viewportHeight);
    const limit = Math.min(
      Dimensions.get("window").height - VIEWPORT_MARGIN * 2 - topInset,
      popupHeightLimits.get(store) ?? Infinity,
    );
    if (Math.max(bounds.height, viewportHeight) >= limit - SCROLL_EDGE_TOLERANCE_PX) {
      return undefined;
    }
    const distance = bounds.edge === "top" ? maxOffset - offset : offset;
    if (distance <= 0) return undefined;
    const requestedHeight = bounds.height + distance;
    const nextHeight = Math.min(limit,
      distance <= SCROLL_EDGE_TOLERANCE_PX ? requestedHeight : Math.ceil(requestedHeight),
    );
    const viewportInset = Math.max(0, bounds.height - viewportHeight);
    const consumed = nextHeight - bounds.height;
    bounds.height = nextHeight;
    bounds.resized = true;
    bounds.saturated = nextHeight >= limit - SCROLL_EDGE_TOLERANCE_PX;
    const top = bounds.edge === "top" ? bounds.inset : bounds.inset - nextHeight;
    setOffset((previous) => previous && { ...previous, top, height: nextHeight });

    let target: NativeSelectScrollCorrection["offset"] | undefined;
    if (bounds.edge === "bottom" && (!bounds.saturated || offset < maxOffset ||
        distance <= SCROLL_EDGE_TOLERANCE_PX)) {
      target = Math.max(0, offset - consumed);
    } else if (bounds.edge === "top" && (!bounds.saturated ||
        distance <= SCROLL_EDGE_TOLERANCE_PX)) {
      target = "end";
    }
    if (target === undefined) return undefined;
    return {
      height: Math.max(viewportHeight, nextHeight - viewportInset),
      offset: target,
      isCurrent: () => scrollBounds.current === bounds && store.select("open"),
    };
  });
  React.useLayoutEffect(() => {
    if (!active || !open || !canGrow) return undefined;
    viewportGrowth.set(store, grow);
    return () => { viewportGrowth.delete(store); };
  }, [active, canGrow, grow, open, store]);

  React.useLayoutEffect(() => {
    if (!active || !open || !positioned) return undefined;
    viewportResize.set(store, resize);
    return () => { viewportResize.delete(store); };
  }, [active, open, positioned, resize, store]);

  React.useLayoutEffect(() => {
    if (!active || !open || !positioned) return undefined;
    const subscription = Dimensions.addEventListener("change", ({ window }) => {
      if (window.width !== width || window.height !== height) {
        store.setOpen(false, createChangeEventDetails(REASONS.windowResize));
      }
    });
    return () => subscription.remove();
  }, [active, height, open, positioned, store, width]);

  React.useLayoutEffect(() => {
    if (!open) {
      placed.current = false;
      scrollBounds.current = null;
    }
    if (!active || !positioner || !trigger || opacity === 0) {
      growth.current = null;
      scrollBounds.current = null;
      setOffset(null);
      return undefined;
    }

    let current = true;
    const itemText = store.context.selectedItemTextRef.current ?? store.context.firstItemTextRef.current;
    const nodes = [
      positioner.parentElement,
      positioner,
      trigger,
      store.context.valueRef.current,
      itemText,
    ];
    const measure = (node: unknown) =>
      new Promise<NativeRect | null>((resolve) => measureNativeRect(node as HTMLElement, resolve));
    const pending = nodes.map(measure);
    void Promise.all(pending).then(async ([parent, popup, anchor, value, target]) => {
      if (!current) return;
      if (!parent || !popup || !anchor || popup.height > height || popup.width > width) {
        growth.current = null;
        scrollBounds.current = null;
        setOffset(null);
        return;
      }
      const x = value && target
        ? popup.x + (rtl ? value.x + value.width - target.x - target.width : value.x - target.x)
        : anchor.x + (rtl ? anchor.width - popup.width : 0);
      const y = value && target
        ? popup.y + value.y + value.height / 2 - target.y - target.height / 2
        : anchor.y;
      if (growth.current?.positioner !== positioner || growth.current.selected !== selected) {
        growth.current = null;
      }
      // As on the web, the aligned popup keeps a margin from the edges of the usable window.
      const minTop = VIEWPORT_MARGIN + topInset;
      const maxBottom = height - VIEWPORT_MARGIN;
      const available = maxBottom - y;
      // A trigger near a window edge, or too little room, gives ordinary positioning, as on the web.
      if (open && !placed.current) {
        const tooSmall = (content: number) => Math.ceil(getAlignedHeight({
          ideal: available, viewport: maxBottom - minTop, popup: popup.height, content,
          limit: popupHeightLimits.get(store) ?? Infinity,
        })) + SCROLL_EDGE_TOLERANCE_PX < Math.min(content, MIN_ALIGNED_HEIGHT);
        // Upstream measures the bottom threshold from the window less both margins.
        let fallback = anchor.y < topInset + TRIGGER_COLLISION_THRESHOLD ||
          anchor.y + anchor.height > height - VIEWPORT_MARGIN * 2 - TRIGGER_COLLISION_THRESHOLD;
        if (!fallback && tooSmall(popup.height)) {
          // A scrolling popup holds more than its height. Every item is mounted, so the first and
          // last bound the content. More content can only make room for the aligned popup.
          const items = store.context.listRef.current;
          const [first, last] = await Promise.all([measure(items[0]), measure(items[items.length - 1])]);
          if (!current) return;
          const span = first && last ? last.y + last.height - first.y : 0;
          fallback = tooSmall(Math.max(popup.height, span));
        }
        if (fallback) {
          growth.current = null;
          scrollBounds.current = null;
          setOffset(null);
          setControlledActive(false);
          return;
        }
      }
      if (
        !growth.current && open && keyboardOpen && selected !== null && value && target &&
        !store.state.listElement && available >= anchor.height && available < popup.height
      ) {
        // Start at the selected item's aligned position. When this reaches the window edge, let
        // keyboard navigation expose more rows by growing upward before scrolling the list away.
        growth.current = { positioner, selected, bottom: maxBottom - parent.y, limit: popup.height, height: available };
      }
      const viewport = growth.current;
      if (viewport) viewport.bottom = maxBottom - parent.y;
      const top = Math.max(minTop, Math.min(y, maxBottom - popup.height));
      if (
        open && !viewport && popup.height > 0 &&
        (scrollBounds.current?.positioner !== positioner || scrollBounds.current.selected !== selected)
      ) {
        const edge = top <= minTop ? "top" :
          top + popup.height >= maxBottom - SCROLL_EDGE_TOLERANCE_PX ? "bottom" : null;
        scrollBounds.current = edge && {
          positioner, selected, edge, height: popup.height, saturated: false, resized: false,
          inset: (edge === "top" ? top : maxBottom) - parent.y,
        };
      }
      const resized = scrollBounds.current?.resized ? scrollBounds.current : null;
      // The selected text and popup are measured in the same window coordinates.
      const textCenter = target ? target.y + target.height / 2 - popup.y : null;
      const originY = textCenter === null ? undefined : popup.height > 0
        ? Math.max(0, Math.min(100, 100 * textCenter / popup.height))
        : 50;
      setOffset({
        ...(originY !== undefined && { popupOrigin: "50% " + originY + "%" }),
        left: Math.max(HORIZONTAL_PADDING, Math.min(x, width - HORIZONTAL_PADDING - popup.width)) - parent.x,
        top: viewport ? viewport.bottom - viewport.height : resized ?
          resized.inset - (resized.edge === "bottom" ? resized.height : 0) : top - parent.y,
        ...((viewport || resized) && { height: viewport?.height ?? resized?.height }),
      });
      if (!placed.current && store.select("open")) {
        placed.current = true;
        if (
          store.state.highlightItemOnHover &&
          store.state.selectedIndex === null &&
          store.state.activeIndex === null &&
          store.context.listRef.current[0]
        ) {
          store.set("activeIndex", 0);
        }
      }
    });
    return () => {
      current = false;
    };
  }, [active, height, keyboardOpen, left, opacity, open, positioner, rtl, selected, setControlledActive, store, top, topInset, trigger, width]);

  if (!active || !offset) return null;
  const { popupOrigin, ...placement } = offset;
  return { positionerStyles: { ...style, ...placement }, popupOrigin };
}
`,
);
