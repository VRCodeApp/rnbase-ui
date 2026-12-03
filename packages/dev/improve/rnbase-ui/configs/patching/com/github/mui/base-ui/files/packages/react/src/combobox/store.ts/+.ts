import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, after, property, pair } = createComboboxesEdits(root, file);
    after(
      property("popupElementId"),
      ";\n  listId: string | undefined;\n  activeItemId: string | undefined",
    );
    after(
      pair("popupElementId", "(state: State) => state.popupElementId"),
      ",\n  listId: (state: State) => state.listId,\n  activeItemId: (state: State) => state.activeItemId",
    );
    after(
      property("listProps"),
      ";\n  nativeLabel: string | undefined;\n  nativeInputForm?: import('../internals/form-context/NativeFormContext.native').NativeFormContext | undefined",
    );
    after(
      pair("listProps", "(state: State) => state.listProps"),
      ",\n  nativeLabel: (state: State) => state.nativeLabel,\n  nativeInputForm: (state: State) => state.nativeInputForm,\n  openChangeReason: (state: State) => state.openChangeReason",
    );
    replace(
      "state.inputInsidePopup ? state.triggerElement : state.inputElement",
      "state.inputInsidePopup ? state.triggerElement : (state.inputGroupElement ?? state.inputElement)",
    );
    edits.push(
      property("requestSubmit").field("type")!.replace(": (event: React.SyntheticEvent) => void"),
    );
    return root.commitEdits(edits);
  },
});
