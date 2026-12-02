import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Share measured native track geometry and registered thumb positions.",
  `"use client";
import * as React from "react";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import type { LayoutRectangle } from "react-native";
import type { useNativeSliderFocus } from "./useNativeSliderFocus.native";

interface ThumbLayout {
  disabled: boolean;
  width: number;
  height: number;
}

interface NativeSliderContext {
  focus: ReturnType<typeof useNativeSliderFocus>;
  layout: LayoutRectangle | undefined;
  setLayout: (layout: LayoutRectangle) => void;
  thumbs: ReadonlyMap<number, ThumbLayout>;
  registerThumb: (index: number, thumb?: ThumbLayout) => void;
}

const Context = React.createContext<NativeSliderContext | null>(null);

export function NativeSliderProvider({
  children,
  focus,
}: {
  children: React.ReactNode;
  focus: NativeSliderContext["focus"];
}) {
  const [layout, setLayout] = React.useState<LayoutRectangle>();
  const [thumbs, setThumbs] = React.useState<ReadonlyMap<number, ThumbLayout>>(() => new Map());
  const registerThumb = useStableCallback((index: number, thumb?: ThumbLayout) => {
    setThumbs((previous) => {
      const before = previous.get(index);
      if (
        before?.width === thumb?.width &&
        before?.height === thumb?.height &&
        before?.disabled === thumb?.disabled
      ) {
        return previous;
      }
      const next = new Map(previous);
      if (thumb) {
        next.set(index, thumb);
      } else {
        next.delete(index);
      }
      return next;
    });
  });
  const context = React.useMemo(
    () => ({ focus, layout, setLayout, thumbs, registerThumb }),
    [focus, layout, thumbs, registerThumb],
  );
  return <Context.Provider value={context}>{children}</Context.Provider>;
}

export function useNativeSliderLayout() {
  const context = React.useContext(Context);
  if (!context) {
    throw new Error("Base UI: Slider parts must be placed within <Slider.Root>.");
  }
  return context;
}

export function getThumbPosition(
  percent: number,
  controlSize: number,
  thumbSize: number,
  inset: boolean,
) {
  const radius = inset ? Math.min(thumbSize / 2, controlSize / 2) : 0;
  return radius + ((controlSize - 2 * radius) * percent) / 100;
}
`,
);
