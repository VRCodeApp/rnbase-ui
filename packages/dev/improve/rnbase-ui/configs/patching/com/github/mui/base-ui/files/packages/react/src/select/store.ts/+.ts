import { definePatch } from "#patch";

import { createSelectsEdits } from "#selects";
export default definePatch({
  native: (root, file) => {
    const { edits, from, after, property, pair, method } = createSelectsEdits(root, file);
    after(
      from("../internals/itemEquality"),
      "\nimport { nativePopupClosePressType, nativePopupItemMetadata } from '../utils/popups/interactions/nativePopupItemMetadata.native';",
    );
    after(
      property("highlightedItem"),
      `;
  listId: string | undefined;
  popupNativeId: string | undefined;
  triggerId: string | undefined;
  nativeLabel: string | undefined;
  popupScrollOffset: number;
  popupScrollRemaining: number;
  typing: boolean;
  autoComplete: string | undefined`,
    );
    edits.push(
      pair("highlightedItemId", "(state: State) => state.highlightedItem?.id || undefined").replace(
        "highlightedItemId: (state: State) => state.highlightedItem ? nativePopupItemMetadata.get(state.highlightedItem)?.id : undefined",
      ),
    );
    for (const name of [
      "listId",
      "popupNativeId",
      "triggerId",
      "nativeLabel",
      "popupScrollOffset",
      "popupScrollRemaining",
      "typing",
      "autoComplete",
      "itemToStringValue",
      "highlightedItem",
    ]) {
      after(
        pair("inputProps", "(state: State) => state.inputProps"),
        `,\n  ${name}: (state: State) => state.${name}`,
      );
    }
    after(
      from("../utils/isKeyboardOpen"),
      "\nimport { nativePopupTriggerPressType } from '../utils/popups/interactions/useClick.native';\nimport { isNativeKeyboardActivation } from '../internals/nativeKeyboardEvent.native';\nimport { REASONS } from '../internals/reasons';",
    );
    edits.push(
      method("prepareOpenChange").field("body").replace(`{
    const keyboardActivation = isNativeKeyboardActivation(eventDetails.event) ||
      (eventDetails.reason === REASONS.triggerPress &&
        nativePopupTriggerPressType.get(eventDetails.event) === 'keyboard') ||
      (eventDetails.reason === REASONS.itemPress &&
        nativePopupClosePressType.get(eventDetails.event) === 'keyboard');
    const accessibilityActivation = eventDetails.reason === REASONS.triggerPress &&
      (eventDetails.event as (Event & { actionName?: string }) | undefined)?.actionName === 'activate';
    const keyboardPress = keyboardActivation &&
      (eventDetails.reason === REASONS.triggerPress || eventDetails.reason === REASONS.itemPress);
    return {
      ...super.prepareOpenChange(nextOpen, eventDetails),
      ...(keyboardPress && { instantType: 'click' as const }),
      keyboardOpen: nextOpen && (isKeyboardOpen(eventDetails.reason, eventDetails.event) || keyboardActivation || accessibilityActivation),
    };
  }`),
    );
    return root.commitEdits(edits);
  },
});
