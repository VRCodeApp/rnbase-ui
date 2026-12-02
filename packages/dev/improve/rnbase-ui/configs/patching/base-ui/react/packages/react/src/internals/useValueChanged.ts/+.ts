import type { Edit } from "@-/dev.improve.rnbase-ui.configs/patch";
import type { Node } from "@-/dev.improve.rnbase-ui.configs/patch";
import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";
function patchValueChanged(root: Node, file: string, edits: Edit[]) {
  if (file !== "internals/useValueChanged.ts") return;

  const [hook, duplicate] = root.findAll({
    rule: { kind: "function_declaration", has: { field: "name", regex: "^useValueChanged$" } },
  });
  const body = hook?.field("body");
  const first = body?.children().find((node) => node.isNamed() && !node.is("comment"));
  const effect = body?.find({
    rule: {
      pattern: `useIsoLayoutEffect(() => {
        if (valueRef.current !== value) {
          onChangeCallback(valueRef.current);
        }
        valueRef.current = value;
      }, [value, onChangeCallback])`,
    },
  });
  if (duplicate || !first || !effect) {
    throw new Error(
      `Value change patch drift in ${file}: expected the signed-zero tracking effect`,
    );
  }
  if (first.matches({ rule: { pattern: "'use no memo';" } })) return;

  const start = first.range().start.index;
  edits.push({
    startPos: start,
    endPos: start,
    insertedText:
      "// React Compiler's !== cache check treats 0 and -0 as the same effect dependency.\n  'use no memo';\n\n  ",
  });
}

export default definePatch({
  shared(root, file, context) {
    patchValueChanged(root, file, context.edits);
  },
});
