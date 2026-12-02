import { requireNode, definePatch } from "#patch";

import { createOverlaysEdits } from "#rules/overlays";
export default definePatch({
  native: (root, file) => {
    const { edits, findOne, one, replace, findKind } = createOverlaysEdits(root, file);
    const viewportProps = file.split("/").at(-1)!.replace(".native.tsx", "Props");
    const parameters = findKind(
      "interface_declaration",
      (node) => node.field("name")?.text() === viewportProps,
      "viewport props interface",
    );
    const bodyStart = requireNode(parameters.field("body"), "body").range().start.index + 1;
    edits.push({
      startPos: bodyStart,
      endPos: bodyStart,
      insertedText:
        "\n  /** Crossfade duration in milliseconds when switching triggers. Defaults to 0. */\n" +
        "  transitionDuration?: number | undefined;",
    });

    replace(
      "const { render, className, style, children, ...elementProps } = componentProps;",
      "const { render, className, style, children, transitionDuration, ...elementProps } = componentProps;",
    );
    const options = findOne(
      requireNode(one("usePopupViewport($OPTIONS)").field("arguments"), "arguments")
        .children()
        .filter((node) => node.is("object")),
      "viewport hook options",
    );
    const optionsStart = options.range().start.index + 1;
    edits.push({
      startPos: optionsStart,
      endPos: optionsStart,
      insertedText: "\n    transitionDuration,",
    });
    return root.commitEdits(edits);
  },
});
