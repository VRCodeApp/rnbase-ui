"use client";
import * as React from "react";
import type { ViewStyle } from "react-native";
import { useRenderElement } from "../../internals/useRenderElement";
import { valueToPercent } from "../../utils/valueToPercent";
import { getThumbPosition, useNativeSliderLayout } from "../root/NativeSliderContext.native";
import { useSliderRootContext } from "../root/SliderRootContext";
import { sliderStateAttributesMapping } from "../root/stateAttributesMapping";
import type { SliderIndicatorProps, SliderIndicatorState } from "./SliderIndicator.tsx";

export type { SliderIndicatorProps, SliderIndicatorState } from "./SliderIndicator.tsx";

export const SliderIndicator = React.forwardRef(function SliderIndicator(
  componentProps: SliderIndicatorProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { className, render, style, ...elementProps } = componentProps;
  const { inset, min, max, orientation, state, values } = useSliderRootContext();
  const { layout, thumbs } = useNativeSliderLayout();
  const vertical = orientation === "vertical";
  const range = values.length > 1;
  const size = vertical ? layout?.height : layout?.width;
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
      : (`${Math.max(0, endPercent - startPercent)}%` as const);
  const offset = inset && size ? start : (`${startPercent}%` as const);
  const positionStyle: ViewStyle = vertical
    ? { position: "absolute", bottom: offset, width: "100%", height: extent }
    : { position: "absolute", start: offset, width: extent, height: "100%" };
  return useRenderElement("div", componentProps, {
    ref: forwardedRef,
    state,
    props: [{ style: positionStyle }, elementProps],
    stateAttributesMapping: sliderStateAttributesMapping,
  });
});

export namespace SliderIndicator {
  export type State = SliderIndicatorState;
  export type Props = SliderIndicatorProps;
}
