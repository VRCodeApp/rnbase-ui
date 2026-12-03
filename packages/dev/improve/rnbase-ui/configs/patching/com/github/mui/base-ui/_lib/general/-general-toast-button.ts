import { requireNode } from "#patch";
import { definePatch } from "#patch";

import { createCollectionsEdits } from "#collections";
export default definePatch({
  native: (root, file) => {
    const { edits, one, importFrom } = createCollectionsEdits(root, file);
    const anchor = importFrom("../../internals/useRenderElement");
    edits.push(
      anchor.replace(
        `${anchor.text()}\nimport { markToastControlEvent } from '../utils/ToastNativeParts.native';`,
      ),
    );
    const button = one("useButton({ disabled, native: nativeButton })");
    edits.push(
      button.replace(
        "useButton({ disabled: disabled || toast.limited || toast.transitionStatus === 'ending', native: nativeButton })",
      ),
    );
    if (file.includes("/action/")) {
      const props = one(
        "[elementProps, toast.actionProps, getButtonProps, { children: computedChildren }]",
      );
      edits.push(
        props.replace(
          `[{ onTouchStart: markToastControlEvent, onPointerDown: markToastControlEvent }, ...${props.text()}]`,
        ),
      );
    } else {
      const hidden = one("!expanded && !hasFocus").parent();
      edits.push(
        requireNode(hidden, "hidden").replace(
          "onTouchStart: markToastControlEvent, onPointerDown: markToastControlEvent",
        ),
      );
    }
    return root.commitEdits(edits);
  },
});
