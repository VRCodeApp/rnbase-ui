"use client";

import * as React from "react";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { useNativeAnchoredLayout } from "../../../internals/useNativeAnchoredLayout.native";
import type { UseAnchorPositioningSharedParameters } from "../../../internals/useAnchorPositioning.native";
import type {
  PopupInteractionStore,
  ReferenceType,
  UseFloatingOptions,
  UseFloatingReturn,
} from "../types";

export function useBaseUIFloating(
  options: UseFloatingOptions & {
    rootStore: PopupInteractionStore;
    layout?: UseAnchorPositioningSharedParameters | undefined;
  },
): UseFloatingReturn & {
  rootStore: PopupInteractionStore;
  measured: ReturnType<typeof useNativeAnchoredLayout>;
} {
  const { rootStore: store, placement = "bottom", layout = {} } = options;
  const anchor = store.useState("anchor");
  const domReference = store.useState("anchorElement");
  const positioner = store.useState("positionerElement");
  const defaultPopupId = store.useState("defaultPopupId");
  const tree = store.useState("popupTree");
  const open = store.useState("open");
  const [referenceOverride, setReference] = React.useState<ReferenceType | null>(null);
  const [floatingOverride, setFloating] = React.useState<HTMLElement | null>(null);
  const reference = referenceOverride ?? options.elements?.reference ?? anchor;
  const floating = floatingOverride ?? options.elements?.floating ?? positioner;
  const [placementSide, placementAlign] = placement.split("-");
  const measured = useNativeAnchoredLayout({
    ...layout,
    anchor: layout.anchor ?? reference,
    side: layout.side ?? (placementSide as "top" | "bottom" | "left" | "right"),
    align: layout.align ?? (placementAlign as "start" | "end" | undefined) ?? "center",
    active: options.open ?? open,
  });
  const { ref, update } = measured;
  const referenceRef = React.useRef(reference);
  const domReferenceRef = React.useRef(domReference);

  React.useLayoutEffect(() => {
    referenceRef.current = reference;
    domReferenceRef.current = domReference;
    ref.current = floating;
    if (floating != null) {
      update();
    }
  }, [domReference, floating, ref, reference, update]);

  const refs = React.useMemo(
    () => ({
      reference: referenceRef,
      floating: ref,
      domReference: domReferenceRef,
      setReference,
      setFloating,
      setPositionReference: setReference,
    }),
    [ref],
  );
  const elements = React.useMemo(
    () => ({ reference, floating, domReference }),
    [reference, floating, domReference],
  );
  const position = {
    x: (measured.style?.left as number | undefined) ?? 0,
    y: (measured.style?.top as number | undefined) ?? 0,
    placement:
      measured.align === "center"
        ? measured.physicalSide
        : `${measured.physicalSide}-${measured.align}`,
    strategy: "absolute",
    middlewareData: {},
    isPositioned: measured.style != null,
    floatingStyles: measured.style ?? { position: "absolute", left: 0, top: 0, opacity: 0 },
    update,
  } as const;
  const context = {
    ...position,
    refs,
    elements,
    rootStore: store,
    open,
    defaultPopupId,
  };
  const publish = useStableCallback(() => {
    store.context.positioning = context;
    const node = tree?.getNode(store.select("popupNodeId"));
    if (node) {
      node.context = context;
    }
  });
  React.useLayoutEffect(publish);

  return { ...position, refs, elements, context, rootStore: store, measured };
}
