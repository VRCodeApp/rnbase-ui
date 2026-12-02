import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createSelectsEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, from, after, property, pair } = createSelectsEdits(root, file);
    after(
      from("../internals/itemEquality"),
      "\nimport { nativePopupItemMetadata } from '../utils/popups/interactions/nativePopupItemMetadata.native';",
    );
    after(
      property("highlightedItem"),
      `;
  listId: string | undefined;
  popupNativeId: string | undefined;
  triggerId: string | undefined;
  nativeLabel: string | undefined`,
    );
    edits.push(
      pair("highlightedItemId", "(state: State) => state.highlightedItem?.id || undefined").replace(
        "highlightedItemId: (state: State) => state.highlightedItem ? nativePopupItemMetadata.get(state.highlightedItem)?.id : undefined",
      ),
    );
    for (const name of ["listId", "popupNativeId", "triggerId", "nativeLabel"]) {
      after(
        pair("inputProps", "(state: State) => state.inputProps"),
        `,\n  ${name}: (state: State) => state.${name}`,
      );
    }
    after(
      from("../utils/isKeyboardOpen"),
      "\nimport { isNativeKeyboardActivation } from '../internals/nativeKeyboardEvent.native';",
    );
    replace(
      "isKeyboardOpen(eventDetails.reason, eventDetails.event)",
      "(isKeyboardOpen(eventDetails.reason, eventDetails.event) || isNativeKeyboardActivation(eventDetails.event))",
    );
    return root.commitEdits(edits);
  },
});
