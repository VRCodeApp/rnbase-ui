import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createComboboxesEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, find, replace, after, removeProperty, from, removeImports, method, pair } =
      createComboboxesEdits(root, file);
    removeImports(
      "@base-ui/utils/owner",
      "@base-ui/utils/shadowDom",
      "../../utils/getPseudoElementBounds",
    );
    after(
      from("react"),
      `
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useNativeLabelAction } from '../../internals/labelable-provider/NativeLabelContext.native';
import { focusNativeOverlayTarget } from '../../utils/popups/focus/FloatingFocusManager.native';
import { nativeComboboxBoundaryProps, nativeComboboxContains, nativeComboboxKeyEvent } from '../utils/nativeCombobox.native';`,
    );
    replace(
      "const listElement = store.useState('listElement');",
      "const listId = store.useState('listId');",
    );
    replace("ariaControls = listElement?.id;", "ariaControls = listId;");
    after(
      find("const id = inputInsidePopup ? (idProp ?? rootId) : idProp;"),
      `
  const triggerLabel = store.useState('nativeLabel');
  const focusTrigger = useStableCallback(() => focusNativeOverlayTarget(triggerRef.current));
  const fieldLabel = useNativeLabelAction(id, inputInsidePopup && !disabled, focusTrigger);`,
    );
    after(
      pair("aria-labelledby", "ariaLabelledBy"),
      ",\n        ...nativeComboboxBoundaryProps(store),\n        'aria-label': inputInsidePopup ? fieldLabel ?? triggerLabel : undefined",
    );
    replace("const currentPointerTypeRef = React.useRef<PointerEvent['pointerType']>('');");
    replace("function trackPointerType(event: React.PointerEvent) { $$$BODY }");
    for (const key of ["onPointerDown", "onPointerEnter"]) {
      removeProperty(pair(key, "trackPointerType"));
    }
    replace(
      "contains(positionerElement, event.relatedTarget)",
      "nativeComboboxContains(positionerElement, event.relatedTarget)",
    );
    edits.push(
      method("onMouseDown").replace(`onClick() {
          if (!disabled) {
            store.context.forceMount();
            if (!inputInsidePopup) {
              store.context.inputRef.current?.focus();
            }
          }
        }`),
    );
    edits.push(pair("enabled", "!comboboxDisabled").field("value").replace("!disabled"));
    after(
      pair("stickIfOpen", "false"),
      ",\n    singleAnchor: true,\n    triggerElementRef: triggerRef",
    );
    after(
      method("onKeyDown").field("body").children()[0],
      "\n          event = nativeComboboxKeyEvent(event, event.key ?? event.nativeEvent.key);",
    );
    return root.commitEdits(edits);
  },
});
