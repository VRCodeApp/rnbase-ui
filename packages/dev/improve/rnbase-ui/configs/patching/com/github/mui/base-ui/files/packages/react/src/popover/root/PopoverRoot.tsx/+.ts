import { createOverlaysEdits } from "#overlays";
import { definePatch } from "#patch";

export default definePatch({
  native(root, file) {
    const { callOptions, addAfter, edits, importFrom, one, replace } = createOverlaysEdits(
      root,
      file,
    );
    const options = callOptions("dismiss");
    // A nested native Popover owns its outside press.
    edits.push(
      options.replace(
        `{
    bubbles: { outsidePress: false },
    getOutsidePressTriggerId: () => modal === false && store.state.openProp !== undefined
      ? store.state.triggerIdProp ?? undefined
      : undefined,` + options.text().slice(1),
      ),
    );
    addAfter(
      importFrom("../../utils/popups/popupStoreUtils"),
      "\n\nexport const nativeInitiallyOpenPopovers = new WeakSet<object>();",
    );
    replace(
      "(initialState, defaultPopupId) => new PopoverStore<Payload>({ ...initialState, modal }, defaultPopupId)",
      `(initialState, defaultPopupId) => {
      const store = new PopoverStore<Payload>({ ...initialState, modal }, defaultPopupId);
      if (initialState.openProp ?? initialState.open) nativeInitiallyOpenPopovers.add(store);
      return store;
    }`,
    );
    addAfter(
      one("store.context.stickIfOpenTimeout.clear();"),
      "\n      nativeInitiallyOpenPopovers.delete(store);",
    );
    return root.commitEdits(edits);
  },
});
