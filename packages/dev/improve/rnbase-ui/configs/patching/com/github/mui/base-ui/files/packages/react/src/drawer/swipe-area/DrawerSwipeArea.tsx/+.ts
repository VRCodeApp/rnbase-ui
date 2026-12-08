import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove(
        "import from @base-ui/utils/useStableCallback",
        "import from @base-ui/utils/useIsoLayoutEffect",
        "import from @base-ui/utils/owner",
        "import from @base-ui/utils/clamp",
      );
      module.remove(
        "import from ../../internals/useRenderElement",
        "import from ../../internals/types",
        "import from ../../internals/getStateAttributesProps",
        "import from ../../internals/noop",
      );
      module.replace(
        'import { getDisplacement , useSwipeDismiss } from "../../utils/useSwipeDismiss" ;',
        `import { useBaseUiId } from "../../internals/useBaseUiId";

import { useRenderElement } from "../../internals/useRenderElement";

import { useTriggerRegistration } from "../../utils/popups/popupStoreUtils";

import { popupStateMapping } from "../../utils/popups/popupStateMapping";`,
      );
      module.remove(
        'import type { SwipeDirection } from "../../utils/useSwipeDismiss" ;',
        "import from ../../utils/getElementTransform",
        "import from ../popup/DrawerPopupCssVars",
        "import from ../popup/DrawerPopupDataAttributes",
        "import from ../backdrop/DrawerBackdropCssVars",
      );
      module.replace(
        'import type { DrawerSwipeDirection } from "../root/DrawerRootContext" ;',
        `import { isHorizontalDrawer, oppositeDrawerDirection, useNativeDrawerPan } from "../viewport/useNativeDrawerPan.native";
import { getNativeDrawerPopupWidth } from "../viewport/DrawerViewport.native";
import { getNativeDrawerOpeningState } from "../viewport/nativeDrawerBackdropState.native";`,
      );
      module.remove(
        "import from ../../internals/useBaseUiId",
        "import from ../../utils/popups/popupStoreUtils",
        "import from ../provider/DrawerProviderContext",
        "import from ../../utils/popups/event",
      );
      module.replace(
        "import from ./DrawerSwipeAreaDataAttributes",
        'import { swipeDirection as swipeDirectionAttribute } from "./DrawerSwipeAreaDataAttributes";',
      );
      module.replace(
        "const DEFAULT_SWIPE_OPEN_RATIO",
        `import type { DrawerSwipeAreaProps, DrawerSwipeAreaState } from "./DrawerSwipeArea.tsx";

export type { DrawerSwipeAreaProps, DrawerSwipeAreaState } from "./DrawerSwipeArea.tsx";`,
      );
      module.remove(
        "const MIN_SWIPE_START_DISTANCE",
        "const VELOCITY_THRESHOLD",
        "const FALLBACK_SWIPE_OPEN_THRESHOLD",
        "const SWIPE_AREA_OPEN_HOOK",
        "const SWIPE_AREA_CLOSED_HOOK",
        "const SWIPE_AREA_SWIPING_HOOK",
        "const SWIPE_AREA_DISABLED_HOOK",
        "const stateAttributesMapping",
        "const oppositeSwipeDirection",
        "function resolveTouchAction",
      );
      module.signature(
        "export const DrawerSwipeArea",
        `export const DrawerSwipeArea = React.forwardRef(function DrawerSwipeArea(
  componentProps: DrawerSwipeAreaProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) `,
      );
      {
        const body = module.body("export const DrawerSwipeArea");
        body.replace(
          "const { render",
          `const {
    style,
    render,
    className,
    id,
    disabled = false,
    swipeDirection,
    ...elementProps
  } = componentProps;`,
        );
        body.replace("const { swipeDirection", "const root = useDrawerRootContext();");
        body.remove(
          "const providerContext",
          "const [ swipeActive",
          "const swipeAreaRef",
          "const swipeStartEventRef",
          "const openedBySwipeRef",
          "const dragDeltaRef",
          "const closedOffsetRef",
          "const appliedSwipeStylesRef",
          "const swipePopupElementRef",
          "const swipeBackdropElementRef",
          "const popupTransitionRef",
          "const releaseGuardCleanupRef",
          "const swipeAreaId",
          "const registerTrigger",
          "useIsoLayoutEffect ( ( ) => { registerTrigger",
        );
        body.replace(
          "const resetDragDelta",
          `const [swiping, setSwiping] = React.useState(false);

const direction = swipeDirection ?? oppositeDrawerDirection[root.swipeDirection];

const node = React.useRef<HTMLDivElement>(null);

const owner = React.useRef<object>({}).current;

const opening = getNativeDrawerOpeningState(store);

React.useLayoutEffect(() => () => opening.finish(owner), [opening, owner, direction]);

const triggerId = useBaseUiId(id);

const register = useTriggerRegistration(triggerId, store);

React.useLayoutEffect(() => {
    register(node.current);
  }, [register, store, triggerId]);

const pan = useNativeDrawerPan({
    direction,
    enabled: !disabled && !open,
    onMove(distance) {
      setSwiping(true);
      // Mounts the popup under the drag, so an unretained popup can be measured for the release.
      if (store.select("transitionStatus") !== "ending") {
        opening.move(owner, direction, Math.max(0, distance));
      }
    },
    onRelease({ distance, releaseVelocity, event }) {
      const size = isHorizontalDrawer(direction) ? getNativeDrawerPopupWidth(store) : root.popupHeight;
      const preview = opening.getSnapshot();
      const travel = preview?.owner === owner ? (preview.closedOffset ?? size) : size;
      const threshold = travel > 0 ? travel / 2 : 28;
      // Upstream's rule: half the popup, or a release still moving at 0.1 points per millisecond.
      if (distance >= threshold || (distance > 12 && releaseVelocity >= 0.1)) {
        store.setOpen(
          true,
          createChangeEventDetails(
            REASONS.swipe,
            event.nativeEvent as unknown as TouchEvent,
            node.current ?? undefined,
          ),
        );
      }
    },
    onFinish() {
      setSwiping(false);
      opening.finish(owner);
    },
  });`,
        );
        body.remove(
          "const resolvedSwipeDirection",
          "const dismissDirection",
          "const enabled",
          "function disableDismissForSwipe",
          "const enableDismissAfterRelease",
          "function getPopupSize",
          "function resolvePopupSize",
          "function resolveClosedOffset",
          "function resolveSwipeOpenThreshold",
          "function applySwipeMovement",
          "const clearSwipeStyles",
          "function openDrawer",
          "function closeDrawer",
          "function resetSwipeInteractionState",
          "function finishSwipeInteraction",
          "const swipe",
          "const swipePointerProps",
          "const swipeTouchProps",
          "const resetSwipe",
          "useIsoLayoutEffect ( ( ) => { if ( swipeActive",
          "useIsoLayoutEffect ( ( ) => { if ( !",
          "React . useEffect ( ( ) => {",
          "const state",
        );
        body.replace(
          "return",
          `return useRenderElement("div", componentProps, {
    state: { open, swiping, disabled, swipeDirection: direction },
    ref: [forwardedRef, node, register],
    stateAttributesMapping: {
      ...popupStateMapping,
      swipeDirection: (value) => ({ [swipeDirectionAttribute]: value }),
    },
    props: [
      {
        ...pan,
        id: triggerId,
        role: "presentation",
        "aria-hidden": true,
        pointerEvents: open || disabled ? "none" : "auto",
      },
      elementProps,
    ],
  });`,
        );
      }
      module.remove(
        "export interface DrawerSwipeAreaProps",
        "export interface DrawerSwipeAreaState",
      );
    });
  },
});
