"use client";

import * as React from "react";
import type { LayoutChangeEvent, ViewStyle } from "react-native";
import { useBaseUIFloating } from "../utils/popups/positioning/useFloating";
import type {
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
} from "./useAnchorPositioning.ts";
export { useFloatingRootStore } from "../utils/popups/floating-root/useFloatingRootStore";

type BoundaryTarget = NativeAnchorTarget | React.RefObject<NativeAnchorTarget | null> | NativeRect;
export type Boundary = "clipping-ancestors" | BoundaryTarget | BoundaryTarget[];
export interface UseAnchorPositioningSharedParameters extends Omit<
  SharedPublicParameters,
  "anchor" | "collisionBoundary"
> {
  anchor?: NativePositionerAnchor | undefined;
  collisionBoundary?: Boundary | undefined;
}
export interface UseAnchorPositioningParameters
  extends
    UseAnchorPositioningSharedParameters,
    Omit<SharedParameters, keyof SharedPublicParameters> {}

export interface UseAnchorPositioningReturnValue extends Omit<
  SharedReturnValue,
  "positionerStyles" | "arrowStyles"
> {
  positionerStyles: ViewStyle;
  arrowStyles: ViewStyle;
  onLayout(event: LayoutChangeEvent): void;
}

export function useAnchorPositioning(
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
}
