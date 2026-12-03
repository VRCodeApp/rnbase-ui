import { patchPointerCapture } from "#pointer-capture";
import { definePatch, editStatements } from "#patch";

export default definePatch({
  shared(root, file, context) {
    const declaration = patchPointerCapture(
      root,
      file,
      context.edits,
      ["thumb?.setPointerCapture(event.pointerId)", "thumb.releasePointerCapture(event.pointerId)"],
      context.uniqueName,
    );
    if (declaration) context.declarations.push(declaration);
  },
  native(root) {
    return editStatements(root, (module) => {
      module.before(
        "import from @base-ui/utils/useStableCallback",
        'import { clamp } from "@base-ui/utils/clamp";',
      );
      module.replace(
        "import from @base-ui/utils/shadowDom",
        `import { useDirection } from "../../internals/direction-context/DirectionContext";

import type { LayoutChangeEvent, NativeSyntheticEvent } from "react-native";

import { hasNativeScrollAreaWheel } from "../../rn-host";

import { useRenderElement } from "../../internals/useRenderElement";

import { normalizeScrollOffset } from "../../utils/scrollEdges";

import { SCROLL_TIMEOUT } from "../constants";`,
      );
      module.remove("import from ../../internals/types");
      module.replace(
        "import from ./ScrollAreaRootContext",
        `import {
  getScrollExtent,
  ScrollAreaRootContext,
  type Axis,
  type ScrollMetrics,
  type WheelPart,
} from "./ScrollAreaRootContext";`,
      );
      module.remove(
        "import from ../../internals/useRenderElement",
        "import from ../constants",
        "import from ../utils/getOffset",
        "import from ../../utils/styles",
        "import from ../../internals/useBaseUiId",
      );
      module.replace(
        "import from ../../internals/csp-context/CSPContext",
        `import type { ScrollAreaRootProps, ScrollAreaRootState } from "./ScrollAreaRoot.tsx";

export type {
  Coords,
  HiddenState,
  OverflowEdges,
  Size,
  ScrollAreaRootProps,
  ScrollAreaRootState,
} from "./ScrollAreaRoot.tsx";

const EMPTY_METRICS: ScrollMetrics = { viewport: 0, content: 0, offset: 0, track: null, thickness: 0 };`,
      );
      module.remove(
        "import from ./ScrollAreaRootCssVars",
        "import from ../scrollbar/ScrollAreaScrollbarDataAttributes",
        "const DEFAULT_COORDS",
        "const DEFAULT_SIZE",
        "const DEFAULT_OVERFLOW_EDGES",
        "const DEFAULT_HIDDEN_STATE",
        "export type HiddenState",
        "export type OverflowEdges",
        "export type Size",
        "export type Coords",
      );
      module.signature(
        "export const ScrollAreaRoot",
        `export const ScrollAreaRoot = React.forwardRef(function ScrollAreaRoot(
  componentProps: ScrollAreaRootProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) `,
      );
      {
        const body = module.body("export const ScrollAreaRoot");
        body.replace(
          "const { render",
          `const { className, render, style, overflowEdgeThreshold, ...elementProps } = componentProps;

const direction = useDirection();

const [width, setWidth] = React.useState(0);

const [metrics, setMetrics] = React.useState({ x: EMPTY_METRICS, y: EMPTY_METRICS });

const [scrolling, setScrolling] = React.useState({ x: false, y: false });

const [wheelTags, setWheelTags] = React.useState<Partial<Record<WheelPart, number>>>({});

const useWheelHost = hasNativeScrollAreaWheel && render == null;

const registerWheelPart = React.useCallback((part: WheelPart, tag: number | null) => {
    if (tag === null) return undefined;
    setWheelTags((previous) => ({ ...previous, [part]: tag }));
    return () => setWheelTags((previous) =>
      previous[part] === tag ? { ...previous, [part]: 0 } : previous,
    );
  }, []);`,
        );
        body.remove(
          "const { xStart",
          "const rootId",
          "const scrollYTimeout",
          "const scrollXTimeout",
          "const { nonce",
        );
        body.replace(
          "const [ scrollingX",
          `const activeScroll = React.useRef({ x: false, y: false });

const relevantOffset = React.useRef({ x: 0, y: 0 });

const commands = React.useRef<ScrollAreaRootContext["commands"]["current"]>({});

const [scrollbarDragCounts, setScrollbarDragCounts] = React.useState({ x: 0, y: 0 });

// Momentum callbacks can arrive before React commits the responder change.
const scrollbarGestures = React.useRef(scrollbarDragCounts);

const changeScrollbarGesture = useStableCallback((axis: Axis, delta: 1 | -1) => {
    const previous = scrollbarGestures.current;
    const next = { ...previous, [axis]: previous[axis] + delta };
    scrollbarGestures.current = next;
    setScrollbarDragCounts(next);
  });

const xTimeout = useTimeout();

const yTimeout = useTimeout();

const endScroll = useStableCallback((axis: Axis) => {
    activeScroll.current[axis] = false;
    setScrolling((previous) => (previous[axis] ? { ...previous, [axis]: false } : previous));
  });

const beginScroll = useStableCallback((axis: Axis) => {
    activeScroll.current[axis] = true;
    (axis === "x" ? xTimeout : yTimeout).start(SCROLL_TIMEOUT, () => endScroll(axis));
  });

const onScrollAreaWheel = useStableCallback((event: NativeSyntheticEvent<{
    horizontal: boolean;
    trackTag: number;
    viewportTag: number;
  }>) => {
    const { horizontal, trackTag, viewportTag } = event.nativeEvent;
    if (trackTag !== wheelTags[horizontal ? "wheelTrackX" : "wheelTrackY"] ||
        viewportTag !== wheelTags[horizontal ? "wheelViewportX" : "wheelViewportY"]) return;

    const axis = horizontal ? "x" : "y";
    beginScroll(axis);
    setScrolling((previous) => previous[axis] ? previous : { ...previous, [axis]: true });
  });

const update = useStableCallback(
    (axis: Axis, values: Partial<ScrollMetrics>, isScrollEvent = false) => {
      setMetrics((previous) => {
        const before = previous[axis];
        const after = { ...before, ...values };
        return before.viewport === after.viewport &&
          before.content === after.content &&
          before.offset === after.offset &&
          before.track === after.track &&
          before.thickness === after.thickness
          ? previous
          : { ...previous, [axis]: after };
      });
      if (values.offset == null) return;
      const moved = values.offset !== relevantOffset.current[axis];
      relevantOffset.current[axis] = values.offset;
      if (isScrollEvent && moved && activeScroll.current[axis]) {
        setScrolling((previous) => (previous[axis] ? previous : { ...previous, [axis]: true }));
        beginScroll(axis);
      }
    },
  );

const scrollTo = useStableCallback((axis: Axis, offset: number, settle = false) => {
    const target = clamp(offset, 0, getScrollExtent(metrics[axis]));
    if (!settle) {
      beginScroll(axis);
      update(axis, { offset: target }, true);
    }
    commands.current[axis]?.(target, settle);
  });

const threshold =
    typeof overflowEdgeThreshold === "number"
      ? {
          xStart: overflowEdgeThreshold,
          xEnd: overflowEdgeThreshold,
          yStart: overflowEdgeThreshold,
          yEnd: overflowEdgeThreshold,
        }
      : overflowEdgeThreshold;

const maxX = getScrollExtent(metrics.x);

const maxY = getScrollExtent(metrics.y);

const hasOverflowX = maxX > 0;

const hasOverflowY = maxY > 0;

const cornerHidden = !hasOverflowX || !hasOverflowY;

const scrollX = normalizeScrollOffset(metrics.x.offset, maxX);

const scrollY = normalizeScrollOffset(metrics.y.offset, maxY);

const showEdge = (distance: number, key: "xStart" | "xEnd" | "yStart" | "yEnd") =>
    distance > Math.max(0, threshold?.[key] || 0);`,
        );
        body.remove(
          "const [ scrollingY",
          "const [ touchModality",
          "const [ hasMeasuredScrollbar",
          "const [ cornerSize",
          "const [ thumbSize",
          "const [ overflowEdges",
          "const [ hiddenState",
          "const rootRef",
          "const viewportRef",
          "const scrollbarYRef",
          "const scrollbarXRef",
          "const thumbYRef",
          "const thumbXRef",
          "const cornerRef",
          "const activePointerIdRef",
          "const startYRef",
          "const startXRef",
          "const startScrollTopRef",
          "const startScrollLeftRef",
          "const currentOrientationRef",
          "const scrollPositionRef",
          "const savedSnapTypeRef",
          "function startScrolling",
          "const handleScroll",
          "const disableViewportSnap",
          "const handlePointerDown",
          "const handlePointerUp",
          "const handlePointerMove",
          "function handleTouchModalityChange",
          "function handlePointerEnterOrMove",
        );
        body.replace(
          "const state",
          `const state: ScrollAreaRootState = {
    scrolling: scrolling.x || scrolling.y,
    hasOverflowX,
    hasOverflowY,
    overflowXStart: hasOverflowX && showEdge(scrollX, "xStart"),
    overflowXEnd: hasOverflowX && showEdge(maxX - scrollX, "xEnd"),
    overflowYStart: hasOverflowY && showEdge(scrollY, "yStart"),
    overflowYEnd: hasOverflowY && showEdge(maxY - scrollY, "yEnd"),
    cornerHidden,
  };`,
        );
        body.replace(
          "const props",
          `const cornerSize = cornerHidden
    ? { width: 0, height: 0 }
    : { width: metrics.y.thickness || 8, height: metrics.x.thickness || 8 };

function handlePointerHover(event: React.PointerEvent) {
    if (event.nativeEvent.pointerType !== "touch") setHovering(true);
  }`,
        );
        body.replace(
          "const element",
          `const element = useRenderElement(useWheelHost ? "rn-scroll-area-wheel" as "div" : "div", componentProps, {
    ref: forwardedRef,
    state,
    props: [
      {
        role: "presentation",
        ...(useWheelHost && { ...wheelTags, onScrollAreaWheel }),
        style: { position: "relative", direction },
        onLayout(event: LayoutChangeEvent) {
          setWidth(event.nativeEvent.layout.width);
        },
        onPointerEnter: handlePointerHover,
        onPointerOver: handlePointerHover,
        onPointerLeave() {
          setHovering(false);
        },
      },
      elementProps,
    ],
    stateAttributesMapping: scrollAreaStateAttributesMapping,
  });`,
        );
        body.remove("const contextValue");
        body.replace(
          "return",
          `return (
    <ScrollAreaRootContext.Provider
      value={{
        state,
        cornerSize,
        metrics,
        scrolling,
        hovering,
        direction,
        width,
        commands,
        scrollbarGestures,
        scrollbarDragCounts,
        changeScrollbarGesture,
        update,
        beginScroll,
        endScroll,
        scrollTo,
        registerWheelPart: useWheelHost ? registerWheelPart : undefined,
      }}
    >
      {element}
    </ScrollAreaRootContext.Provider>
  );`,
        );
      }
      module.remove("export interface ScrollAreaRootState", "export interface ScrollAreaRootProps");
      module.remove("function normalizeOverflowEdgeThreshold");
    });
  },
});
