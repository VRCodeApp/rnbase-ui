import { createOverlaysEdits } from "#overlays";
import { definePatch } from "#patch";

export default definePatch({
  native(root, file) {
    const { callOptions } = createOverlaysEdits(root, file);
    const options = callOptions("dismiss");
    // A nested native Popover owns its outside press.
    return root.commitEdits([
      options.replace("{\n    bubbles: { outsidePress: false }," + options.text().slice(1)),
    ]);
  },
});
