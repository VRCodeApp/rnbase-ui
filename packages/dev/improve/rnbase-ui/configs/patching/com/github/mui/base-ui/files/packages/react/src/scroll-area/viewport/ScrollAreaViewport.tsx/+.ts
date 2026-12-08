import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @base-ui/utils/useIsoLayoutEffect",
        `import { useMergedRefs } from "@base-ui/utils/useMergedRefs";

import { findNodeHandle, Platform } from "react-native";

import type {
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  ScrollViewProps,
} from "react-native";

import { host } from "../../rn-host";

import { useRenderElement } from "../../internals/useRenderElement";`,
      );
      module.remove(
        "import from @base-ui/utils/platform",
        "import from @base-ui/utils/useTimeout",
        "import from @base-ui/utils/empty",
        "import from ../../internals/types",
      );
      module.replace(
        "import from ../root/ScrollAreaRootContext",
        `import {
  getScrollExtent,
  useScrollAreaRootContext,
  type Axis,
  type ScrollMetrics,
} from "../root/ScrollAreaRootContext";`,
      );
      module.before(
        "import from ./ScrollAreaViewportContext",
        'import { scrollAreaStateAttributesMapping } from "../root/stateAttributes";',
      );
      module.replace(
        "import from ../../internals/useRenderElement",
        `import type {
  ScrollAreaViewportProps as WebProps,
  ScrollAreaViewportState,
} from "./ScrollAreaViewport.tsx";

export type { ScrollAreaViewportState } from "./ScrollAreaViewport.tsx";

type NativeScrollProps = Omit<ScrollViewProps, "style">;

type ScrollInstance = React.ComponentRef<typeof ScrollView>;

export interface ScrollAreaViewportProps
  extends
    Omit<WebProps, keyof NativeScrollProps | "onScroll" | "render" | "ref">,
    NativeScrollProps {
  render?:
    | React.ReactElement
    | ((
        props: ScrollViewProps & { ref?: React.Ref<ScrollInstance> },
        state: ScrollAreaViewportState,
      ) => React.ReactElement);
}

const ScrollHost = host("rn-scroll-view");

type ScrollEvent = NativeSyntheticEvent<NativeScrollEvent>;

function getScrollbarSnapOffset(offset: number, metrics: ScrollMetrics, policy: ScrollViewProps) {
  const max = getScrollExtent(metrics);
  const clampOffset = (value: number) => clamp(value, 0, max);
  const { snapToOffsets, snapToInterval, pagingEnabled, snapToStart, snapToEnd, snapToAlignment } = policy;
  if (snapToOffsets?.length) {
    if (
      (snapToStart === false && offset <= snapToOffsets[0]) ||
      (snapToEnd === false && offset >= snapToOffsets[snapToOffsets.length - 1])
    ) {
      return offset;
    }
    let nearest = offset < max / 2 ? 0 : max;
    for (const stop of snapToOffsets) {
      const candidate = clampOffset(stop);
      const distance = Math.abs(candidate - offset);
      const nearestDistance = Math.abs(nearest - offset);
      if (distance < nearestDistance || (distance === nearestDistance && candidate > nearest)) {
        nearest = candidate;
      }
    }
    return nearest;
  }
  // Non-start alignments and automatic child snapping differ across the native hosts.
  if (snapToAlignment && snapToAlignment !== "start") return offset;
  const interval = snapToInterval || (pagingEnabled ? metrics.viewport : 0);
  return interval > 0 ? clampOffset(Math.round(offset / interval) * interval) : offset;
}`,
      );
      module.remove(
        "import from ../../internals/direction-context/DirectionContext",
        "import from ../utils/getOffset",
        "import from ../constants",
        "import from ../../utils/styles",
        "import from ../root/stateAttributes",
        "import from ../root/ScrollAreaRoot",
        "import from ../../utils/scrollEdges",
        "import from ../../utils/getFiniteAnimations",
        "import from ./ScrollAreaViewportCssVars",
        "import from ../scrollbar/ScrollAreaScrollbarCssVars",
        "const OVERFLOW_EDGE_VARS",
        "let scrollAreaOverflowVarsRegistered",
        "function removeCSSVariableInheritance",
      );
      module.signature(
        "export const ScrollAreaViewport",
        `export const ScrollAreaViewport = React.forwardRef(function ScrollAreaViewport(
  componentProps: ScrollAreaViewportProps,
  forwardedRef: React.ForwardedRef<ScrollInstance>,
) `,
      );
      {
        const body = module.body("export const ScrollAreaViewport");
        body.replace(
          "const { render",
          `const {
    children,
    horizontal,
    className,
    render,
    style,
    contentOffset,
    contentContainerStyle,
    onScroll,
    onContentSizeChange,
    onScrollBeginDrag,
    onMomentumScrollBegin,
    onMomentumScrollEnd,
    onScrollEndDrag,
    scrollEnabled,
    pagingEnabled,
    snapToInterval,
    snapToOffsets,
    nestedScrollEnabled = true,
    ...elementProps
  } = componentProps;

const { commands, direction, metrics, scrollbarGestures, scrollbarDragCounts, update, beginScroll, endScroll, state, registerWheelPart } =
    useScrollAreaRootContext();

const twoAxes = horizontal === undefined;

const outerAxis: Axis = horizontal ? "x" : "y";

const x = React.useRef<ScrollInstance>(null);

const y = React.useRef<ScrollInstance>(null);

const gestures = React.useRef({ x: false, y: false });

// A custom ScrollView can deliver a deferred measurement after this binding is replaced.
const measurements = React.useMemo(() => ({ active: true }), [horizontal]);

const pendingScrollbarSnap = React.useRef<{ axis: Axis; offset: number } | null>(null);

const wheelXRef = React.useCallback((node: ScrollInstance | null) => {
    if (node) return registerWheelPart?.("wheelViewportX", findNodeHandle(node.getNativeScrollRef?.() ?? null));
  }, [registerWheelPart]);

const wheelYRef = React.useCallback((node: ScrollInstance | null) => {
    if (node) return registerWheelPart?.("wheelViewportY", findNodeHandle(node.getNativeScrollRef?.() ?? null));
  }, [registerWheelPart]);

const xRef = useMergedRefs(x, registerWheelPart ? wheelXRef : null);

const yRef = useMergedRefs(y, registerWheelPart ? wheelYRef : null);

const attachedRef = useMergedRefs(forwardedRef, outerAxis === "x" ? xRef : yRef);

// A viewport with nothing to scroll stays out of the tab order. Stock Android ScrollViews
// take Tab regardless of their focus props, so the wheel host removes them from traversal.
const { tabIndex, focusable } = elementProps as { tabIndex?: number; focusable?: boolean };
const ownTabIndex = tabIndex ?? (focusable === undefined ? undefined : focusable ? 0 : -1);
const skipsTab = (axis: Axis) => {
  if (ownTabIndex !== undefined && (ownTabIndex < 0 || axis === outerAxis)) return ownTabIndex < 0;
  return scrollEnabled === false || !(axis === "x" ? state.hasOverflowX : state.hasOverflowY);
};
const skipX = (twoAxes || outerAxis === "x") && skipsTab("x");
const skipY = outerAxis === "y" && skipsTab("y");

React.useLayoutEffect(() => {
  if (!skipX) return undefined;
  return registerWheelPart?.("untabbableViewportX", findNodeHandle(x.current?.getNativeScrollRef?.() ?? null));
}, [measurements, registerWheelPart, skipX]);

React.useLayoutEffect(() => {
  if (!skipY) return undefined;
  return registerWheelPart?.("untabbableViewportY", findNodeHandle(y.current?.getNativeScrollRef?.() ?? null));
}, [measurements, registerWheelPart, skipY]);

const physicalRtlX = Platform.OS === "android" && direction === "rtl";

const moveX = useStableCallback((offset: number, settle = false) => {
    if (settle) {
      pendingScrollbarSnap.current = { axis: "x", offset };
      return;
    }
    const target = physicalRtlX ? getScrollExtent(metrics.x) - offset : offset;
    x.current?.scrollTo({ x: target, animated: false });
  });

const moveY = useStableCallback((offset: number, settle = false) => {
    if (settle) {
      pendingScrollbarSnap.current = { axis: "y", offset };
      return;
    }
    y.current?.scrollTo({ y: offset, animated: false });
  });

React.useLayoutEffect(() => {
    measurements.active = true;
    if (twoAxes || horizontal) commands.current.x = moveX;
    else update("x", { content: 0, viewport: 0, offset: 0 });
    if (!horizontal) commands.current.y = moveY;
    else update("y", { content: 0, viewport: 0, offset: 0 });
    return () => {
      measurements.active = false;
      if (commands.current.x === moveX) {
        delete commands.current.x;
        gestures.current.x = false;
        endScroll("x");
        update("x", { content: 0, viewport: 0, offset: 0 });
      }
      if (commands.current.y === moveY) {
        delete commands.current.y;
        gestures.current.y = false;
        endScroll("y");
        update("y", { content: 0, viewport: 0, offset: 0 });
      }
    };
  }, [commands, endScroll, horizontal, measurements, moveX, moveY, twoAxes, update]);

const updateScroll = useStableCallback((axis: Axis, event: ScrollEvent) => {
    const { contentOffset, contentSize, layoutMeasurement, responderIgnoreScroll } =
      event.nativeEvent;
    // The iOS Fabric event identifies user-initiated scrolling even after
    // UIKit consumes the touch. Android uses this flag for responder transfer.
    const hasNativeModality = Platform.OS === "ios" && responderIgnoreScroll !== undefined;
    if (hasNativeModality && !responderIgnoreScroll) beginScroll(axis);
    const dimension = axis === "x" ? "width" : "height";
    const content = contentSize?.[dimension] ?? metrics[axis].content;
    const viewport = layoutMeasurement?.[dimension] ?? metrics[axis].viewport;
    const offset =
      axis === "x" && physicalRtlX
        ? Math.max(0, content - viewport) - contentOffset.x
        : contentOffset[axis];
    update(
      axis,
      { offset, content, viewport },
      gestures.current[axis] || !hasNativeModality || !responderIgnoreScroll,
    );
    onScroll?.(event);
  });

function scrollProps(axis: Axis): ScrollViewProps {
    return {
      horizontal: axis === "x",
      nestedScrollEnabled,
      scrollEnabled,
      showsHorizontalScrollIndicator: false,
      showsVerticalScrollIndicator: false,
      scrollEventThrottle: 16,
      ...(contentOffset && {
        contentOffset: axis === "x" ? { x: contentOffset.x, y: 0 } : { x: 0, y: contentOffset.y },
      }),
      onLayout(event) {
        if (!measurements.active) return;
        const { width, height } = event.nativeEvent.layout;
        update(axis, { viewport: axis === "x" ? width : height });
      },
      onContentSizeChange(width, height) {
        if (!measurements.active) return;
        update(axis, { content: axis === "x" ? width : height });
        if (axis === outerAxis) onContentSizeChange?.(width, height);
      },
      onScroll(event) {
        updateScroll(axis, event);
      },
      onScrollBeginDrag(event) {
        if (pendingScrollbarSnap.current?.axis === axis) pendingScrollbarSnap.current = null;
        gestures.current[axis] = true;
        beginScroll(axis);
        onScrollBeginDrag?.(event);
      },
      onScrollEndDrag(event) {
        gestures.current[axis] = false;
        onScrollEndDrag?.(event);
      },
      onMomentumScrollBegin(event) {
        gestures.current[axis] = true;
        beginScroll(axis);
        onMomentumScrollBegin?.(event);
      },
      onMomentumScrollEnd(event) {
        // iOS Fabric emits a momentum end for each non-animated scrollTo call.
        const scrollbarCommandEnded =
          Platform.OS === "ios" &&
          event.nativeEvent.responderIgnoreScroll === true &&
          scrollbarGestures.current[axis] > 0;
        if (!scrollbarCommandEnded) {
          gestures.current[axis] = false;
          endScroll(axis);
        }
        onMomentumScrollEnd?.(event);
      },
    };
  }

const inner = twoAxes ? (
    <ScrollHost
      {...scrollProps("x")}
      ref={xRef}
      style={{ flexGrow: 0, flexShrink: 0, direction }}
      contentContainerStyle={[{ minWidth: "100%" }, contentContainerStyle]}
    >
      {children}
    </ScrollHost>
  ) : (
    children
  );`,
        );
        body.remove(
          "const { viewportRef",
          "const direction",
          "const programmaticScrollRef",
          "const lastMeasuredViewportMetricsRef",
          "const scrollEndTimeout",
          "const waitForAnimationsTimeout",
          "const computeThumbPosition",
          "useIsoLayoutEffect ( ( ) => { removeCSSVariableInheritance",
          "useIsoLayoutEffect ( ( ) => { queueMicrotask",
          "useIsoLayoutEffect ( ( ) => { if",
          "useIsoLayoutEffect ( ( ) => { const",
          "function handleUserInteraction",
          "const props",
        );
        body.replace(
          "const element",
          `const element = useRenderElement("rn-scroll-view" as "div", componentProps, {
    ref: attachedRef,
    state,
    props: [
      {
        ...scrollProps(outerAxis),
        ...(scrollbarDragCounts[outerAxis] > 0
          ? { pagingEnabled: false }
          : { pagingEnabled, snapToInterval, snapToOffsets }),
        style: { direction },
        children: inner,
        contentContainerStyle: twoAxes ? undefined : contentContainerStyle,
      },
      elementProps,
    ],
    stateAttributesMapping: scrollAreaStateAttributesMapping,
  });

// A ScrollView command bypasses the native end-of-drag snap calculation.
React.useLayoutEffect(() => {
    const pending = pendingScrollbarSnap.current;
    if (!pending) return;
    pendingScrollbarSnap.current = null;
    if (pending.axis !== outerAxis || scrollbarDragCounts[outerAxis] > 0 || !React.isValidElement<ScrollViewProps>(element)) {
      return;
    }
    const policy = element.props;
    // A replacement host can intentionally change or consume the public policy.
    if (policy.snapToOffsets !== snapToOffsets || policy.snapToInterval !== snapToInterval ||
        policy.pagingEnabled !== pagingEnabled) {
      return;
    }
    const target = getScrollbarSnapOffset(pending.offset, metrics[outerAxis], policy);
    if (target !== pending.offset) (outerAxis === "x" ? moveX : moveY)(target);
  });`,
        );
        body.remove("const contextValue");
        body.replace(
          "return",
          "return <ScrollAreaViewportContext.Provider value>{element}</ScrollAreaViewportContext.Provider>;",
        );
      }
      module.remove(
        "export interface ScrollAreaViewportProps",
        "export interface ScrollAreaViewportState",
      );
      module.replace(
        "export namespace ScrollAreaViewport",
        `export namespace ScrollAreaViewport {
  export type State = ScrollAreaViewportState;
  export type Props = ScrollAreaViewportProps;
}`,
      );
      module.remove(
        "function getHiddenState",
        "function pickState",
        "function applyOverscrollThumb",
      );
    });
  },
});
