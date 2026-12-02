import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createComboboxesEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, find, replace, after, from, pair } = createComboboxesEdits(root, file);
    edits.push(
      from("../../internals/useInitialLiveRegionTextMutation").replace(
        "import { useNativeLiveRegionAnnouncement } from '../../internals/useNativeLiveRegionAnnouncement.native';",
      ),
    );
    replace("const emptyRef = useInitialLiveRegionTextMutation<HTMLDivElement>();");
    after(
      find("const children = filteredItems.length === 0 ? childrenProp : null;"),
      "\n  const live = useNativeLiveRegionAnnouncement(children, componentProps);",
    );
    replace(
      "[forwardedRef, store.context.emptyRef, emptyRef]",
      "[forwardedRef, store.context.emptyRef]",
    );
    edits.push(pair("aria-live", "'polite'").replace("'aria-live': live"));
    return root.commitEdits(edits);
  },
});
