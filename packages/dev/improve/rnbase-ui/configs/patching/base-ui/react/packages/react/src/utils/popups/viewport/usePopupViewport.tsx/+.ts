import { requireNode, definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createOverlaysEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, findKind, importFrom, removeImport, addAfter } = createOverlaysEdits(root, file);
    const parameters = findKind(
      "interface_declaration",
      (node) => node.field("name")?.text() === "UsePopupViewportParameters",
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

    const hook = findKind(
      "function_declaration",
      (node) => node.field("name")?.text() === "usePopupViewport",
      "usePopupViewport declaration",
    );
    edits.push(
      requireNode(hook.field("body"), "body").replace(
        "{ return useNativePopupViewport(parameters, getActivationDirection); }",
      ),
    );
    addAfter(
      importFrom("./CommonViewportDataAttributes"),
      "\nimport { useNativePopupViewport } from './useNativePopupViewport.native';",
    );
    for (const source of [
      "react-dom",
      "@base-ui/utils/inertValue",
      "@base-ui/utils/useAnimationFrame",
      "@base-ui/utils/usePreviousValue",
      "@base-ui/utils/useIsoLayoutEffect",
      "@base-ui/utils/useStableCallback",
      "@base-ui/utils/owner",
      "@floating-ui/react-dom",
      "../../../internals/useAnimationsFinished",
      "./usePopupAutoResize",
      "../../../direction-provider",
      "../positioning/adaptiveOriginMiddleware",
      "./CommonPopupCssVars",
    ]) {
      removeImport(source);
    }
    const contentKey = findKind(
      "function_declaration",
      (node) => node.field("name")?.text() === "usePopupContentKey",
      "usePopupContentKey declaration",
    );
    const docs = contentKey.prev();
    if (docs?.is("comment")) {
      edits.push(docs.replace(""));
    }
    edits.push(contentKey.replace(""));
    return root.commitEdits(edits);
  },
});
