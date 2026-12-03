import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.before(
        "import from ./ScrollAreaRoot",
        `import { clamp } from "@base-ui/utils/clamp";

import { MIN_THUMB_SIZE } from "../constants";`,
      );
      module.replace(
        "import from ./ScrollAreaRoot",
        'import type { ScrollAreaRootState, Size } from "./ScrollAreaRoot";',
      );
      module.before(
        "export interface ScrollAreaRootContext",
        `export type Axis = "x" | "y";

export interface ScrollMetrics {
  viewport: number;
  content: number;
  offset: number;
  track: number;
  thickness: number;
}`,
      );
      module.replace(
        "export interface ScrollAreaRootContext",
        `export interface ScrollAreaRootContext {
  state: ScrollAreaRootState;
  cornerSize: Size;
  metrics: Record<Axis, ScrollMetrics>;
  scrolling: Record<Axis, boolean>;
  hovering: boolean;
  direction: "ltr" | "rtl";
  commands: React.RefObject<Partial<Record<Axis, (offset: number, settle?: boolean) => void>>>;
  scrollbarGestures: React.RefObject<Record<Axis, number>>;
  scrollbarDragCounts: Record<Axis, number>;
  changeScrollbarGesture: (axis: Axis, delta: 1 | -1) => void;
  update: (axis: Axis, values: Partial<ScrollMetrics>, isScrollEvent?: boolean) => void;
  beginScroll: (axis: Axis) => void;
  endScroll: (axis: Axis) => void;
  scrollTo: (axis: Axis, offset: number, settle?: boolean) => void;
}`,
      );
      {
        const body = module.body("export function useScrollAreaRootContext");
        body.replace(
          "if ( context ===",
          `if (!context) {
    throw new Error(
      "Base UI: ScrollAreaRootContext is missing. ScrollArea parts must be placed within <ScrollArea.Root>.",
    );
  }`,
        );
      }
      module.after(
        "export function useScrollAreaRootContext",
        `export function getScrollExtent({ viewport, content }: ScrollMetrics) {
  return viewport > 0 ? Math.max(0, content - viewport) : 0;
}

export function getThumbMetrics(metrics: ScrollMetrics) {
  const { viewport, content, offset } = metrics;
  const track = metrics.track || viewport;
  const max = getScrollExtent(metrics);
  if (max === 0) return { length: track, position: 0, travel: 0 };
  const floor = Math.min(MIN_THUMB_SIZE, track);
  const resting = clamp((track * viewport) / content, floor, track);
  const position = clamp(offset, 0, max);
  const overscroll = offset - position;
  const travel = track - resting;
  const length = Math.max(floor, (resting * content) / (content + Math.abs(overscroll)));
  return {
    length,
    position: (position / max) * travel + (overscroll > 0 ? resting - length : 0),
    travel,
  };
}`,
      );
    });
  },
});
