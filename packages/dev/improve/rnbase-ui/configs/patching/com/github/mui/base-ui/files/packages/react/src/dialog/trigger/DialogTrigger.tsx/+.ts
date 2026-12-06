import { definePatch } from "#patch";

import { createOverlaysEdits } from "#overlays";
export default definePatch({
  native: (root, file) => {
    const { edits, one, replace, addAfter, importFrom } = createOverlaysEdits(root, file);
    addAfter(
      importFrom("../../internals/useRenderElement"),
      `
import { NativeHardwarePopupTrigger } from '../../internals/NativeHardwareKeyScope.native';
import { NativeOverlayContext } from '../../utils/popups/portal/NativeOverlayLayer.native';`,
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
  return <DialogTriggerScope store={store} disabled={disabled} targetRef={triggerElementRef}>
    {element}
  </DialogTriggerScope>;`),
    );
    // Keep the open subscription out of the caller's trigger render function.
    addAfter(
      one("export interface DialogTrigger { $$$BODY }"),
      `
function DialogTriggerScope({ store, disabled, children, targetRef }: {
  store: { useState(key: 'open'): boolean };
  disabled: boolean;
} & Pick<React.ComponentProps<typeof NativeHardwarePopupTrigger>, 'children' | 'targetRef'>) {
  const active = store.useState('open') && !disabled;
  const parent = React.useContext(NativeOverlayContext).store;
  return <NativeHardwarePopupTrigger active={active} dialogTriggerEscape={active && !!parent} targetRef={targetRef}>
    {children}
  </NativeHardwarePopupTrigger>;
}`,
    );
    return root.commitEdits(edits);
  },
});
