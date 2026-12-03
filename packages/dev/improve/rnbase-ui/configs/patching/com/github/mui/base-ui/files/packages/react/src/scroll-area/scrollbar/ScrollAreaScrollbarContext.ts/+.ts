import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.before(
        "export type ScrollAreaScrollbarContext",
        'import type { PointerEvent } from "react-native";',
      );
      module.replace(
        "export type ScrollAreaScrollbarContext",
        `type ScrollAreaScrollbarContext = {
  orientation: "horizontal" | "vertical";
  registerThumb: React.RefCallback<HTMLDivElement>;
  setThumbInsets: (start: number, end: number) => void;
  onThumbPointerDown: (event: PointerEvent) => void;
  onThumbPointerCancel: (event: PointerEvent) => void;
  length: number;
  position: number;
  trackLength: number;
  direction: "ltr" | "rtl";
};`,
      );
    });
  },
});
