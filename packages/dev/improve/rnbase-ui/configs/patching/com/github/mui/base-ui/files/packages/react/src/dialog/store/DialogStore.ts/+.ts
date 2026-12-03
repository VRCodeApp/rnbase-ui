import { definePatch } from "#patch";

import { createOverlaysEdits } from "#overlays";
export default definePatch({
  native: (root, file) => {
    const { edits, findKind, importFrom, addAfter, one, pair } = createOverlaysEdits(root, file);
    addAfter(
      importFrom("../root/DialogRoot"),
      "\nimport type { NativeDialogLabel } from '../utils/useNativeDialogLabel.native';",
    );
    const titleId = findKind(
      "property_signature",
      (node) => node.field("name")?.text() === "titleElementId",
      "dialog title ID state",
    );
    addAfter(
      titleId,
      ";\n  nativeTitle: NativeDialogLabel | undefined;\n  nativeDescription: NativeDialogLabel | undefined",
    );
    addAfter(
      one("super(state, createInitialContext(), selectors);"),
      `
    // An initially open keyboard trap has no trigger event to select its first control.
    this.initiallyOpenTrap = state.modal === 'trap-focus' && (state.openProp ?? state.open);
    if (this.initiallyOpenTrap) {
      const unsubscribe = this.subscribe(({ open, openProp }) => {
        if (!(openProp ?? open)) {
          this.initiallyOpenTrap = false;
          unsubscribe();
        }
      });
    }`,
    );
    const storeClass = findKind(
      "class_declaration",
      (node) => node.field("name")?.text() === "DialogStore",
      "DialogStore class",
    );
    const fieldStart = storeClass.field("body")!.range().start.index + 1;
    edits.push({
      startPos: fieldStart,
      endPos: fieldStart,
      insertedText: "\n  initiallyOpenTrap: boolean;\n",
    });
    edits.push(
      pair("titleElementId", "undefined").replace(
        "titleElementId: undefined,\n    nativeTitle: undefined,\n    nativeDescription: undefined",
      ),
      pair("titleElementId", "(state: State<unknown>) => state.titleElementId").replace(
        "titleElementId: (state: State<unknown>) => state.titleElementId,\n" +
          "  nativeTitle: (state: State<unknown>) => state.nativeTitle,\n" +
          "  nativeDescription: (state: State<unknown>) => state.nativeDescription",
      ),
    );
    return root.commitEdits(edits);
  },
});
