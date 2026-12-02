import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createSelectsEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, from, removeImports, after, pair } = createSelectsEdits(root, file);
    removeImports("../../internals/useInitialLiveRegionTextMutation");
    after(
      from("react"),
      "\nimport { useNativeLiveRegionAnnouncement } from '../../internals/useNativeLiveRegionAnnouncement.native';",
    );
    replace(
      "const emptyRef = useInitialLiveRegionTextMutation<HTMLDivElement>(visible);",
      "const live = useNativeLiveRegionAnnouncement(elementProps.children, componentProps, visible);",
    );
    edits.push(pair("ref", "[forwardedRef, emptyRef]").replace("ref: forwardedRef"));
    edits.push(pair("aria-live", "'polite'").replace("'aria-live': live"));
    return root.commitEdits(edits);
  },
});
