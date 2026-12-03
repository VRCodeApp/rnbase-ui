import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, find, replace, after, from, pair } = createComboboxesEdits(root, file);
    edits.push(
      from("../../internals/useInitialLiveRegionTextMutation").replace(
        "import { useDefaultAndroidLiveRegionProps, useNativeLiveRegionAnnouncement } from '../../internals/useNativeLiveRegionAnnouncement.native';",
      ),
    );
    replace("const emptyRef = useInitialLiveRegionTextMutation<HTMLDivElement>();");
    after(
      find("const children = filteredItems.length === 0 ? childrenProp : null;"),
      "\n  const live = useNativeLiveRegionAnnouncement(children, componentProps);\n  const nativeLiveRegionProps = useDefaultAndroidLiveRegionProps(children, render, live);",
    );
    replace(
      "[forwardedRef, store.context.emptyRef, emptyRef]",
      "[forwardedRef, store.context.emptyRef]",
    );
    edits.push(pair("aria-live", "'polite'").replace("'aria-live': live"));
    after(pair("aria-atomic", "true"), ",\n        ...nativeLiveRegionProps");
    return root.commitEdits(edits);
  },
});
