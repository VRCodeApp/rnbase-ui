import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        'import { getSide , getAlignment , getSideAxis } from "@floating-ui/utils" ;',
        'import type { LayoutChangeEvent, ViewStyle } from "react-native";',
      );
      module.remove(
        'import type { Rect } from "@floating-ui/utils" ;',
        "import from @base-ui/utils/owner",
        "import from @base-ui/utils/useIsoLayoutEffect",
        "import from @base-ui/utils/useValueAsRef",
        "import from @base-ui/utils/useStableCallback",
        'import { autoUpdate , flip , limitShift , offset , shift as floatingShift , size , } from "@floating-ui/react-dom" ;',
        'import type { Placement , VirtualElement , Padding , Side as PhysicalSide , MiddlewareState , AutoUpdateOptions , Middleware , } from "@floating-ui/react-dom" ;',
        "import from ../utils/popups/types",
      );
      module.replace(
        "import from ./direction-context/DirectionContext",
        `import type {
  NativeAnchorTarget,
  NativePositionerAnchor,
  NativeRect,
} from "./useNativeAnchoredLayout.native";

import type {
  UseAnchorPositioningParameters as SharedParameters,
  UseAnchorPositioningReturnValue as SharedReturnValue,
  UseAnchorPositioningSharedParameters as SharedPublicParameters,
} from "./useAnchorPositioning.ts";

export type {
  Align,
  CollisionAvoidance,
  OffsetFunction,
  Side,
  PositioningInteractionStore,
  FloatingRootStore,
  UseFloatingRootStoreOptions,
} from "./useAnchorPositioning.ts";`,
      );
      module.remove(
        "import from ../utils/popups/positioning/arrow",
        "import from ../utils/popups/positioning/hideMiddleware",
        "import from ../utils/popups/positioning/adaptiveOriginConstants",
        "import from ../utils/popups/positioning/CommonPositionerCssVars",
      );
      module.replace(
        "export type { UseFloatingRootStoreOptions",
        "type BoundaryTarget = NativeAnchorTarget | React.RefObject<NativeAnchorTarget | null> | NativeRect;",
      );
      module.remove(
        "export type { FloatingRootStore",
        "export type { PositioningInteractionStore",
        "const AVAILABLE_WIDTH_VAR",
        "const AVAILABLE_HEIGHT_VAR",
        "function getLogicalSide",
        "function getOffsetData",
        "export type Side",
        "export type Align",
      );
      module.replace(
        "export type Boundary",
        'export type Boundary = "clipping-ancestors" | BoundaryTarget | BoundaryTarget[];',
      );
      module.remove(
        "export type OffsetFunction",
        "interface SideFlipMode",
        "interface SideShiftMode",
        "export type CollisionAvoidance",
        "export function useAnchorPositioning",
        "function isRef",
      );
      module.replace(
        "export interface UseAnchorPositioningSharedParameters",
        `export interface UseAnchorPositioningSharedParameters extends Omit<
  SharedPublicParameters,
  "anchor" | "collisionBoundary"
> {
  anchor?: NativePositionerAnchor | undefined;
  collisionBoundary?: Boundary | undefined;
}`,
      );
      module.replace(
        "export interface UseAnchorPositioningParameters",
        `export interface UseAnchorPositioningParameters
  extends
    UseAnchorPositioningSharedParameters,
    Omit<SharedParameters, keyof SharedPublicParameters> {
  transformOrigin?: { direction?: "ltr" | "rtl" | undefined } | undefined;
}`,
      );
      module.replace(
        "export interface UseAnchorPositioningReturnValue",
        `export interface UseAnchorPositioningReturnValue extends Omit<
  SharedReturnValue,
  "positionerStyles" | "arrowStyles"
> {
  availableSize: import("../utils/popups/positioning/NativePopupAvailableSize.native").NativePopupAvailableSize | undefined;
  positionerStyles: ViewStyle;
  arrowStyles: ViewStyle;
  onLayout(event: LayoutChangeEvent): void;
}`,
      );
      module.after(
        "export interface UseAnchorPositioningReturnValue",
        `export function useAnchorPositioning(
  params: UseAnchorPositioningParameters,
): UseAnchorPositioningReturnValue {
  const { interactionStore, mounted } = params;
  const position = useBaseUIFloating({
    rootStore: interactionStore,
    open: mounted,
    layout: params,
  });
  const { measured } = position;

  React.useLayoutEffect(() => {
    if (!mounted) {
      interactionStore.clearPositioning();
    }
  }, [interactionStore, mounted]);

  return {
    availableSize: measured.availableSize,
    positionerStyles: position.floatingStyles,
    arrowStyles: measured.arrowStyle ?? {},
    arrowRef: measured.arrowRef,
    arrowUncentered: measured.arrowUncentered,
    side: measured.side,
    align: measured.align,
    physicalSide: measured.physicalSide,
    anchorHidden: measured.anchorHidden,
    refs: position.refs,
    context: position.context,
    isPositioned: position.isPositioned,
    update: position.update,
    onLayout: measured.onLayout,
  };
}`,
      );
    });
  },
});
