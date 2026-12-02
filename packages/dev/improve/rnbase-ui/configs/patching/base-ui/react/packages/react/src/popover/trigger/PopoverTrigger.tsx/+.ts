import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createOverlaysEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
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
