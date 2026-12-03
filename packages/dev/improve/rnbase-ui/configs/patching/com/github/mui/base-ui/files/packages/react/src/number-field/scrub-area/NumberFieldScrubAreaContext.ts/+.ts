import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "export interface NumberFieldScrubAreaContext",
        "export type NumberFieldScrubAreaContext = { x: number; y: number } | null;",
      );
    });
  },
});
