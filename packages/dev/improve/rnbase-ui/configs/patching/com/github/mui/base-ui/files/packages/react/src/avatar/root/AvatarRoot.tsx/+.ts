import { requireNode, definePatch } from "#patch";

import { createRangesEdits } from "#ranges";
export default definePatch({
  native: (root, file) => {
    const { edits, one } = createRangesEdits(root, file);
    edits.push(
      one("import * as React from 'react';").replace(
        `import * as React from 'react';
import { getDecodedAvatarCache } from "../image/AvatarImage";`,
      ),
    );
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
  const [settledInitialFallback, setSettledInitialFallback] = React.useState(false);
  const deferInitialFallback = !settledInitialFallback && getDecodedAvatarCache() !== null;
  React.useLayoutEffect(() => {
    if (deferInitialFallback) setSettledInitialFallback(true);
  }, [deferInitialFallback]);
  const contextValue = React.useMemo(
    () => ({
      imageLoadingStatus: deferInitialFallback || (previewOwner && imageLoadingStatus === "loading")
        ? "loaded" as const
        : imageLoadingStatus,
      setImageLoadingStatus,
      setPreviewOwner,
    }),
    [deferInitialFallback, imageLoadingStatus, previewOwner],
  );`,
      ),
    );
    return root.commitEdits(edits);
  },
});
