import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "export type ScrollAreaScrollbarContext",
        `type ScrollAreaScrollbarContext = {
  orientation: "horizontal" | "vertical";
  registerThumb: React.RefCallback<HTMLDivElement>;
  setThumbInsets: (start: number, end: number) => void;
  length: number;
  position: number;
  trackLength: number;
  direction: "ltr" | "rtl";
};`,
      );
    });
  },
});
