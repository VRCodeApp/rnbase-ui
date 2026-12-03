import { requireNode, definePatch } from "#patch";

import { createOverlaysEdits } from "#overlays";
export default definePatch({
  native: (root, file) => {
    const { edits, one, findKind, value, addDrawerVisualStateFields, importFrom, addAfter, pair } =
      createOverlaysEdits(root, file);
    addAfter(
      importFrom("../../internals/useRenderElement"),
      "\nimport { NativeBackdropStyle, useNativeBackdropProps } from '../../utils/popups/InternalBackdrop.native';",
    );
    addAfter(
      one("const open = store.useState('open');"),
      "\n  const backdropProps = useNativeBackdropProps(store);",
    );
    edits.push(
      findKind(
        "pair",
        (node) => {
          const value = node.field("value");
          const object = value?.is("as_expression")
            ? value.children().find((child) => child.is("object"))
            : value;
          return (
            node.field("key")?.text() === "style" &&
            !!object
              ?.children()
              .some((child) => child.is("pair") && child.field("key").text() === "WebkitUserSelect")
          );
        },
        "backdrop styles",
      ).replace(
        "style: NativeBackdropStyle, accessible: false, 'aria-hidden': true, ...(open ? backdropProps : undefined), pointerEvents: open ? 'auto' : 'none'",
      ),
    );

    addAfter(
      importFrom("../../internals/useRenderElement"),
      "\nimport { useNativeDrawerBackdropState } from '../viewport/nativeDrawerBackdropState.native';",
    );
    addAfter(
      one("const store = useDialogRootContext();"),
      "\n  const { swiping, dismissed, swipeProgress, frontmostHeight } = useNativeDrawerBackdropState(store);",
    );
    addDrawerVisualStateFields("DrawerBackdropState");
    edits.push(
      requireNode(value("state"), 'value("state")').replace(
        "{ open, transitionStatus, swipeProgress, frontmostHeight }",
      ),
    );
    edits.push(
      pair("stateAttributesMapping", "popupTransitionStateMapping").replace(
        "stateAttributesMapping: { ...popupTransitionStateMapping, swipeProgress: () => null, frontmostHeight: () => null }",
      ),
    );
    edits.push(pair("hidden", "!mounted").replace("hidden: !mounted && !swiping"));
    addAfter(
      pair("hidden", "!mounted"),
      ",\n        'data-swiping': swiping ? '' : undefined,\n        'data-swipe-dismiss': dismissed ? '' : undefined",
    );
    return root.commitEdits(edits);
  },
});
