import { definePatch } from "#patch";

import { createMenusEdits } from "#menus";
export default definePatch({
  native: (root, file) => {
    const { edits, kind, replace, importFrom, removeImports, after } = createMenusEdits(root, file);
    after(
      importFrom("../../utils/popups/event"),
      `\nimport { getNativeHostDisabledState, isNativeHostLayoutHidden } from '../../rn-host.native';
import { nativePopupItemMetadata } from '../../utils/popups/interactions/nativePopupItemMetadata.native';`,
    );
    replace(
      "if (element.matches(':disabled')) { return true; }",
      `const hostDisabled = getNativeHostDisabledState(element);
  if (hostDisabled === 'native' || element.matches?.(':disabled')) {
    return true;
  }`,
    );
    replace("let currentRowEl: Element | null = null;", "let currentRowEl: object | null = null;");
    replace("closest(el, '[role=\"row\"]')", "nativePopupItemMetadata.get(el)?.row ?? null");
    replace(
      "!disabledIndices && isElementDisabled(element)",
      "!disabledIndices && (hostDisabled === 'accessibility' || nativePopupItemMetadata.get(element)?.disabled === true)",
    );
    edits.push(
      kind(
        "function_declaration",
        (node) => node.field("name").text() === "isElementVisible",
        "item visibility helper",
      ).replace(`function isElementVisible(element: Element | null) {
  return element != null && element.isConnected !== false &&
    !isNativeHostLayoutHidden(element) && !nativePopupItemMetadata.get(element)?.hidden;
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
