"use client";

import * as React from "react";
import type { PointerEvent } from "react-native";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { measureNativeRect } from "../../../internals/useNativeAnchoredLayout.native";
import type { PopupInteractionStore, ReferenceType } from "../types";
import type { UseClientPointProps } from "./useClientPoint.ts";

export type { UseClientPointProps } from "./useClientPoint.ts";

export function useClientPoint(
  store: PopupInteractionStore,
  { enabled = true, axis = "both" }: UseClientPointProps = {},
) {
  const point = React.useRef<{ x: number; y: number } | null>(null);
  const reference = React.useMemo(
    () => ({
      measureInWindow(receive: (x: number, y: number, width: number, height: number) => void) {
        measureNativeRect(store.select("anchorElement"), (anchor) => {
          const cursor = point.current;
          if (!cursor && !anchor) {
            return;
          }
          receive(
            axis === "y" ? (anchor?.x ?? 0) : (cursor?.x ?? anchor?.x ?? 0),
            axis === "x" ? (anchor?.y ?? 0) : (cursor?.y ?? anchor?.y ?? 0),
            axis === "y" ? (anchor?.width ?? 0) : 0,
            axis === "x" ? (anchor?.height ?? 0) : 0,
          );
        });
      },
    }),
    [axis, store],
  );
  const onPointerMove = useStableCallback((event: PointerEvent) => {
    const { pageX, pageY, pointerType } = event.nativeEvent;
    if (pointerType !== "touch") {
      point.current = { x: pageX, y: pageY };
      if (store.select("anchor") !== reference) {
        store.set("anchorOverride", reference as unknown as ReferenceType);
      }
    }
  });
  return React.useMemo(() => {
    const props = { onPointerMove };
    return enabled ? { reference: props, trigger: props } : {};
  }, [enabled, onPointerMove]);
}
