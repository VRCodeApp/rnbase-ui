"use client";
import * as React from "react";
import type { ViewStyle } from "react-native";
import { useRenderElement } from "../../internals/useRenderElement";
import { getThumbMetrics, useScrollAreaRootContext } from "../root/ScrollAreaRootContext";
import { useScrollAreaScrollbarContext } from "../scrollbar/ScrollAreaScrollbarContext";
import type { ScrollAreaThumbProps, ScrollAreaThumbState } from "./ScrollAreaThumb.tsx";

export type { ScrollAreaThumbProps, ScrollAreaThumbState } from "./ScrollAreaThumb.tsx";

export const ScrollAreaThumb = React.forwardRef(function ScrollAreaThumb(
  componentProps: ScrollAreaThumbProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { render, className, style, ...elementProps } = componentProps;
  const { orientation, registerThumb } = useScrollAreaScrollbarContext();
  const { metrics, scrolling } = useScrollAreaRootContext();
  const vertical = orientation === "vertical";
  const axis = vertical ? "y" : "x";
  const { length, position } = getThumbMetrics(metrics[axis]);
  const thumbStyle: ViewStyle = {
    position: "absolute",
    ...(vertical
      ? { top: position, height: length, width: "100%" }
      : { start: position, width: length, height: "100%" }),
  };
  return useRenderElement("div", componentProps, {
    ref: [forwardedRef, registerThumb],
    state: { orientation, scrolling: scrolling[axis] },
    props: [{ style: thumbStyle }, elementProps],
  });
});

export namespace ScrollAreaThumb {
  export type State = ScrollAreaThumbState;
  export type Props = ScrollAreaThumbProps;
}
