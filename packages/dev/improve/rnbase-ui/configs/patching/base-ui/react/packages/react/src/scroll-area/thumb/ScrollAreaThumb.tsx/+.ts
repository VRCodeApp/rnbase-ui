import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from ../../internals/types",
        `import type { ViewStyle } from "react-native";

import { useRenderElement } from "../../internals/useRenderElement";`,
      );
      module.replace(
        "import from ../root/ScrollAreaRootContext",
        'import { getThumbMetrics, useScrollAreaRootContext } from "../root/ScrollAreaRootContext";',
      );
      module.replace(
        "import from ../../internals/useRenderElement",
        `import type { ScrollAreaThumbProps, ScrollAreaThumbState } from "./ScrollAreaThumb.tsx";

export type { ScrollAreaThumbProps, ScrollAreaThumbState } from "./ScrollAreaThumb.tsx";`,
      );
      module.signature(
        "export const ScrollAreaThumb",
        `export const ScrollAreaThumb = React.forwardRef(function ScrollAreaThumb(
  componentProps: ScrollAreaThumbProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) `,
      );
      {
        const body = module.body("export const ScrollAreaThumb");
        body.replace(
          "const { thumbYRef",
          `const { orientation, registerThumb } = useScrollAreaScrollbarContext();

const { metrics, scrolling } = useScrollAreaRootContext();`,
        );
        body.remove("const orientation");
        body.replace(
          "const state",
          `const axis = vertical ? "y" : "x";

const { length, position } = getThumbMetrics(metrics[axis]);

const thumbStyle: ViewStyle = {
    position: "absolute",
    ...(vertical
      ? { top: position, height: length, width: "100%" }
      : { start: position, width: length, height: "100%" }),
  };`,
        );
        body.remove("const element");
        body.replace(
          "return",
          `return useRenderElement("div", componentProps, {
    ref: [forwardedRef, registerThumb],
    state: { orientation, scrolling: scrolling[axis] },
    props: [{ style: thumbStyle }, elementProps],
  });`,
        );
      }
      module.remove(
        "export interface ScrollAreaThumbState",
        "export interface ScrollAreaThumbProps",
      );
    });
  },
});
