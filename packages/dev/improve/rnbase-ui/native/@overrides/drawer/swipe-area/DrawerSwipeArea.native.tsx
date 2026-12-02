"use client";

import * as React from "react";
import { useDialogRootContext } from "../../dialog/root/DialogRootContext";
import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";
import { REASONS } from "../../internals/reasons";
import { useBaseUiId } from "../../internals/useBaseUiId";
import { useRenderElement } from "../../internals/useRenderElement";
import { useTriggerRegistration } from "../../utils/popups/popupStoreUtils";
import { popupStateMapping } from "../../utils/popups/popupStateMapping";
import { useDrawerRootContext } from "../root/DrawerRootContext";
import { oppositeDrawerDirection, useNativeDrawerPan } from "../viewport/useNativeDrawerPan.native";
import { swipeDirection as swipeDirectionAttribute } from "./DrawerSwipeAreaDataAttributes";
import type { DrawerSwipeAreaProps, DrawerSwipeAreaState } from "./DrawerSwipeArea.tsx";

export type { DrawerSwipeAreaProps, DrawerSwipeAreaState } from "./DrawerSwipeArea.tsx";

export const DrawerSwipeArea = React.forwardRef(function DrawerSwipeArea(
  componentProps: DrawerSwipeAreaProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    style,
    render,
    className,
    id,
    disabled = false,
    swipeDirection,
    ...elementProps
  } = componentProps;
  const store = useDialogRootContext();
  const root = useDrawerRootContext();
  const open = store.useState("open");
  const [swiping, setSwiping] = React.useState(false);
  const direction = swipeDirection ?? oppositeDrawerDirection[root.swipeDirection];
  const node = React.useRef<HTMLDivElement>(null);
  const triggerId = useBaseUiId(id);
  const register = useTriggerRegistration(triggerId, store);
  const pan = useNativeDrawerPan({
    direction,
    enabled: !disabled && !open,
    onMove() {
      setSwiping(true);
    },
    onRelease({ distance, velocity, event }) {
      if (distance >= 28 || (distance > 12 && velocity >= 0.5)) {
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
    },
  });
  return useRenderElement("div", componentProps, {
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
  });
});

export namespace DrawerSwipeArea {
  export type Props = DrawerSwipeAreaProps;
  export type State = DrawerSwipeAreaState;
}
