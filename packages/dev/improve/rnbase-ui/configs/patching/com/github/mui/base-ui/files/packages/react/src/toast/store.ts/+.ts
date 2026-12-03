import { definePatch } from "#patch";

import { createCollectionsEdits } from "#collections";
export default definePatch({
  native: (root, file) => {
    const { edits, one } = createCollectionsEdits(root, file);
    const closing = one("closeAll || item.id === toastId");
    edits.push(closing.replace(`item.transitionStatus !== 'ending' && (${closing.text()})`));
    const timerGuard = one("if (this.areTimersPaused) { return; }");
    edits.push(
      timerGuard.replace("if (this.areTimersPaused || this.timers.size === 0) { return; }"),
    );
    const focus = one("const activeEl = activeElement(ownerDocument(this.state.viewport));");
    edits.push(
      focus.replace(
        "if (!this.state.viewport?.ownerDocument?.activeElement) { return; }\n    const activeEl = activeElement(this.state.viewport.ownerDocument);",
      ),
    );
    return root.commitEdits(edits);
  },
});
