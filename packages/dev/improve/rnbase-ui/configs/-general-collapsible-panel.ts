import { requireNode } from "#patch";
import { definePatch } from "#patch";

import { createCollectionsEdits } from "#rules/collections";
export default definePatch({
  native: (root, file) => {
    const { edits, one, remove, importFrom } = createCollectionsEdits(root, file);
    const accordion = file.startsWith("accordion/");
    const cssVars = accordion ? "AccordionPanelCssVars" : "CollapsiblePanelCssVars";
    edits.push(importFrom(`./${cssVars}`).replace(""));
    remove("const resolvedStyle = resolveStyle(style, $STATE);");
    edits.push(importFrom("../../utils/resolveStyle").replace(""));
    const cssPair = root.findAll({ rule: { kind: "pair" } }).find(
      (node) =>
        node.field("key")?.text() === "style" &&
        requireNode(node.field("value"), "value").find({
          rule: { pattern: `${cssVars}.$VAR` },
        }) !== null,
    );
    if (!cssPair) {
      throw new Error(`Native collection patch drift in ${file}: panel style property missing`);
    }
    if (accordion) {
      const comma = cssPair.next();
      edits.push({
        startPos: cssPair.range().start.index,
        endPos: comma?.is(",") ? comma.range().end.index : cssPair.range().end.index,
        insertedText: "",
      });
    } else {
      edits.push(requireNode(cssPair.parent(), "parent").replace("undefined"));
    }
    edits.push(one("resolvedStyle ? { style: resolvedStyle } : undefined").replace("undefined"));
    edits.push(
      one("shouldPreventOpenAnimation ? { style: { animationName: 'none' } } : undefined").replace(
        "undefined",
      ),
    );
    const renderProps = one("{ ...componentProps, style: undefined }");
    edits.push(renderProps.replace("componentProps"));
    return root.commitEdits(edits);
  },
});
