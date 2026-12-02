import { definePatch } from "#patch";

import { createOverlaysEdits } from "#overlays";
export default definePatch({
  native: (root, file) => {
    const { edits, one, replace, removeImport, addAfter } = createOverlaysEdits(root, file);
    replace(
      "useClick(store, { stickIfOpen: getStickIfOpen })",
      "useClick(store, { stickIfOpen: getStickIfOpen, triggerElementRef })",
    );
    const openMethod = one("useOpenMethodTriggerProps(() => store.select('open'), $SET_METHOD)");
    addAfter(openMethod.getMatch("SET_METHOD")!, ", true");
    removeImport("../../utils/popups/useTriggerFocusGuards");
    removeImport("../../utils/popups/focus/FocusGuard");
    replace("const hasFocusGuards = store.useState('hasTriggerFocusGuards', thisTriggerId);", "");
    replace(
      "const { handlePreFocusGuardFocus, handleFocusTargetFocus } = useTriggerFocusGuards($$$ARGS);",
      "",
    );
    replace("if (hasFocusGuards) { $$$BODY }", "");
    return root.commitEdits(edits);
  },
});
