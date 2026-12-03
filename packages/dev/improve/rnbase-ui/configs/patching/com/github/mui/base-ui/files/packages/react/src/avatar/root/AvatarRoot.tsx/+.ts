import { requireNode, definePatch } from "#patch";

import { createRangesEdits } from "#ranges";
export default definePatch({
  native: (root, file) => {
    const { edits, one } = createRangesEdits(root, file);
    edits.push(
      requireNode(
        one("useRenderElement('span', componentProps, $OPTIONS)").field("arguments"),
        "arguments",
      )
        .children()
        .find((node) => node.is("string"))!
        .replace("'div'"),
    );
    edits.push(
      one("const contextValue = $VALUE;").replace(
        `const [previewOwner, setPreviewOwner] = React.useState<object | null>(null);
  const contextValue = React.useMemo(
    () => ({
      imageLoadingStatus: previewOwner && imageLoadingStatus === "loading" ? "loaded" as const : imageLoadingStatus,
      setImageLoadingStatus,
      setPreviewOwner,
    }),
    [imageLoadingStatus, previewOwner],
  );`,
      ),
    );
    return root.commitEdits(edits);
  },
});
