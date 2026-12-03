import { definePatch } from "#patch";

import { createOverlaysEdits } from "#overlays";
export default definePatch({
  native: (root, file) => {
    const { edits, one, replace, removeImport, addAfter, callOptions, importFrom } =
      createOverlaysEdits(root, file);
    addAfter(
      importFrom("../../internals/useRenderElement"),
      "\nimport { PATIENT_CLICK_THRESHOLD } from '../../internals/constants';",
    );
    addAfter(
      callOptions("hoverProps")
        .children()
        .find((node) => node.is("{"))!,
      `\n    closeOnHoverOnly: true,
    immediateHandoff: true,
    reopenWhileEnding: true,
    onHoverReenter() {
      store.context.stickIfOpen = true;
      store.context.stickIfOpenTimeout.start(PATIENT_CLICK_THRESHOLD, () => {
        store.context.stickIfOpen = false;
      });
    },`,
    );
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
