import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from ../../internals/types",
        `import type { ViewProps, ViewStyle } from "react-native";

import { useRenderElement } from "../../internals/useRenderElement";`,
      );
      module.replace(
        "import from ../root/ScrollAreaRootContext",
        'import { getAxisInsets, useScrollAreaRootContext } from "../root/ScrollAreaRootContext";',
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
          `const { orientation, registerThumb, setThumbInsets, onThumbPointerDown, onThumbPointerCancel, length, position, trackLength, direction } = useScrollAreaScrollbarContext();

const { scrolling } = useScrollAreaRootContext();`,
        );
        body.remove("const orientation");
        body.replace(
          "const state",
          `const axis = vertical ? "y" : "x";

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
          `const element = useRenderElement("div", componentProps, {
    ref: [forwardedRef, registerThumb],
    state: { orientation, scrolling: scrolling[axis] },
    props: [{ style: thumbStyle, onPointerDownCapture: onThumbPointerDown, onPointerCancelCapture: onThumbPointerCancel }, elementProps],
  });

const { start, end } = getAxisInsets((element?.props as ViewProps | undefined)?.style, "margin", axis, direction, trackLength);

React.useLayoutEffect(() => setThumbInsets(start, end), [start, end, setThumbInsets]);
React.useLayoutEffect(() => () => setThumbInsets(0, 0), [setThumbInsets]);

return element;`,
        );
      }
      module.remove(
        "export interface ScrollAreaThumbState",
        "export interface ScrollAreaThumbProps",
      );
    });
  },
});
