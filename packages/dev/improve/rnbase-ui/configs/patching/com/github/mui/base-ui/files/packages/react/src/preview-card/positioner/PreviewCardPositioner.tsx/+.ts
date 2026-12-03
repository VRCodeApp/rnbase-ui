import { createOverlaysEdits } from "#overlays";
import { definePatch } from "#patch";

export default definePatch({
  native: (root, file) => {
    const { edits, replace, importFrom } = createOverlaysEdits(root, file);
    edits.push(
      importFrom("../../utils/popups/inlineRect").replace(
        "import { useNativeInlineAnchor } from '../utils/nativeInlineAnchor.native';",
      ),
    );
    replace(
      "  const inlineRectCoordsRef = store.context.inlineRectCoordsRef;",
      `  const activeAnchor = store.useState('anchor');
  const measuredAnchor = useNativeInlineAnchor(
    activeAnchor,
    componentProps.side ?? 'bottom',
    store.context.inlineRectCoordsRef,
    componentProps.anchor,
  );`,
    );
    replace(
      `usePopupPositioner(store, componentProps, {
    forwardedRef,
    keepMounted,
    positioning: {
      inline: createInlineMiddleware(inlineRectCoordsRef),
    },
  })`,
      `usePopupPositioner(
    store,
    { ...componentProps, anchor: measuredAnchor },
    { forwardedRef, keepMounted },
  )`,
    );
    return root.commitEdits(edits);
  },
});
