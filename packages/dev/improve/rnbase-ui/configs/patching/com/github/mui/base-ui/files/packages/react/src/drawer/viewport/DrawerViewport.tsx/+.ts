import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from react-dom",
        `import { StyleSheet, type GestureResponderEvent, type LayoutChangeEvent } from "react-native";

import { clamp } from "@base-ui/utils/clamp";`,
      );
      module.remove(
        "import from @floating-ui/utils/dom",
        "import from @base-ui/utils/addEventListener",
        "import from @base-ui/utils/owner",
      );
      module.replace(
        "import from @base-ui/utils/useIsoLayoutEffect",
        'import { DialogViewport } from "../../dialog/viewport/DialogViewport";',
      );
      module.remove(
        "import from @base-ui/utils/useStableCallback",
        "import from @base-ui/utils/clamp",
        "import from @base-ui/utils/shadowDom",
      );
      module.replace(
        "import from ../../dialog/viewport/DialogViewport",
        `import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";

import { REASONS } from "../../internals/reasons";`,
      );
      module.remove("import from ../../dialog/viewport/DialogViewportDataAttributes");
      module.before(
        "import from ../root/DrawerRootContext",
        'import { useDrawerProviderContext } from "../provider/DrawerProviderContext";',
      );
      module.replace(
        'import { closestSnapPointIndex , getSnapPointSwipeMovement , useDrawerSnapPoints , } from "../root/useDrawerSnapPoints" ;',
        'import { getSnapPointSwipeMovement, useDrawerSnapPoints } from "../root/useDrawerSnapPoints";',
      );
      module.remove(
        'import type { ResolvedDrawerSnapPoint } from "../root/useDrawerSnapPoints" ;',
        "import from ../provider/DrawerProviderContext",
        'import { getDisplacement , useSwipeDismiss } from "../../utils/useSwipeDismiss" ;',
        'import type { SwipeDirection , UseSwipeDismissProgressDetails } from "../../utils/useSwipeDismiss" ;',
        "import from ../popup/DrawerPopupCssVars",
        "import from ../popup/DrawerPopupDataAttributes",
        "import from ../backdrop/DrawerBackdropCssVars",
        "import from ../content/drawerContentAttribute",
        "import from ../../internals/reasons",
        "import from ../../internals/createBaseUIEventDetails",
      );
      module.replace(
        "import from ../../internals/stateAttributesMapping",
        `import { measureNativeRect, type NativeRect } from "../../internals/useNativeAnchoredLayout.native";

import { getNativeDrawerBackdropState, useNativeDrawerOpening } from "./nativeDrawerBackdropState.native";

import { resolveNativeDrawerSnap } from "./resolveNativeDrawerSnap.native";

import {
  canSwipeFromDrawerTarget,
  markDrawerSwipeIgnoreAncestors,
  drawerTransform,
  isHorizontalDrawer,
  useNativeDrawerPan,
} from "./useNativeDrawerPan.native";

import type { DrawerViewportProps, DrawerViewportState } from "./DrawerViewport.tsx";

export type { DrawerViewportProps, DrawerViewportState } from "./DrawerViewport.tsx";

type DrawerLayout = {
  viewportHeight: number;
  popupWidth: number;
  setPopupWidth(width: number): void;
  setPopupSelections(selections: Set<object>): () => void;
  markPopupTouch(event: GestureResponderEvent): void;
  abandonContact(): void;
  dismissed: boolean;
};

export const NativeDrawerLayoutContext = React.createContext<DrawerLayout | null>(null);

const popupWidths = new WeakMap<object, number>();

export function getNativeDrawerPopupWidth(store: object) {
  return popupWidths.get(store) ?? 0;
}

function containsPoint(bounds: NativeRect, x: number, y: number) {
  return bounds.width > 0 && bounds.height > 0 &&
    x >= bounds.x && x <= bounds.x + bounds.width &&
    y >= bounds.y && y <= bounds.y + bounds.height;
}

function trackPopupEntry(event: GestureResponderEvent, popup: unknown) {
  const { locationX, locationY, pageX, pageY } = event.nativeEvent;
  let viewportBounds: NativeRect | null = null;
  let popupBounds: NativeRect | null = null;
  measureNativeRect(event.currentTarget, (rect) => { viewportBounds = rect; });
  measureNativeRect(popup, (rect) => { popupBounds = rect; });
  return (move: GestureResponderEvent) => {
    if (!viewportBounds || !popupBounds) return false;
    // Convert the viewport-local contact to the same window space as the measured popup.
    // Page-coordinate differences remain valid when the React Native root is offset.
    const x = viewportBounds.x + locationX;
    const y = viewportBounds.y + locationY;
    return containsPoint(viewportBounds, x, y) && !containsPoint(popupBounds, x, y) &&
      containsPoint(popupBounds, x + move.nativeEvent.pageX - pageX, y + move.nativeEvent.pageY - pageY);
  };
}`,
      );
      module.remove(
        'import { findScrollableTouchTarget } from "../../utils/scrollable" ;',
        'import type { ScrollAxis } from "../../utils/scrollable" ;',
        "import from ../../internals/constants",
        "import from ../../utils/getElementAtPoint",
        "import from ../../internals/types",
        "import from ../../internals/useTransitionStatus",
        "import from ../virtual-keyboard-provider/DrawerVirtualKeyboardContext",
        "const MIN_SWIPE_THRESHOLD",
        "const FAST_SWIPE_VELOCITY",
        "const SNAP_VELOCITY_THRESHOLD",
        "const SNAP_VELOCITY_MULTIPLIER",
        "const MAX_SNAP_VELOCITY",
        "const MIN_SWIPE_RELEASE_VELOCITY",
        "const MAX_SWIPE_RELEASE_VELOCITY",
        "const MIN_SWIPE_RELEASE_DURATION_MS",
        "const MAX_SWIPE_RELEASE_DURATION_MS",
        "const MIN_SWIPE_RELEASE_SCALAR",
        "const MAX_SWIPE_RELEASE_SCALAR",
        "const AXIS_LOCK_SLOP",
        "const AXIS_LOCK_BIAS",
        "const DRAWER_CONTENT_SELECTOR",
        "const AXIS_SWIPE_IGNORE_SELECTORS",
        "interface TouchScrollState",
      );
      module.signature(
        "export const DrawerViewport",
        `export const DrawerViewport = React.forwardRef(function DrawerViewport(
  props: DrawerViewportProps,
  ref: React.ForwardedRef<HTMLDivElement>,
) `,
      );
      {
        const body = module.body("export const DrawerViewport");
        body.replace(
          "const { render",
          "const { children, style, render, className, ...elementProps } = props;",
        );
        body.replace(
          "const popupRef",
          `const open = store.useState("open");

const popupElement = store.useState("popupElement");

const nested = store.useState("nested");

const nestedOpen = store.useState("nestedOpenDialogCount") > 0;

const { visualStateStore } = useDrawerProviderContext() ?? {};

const backdropState = getNativeDrawerBackdropState(store);

const preview = useNativeDrawerOpening(store);
const opening = open ? null : preview;`,
        );
        body.remove("const backdropRef");
        body.replace(
          "const { swipeDirection",
          `const {
    swipeDirection,
    snapPoints,
    snapToSequentialPoints,
    frontmostHeight,
    notifyParentSwipingChange,
    notifyParentSwipeProgressChange,
  } = useDrawerRootContext();`,
        );
        body.replace(
          "const providerContext",
          `const [viewportHeight, setViewportHeight] = React.useState(0);

const [popupWidth, setMeasuredPopupWidth] = React.useState(0);

const setPopupWidth = React.useCallback((width: number) => {
    if (width > 0) popupWidths.set(store, width);
    else popupWidths.delete(store);
    setMeasuredPopupWidth(width);
  }, [store]);

const {
    popupHeight,
    activeSnapPoint,
    activeSnapPointOffset,
    resolvedSnapPoints,
    setActiveSnapPoint,
  } = useDrawerSnapPoints(viewportHeight);

const [drag, setDrag] = React.useState<number | null>(null);

// A popup can still hold a style getter from before the responder claimed the gesture.
const liveDrag = React.useRef<number | null>(null);

const [dismissOffset, setDismissOffset] = React.useState<number | null>(null);

const [previousOpen, setPreviousOpen] = React.useState(open);

if (open !== previousOpen) {
    setPreviousOpen(open);
    setDrag(null);
    if (open) {
      setDismissOffset(null);
    }
  }

const frame = useAnimationFrame();

// A pending controlled dismissal belongs to the open cycle that requested it.
React.useLayoutEffect(() => () => frame.cancel(), [frame, open]);

const popupTouches = React.useRef(new WeakSet<GestureResponderEvent["nativeEvent"]>());

const popupSelections = React.useRef<Set<object> | null>(null);

const setPopupSelections = React.useCallback((selections: Set<object>) => {
    popupSelections.current = selections;
    return () => {
      if (popupSelections.current === selections) popupSelections.current = null;
    };
  }, []);

const horizontal = isHorizontalDrawer(swipeDirection);

const startOffset = horizontal ? 0 : (activeSnapPointOffset ?? 0);

const size = horizontal ? popupWidth : popupHeight;

const useSnaps = !horizontal && resolvedSnapPoints.length > 0;

const swiping = open && popupElement != null && drag !== null;

const openingOffset = opening?.closedOffset ?? popupWidth;

const openingProgress = opening && isHorizontalDrawer(opening.direction) && openingOffset > 0 && popupHeight > 0
    ? clamp(opening.distance / openingOffset, 0, 1)
    : 0;

const dismissed = dismissOffset !== null;

const snapOffsets = useSnaps
    ? resolvedSnapPoints.map(({ offset }) => offset).sort((a, b) => a - b)
    : [];

const [minOffset, nextOffset] = snapOffsets;

const trackSnapProgress = nextOffset > minOffset;

const progress = trackSnapProgress
    ? clamp(
        ((activeSnapPointOffset ?? minOffset) + (drag ?? 0) - minOffset) / (nextOffset - minOffset),
        0,
        1,
      )
    : swiping && size > 0
      ? clamp(drag / size, 0, 1)
      : 0;

React.useLayoutEffect(() => {
    const activeProgress = !nested && !dismissed ? (open ? progress : openingProgress) : 0;
    const activeHeight = activeProgress > 0 ? (open ? frontmostHeight : popupHeight) : 0;
    // Nested dismissals feed their parent, while only the outermost drawer drives the provider.
    if (!nested) {
      visualStateStore?.set({
        swipeProgress: activeProgress,
        frontmostHeight: activeHeight,
      });
    }
    backdropState.set(
      swiping || openingProgress > 0,
      dismissed,
      openingProgress > 0 ? 1 - openingProgress : activeProgress,
      openingProgress > 0 ? popupHeight : activeHeight,
    );
  }, [
    backdropState,
    dismissed,
    frontmostHeight,
    nested,
    open,
    openingProgress,
    popupHeight,
    progress,
    swiping,
    visualStateStore,
  ]);

React.useLayoutEffect(
    () => () => {
      if (!nested) {
        visualStateStore?.set({ swipeProgress: 0, frontmostHeight: 0 });
      }
      backdropState.set(false, false, 0, 0);
    },
    [backdropState, nested, visualStateStore],
  );

const nestedSwiping = open && swiping && progress > 0;

React.useLayoutEffect(() => {
    notifyParentSwipingChange?.(nestedSwiping);
  }, [notifyParentSwipingChange, nestedSwiping]);

React.useLayoutEffect(() => {
    notifyParentSwipeProgressChange?.(open && swiping ? progress : 0);
  }, [notifyParentSwipeProgressChange, open, progress, swiping]);

React.useLayoutEffect(() => {
    if (!notifyParentSwipeProgressChange && !notifyParentSwipingChange) return undefined;
    const clear = () => {
      notifyParentSwipeProgressChange?.(0);
      notifyParentSwipingChange?.(false);
    };
    let wasOpen = store.select("open");
    const unsubscribe = store.subscribe(({ open: nextOpen }) => {
      // A controlled close is published during root layout. Clear ownership in
      // that commit, before the viewport's subscribed render and passive cleanup.
      if (wasOpen && !nextOpen) clear();
      wasOpen = nextOpen;
    });
    return () => {
      unsubscribe();
      clear();
    };
  }, [notifyParentSwipeProgressChange, notifyParentSwipingChange, store]);

const pan = useNativeDrawerPan({
    selectionPopup: open ? popupElement : null,
    direction: swipeDirection,
    enabled: open && popupElement != null && !nestedOpen && !dismissed,
    allowReverse: useSnaps,
    canStart(event) {
      markDrawerSwipeIgnoreAncestors(event);
      if (!canSwipeFromDrawerTarget(event, horizontal)) return false;
      if (event.target == null || popupTouches.current.has(event.nativeEvent)) return true;
      // A touch delivered to an outside control or ScrollView keeps its original owner.
      if (event.target !== event.currentTarget || popupSelections.current?.size) return false;
      const entered = trackPopupEntry(event, popupElement);
      return (move) =>
        store.select("popupElement") === popupElement && !popupSelections.current?.size && entered(move);
    },
    onMove(distance) {
      const movement = useSnaps
        ? getSnapPointSwipeMovement(startOffset, distance)
        : Math.max(0, distance);
      liveDrag.current = movement;
      setDrag(movement);
    },
    onRelease({ distance, velocity, releaseVelocity, attributed, event }) {
      if (!horizontal && snapPoints?.length && popupHeight <= 0) {
        return;
      }
      const nativeEvent = event.nativeEvent as unknown as TouchEvent;
      if (useSnaps) {
        const point = resolveNativeDrawerSnap(
          resolvedSnapPoints,
          startOffset,
          popupHeight,
          snapToSequentialPoints,
          distance,
          velocity,
          releaseVelocity,
          attributed,
        );
        const snapDetails = createChangeEventDetails(REASONS.swipe, nativeEvent);
        setActiveSnapPoint(point?.value ?? null, snapDetails);
        if (point || snapDetails.isCanceled) {
          return;
        }
      } else if (distance <= 0 || (velocity < 0.5 && distance <= Math.max(10, size * 0.5))) {
        return;
      }

      const details = createChangeEventDetails(REASONS.swipe, nativeEvent);
      const restore = () => {
        if (useSnaps) {
          setActiveSnapPoint(activeSnapPoint, createChangeEventDetails(REASONS.swipe, nativeEvent));
        }
        setDismissOffset(null);
      };
      setDismissOffset(size || startOffset + distance);
      store.setOpen(false, details);
      if (details.isCanceled) {
        restore();
      } else if (store.select("open")) {
        // Give a controlled parent one frame to commit the request before restoring the snap.
        frame.request(() => {
          if (store.select("open")) {
            restore();
          }
        });
      }
    },
    onFinish() {
      liveDrag.current = null;
      setDrag(null);
    },
  });`,
        );
        body.remove(
          "const { snapPoints",
          "const open",
          "const mounted",
          "const nested",
          "const nestedOpenDrawerCount",
          "const viewportElement",
          "const popupElementState",
          "const visualStateStore",
          "const nestedDrawerOpen",
          "const scrollAxis",
          "const isVerticalScrollAxis",
          "const crossScrollAxis",
          "const [ swipeRelease",
          "const pendingSwipeCloseSnapPointRef",
          "const resetSwipeRef",
          "const controlledDismissFrame",
          "const swipingRef",
          "const nestedSwipeActiveRef",
          "const lastPointerTypeRef",
          "const ignoreNextTouchStartFromPenRef",
          "const ignoreTouchSwipeRef",
          "const touchScrollStateRef",
          "const virtualKeyboard",
          "const snapPointRange",
          "const snapPointProgress",
          "const swipeDirections",
          "const setSwipeDismissed",
          "const clearSwipeRelease",
          "useIsoLayoutEffect ( ( ) => { backdropRef",
          "const finishNestedSwipe",
          "const applySwipeProgress",
          "function resolveSwipeRelease",
          "function updateNestedSwipeActive",
        );
        body.replace(
          "const swipe",
          `const swipe = {
    swiping,
    swipeStrength: null,
    getDragStyles() {
      const movement = open ? liveDrag.current ?? 0 : 0;
      // Retained exits can receive fresh layout before they are removed.
      const offset = dismissOffset === null ? startOffset + movement : size || dismissOffset;
      return { transform: drawerTransform(swipeDirection, offset) } as unknown as React.CSSProperties;
    },
    setSwipeDismissed: (value: boolean) => setDismissOffset(value ? size : null),
  };`,
        );
        body.replace(
          "const swipePointerProps",
          `const { onTouchStart, ...viewportElementProps } = elementProps;

const viewportProps = mergeProps<"div">(
    viewportElementProps,
    {
      ...pan,
      ...(opening ? { hidden: false } : undefined),
      pointerEvents: open ? "box-none" : "none",
      onLayout(event: LayoutChangeEvent) {
        setViewportHeight(event.nativeEvent.layout.height);
      },
    },
    { onTouchStart },
  );

const viewportStyle =
    typeof style === "function"
      ? (state: DrawerViewportState) => [StyleSheet.absoluteFill, style(state)]
      : [StyleSheet.absoluteFill, style];`,
        );
        body.remove(
          "const swipeTouchProps",
          "const { moveNative",
          "resetSwipeRef . current",
          "React . useEffect ( ( ) => {",
          "useIsoLayoutEffect ( ( ) => { if ( ! snapPointRange",
          "useIsoLayoutEffect ( ( ) => { if ( ! notifyParentSwipeProgressChange",
          "useIsoLayoutEffect ( ( ) => { if ( open",
          "useIsoLayoutEffect ( ( ) => { const",
          "const swipeProviderValue",
          "function resetTouchSwipeState",
          "function resetTouchTrackingState",
          "function handlePointerEnd",
        );
        body.replace(
          "return",
          `return (
    <DialogViewport
      ref={ref}
      render={render}
      className={className}
      style={viewportStyle}
      {...viewportProps}
      data-nested-dialog-open={undefined}
    >
      <NativeDrawerLayoutContext.Provider
        value={{
          viewportHeight,
          popupWidth,
          setPopupWidth,
          setPopupSelections,
          dismissed,
          markPopupTouch: (event) => popupTouches.current.add(event.nativeEvent),
          abandonContact: pan.onTouchCancel,
        }}
      >
        <DrawerViewportContext.Provider value={swipe}>{children}</DrawerViewportContext.Provider>
      </NativeDrawerLayoutContext.Provider>
    </DialogViewport>
  );`,
        );
      }
      module.remove("export interface DrawerViewportState", "export interface DrawerViewportProps");
      module.remove(
        "function setBackdropSwipingAttribute",
        "function isSwipeIgnoredTarget",
        "function isDrawerContentTarget",
        "function getBaseSwipeSize",
        "function getBaseSwipeThreshold",
        "function isRangeInput",
        "function isTextSelectionControl",
        "function hasExpandedSelectionWithinTarget",
        "function shouldIgnoreSwipeForTextSelection",
        "function isEventOnRangeInput",
        "function isReactTouchEventOnRangeInput",
        "function updateTouchScrollPosition",
        "function shouldYieldTouchMove",
        "function hasScrollableContentOnAxis",
        "function getScrollMetrics",
        "function isAtSwipeStartEdge",
        "function canSwipeFromScrollEdgeOnMove",
        "function shouldDismissFromStartEdge",
      );
    });
  },
});
