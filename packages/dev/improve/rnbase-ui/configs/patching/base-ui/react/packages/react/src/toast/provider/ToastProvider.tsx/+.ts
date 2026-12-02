import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createCollectionsEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, one, importFrom } = createCollectionsEdits(root, file);
    const anchor = importFrom("../store");
    edits.push(
      anchor.replace(
        `${anchor.text()}\nimport { ToastNativeLifecycle } from './ToastNativeLifecycle.native';`,
      ),
    );
    const synchronizer = one(
      "<ToastProviderPropsSynchronizer store={store} timeout={timeout} limit={limit} />",
    );
    edits.push(
      synchronizer.replace(`${synchronizer.text()}\n      <ToastNativeLifecycle store={store} />`),
    );
    return root.commitEdits(edits);
  },
});
