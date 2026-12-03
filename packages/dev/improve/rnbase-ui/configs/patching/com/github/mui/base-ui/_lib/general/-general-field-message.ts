import { animatedPresenceEdits } from "#animated-presence";
import { requireNode } from "#patch";
import { definePatch } from "#patch";

import { createPatchEdits } from "#forms";
export default definePatch({
  native: (root, file) => {
    const { edits, importFrom, valueOf, after, before, matching } = createPatchEdits(root, file);
    const isError = file.startsWith("field/error");
    after(
      importFrom("../../internals/labelable-provider/LabelableContext"),
      "\nimport { useNativeFieldMessage } from '../../internals/labelable-provider/NativeLabelContext.native';",
    );
    const element = valueOf("element", "useRenderElement");
    const declaration = element.parent()?.parent();
    if (!declaration?.is("lexical_declaration")) {
      throw new Error(`Native forms patch drift in ${file}: render declaration is missing`);
    }
    before(
      declaration,
      isError
        ? `const announcementProps = useNativeFieldMessage({
    render, children: elementProps.children ?? errorMessage, visible: rendered, announce: true,
  });
  `
        : "useNativeFieldMessage({ render, children: elementProps.children });\n  ",
    );
    if (isError) {
      edits.push(...animatedPresenceEdits(root, file));
      const children = matching("rendered ? errorMessage : lastRenderedMessage");
      after(requireNode(children.parent(), "parent"), ",\n        ...announcementProps");
    }
    return root.commitEdits(edits);
  },
});
