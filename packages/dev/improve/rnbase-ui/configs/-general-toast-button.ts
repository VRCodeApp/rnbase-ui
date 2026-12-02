import { requireNode } from "#patch";
import { definePatch } from "#patch";

import { createCollectionsEdits } from "#rules/collections";
export default definePatch({
  native: (root, file) => {
    const { edits, one, importFrom } = createCollectionsEdits(root, file);
    const anchor = importFrom("../../internals/useRenderElement");
    edits.push(
      anchor.replace(
        `${anchor.text()}\nimport { markToastControlTouch } from '../utils/ToastNativeParts.native';`,
      ),
    );
    if (file.includes("/action/")) {
      const props = one(
        "[elementProps, toast.actionProps, getButtonProps, { children: computedChildren }]",
      );
      edits.push(props.replace(`[{ onTouchStart: markToastControlTouch }, ...${props.text()}]`));
    } else {
      const hidden = one("!expanded && !hasFocus").parent();
      edits.push(requireNode(hidden, "hidden").replace("onTouchStart: markToastControlTouch"));
    }
    return root.commitEdits(edits);
  },
});
