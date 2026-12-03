import { definePatch } from "#patch";

import { createMenusEdits } from "#menus";
export default definePatch({
  native: (root, file) => {
    const { edits, kind, find, replace, importFrom, removeImports, after, prop } = createMenusEdits(
      root,
      file,
    );
    removeImports(
      "@base-ui/utils/owner",
      "@floating-ui/utils/dom",
      "../../utils/dispatchClickWithModifiers",
    );
    after(
      importFrom("../../filter-dropdown/utils/getFilterKeyAction"),
      "\nimport { nativeMenuItems, normalizeMenuKeyEvent } from '../item/useNativeMenuItemProps.native';\nimport { nativeMenuInputSelections } from '../input/nativeMenuInput.native';\nimport { isDisabledNativeMenuItem } from '../utils/nativeMenuHardware.native';\nimport { isNativeEventPrevented } from '../../internals/nativeEventPrevented.native';",
    );
    after(
      find("const activeItem = store.state.highlightedItem;"),
      "\n    event = normalizeMenuKeyEvent(event);\n    if (isNativeEventPrevented(event) || event.nativeEvent.isComposing) { return; }\n    const item = activeItem && nativeMenuItems.get(activeItem);",
    );
    replace("activeItem?.hasAttribute('aria-haspopup') ?? false", "item?.opensSubmenu ?? false");
    for (const helper of ["getMinListIndex", "getMaxListIndex"]) {
      replace(
        `${helper}(listRef, EMPTY_ARRAY)`,
        `${helper}(listRef, (index) => isDisabledNativeMenuItem(listRef.current[index]))`,
      );
    }
    removeImports("@base-ui/utils/empty");
    const handler = kind(
      "function_declaration",
      (node) => node.field("name").text() === "useMenuFilterKeyDown",
      "filter key hook",
    );
    edits.push(handler.field("parameters").replace("(value: string)"));
    replace(
      "const caretCollapsed = input != null && input.selectionStart === input.selectionEnd;",
      "const selection = input && nativeMenuInputSelections.get(input);\n    const caret = selection?.start === selection?.end ? selection?.start ?? value.length : null;",
    );
    edits.push(
      prop("caretAtStart", "caretCollapsed && $CHECK").replace("caretAtStart: caret === 0"),
    );
    edits.push(
      prop("caretAtEnd", "caretCollapsed && $CHECK").replace("caretAtEnd: caret === value.length"),
    );
    const hasValue = kind(
      "shorthand_property_identifier",
      (node) => node.text() === "hasValue",
      "filter query flag",
    );
    edits.push(hasValue.replace("hasValue: value !== ''"));
    replace("const KeyboardEventConstructor = ownerWindow(activeItem).KeyboardEvent;");
    replace(
      "activeItem!.dispatchEvent(new KeyboardEventConstructor(event.type, event.nativeEvent));",
      `if (!item?.keyDown(event)) {
          submenuContext?.onPopupKeyDown?.(event);
        }`,
    );
    replace("dispatchClickWithModifiers(activeItem!, event);", "item?.activate(event);");
    replace(
      "!details.isCanceled && isHTMLElement(returnElement)",
      "!details.isCanceled && returnElement",
    );
    replace("returnElement.focus();", "(returnElement as HTMLElement).focus?.();");
    return root.commitEdits(edits);
  },
});
