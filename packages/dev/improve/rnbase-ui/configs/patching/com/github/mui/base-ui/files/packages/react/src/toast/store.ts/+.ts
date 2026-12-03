import { definePatch } from "#patch";

import { createCollectionsEdits } from "#collections";
export default definePatch({
  native: (root, file) => {
    const { edits, importFrom, one } = createCollectionsEdits(root, file);
    const closing = one("closeAll || item.id === toastId");
    edits.push(closing.replace(`item.transitionStatus !== 'ending' && (${closing.text()})`));
    const timerGuard = one("if (this.areTimersPaused) { return; }");
    edits.push(
      timerGuard.replace("if (this.areTimersPaused || this.timers.size === 0) { return; }"),
    );
    const focusImport = importFrom("./utils/focusVisible");
    edits.push(
      focusImport.replace(
        'import { handOffToastFocus, restoreToastKeyboardFocusBeforeClose } from "./utils/ToastNativeParts.native";',
      ),
    );
    const closeUpdate = one(
      "this.setToasts(newToasts, !newToasts.some((toast) => toast.transitionStatus !== 'ending'));",
    );
    edits.push(
      closeUpdate.replace(`const empty = !newToasts.some((toast) => toast.transitionStatus !== 'ending');
    if (empty && toastsToClose.some((toast) => toast.transitionStatus !== 'ending')) {
      // Issue the native focus command while the focused toast is still mounted.
      restoreToastKeyboardFocusBeforeClose(this);
    }
    this.setToasts(newToasts, empty);`),
    );
    const orig = one("const activeEl = activeElement(ownerDocument(this.state.viewport));");
    const method = orig.parent()?.parent();
    if (method?.field("name")?.text() !== "handleFocusManagement") {
      throw new Error(`Native Toast focus patch drift in ${file}`);
    }
    edits.push(
      method.replace(`private handleFocusManagement(toastId: string | undefined) {
    handOffToastFocus(this, toastId);
  }`),
    );
    return root.commitEdits(edits);
  },
});
