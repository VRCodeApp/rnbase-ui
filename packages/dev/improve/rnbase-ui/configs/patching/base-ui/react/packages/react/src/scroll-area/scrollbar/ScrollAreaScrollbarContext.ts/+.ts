import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "export type ScrollAreaScrollbarContext",
        `type ScrollAreaScrollbarContext = {
  orientation: "horizontal" | "vertical";
  registerThumb: React.RefCallback<HTMLDivElement>;
};`,
      );
    });
  },
});
