"use client";
import * as React from "react";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { FilterDropdownGroupContext } from "../../filter-dropdown/group/FilterDropdownGroupContext";
import {
  useFilterDropdownItemContext,
  useFilterDropdownRootContext,
  useFilterDropdownValueContext,
} from "../../filter-dropdown/root/FilterDropdownRootContext";
import { useCompositeListContext } from "../../internals/composite/list/CompositeListContext";
import { useLabelableContext } from "../../internals/labelable-provider/LabelableContext";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { resolvePopupLabel } from "../../internals/resolvePopupLabel";
import { useRenderedId } from "../../internals/resolveRenderedId";
import { useRenderElement } from "../../internals/useRenderElement";
import { resolveAriaLabelledBy } from "../../utils/resolveAriaLabelledBy";
import type { SelectListProps } from "../list/SelectList";
import { useSelectRootContext } from "../root/SelectRootContext";
import { normalizeSelectKeyboardEvent } from "../utils/nativeSelect.native";
import { useNativeSelectScroll } from "../utils/useNativeSelectScroll.native";
import { useSelectFilterKeyDown } from "./useSelectFilterKeyDown";

export const SelectFilterList = React.forwardRef(function SelectFilterList(
  componentProps: SelectListProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { render: _render, className: _className, style: _style, ...elementProps } = componentProps;
  const store = useSelectRootContext();
  const { labelId: fieldLabelId } = useLabelableContext();
  const { onItemsChange, focusOwnerRef, defaultListId, setRenderedListId } =
    useFilterDropdownRootContext();
  const { listRef } = useFilterDropdownItemContext();
  const { subscribeMapChange } = useCompositeListContext();
  const [id, registerIdRef] = useRenderedId(componentProps, defaultListId, setRenderedListId);
  const multiple = store.useState("multiple");
  const readOnly = store.useState("readOnly");
  const labelId = store.useState("labelId");
  const nativeLabel = store.useState("nativeLabel");
  const highlightedItemId = store.useState("highlightedItemId");
  const setListElement = store.useStateSetter("listElement");
  const setListId = store.useStateSetter("listId");
  const value = useFilterDropdownValueContext();
  const handleKeyDown = useSelectFilterKeyDown(value !== "");
  const [listFocused, setListFocused] = React.useState(false);
  const scroll = useNativeSelectScroll(store, true);
  const previous = React.useRef<readonly (HTMLElement | null)[] | null>(null);

  const handleItemMapChange = useStableCallback(() => {
    const items = [...listRef.current];
    if (
      previous.current?.length === items.length &&
      items.every((item, index) => item === previous.current?.[index])
    )
      return;
    if (previous.current) onItemsChange(previous.current);
    previous.current = items;
  });
  React.useLayoutEffect(
    () => subscribeMapChange(handleItemMapChange),
    [handleItemMapChange, subscribeMapChange],
  );

  const ref = React.useCallback(
    (node: HTMLDivElement | null) => {
      scroll.ref(node);
      registerIdRef(node);
      setListElement(node);
      setListId(node ? id : undefined);
    },
    [id, registerIdRef, scroll.ref, setListElement, setListId],
  );

  return useRenderElement("rn-scroll-view" as "div", componentProps, {
    ref: [forwardedRef, ref],
    props: [
      scroll.props,
      {
        id,
        role: "listbox",
        "aria-multiselectable": multiple || undefined,
        "aria-readonly": readOnly || undefined,
        "aria-label": nativeLabel,
        "aria-labelledby": resolvePopupLabel(
          componentProps,
          null,
          resolveAriaLabelledBy(fieldLabelId, labelId) ?? null,
        ),
        "aria-activedescendant": listFocused ? highlightedItemId : undefined,
        onFocus(event: React.FocusEvent) {
          if (event.target == null || event.target === event.currentTarget) setListFocused(true);
        },
        onBlur() {
          setListFocused(false);
        },
        onKeyDown(event: React.KeyboardEvent<HTMLElement>) {
          const keyEvent = normalizeSelectKeyboardEvent(event);
          if (isNativeEventPrevented(keyEvent)) return;
          const { key } = keyEvent;
          if (listFocused && (key.startsWith("Arrow") || key === "Home" || key === "End")) {
            keyEvent.stopPropagation();
            store.state.inputProps.onKeyDown?.(keyEvent);
            if (store.state.activeIndex === null) focusOwnerRef.current?.focus?.();
            return;
          }
          handleKeyDown(keyEvent);
        },
      },
      elementProps,
      {
        children: (
          <FilterDropdownGroupContext.Provider value={null}>
            {elementProps.children}
          </FilterDropdownGroupContext.Provider>
        ),
      },
    ],
  });
});
