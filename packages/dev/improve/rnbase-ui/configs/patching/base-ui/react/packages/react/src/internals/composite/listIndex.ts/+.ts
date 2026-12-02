import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createMenusEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, kind, replace, importFrom, removeImports, after } = createMenusEdits(root, file);
    after(
      importFrom("../../utils/popups/event"),
      "\nimport { nativePopupItemMetadata } from '../../utils/popups/interactions/nativePopupItemMetadata.native';",
    );
    replace("element.matches(':disabled')", "element.matches?.(':disabled')");
    replace("closest(el, '[role=\"row\"]')", "null as Element | null");
    replace(
      "!disabledIndices && isElementDisabled(element)",
      "!disabledIndices && (nativePopupItemMetadata.get(element)?.disabled ?? false)",
    );
    edits.push(
      kind(
        "function_declaration",
        (node) => node.field("name").text() === "isElementVisible",
        "item visibility helper",
      ).replace(`function isElementVisible(element: Element | null) {
  return element != null && element.isConnected !== false &&
    !nativePopupItemMetadata.get(element)?.hidden;
}`),
    );
    removeImports(
      "@floating-ui/utils/dom",
      "@base-ui/utils/isElementDisabled",
      "@base-ui/utils/shadowDom",
    );
    replace(
      "if (!element) { return false; }",
      "if (!element) { return (disabledIndices as DisabledIndices & { includeUnmounted?: boolean })?.includeUnmounted !== true; }",
    );
    return root.commitEdits(edits);
  },
});
