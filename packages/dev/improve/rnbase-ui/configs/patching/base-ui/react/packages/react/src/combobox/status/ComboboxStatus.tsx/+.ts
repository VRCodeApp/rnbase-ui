import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createComboboxesEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, from, pair } = createComboboxesEdits(root, file);
    edits.push(
      from("../../internals/useInitialLiveRegionTextMutation").replace(
        "import { useNativeLiveRegionAnnouncement } from '../../internals/useNativeLiveRegionAnnouncement.native';",
      ),
    );
    replace(
      "const statusRef = useInitialLiveRegionTextMutation<HTMLDivElement>();",
      "const live = useNativeLiveRegionAnnouncement(childrenProp, componentProps);",
    );
    replace("[forwardedRef, statusRef]", "forwardedRef");
    edits.push(pair("aria-live", "'polite'").replace("'aria-live': live"));
    return root.commitEdits(edits);
  },
});
