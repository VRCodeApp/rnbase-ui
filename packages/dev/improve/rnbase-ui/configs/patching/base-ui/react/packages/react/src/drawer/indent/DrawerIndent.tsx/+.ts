import { requireNode, definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createOverlaysEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const {
      edits,
      replace,
      value,
      addDrawerVisualStateFields,
      importFrom,
      removeImport,
      addAfter,
      pair,
    } = createOverlaysEdits(root, file);
    for (const source of [
      "@base-ui/utils/useIsoLayoutEffect",
      "../backdrop/DrawerBackdropCssVars",
      "../popup/DrawerPopupCssVars",
    ]) {
      removeImport(source);
    }
    replace(
      "const visualStateStore = providerContext?.visualStateStore;",
      "const visualStateStore = providerContext?.visualStateStore;\n" +
        "  const { swipeProgress, frontmostHeight } = React.useSyncExternalStore(\n" +
        "    visualStateStore?.subscribe ?? subscribeToEmptyVisualState,\n" +
        "    visualStateStore?.getSnapshot ?? getEmptyVisualState,\n" +
        "  );",
    );
    addAfter(
      importFrom("../provider/DrawerProviderContext"),
      "\n\nconst emptyVisualState = { swipeProgress: 0, frontmostHeight: 0 };\n" +
        "const subscribeToEmptyVisualState = () => () => {};\n" +
        "const getEmptyVisualState = () => emptyVisualState;",
    );
    addDrawerVisualStateFields("DrawerIndentState");
    edits.push(
      requireNode(value("state"), 'value("state")').replace(
        "{ active, swipeProgress, frontmostHeight }",
      ),
    );
    const mapping = value("stateAttributesMapping");
    const mappingStart = requireNode(mapping, "mapping").range().start.index + 1;
    edits.push({
      startPos: mappingStart,
      endPos: mappingStart,
      insertedText: "\n  swipeProgress: () => null,\n  frontmostHeight: () => null,",
    });
    replace("const indentRef = React.useRef<HTMLDivElement | null>(null);", "");
    replace("useIsoLayoutEffect($CALLBACK, $DEPS);", "");
    edits.push(pair("ref", "[forwardedRef, indentRef]").replace("ref: forwardedRef"));
    edits.push(
      pair(
        "props",
        "[{ style: { [DrawerBackdropCssVars.swipeProgress]: $VALUE } as React.CSSProperties }, elementProps]",
      ).replace("props: elementProps"),
    );
    return root.commitEdits(edits);
  },
});
