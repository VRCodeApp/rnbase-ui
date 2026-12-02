import { requireNode, definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createPatchEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, after, matching } = createPatchEdits(root, file);
    const context = matching("const { formRef } = useFormContext();");
    after(context, "\n  const fieldKey = React.useId();");
    const idUsages = root.findAll({
      rule: {
        any: [
          { pattern: "formRef.current.fields.set(registration.id, $ENTRY)" },
          { pattern: "formRef.current.fields.delete(id)" },
          { pattern: "fields.delete(id)" },
          { pattern: "registeredFieldIdRef.current = registration.id" },
        ],
      },
    });
    if (idUsages.length !== 5) {
      throw new Error(`Native forms patch drift in ${file}: expected five registry key usages`);
    }
    for (const usage of idUsages) {
      const key = usage.is("assignment_expression")
        ? usage.field("right")
        : requireNode(usage.field("arguments"), "arguments")
            .children()
            .find((child) => child.isNamed());
      if (!key) {
        throw new Error(`Native forms patch drift in ${file}: registry key is missing`);
      }
      edits.push(key.replace("fieldKey"));
    }
    for (const deps of [
      "[formRef, getValueForForm, invalid, name, setRegisteredFieldName, validate, validityData]",
      "[formRef]",
    ]) {
      const array = matching(deps);
      const openBracket = array.children().find((node) => node.is("["))!;
      after(openBracket, "fieldKey, ");
    }
    return root.commitEdits(edits);
  },
});
