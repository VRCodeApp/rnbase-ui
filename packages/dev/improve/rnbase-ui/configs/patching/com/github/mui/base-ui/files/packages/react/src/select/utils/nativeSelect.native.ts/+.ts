import { createModule } from "#patch";

export default createModule(
  "Connect native option registration, activation and input modality to Select.",
  `import * as React from "react";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import type { InteractionType } from "@base-ui/utils/useEnhancedClickHandler";
import type { CompositeMetadata } from "../../internals/composite/list/CompositeList";
import { nativeCompositeOrder } from "../../internals/composite/list/compareNativeOrder.native";
import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";
import { findItemIndex, findSelectionIndex } from "../../internals/itemEquality";
import { nativeKeyboardEvent } from "../../internals/nativeKeyboardEvent.native";
import { REASONS } from "../../internals/reasons";
import type { HTMLProps } from "../../internals/types";
import { nativePopupItemMetadata } from "../../utils/popups/interactions/nativePopupItemMetadata.native";
import { SelectItemIndicator } from "../item-indicator/SelectItemIndicator";
import { useSelectRootContext, useSelectSelectionContext } from "../root/SelectRootContext";
import type { SelectStore } from "../store";

const nativeSelectItems = new WeakMap<
  Element,
  {
    activate: (event: React.SyntheticEvent) => void;
  }
>();
export const nativeSelectInputMethod = new WeakMap<SelectStore, string>();
export const nativeSelectPointerIndex = new WeakMap<SelectStore, number>();
const filteredCollections = new WeakMap<SelectStore, { nextOrdinal: number }>();

export function useNativeSelectFilterItemOrder() {
  const store = useSelectRootContext();
  const order = React.useRef<{ collection: object; ordinal: number } | null>(null);
  return React.useCallback(
    (item: HTMLElement | null) => {
      if (!item) return;
      let collection = filteredCollections.get(store);
      if (!collection) {
        collection = { nextOrdinal: 0 };
        filteredCollections.set(store, collection);
      }
      if (order.current?.collection !== collection) {
        order.current = { collection, ordinal: collection.nextOrdinal++ };
      }
      nativeCompositeOrder.set(item, order.current);
    },
    [store],
  );
}

export function getNativeSelectItemText(children: React.ReactNode): string | undefined {
  const parts = React.Children.toArray(children).map((child) => {
    if (
      !React.isValidElement<
        React.AriaAttributes & {
          children?: React.ReactNode;
          accessibilityElementsHidden?: boolean;
        }
      >(child)
    ) {
      return typeof child === "string" || typeof child === "number" ? String(child) : undefined;
    }
    if (
      child.type === SelectItemIndicator ||
      child.props["aria-hidden"] ||
      child.props.accessibilityElementsHidden
    )
      return undefined;
    return getNativeSelectItemText(child.props.children);
  });
  return parts.filter(Boolean).join(" ") || undefined;
}

export function activateNativeSelectItem(item: HTMLElement, source: React.KeyboardEvent) {
  let prevented = false;
  const event = {
    ...source,
    type: "click",
    currentTarget: item,
    target: item,
    get defaultPrevented() {
      return prevented;
    },
    baseUIHandlerPrevented: false,
    preventDefault() {
      prevented = true;
    },
    isDefaultPrevented: () => prevented,
    stopPropagation: () => source.stopPropagation(),
    isPropagationStopped: () => source.isPropagationStopped?.(),
  };
  nativeSelectItems.get(item)?.activate(event);
}

export function useNativeSelectItemRef(
  id: string | undefined,
  disabled: boolean,
  onActivate: (event: React.SyntheticEvent) => void,
) {
  const activate = useStableCallback(onActivate);
  return React.useCallback(
    (node: HTMLElement | null) => {
      if (node) {
        nativeSelectItems.set(node, { activate });
        nativePopupItemMetadata.set(node, { id, disabled });
      }
    },
    [activate, disabled, id],
  );
}

export function selectItemDisabled(item: HTMLElement | null | undefined) {
  return !item || nativePopupItemMetadata.get(item)?.disabled === true;
}

export function selectContains(parent: HTMLElement | null, child: unknown) {
  return child != null && (parent === child || parent?.contains?.(child as Node) === true);
}

export function selectPopupContains(store: SelectStore, target: unknown) {
  const { positionerElement, popupElement, listElement } = store.state;
  return [positionerElement, popupElement, listElement].some((part) => selectContains(part, target)) ||
    store.context.listRef.current.some((item) => selectContains(item, target));
}

export function normalizeSelectKeyboardEvent<T extends Element>(event: React.KeyboardEvent<T>) {
  return nativeKeyboardEvent(event, event.key ?? event.nativeEvent?.key);
}

export function normalizeSelectKeyEvent(props: HTMLProps): HTMLProps {
  return {
    ...props,
    onKeyDown(event) {
      props.onKeyDown?.(normalizeSelectKeyboardEvent(event));
    },
  };
}

export function selectHighlightReason(event: Event | undefined) {
  if (!event) return REASONS.none;
  if (event.type?.startsWith("key") || "key" in event) return REASONS.keyboard;
  if (
    event.type?.startsWith("pointer") ||
    event.type?.startsWith("mouse") ||
    "pointerType" in event
  ) {
    return REASONS.pointer;
  }
  return REASONS.none;
}

export function useSettledNativeSelectHighlight(
  filterable: boolean,
  eventRef: React.RefObject<Event | undefined>,
  flush: () => void,
) {
  const sync = useStableCallback(flush);
  const pending = React.useRef<object | null>(null);
  React.useLayoutEffect(
    () => () => {
      pending.current = null;
    },
    [],
  );

  return useStableCallback(() => {
    if (!filterable || eventRef.current) {
      pending.current = null;
      sync();
      return;
    }
    if (pending.current) return;

    // The query can change the active index before the filtered refs commit.
    const update = {};
    pending.current = update;
    queueMicrotask(() => {
      if (pending.current !== update) return;
      pending.current = null;
      sync();
    });
  });
}

export function useNativeSelectOpenMethod(store: SelectStore, open: boolean) {
  const [openMethod, setOpenMethod] = React.useState<InteractionType | null>(null);
  const onClick = useStableCallback((event: React.MouseEvent) => {
    const recorded = nativeSelectInputMethod.get(store);
    nativeSelectInputMethod.delete(store);
    if (open) return;
    const native = event.nativeEvent as PointerEvent;
    const pointer = native.pointerType || recorded;
    const type = "key" in native ? "keyboard" : pointer;
    setOpenMethod(type === "mouse" || type === "pen" || type === "keyboard" ? type : "touch");
  });
  return React.useMemo(() => ({ openMethod, triggerProps: { onClick } }), [onClick, openMethod]);
}

interface ItemMetadata {
  value: unknown;
  disabled: boolean;
}

export function useNativeSelectCollection() {
  const store = useSelectRootContext();
  const { value, multiple } = useSelectSelectionContext();
  const lastReconciliation = React.useRef<{ value: unknown; values: unknown[] } | null>(null);

  return useStableCallback((map: Map<Element, CompositeMetadata<ItemMetadata>>) => {
    const hadItems = store.context.valuesRef.current.length > 0;
    const values: unknown[] = [];
    for (const { index, value: itemValue } of map.values()) {
      values[index] = itemValue;
    }
    store.context.valuesRef.current = values;

    const isEqual = store.context.isItemEqualToValue;
    const selectedIndex = findSelectionIndex(values, value, isEqual, multiple);
    store.set("selectedIndex", selectedIndex);
    store.context.syncHighlight();

    if (!hadItems || store.context.filterable || value == null) return;

    const previous = lastReconciliation.current;
    if (
      previous &&
      Object.is(previous.value, value) &&
      previous.values.length === values.length &&
      previous.values.every((item, index) => Object.is(item, values[index]))
    )
      return;
    lastReconciliation.current = { value, values };

    if (multiple && Array.isArray(value)) {
      const next = value.filter((item) => findItemIndex(values, item, isEqual) !== -1);
      if (next.length !== value.length) {
        store.context.setValue(next, createChangeEventDetails(REASONS.none));
      }
    } else if (!multiple && selectedIndex === null) {
      const initial = store.context.initialValueRef.current;
      const next =
        initial != null && findItemIndex(values, initial, isEqual) !== -1 ? initial : null;
      store.context.setValue(next, createChangeEventDetails(REASONS.none));
    }
  });
}
`,
);
