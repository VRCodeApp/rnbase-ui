import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Measure the selected native item to align the popup with its trigger.",
  `import * as React from "react";
import { useWindowDimensions } from "react-native";
import { measureNativeRect, type NativeRect } from "../../internals/useNativeAnchoredLayout.native";
import type { SelectStore } from "../store";

export function useNativeSelectAlignment(
  store: SelectStore,
  active: boolean,
  positioner: HTMLElement | null,
  trigger: HTMLElement | null,
  style: React.CSSProperties,
): React.CSSProperties | null {
  const { width, height } = useWindowDimensions();
  const selected = store.useState("selectedIndex");
  const [offset, setOffset] = React.useState<{ left: number; top: number } | null>(null);
  const { left, top, opacity } = style;

  React.useLayoutEffect(() => {
    if (!active || !positioner || !trigger || opacity === 0) {
      setOffset(null);
      return undefined;
    }

    let current = true;
    const item =
      store.context.selectedItemTextRef.current ??
      store.context.listRef.current[selected ?? 0] ??
      store.context.firstItemTextRef.current;
    const nodes = [
      positioner.parentElement,
      positioner,
      store.context.valueRef.current ?? trigger,
      item,
    ];
    const pending = nodes.map(
      (node) => new Promise<NativeRect | null>((resolve) => measureNativeRect(node, resolve)),
    );
    void Promise.all(pending).then(([parent, popup, value, target]) => {
      if (!current) return;
      if (!parent || !popup || !value || !target || popup.height > height || popup.width > width) {
        setOffset(null);
        return;
      }
      const x = value.x - (target.x - popup.x);
      const y = value.y + value.height / 2 - (target.y - popup.y + target.height / 2);
      setOffset({
        left: Math.min(Math.max(x, 0), width - popup.width) - parent.x,
        top: Math.min(Math.max(y, 0), height - popup.height) - parent.y,
      });
    });
    return () => {
      current = false;
    };
  }, [active, height, left, opacity, positioner, selected, store, top, trigger, width]);

  return active && offset ? { ...style, ...offset } : null;
}
`,
);
