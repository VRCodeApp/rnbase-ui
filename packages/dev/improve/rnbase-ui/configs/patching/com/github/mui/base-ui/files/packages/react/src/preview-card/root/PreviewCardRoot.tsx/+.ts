import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      const body = module.body("function PreviewCardInteractions");
      body.replace("const dismiss", "const dismiss = useDismiss(store, { hoverEscape: true });");
    });
  },
});
