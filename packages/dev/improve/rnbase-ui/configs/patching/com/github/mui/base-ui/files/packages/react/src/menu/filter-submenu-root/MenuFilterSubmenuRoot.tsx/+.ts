import { definePatch } from "#patch";

import { createMenusEdits } from "#menus";
export default definePatch({
  native: (root, file) => {
    const { edits, find, replace, importFrom, removeImports, after } = createMenusEdits(root, file);
    removeImports("@base-ui/utils/owner", "@base-ui/utils/shadowDom", "@floating-ui/utils/dom");
    edits.push(
      importFrom("../../utils/isKeyboardOpen").replace(
        "import { isNativeMenuKeyboardClick } from '../utils/useNativeMenuOpenMethod.native';",
      ),
    );
    replace(
      "isKeyboardOpen(details.reason, details.event)",
      "(details.reason === REASONS.listNavigation || isNativeMenuKeyboardClick(details.reason, details.event))",
    );
    after(
      importFrom("react"),
      "\nimport { TextInput } from 'react-native';\nimport { getNativeFocusTarget, NativeOverlayFocusContext } from '../../utils/popups/focus/NativeOverlayFocusContext.native';\nimport { normalizeMenuKeyEvent } from '../item/useNativeMenuItemProps.native';",
    );
    after(
      find("const { store, orientation } = useMenuRootContext();"),
      "\n  const focusScope = React.useContext(NativeOverlayFocusContext);",
    );
    after(
      find("const mounted = store.useState('mounted');"),
      `
  const open = store.useState('open');
  const closingParentItem = React.useRef<HTMLElement | null>(null);
  useIsoLayoutEffect(() => {
    if (open) {
      closingParentItem.current = null;
    }
  }, [open]);`,
    );
    replace(
      "return getReturnElement() ?? (isHTMLElement(ownTrigger) ? ownTrigger : null);",
      "return closingParentItem.current ?? getReturnElement() ?? (isMenuFocusTarget(ownTrigger) ? ownTrigger : null);",
    );
    after(
      find("if (!parentVirtualFocus) { item?.focus({ preventScroll: true }); }"),
      "\n    return item;",
    );
    replace(
      "moveInParent(trigger, event);",
      `const item = moveInParent(trigger, event);
      if (!parentVirtualFocus) {
        closingParentItem.current = item ?? null;
      }`,
    );
    replace("activeElement(ownerDocument(trigger))", "trigger");
    replace("const doc = ownerDocument(returnElement);");
    replace(
      "const activeEl = activeElement(doc);",
      `const activeEl = (getNativeFocusTarget(focusScope?.current.focused) ??
      TextInput.State.currentlyFocusedInput()) as unknown as HTMLElement | null;`,
    );
    replace(
      "activeEl === doc.body || contains(store.select('popupElement'), activeEl)",
      "activeEl == null || store.select('popupElement')?.contains?.(activeEl)",
    );
    replace(
      "activeElement(ownerDocument(returnElement)) !== returnElement",
      "TextInput.State.currentlyFocusedInput() as unknown !== returnElement",
    );
    for (const node of root.findAll({ rule: { pattern: "isHTMLElement($VALUE)" } })) {
      if (node.text() === "isHTMLElement(ownTrigger)") {
        continue;
      }
      edits.push(node.replace(`isMenuFocusTarget(${node.getMatch("VALUE")?.text()})`));
    }
    const trigger = find(
      "const handleTriggerKeyDown = useStableCallback($CALLBACK);",
    ).getMatch<"arrow_function">("CALLBACK")!;
    const popup = find(
      "const handlePopupKeyDown = useStableCallback($CALLBACK);",
    ).getMatch<"arrow_function">("CALLBACK")!;
    for (const handler of [trigger, popup]) {
      after(
        handler
          .field("body")
          .children()
          .find((node) => node.is("{"))!,
        "\n    event = normalizeMenuKeyEvent(event);",
      );
    }
    after(
      importFrom("../submenu-root/MenuSubmenuRootContext"),
      "\n\nfunction isMenuFocusTarget(element: Element | null | undefined): element is HTMLElement {\n  return typeof (element as HTMLElement | null | undefined)?.focus === 'function';\n}",
    );
    return root.commitEdits(edits);
  },
});
