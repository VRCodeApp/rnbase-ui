import { requireNode, definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createCollectionsEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, one, importFrom } = createCollectionsEdits(root, file);
    edits.push(
      one("const id = useBaseUiId();").replace(
        "const id = resolveRenderedId(componentProps, useBaseUiId()) || undefined;",
      ),
    );
    const anchor = importFrom("../../internals/useBaseUiId");
    edits.push(
      anchor.replace(
        `${anchor.text()}\nimport { resolveRenderedId } from '../../internals/resolveRenderedId';`,
      ),
    );
    const animationImport = importFrom("../../internals/useOpenChangeComplete");
    edits.push(animationImport.replace(""));
    edits.push(
      one("useOpenChangeComplete($PARAMS);").replace(
        "useIsoLayoutEffect(() => { if (!open && mounted) { setMounted(false); } }, [open, mounted, setMounted]);",
      ),
    );
    const inert = one("inertValue(!open)");
    edits.push(requireNode(inert.parent(), "parent").replace("'aria-hidden': !open || undefined"));
    edits.push(importFrom("@base-ui/utils/inertValue").replace(""));
    return root.commitEdits(edits);
  },
});
