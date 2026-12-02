"use client";
import * as React from "react";
import { useMergedRefs } from "@base-ui/utils/useMergedRefs";
import { useCompositeRootContext } from "../root/CompositeRootContext";
import type { NativeCompositeItemMetadata } from "../root/useCompositeRoot.native";
import { useCompositeListItem } from "../list/useCompositeListItem";
import type { UseCompositeItemParameters } from "./useCompositeItem.ts";
import type { HTMLProps } from "../../types";

export type { UseCompositeItemParameters } from "./useCompositeItem.ts";

export function useCompositeItem<M>(
  params: UseCompositeItemParameters<M> & { enabled?: boolean } = {},
): {
  compositeProps: HTMLProps;
  compositeRef: React.RefCallback<HTMLElement | null>;
  index: number;
} {
  const context = useCompositeRootContext(true);
  const { ref, index } = useCompositeListItem(params);
  const itemRef = React.useRef<HTMLElement | null>(null);
  const enabled = params.enabled ?? true;
  const compositeRef = useMergedRefs(enabled ? ref : undefined, itemRef);
  const isHighlighted = index >= 0 && context?.highlightedIndex === index;
  const metadata = params.metadata as NativeCompositeItemMetadata | undefined;

  const compositeProps = {
    // Android D-pad traversal depends on the native focus graph even when the
    // app does not deliver hardware key events to JavaScript.
    focusable:
      !metadata?.hidden && (!metadata?.disabled || metadata.focusableWhenDisabled === true),
    "data-composite-highlighted": isHighlighted ? "" : undefined,
    onFocus(event: React.FocusEvent) {
      if (index >= 0 && (event.target === event.currentTarget || event.target == null)) {
        context?.onHighlightedIndexChange(index);
      }
    },
    onPointerMove(event: React.PointerEvent) {
      if (
        event.nativeEvent.pointerType === "mouse" &&
        context?.highlightItemOnHover &&
        !isHighlighted &&
        !metadata?.disabled
      ) {
        itemRef.current?.focus?.();
      }
    },
  };

  return { compositeProps: enabled ? compositeProps : {}, compositeRef, index };
}
