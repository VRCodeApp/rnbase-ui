import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, after, from, method, property, pair } = createComboboxesEdits(
      root,
      file,
    );
    after(
      from("../internals/itemEquality"),
      `
import { isNativeKeyboardActivation } from '../internals/nativeKeyboardEvent.native';
import { REASONS } from '../internals/reasons';
import { nativePopupItemPressType } from '../utils/popups/interactions/nativePopupItemMetadata.native';`,
    );
    after(
      property("popupElementId"),
      ";\n  listId: string | undefined;\n  activeItemId: string | undefined;\n  activeItemLabel: string | undefined;\n  nativePopupFocusManaged?: boolean",
    );
    after(
      pair("popupElementId", "(state: State) => state.popupElementId"),
      ",\n  listId: (state: State) => state.listId,\n  activeItemId: (state: State) => state.activeItemId,\n  activeItemLabel: (state: State) => state.activeItemLabel,\n  nativePopupFocusManaged: (state: State) => state.nativePopupFocusManaged",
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
    after(
      property("requestSubmit"),
      `;
  handleNativeAutofill: (
    event: import('../internals/NativeTextInputAutofill.native').NativeTextInputAutofillEvent,
    isCurrentTarget: () => boolean,
  ) => void`,
    );
    after(
      method("isOpenChangeIgnored"),
      `

  protected prepareOpenChange(nextOpen: boolean, details: AriaCombobox.OpenChangeEventDetails) {
    const state = super.prepareOpenChange(nextOpen, details);
    const keyboardPress = details.reason === REASONS.triggerPress
      ? isNativeKeyboardActivation(details.event)
      : details.reason === REASONS.itemPress &&
        // ReactEditText submit has no key in its native payload. Item activation records its origin.
        (isNativeKeyboardActivation(details.event) || nativePopupItemPressType.get(details.event) === 'keyboard');
    return keyboardPress ? { ...state, instantType: 'click' as const } : state;
  }`,
    );
    return root.commitEdits(edits);
  },
});
