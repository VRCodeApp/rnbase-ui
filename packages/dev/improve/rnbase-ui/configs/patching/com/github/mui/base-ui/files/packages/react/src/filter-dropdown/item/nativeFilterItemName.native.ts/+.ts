import { createModule } from "#patch";

export default createModule(
  "Expose the highlighted filter option's name on its Android editor.",
  `import * as React from "react";
import { Store } from "@base-ui/utils/store";
import { useIsoLayoutEffect } from "@base-ui/utils/useIsoLayoutEffect";
import { getNativeLabelText } from "../../internals/labelable-provider/NativeLabelContext.native";
import { nativeHardwareScopeProps } from "../../rn-host";

type ItemNameProps = {
  "aria-label"?: string | undefined;
  accessibilityLabel?: string | undefined;
  children?: React.ReactNode;
};
const supported = nativeHardwareScopeProps?.comboboxActiveOption != null;
const unnamed = new Store<string | undefined>(undefined);
const names = new WeakMap<Element, Store<string | undefined>>();

function itemName(item: Element) {
  let name = names.get(item);
  if (!name) {
    name = new Store<string | undefined>(undefined);
    names.set(item, name);
  }
  return name;
}

export function useNativeFilterItemNameRef(props: ItemNameProps & { render?: unknown }, enabled = true) {
  const mounted = React.useRef<HTMLElement | null>(null);
  const ref = React.useCallback((item: HTMLElement | null) => {
    mounted.current = item;
    if (!item) return undefined;
    return () => {
      mounted.current = null;
      itemName(item).setState(undefined);
    };
  }, []);
  useIsoLayoutEffect(() => {
    const item = mounted.current;
    if (!item) return;
    const renderProps = React.isValidElement<ItemNameProps>(props.render) ? props.render.props : undefined;
    const label = renderProps?.["aria-label"] ?? props["aria-label"] ??
      renderProps?.accessibilityLabel ?? props.accessibilityLabel;
    itemName(item).setState(label ?? (item.textContent || getNativeLabelText(renderProps?.children ?? props.children)));
  });
  return supported && enabled ? ref : null;
}

export function useNativeFilterItemName(item: Element | undefined) {
  const value = supported && item ? itemName(item) : unnamed;
  return React.useSyncExternalStore(value.subscribe, value.getSnapshot, value.getSnapshot);
}
`,
);
