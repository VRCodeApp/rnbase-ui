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
        "import from ../../utils/useIsHydrating",
        'import { getThumbPosition, useNativeSliderLayout } from "../root/NativeSliderContext.native";',
      );
      module.remove("import from ../../internals/useRenderElement");
      module.replace(
        "import from ../root/SliderRoot",
        `import type { SliderIndicatorProps, SliderIndicatorState } from "./SliderIndicator.tsx";

export type { SliderIndicatorProps, SliderIndicatorState } from "./SliderIndicator.tsx";`,
      );
      module.remove("function getIndicatorStyles");
      module.signature(
        "export const SliderIndicator",
        `export const SliderIndicator = React.forwardRef(function SliderIndicator(
  componentProps: SliderIndicatorProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) `,
      );
      {
        const body = module.body("export const SliderIndicator");
        body.replace(
          "const { render",
          `const { className, render, style, ...elementProps } = componentProps;

const { inset, min, max, orientation, state, values } = useSliderRootContext();

const { layout, thumbs } = useNativeSliderLayout();`,
        );
        body.remove("const { indicatorPosition", "const isHydrating");
        body.replace(
          "const style",
          `const size = vertical ? layout?.height : layout?.width;

const last = values.length - 1;

const startPercent = range ? valueToPercent(values[0], min, max) : 0;

const endPercent = last < 0 ? 0 : valueToPercent(values[last], min, max);

const startThumb = thumbs.get(0);

const endThumb = thumbs.get(last);

const startSize = (vertical ? startThumb?.height : startThumb?.width) ?? 0;

const endSize = (vertical ? endThumb?.height : endThumb?.width) ?? 0;

const start = range && inset && size ? getThumbPosition(startPercent, size, startSize, true) : 0;

const extent =
    inset && size
      ? Math.max(0, getThumbPosition(endPercent, size, endSize, true) - start)
      : (\`\${Math.max(0, endPercent - startPercent)}%\` as const);

const offset = inset && size ? start : (\`\${startPercent}%\` as const);

const positionStyle: ViewStyle = vertical
    ? { position: "absolute", bottom: offset, width: "100%", height: extent }
    : { position: "absolute", start: offset, width: extent, height: "100%" };`,
        );
        body.remove("const element");
        body.replace(
          "return",
          `return useRenderElement("div", componentProps, {
    ref: forwardedRef,
    state,
    props: [{ style: positionStyle }, elementProps],
    stateAttributesMapping: sliderStateAttributesMapping,
  });`,
        );
      }
      module.remove(
        "export interface SliderIndicatorState",
        "export interface SliderIndicatorProps",
      );
    });
  },
});
