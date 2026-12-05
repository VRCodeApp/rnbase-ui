import { definePatch } from "#patch";

import { createMenusEdits } from "#menus";
export default definePatch({
  native: (root, file) => {
    const { edits, kind, find, replace, removeImports, after } = createMenusEdits(root, file);
    removeImports("@base-ui/utils/shadowDom", "@base-ui/utils/empty");
    after(
      find("import * as React from 'react';"),
      `\nimport { useAnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { NativeOverlayFocusContext } from '../focus/NativeOverlayFocusContext.native';`,
    );
    after(
      find("const timeout = useTimeout();"),
      `\n  const focusScope = React.useContext(NativeOverlayFocusContext);
  const checkFocus = useAnimationFrame();`,
    );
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
    for (const modifier of ["ctrlKey", "metaKey", "altKey"]) {
      replace(`event.${modifier}`, `(event.${modifier} || event.nativeEvent?.${modifier})`);
    }
    const blur = find("const onBlur = useStableCallback($CALLBACK);");
    edits.push(
      blur.replace(`const onBlur = useStableCallback((event: React.FocusEvent) => {
    const next = event.relatedTarget as Element | null;
    const resetOutside = (target: Element | null) => {
      const anchor = store.select('anchorElement');
      const positioner = store.select('positionerElement');
      if (target && (anchor === target || anchor?.contains?.(target) || positioner?.contains?.(target))) {
        return;
      }
      timeout.clear();
      stringRef.current = '';
      prevIndexRef.current = matchIndexRef.current;
      onTyping?.(false);
    };
    if (next || !focusScope) {
      checkFocus.cancel();
      resetOutside(next);
    } else {
      // Android reports blur before the new row receives focus and supplies no relatedTarget.
      checkFocus.request(() => resetOutside(focusScope.current.focused));
    }
  });`),
    );
    return root.commitEdits(edits);
  },
});
