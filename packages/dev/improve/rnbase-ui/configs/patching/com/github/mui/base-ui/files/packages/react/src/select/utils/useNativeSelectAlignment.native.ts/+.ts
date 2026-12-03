import { createModule } from "#patch";

export default createModule(
  "Measure the selected native item to align the popup with its trigger.",
  `import * as React from "react";
import { Dimensions, useWindowDimensions } from "react-native";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { measureNativeRect, type NativeRect } from "../../internals/useNativeAnchoredLayout.native";
import { useDirection } from "../../internals/direction-context/DirectionContext";
import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";
import { REASONS } from "../../internals/reasons";
import type { SelectStore } from "../store";

type GrowViewport = (requiredHeight: number, measuredHeight: number) => boolean;
const viewportGrowth = new WeakMap<SelectStore, GrowViewport>();

export function getNativeSelectViewportGrowth(store: SelectStore) {
  return viewportGrowth.get(store);
}

export function useNativeSelectAlignment(
  store: SelectStore,
  active: boolean,
  positioner: HTMLElement | null,
  trigger: HTMLElement | null,
  style: React.CSSProperties,
): React.CSSProperties | null {
  const { width, height } = useWindowDimensions();
  const rtl = useDirection() === "rtl";
  const open = store.useState("open");
  const keyboardOpen = store.useState("openMethod") === "keyboard";
  const selected = store.useState("selectedIndex");
  const [offset, setOffset] = React.useState<{ left: number; top: number; height?: number } | null>(null);
  const growth = React.useRef<{
    positioner: HTMLElement;
    selected: number;
    bottom: number;
    limit: number;
    height: number;
  } | null>(null);
  const positioned = offset !== null;
  const canGrow = offset?.height !== undefined;
  const placed = React.useRef(false);
  const { left, top, opacity } = style;

  const grow = useStableCallback((requiredHeight: number, measuredHeight: number) => {
    const bounds = growth.current;
    if (!bounds) return false;
    const nextHeight = Math.min(Math.max(requiredHeight, bounds.height), bounds.limit);
    if (nextHeight <= measuredHeight) return false;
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
  React.useLayoutEffect(() => {
    if (!active || !open || !canGrow) return undefined;
    viewportGrowth.set(store, grow);
    return () => { viewportGrowth.delete(store); };
  }, [active, canGrow, grow, open, store]);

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
    if (!open) placed.current = false;
    if (!active || !positioner || !trigger || opacity === 0) {
      growth.current = null;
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
    const pending = nodes.map(
      (node) => new Promise<NativeRect | null>((resolve) => measureNativeRect(node, resolve)),
    );
    void Promise.all(pending).then(([parent, popup, anchor, value, target]) => {
      if (!current) return;
      if (!parent || !popup || !anchor || popup.height > height || popup.width > width) {
        growth.current = null;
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
      const available = height - y;
      if (
        !growth.current && open && keyboardOpen && selected !== null && value && target &&
        !store.state.listElement && available >= anchor.height && available < popup.height
      ) {
        // Start at the selected item's aligned position. When this reaches the window edge, let
        // keyboard navigation expose more rows by growing upward before scrolling the list away.
        growth.current = { positioner, selected, bottom: height - parent.y, limit: popup.height, height: available };
      }
      const viewport = growth.current;
      if (viewport) viewport.bottom = height - parent.y;
      setOffset({
        left: Math.min(Math.max(x, 0), width - popup.width) - parent.x,
        top: viewport ? viewport.bottom - viewport.height : Math.min(Math.max(y, 0), height - popup.height) - parent.y,
        ...(viewport && { height: viewport.height }),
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
  }, [active, height, keyboardOpen, left, opacity, open, positioner, rtl, selected, store, top, trigger, width]);

  return active && offset ? { ...style, ...offset } : null;
}
`,
);
