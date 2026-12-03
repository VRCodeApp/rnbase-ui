import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, from, pair, after } = createComboboxesEdits(root, file);
    edits.push(
      from("../../internals/useInitialLiveRegionTextMutation").replace(
        "import { useDefaultAndroidLiveRegionProps, useNativeLiveRegionAnnouncement } from '../../internals/useNativeLiveRegionAnnouncement.native';",
      ),
    );
    replace(
      "const statusRef = useInitialLiveRegionTextMutation<HTMLDivElement>();",
      "const live = useNativeLiveRegionAnnouncement(childrenProp, componentProps);\n  const nativeLiveRegionProps = useDefaultAndroidLiveRegionProps(childrenProp, render, live);",
    );
    replace("[forwardedRef, statusRef]", "forwardedRef");
    edits.push(pair("aria-live", "'polite'").replace("'aria-live': live"));
    after(pair("aria-atomic", "true"), ",\n        ...nativeLiveRegionProps");
    return root.commitEdits(edits);
  },
});
