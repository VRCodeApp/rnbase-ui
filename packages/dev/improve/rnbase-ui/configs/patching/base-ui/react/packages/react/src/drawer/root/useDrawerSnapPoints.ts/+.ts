import { requireNode, definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createOverlaysEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, findKind, importFrom, removeImport, addAfter } = createOverlaysEdits(
      root,
      file,
    );
    addAfter(importFrom("react"), "\nimport { useWindowDimensions } from 'react-native';");
    for (const source of [
      "@floating-ui/utils/dom",
      "@base-ui/utils/useIsoLayoutEffect",
      "@base-ui/utils/useStableCallback",
      "@base-ui/utils/owner",
      "../../dialog/root/DialogRootContext",
    ]) {
      removeImport(source);
    }
    replace("const store = useDialogRootContext();", "");
    const parameters = findKind(
      "function_declaration",
      (node) => node.field("name")?.text() === "useDrawerSnapPoints",
      "useDrawerSnapPoints",
    ).field("parameters");
    edits.push(requireNode(parameters, "parameters").replace("(measuredViewportHeight = 0)"));
    replace(
      "const viewportElement = store.useState('viewportElement');",
      "const { height: windowHeight, fontScale } = useWindowDimensions(); const viewportHeight = measuredViewportHeight || windowHeight;",
    );
    replace("const [viewportHeight, setViewportHeight] = React.useState(0);", "");
    replace(
      "const [rootFontSize, setRootFontSize] = React.useState(16);",
      "const rootFontSize = 16 * fontScale;",
    );
    replace("const measureViewportHeight = $VALUE;", "");
    replace("useIsoLayoutEffect($CALLBACK, $DEPS);", "");
    return root.commitEdits(edits);
  },
});
