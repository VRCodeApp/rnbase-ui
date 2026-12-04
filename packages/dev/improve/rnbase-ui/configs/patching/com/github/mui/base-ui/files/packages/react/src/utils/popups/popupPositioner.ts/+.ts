import { definePatch } from "#patch";

import { createOverlaysEdits } from "#overlays";
export default definePatch({
  native: (root, file) => {
    const { edits, one, findKind, importFrom, addAfter, pair, replace } = createOverlaysEdits(
      root,
      file,
    );
    addAfter(
      importFrom("../../internals/constants"),
      "\nimport { mergeProps } from '../../merge-props';\nimport { NativePopupAvailableSizeContext } from './positioning/NativePopupAvailableSize.native';",
    );
    edits.push(
      pair("props", "elementProps").replace(
        "props: mergeProps(elementProps, { onLayout: positioning.onLayout, collapsable: false, pointerEvents: (options.inert ?? !open) ? 'none' : 'box-none' })",
      ),
    );
    const keepMounted = findKind(
      "property_signature",
      (node) => node.field("name")?.text() === "keepMounted",
      "keepMounted option",
    );
    edits.push(keepMounted.replace("keepMounted: boolean;\n  allowUnanchored?: boolean"));
    addAfter(
      one("const mounted = store.useState('mounted');"),
      `
  const nativeAnchor = store.useState('anchor');
  const showUnanchored = options.allowUnanchored && open &&
    !anchor && !positioningOverrides?.anchor &&
    (!nativeAnchor || ('isConnected' in nativeAnchor && nativeAnchor.isConnected === false));`,
    );
    edits.push(
      pair("styles", "positioning.positionerStyles").replace(
        `styles: showUnanchored && !positioning.isPositioned
          ? { position: 'absolute', left: 0, top: 0 }
          : positioning.positionerStyles`,
      ),
    );
    replace(
      "return { element, positioning, open, mounted };",
      `return {
        element: element && React.createElement(NativePopupAvailableSizeContext.Provider, { value: positioning.availableSize }, element),
        positioning, open, mounted,
      };`,
    );
    return root.commitEdits(edits);
  },
});
