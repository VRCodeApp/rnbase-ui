import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove(
        "import from react-dom",
        "import from @base-ui/utils/platform",
        "import from @base-ui/utils/owner",
        "import from ../root/NumberFieldRootContext",
        "import from ../../internals/types",
        "import from ../root/NumberFieldRoot",
        "import from ../utils/stateAttributesMapping",
      );
      module.replace(
        "import from ../../internals/useRenderElement",
        `import type {
  NumberFieldScrubAreaCursorProps,
  NumberFieldScrubAreaCursorState,
} from "./NumberFieldScrubAreaCursor.tsx";

export type {
  NumberFieldScrubAreaCursorProps,
  NumberFieldScrubAreaCursorState,
} from "./NumberFieldScrubAreaCursor.tsx";`,
      );
      module.remove("const CURSOR_STYLE");
      module.signature(
        "export const NumberFieldScrubAreaCursor",
        `export const NumberFieldScrubAreaCursor = React.forwardRef(function NumberFieldScrubAreaCursor(
  _props: NumberFieldScrubAreaCursorProps,
  _ref: React.ForwardedRef<HTMLSpanElement>,
) `,
      );
      {
        const body = module.body("export const NumberFieldScrubAreaCursor");
        body.replace("const { render", "useNumberFieldScrubAreaContext();");
        body.remove(
          "const { state",
          "const { isScrubbing",
          "const [ domElement",
          "const shouldRender",
          "const element",
        );
        body.replace("return", "return null;");
      }
      module.remove(
        "export interface NumberFieldScrubAreaCursorState",
        "export interface NumberFieldScrubAreaCursorProps",
      );
    });
  },
});
