import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createCollectionsEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, one, importFrom } = createCollectionsEdits(root, file);
    const anchor = importFrom("./isRenderableNode");
    edits.push(
      anchor.replace(
        `${anchor.text()}\nimport { useToastNativeLabel } from './ToastNativeParts.native';`,
      ),
    );
    const shouldRender = one("const shouldRender = hasRenderableChildren(element);");
    edits.push(
      shouldRender.replace(
        `${shouldRender.text()}\n  useToastNativeLabel(element, id, shouldRender);`,
      ),
    );
    return root.commitEdits(edits);
  },
});
