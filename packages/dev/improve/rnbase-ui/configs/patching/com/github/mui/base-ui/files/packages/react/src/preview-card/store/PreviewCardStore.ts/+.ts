import { createOverlaysEdits } from "#overlays";
import { definePatch } from "#patch";

export default definePatch({
  native: (root, file) => {
    const { edits, replace, findKind } = createOverlaysEdits(root, file);
    replace(
      "import { updateInlineRectCoords } from '../../utils/popups/inlineRect';",
      "import { captureNativeInlineSelection } from '../utils/nativeInlineAnchor.native';",
    );
    replace(
      "import type { InlineRectCoords } from '../../utils/popups/inlineRect';",
      "import type { NativeInlineSelection } from '../utils/nativeInlineAnchor.native';",
    );
    const ref = findKind(
      "property_signature",
      (node) => node.field("name")?.text() === "inlineRectCoordsRef",
      "PreviewCard line selection ref",
    );
    edits.push(
      ref.replace("inlineRectCoordsRef: React.RefObject<NativeInlineSelection | undefined>"),
    );
    const capture = findKind(
      "method_definition",
      (node) => node.field("name")?.text() === "prepareOpenChange",
      "PreviewCard opening state",
    );
    edits.push(
      capture.replace(`prepareOpenChange(nextOpen: boolean, eventDetails: PreviewCardRoot.ChangeEventDetails) {
    if (nextOpen) {
      const { event, reason, trigger } = eventDetails;
      if (reason !== REASONS.triggerHover) {
        this.context.inlineRectCoordsRef.current = undefined;
      } else if (!this.state.open || trigger !== this.state.activeTriggerElement) {
        this.context.inlineRectCoordsRef.current = captureNativeInlineSelection(trigger, event);
      }
    }

    return getHoverPopupInstantType(nextOpen, eventDetails.reason);
  }

  protected prepareOpenPropChange() {
    this.context.inlineRectCoordsRef.current = undefined;
    return {};
  }`),
    );
    return root.commitEdits(edits);
  },
});
