import { requireNode, definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createMenusEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, find, importFrom, after } = createMenusEdits(root, file);
    after(
      importFrom("../../internals/useRenderElement"),
      "\nimport { nativeListHost } from '../../utils/popups/viewport/nativeListViewport.native';",
    );
    const render = find("useRenderElement('div', componentProps, $OPTIONS)");
    const tag = requireNode(render.field("arguments"), "arguments")
      .children()
      .find((node) => node.is("string"))!;
    edits.push(tag.replace("nativeListHost(style)"));
    return root.commitEdits(edits);
  },
});
