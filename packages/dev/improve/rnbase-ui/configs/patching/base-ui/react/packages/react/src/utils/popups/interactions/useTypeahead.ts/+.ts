import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createMenusEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, kind, find, replace, removeImports, after } = createMenusEdits(root, file);
    removeImports("@base-ui/utils/shadowDom", "@base-ui/utils/empty");
    edits.push(
      kind(
        "import_statement",
        (node) =>
          node.field("source")?.text().slice(1, -1) === "../../../internals/composite/listIndex" &&
          node
            .findAll<"import_specifier">({ rule: { kind: "import_specifier" } })
            .some((specifier) => specifier.field("name").text() === "isListIndexDisabled"),
        "list-index helpers import",
      ).replace("import { isElementVisible } from '../../../internals/composite/listIndex';"),
    );
    replace("element?.matches(':disabled')", "element?.matches?.(':disabled')");
    replace(
      "disabledIndices == null || !isListIndexDisabled(EMPTY_ARRAY, index, disabledIndices)",
      "!(typeof disabledIndices === 'function' ? disabledIndices(index) : disabledIndices?.includes(index))",
    );
    for (const comment of root.findAll({ rule: { kind: "comment" } })) {
      if (
        [
          "Visibility and native disabled state are handled above",
          "`disabledIndices` (array/predicate)",
          "Consumers that don't pass `disabledIndices`",
          "item except native disabled elements",
        ].some((text) => comment.text().includes(text))
      ) {
        edits.push(comment.replace(""));
      }
    }
    const handler = find(
      "const onKeyDown = useStableCallback($CALLBACK);",
    ).getMatch<"arrow_function">("CALLBACK")!;
    after(
      handler
        .field("body")
        .children()
        .find((node) => node.is("{"))!,
      "\n    const key = event.key ?? event.nativeEvent.key;\n    if (typeof key !== 'string') { return; }",
    );
    root
      .findAll({ rule: { pattern: "event.key" } })
      .forEach((node) => edits.push(node.replace("key")));
    replace(
      "contains(currentDomReferenceElement, next) || contains(currentFloatingElement, next)",
      "next != null && typeof next === 'object' && (currentDomReferenceElement === next || currentDomReferenceElement?.contains?.(next) || currentFloatingElement?.contains?.(next))",
    );
    return root.commitEdits(edits);
  },
});
