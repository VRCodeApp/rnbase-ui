import { createModule } from "#patch";

export default createModule(
  "Measure the selected native item to align the popup with its trigger.",
  `import * as React from "react";
import { Dimensions, useWindowDimensions } from "react-native";
import { measureNativeRect, type NativeRect } from "../../internals/useNativeAnchoredLayout.native";
import { useDirection } from "../../internals/direction-context/DirectionContext";
import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";
import { REASONS } from "../../internals/reasons";
import type { SelectStore } from "../store";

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
  const selected = store.useState("selectedIndex");
  const [offset, setOffset] = React.useState<{ left: number; top: number } | null>(null);
  const positioned = offset !== null;
  const placed = React.useRef(false);
  const { left, top, opacity } = style;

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
        setOffset(null);
        return;
      }
      const x = value && target
        ? popup.x + (rtl ? value.x + value.width - target.x - target.width : value.x - target.x)
        : anchor.x + (rtl ? anchor.width - popup.width : 0);
      const y = value && target
        ? popup.y + value.y + value.height / 2 - target.y - target.height / 2
        : anchor.y;
      setOffset({
        left: Math.min(Math.max(x, 0), width - popup.width) - parent.x,
        top: Math.min(Math.max(y, 0), height - popup.height) - parent.y,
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
  }, [active, height, left, opacity, open, positioner, rtl, selected, store, top, trigger, width]);

  return active && offset ? { ...style, ...offset } : null;
}
`,
);
