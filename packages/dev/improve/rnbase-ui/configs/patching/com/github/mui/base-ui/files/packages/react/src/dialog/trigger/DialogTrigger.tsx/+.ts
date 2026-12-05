import { definePatch } from "#patch";

import { createOverlaysEdits } from "#overlays";
export default definePatch({
  native: (root, file) => {
    const { edits, one, replace, addAfter, importFrom } = createOverlaysEdits(root, file);
    addAfter(
      importFrom("../../internals/useRenderElement"),
      "\nimport { NativeHardwarePopupTrigger } from '../../internals/NativeHardwareKeyScope.native';",
    );
    replace(
      "useClick(store)",
      "useClick(store, { triggerElementRef, focusTriggerOnMouseDown: true })",
    );
    // Stock Android can deliver a primary mouse press through the touch responder.
    replace(
      "useOpenMethodTriggerProps(() => store.select('open'), ($METHOD) => { $$$BODY })",
      `useOpenMethodTriggerProps(() => store.select('open'), (interactionType) => {
        store.set('openMethod', interactionType);
      }, true, true, true)`,
    );
    const render = one("return $RENDER;");
    edits.push(
      render.replace(`const element = ${render.getMatch("RENDER")!.text()};
  return <NativeHardwarePopupTrigger active={isOpenedByThisTrigger && !disabled} targetRef={triggerElementRef}>
    {element}
  </NativeHardwarePopupTrigger>;`),
    );
    return root.commitEdits(edits);
  },
});
