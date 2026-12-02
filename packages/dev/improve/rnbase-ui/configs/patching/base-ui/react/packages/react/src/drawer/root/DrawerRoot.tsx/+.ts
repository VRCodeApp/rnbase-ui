import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createOverlaysEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, findOne, one, replace, removeImport } = createOverlaysEdits(root, file);
    for (const source of [
      "@base-ui/utils/addEventListener",
      "@base-ui/utils/owner",
      "@base-ui/utils/platform",
    ]) {
      removeImport(source);
    }
    const closeWatcher = one("const closeWatcher = new CloseWatcherCtor();");
    const effect = findOne(
      closeWatcher
        .ancestors()
        .filter((node) =>
          node.matches({ rule: { pattern: "React.useEffect($CALLBACK, $$$DEPS);" } }),
        ),
      "browser close watcher effect",
    );
    edits.push(effect.replace(""));
    replace("const popupElement = store.useState('popupElement');", "");
    replace("const nestedOpenDialogCount = store.useState('nestedOpenDialogCount');", "");
    replace("const isTopmost = nestedOpenDialogCount === 0;", "");
    return root.commitEdits(edits);
  },
});
