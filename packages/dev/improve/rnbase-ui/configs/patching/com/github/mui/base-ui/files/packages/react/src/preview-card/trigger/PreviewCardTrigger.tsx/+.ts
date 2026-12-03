import { createOverlaysEdits } from "#overlays";
import { definePatch } from "#patch";

export default definePatch({
  native: (root, file) => {
    const { edits, replace, importFrom, findKind, value, pair } = createOverlaysEdits(root, file);
    edits.push(
      importFrom("../../utils/popups/inlineRect").replace(
        "import { useNativeInlineTrigger } from '../utils/nativeInlineAnchor.native';",
      ),
      importFrom("../../utils/popups/interactions/useHoverTriggerInteraction").replace(
        "import { useNativePreviewCardTriggerHover } from '../utils/useNativePreviewCardTriggerHover.native';",
      ),
      importFrom("../../utils/popups/interactions/safePolygon").replace(""),
    );
    const hoverHook = value("hoverProps")?.field("function");
    const handleClose = pair("handleClose", "safePolygon()");
    const comma = handleClose.next();
    if (hoverHook?.text() !== "useHoverTriggerInteraction" || !comma?.is(",")) {
      throw new Error(`Native Preview Card hover patch drift in ${file}`);
    }
    edits.push(hoverHook.replace("useNativePreviewCardTriggerHover"), {
      startPos: handleClose.range().start.index,
      endPos: comma.range().end.index,
      insertedText: "",
    });
    replace("const inlineRectCoordsRef = store.context.inlineRectCoordsRef;", "");
    replace(
      "getInlineRectTriggerProps(\n    inlineRectCoordsRef,\n    isOpenedByThisTrigger,\n  )",
      "useNativeInlineTrigger(triggerElementRef, render, children, isOpenedByThisTrigger)",
    );
    // Keep user event handlers ahead of the implementation without overwriting measured children.
    const renderProp = findKind(
      "shorthand_property_identifier_pattern",
      (node) => node.text() === "render",
      "the render prop",
    );
    edits.push(renderProp.replace("render, children"));
    replace(
      "() => ({ open: delayWithDefault, close: closeDelayWithDefault })",
      `() => ({
        // A caller can retain the exiting popup with preventUnmountOnClose. Hover during
        // that exit reverses it immediately, while a fully unmounted popup starts a new delay.
        open: store.select('transitionStatus') === 'ending' ? 0 : delayWithDefault,
        close: closeDelayWithDefault,
      })`,
    );
    return root.commitEdits(edits);
  },
});
