import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove(
        "import from @base-ui/utils/owner",
        "import from @base-ui/utils/shadowDom",
        "import from @base-ui/utils/useMergedRefs",
      );
      module.replace(
        "import from @base-ui/utils/useIsoLayoutEffect",
        'import { FilterDropdownGroupContext } from "../../filter-dropdown/group/FilterDropdownGroupContext";',
      );
      module.remove("import from ../../filter-dropdown/list/FilterDropdownList");
      module.remove("import from ../../filter-dropdown/utils/refocusOwner");
      module.before(
        "import from ../../utils/resolveAriaLabelledBy",
        `import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";

import { resolvePopupLabel } from "../../internals/resolvePopupLabel";

import { useRenderedId } from "../../internals/resolveRenderedId";

import { useRenderElement } from "../../internals/useRenderElement";`,
      );
      module.before(
        "import from ../../filter-dropdown/root/FilterDropdownRootContext",
        'import { useNativeFilterListFocus } from "../../filter-dropdown/list/useNativeFilterListFocus.native";',
      );
      module.replace(
        "import from ../../internals/resolvePopupLabel",
        'import type { SelectListProps } from "../list/SelectList";',
      );
      module.remove(
        "import from ../../utils/styles",
        "import from ../../utils/dispatchClickWithModifiers",
        "import from ../../internals/types",
      );
      module.replace(
        "import from ../list/SelectList",
        `import { normalizeSelectKeyboardEvent } from "../utils/nativeSelect.native";

import { useNativeSelectScroll } from "../utils/useNativeSelectScroll.native";
import { isTypingKey } from "../../filter-dropdown/utils/isTypingKey";
import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";
import { REASONS } from "../../internals/reasons";`,
      );
      {
        const body = module.body("export const SelectFilterList");
        body.before(
          "const store",
          "const { render: _render, className: _className, style: _style, ...elementProps } = componentProps;",
        );
        body.replace(
          "const { onItemsChange",
          `const { onItemsChange, focusOwnerRef, defaultListId, setRenderedListId, onValueChange, setKeyboardModality } =
    useFilterDropdownRootContext();`,
        );
        body.replace(
          "const id",
          "const [id, registerIdRef] = useRenderedId(componentProps, defaultListId, setRenderedListId);",
        );
        body.remove("const labelId");
        body.replace(
          "const hasScrollArrows",
          `const labelId = store.useState("labelId");

const nativeLabel = store.useState("nativeLabel");

const highlightedItemId = store.useState("highlightedItemId");`,
        );
        body.remove("const openMethod");
        body.replace(
          "const highlightedItemId",
          `const setListId = store.useStateSetter("listId");

const value = useFilterDropdownValueContext();

const handleKeyDown = useSelectFilterKeyDown(value !== "");`,
        );
        body.replace(
          "const value",
          `const scroll = useNativeSelectScroll(store, "list", true);
const focusProps = useNativeFilterListFocus({ focusOwnerRef, setKeyboardModality });

const previous = React.useRef<readonly (HTMLElement | null)[] | null>(null);`,
        );
        body.remove("const handleInputKeyDown", "const handleKeyDown", "const previousItemsRef");
        body.replace(
          "const handleItemMapChange",
          `const handleItemMapChange = useStableCallback(() => {
    const items = [...listRef.current];
    if (
      previous.current?.length === items.length &&
      items.every((item, index) => item === previous.current?.[index])
    )
      return;
    if (previous.current) onItemsChange(previous.current);
    previous.current = items;
  });`,
        );
        body.replace(
          "useIsoLayoutEffect ( ( )",
          `React.useLayoutEffect(
    () => subscribeMapChange(handleItemMapChange),
    [handleItemMapChange, subscribeMapChange],
  );`,
        );
        body.remove("const ariaLabelledBy", "const internalProps");
        body.replace(
          "const ref",
          `const ref = React.useCallback(
    (node: HTMLDivElement | null) => {
      scroll.ref(node);
      registerIdRef(node);
      setListElement(node);
      setListId(node ? id : undefined);
    },
    [id, registerIdRef, scroll.ref, setListElement, setListId],
  );`,
        );
        body.replace(
          "return",
          `return useRenderElement("rn-scroll-view" as "div", componentProps, {
    ref: [forwardedRef, ref],
    props: [
      scroll.props,
      focusProps,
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
          if (isNativeEventPrevented(keyEvent) || keyEvent.nativeEvent?.isComposing) return;
          const { key } = keyEvent;
          if (listFocused && (key.startsWith("Arrow") || key === "Home" || key === "End")) {
            keyEvent.stopPropagation();
            store.state.inputProps.onKeyDown?.(keyEvent);
            if (store.state.activeIndex === null) focusOwnerRef.current?.focus?.();
            return;
          }
          const input = focusOwnerRef.current;
          if (store.select("open") && input && keyEvent.target !== input && isTypingKey(keyEvent)) {
            keyEvent.preventDefault();
            keyEvent.stopPropagation();
            input.focus();
            setKeyboardModality(true);
            onValueChange(value + key, createChangeEventDetails(REASONS.inputChange, keyEvent.nativeEvent));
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
  });`,
        );
      }
    });
  },
});
