import { definePatch, requireNode } from "#patch";

export default definePatch({
  native(root) {
    // React Native flattens style over host props, so an undefined `pointerEvents`
    // key would erase the `box-none` that Drawer.Viewport and apps set as a prop.
    // Leave the key out while the dialog is open.
    const style = requireNode(
      root.find({ rule: { kind: "pair", has: { field: "key", regex: "^style$" } } }),
      "DialogViewport style",
    );
    return root.commitEdits([
      style.replace("style: !open ? { pointerEvents: 'none' } : undefined"),
    ]);
  },
});
