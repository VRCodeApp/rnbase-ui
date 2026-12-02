"use client";
import * as React from "react";
import { useMergedRefs } from "@base-ui/utils/useMergedRefs";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { isNativeEventPrevented } from "../../nativeEventPrevented.native";
import type { HTMLProps } from "../../types";
import { COMPOSITE_KEYS } from "../composite";
import type { CompositeMetadata } from "../list/CompositeList";
import type { UseCompositeRootParameters } from "./useCompositeRoot.ts";

export type { UseCompositeRootParameters } from "./useCompositeRoot.ts";

export interface NativeCompositeItemMetadata {
  disabled?: boolean;
  focusableWhenDisabled?: boolean;
  active?: boolean;
  hidden?: boolean;
  canNavigateFromInput?: (key: string, rtl: boolean) => boolean;
  onNavigationFocus?: (event: React.KeyboardEvent) => void;
  onNavigate?: (event: React.KeyboardEvent) => void;
}

const modifiers = {
  Shift: "shiftKey",
  Control: "ctrlKey",
  Alt: "altKey",
  Meta: "metaKey",
} as const;

export function useCompositeRoot({
  direction,
  orientation = "both",
  grid,
  loopFocus = true,
  enableHomeAndEndKeys,
  highlightedIndex: externalIndex,
  onHighlightedIndexChange: setExternalIndex,
  stopEventPropagation,
  rootRef,
  disabledIndices,
  modifierKeys = [],
  onLoop,
}: UseCompositeRootParameters) {
  const [internalIndex, setInternalIndex] = React.useState(0);
  const highlightedIndex = externalIndex ?? internalIndex;
  const elementsRef = React.useRef<Array<HTMLElement | null>>([]);
  const items = React.useRef(new Map<Element, CompositeMetadata<NativeCompositeItemMetadata>>());
  const highlightedElement = React.useRef<HTMLElement | null>(null);
  const focusRequest = React.useRef<HTMLElement | null>(null);
  const ref = useMergedRefs(rootRef);

  const onHighlightedIndexChange = useStableCallback((index: number) => {
    highlightedElement.current = elementsRef.current[index] ?? null;
    if (index !== highlightedIndex) {
      (setExternalIndex ?? setInternalIndex)(index);
    }
  });

  function canNavigate(element: HTMLElement | null | undefined, index: number, entering = false) {
    const item = element && items.current.get(element);
    return Boolean(
      element &&
      !item?.hidden &&
      !disabledIndices?.includes(index) &&
      (!item?.disabled ||
        (item.focusableWhenDisabled && (!entering || disabledIndices?.length === 0))),
    );
  }

  const onMapChange = useStableCallback(
    (map: Map<Element, CompositeMetadata<NativeCompositeItemMetadata>>) => {
      items.current = map;
      const trackedIndex = elementsRef.current.indexOf(highlightedElement.current);
      if (trackedIndex !== -1 && canNavigate(elementsRef.current[trackedIndex], trackedIndex)) {
        onHighlightedIndexChange(trackedIndex);
        return;
      }
      const active = [...map.values()].find(
        (item) => item.active && canNavigate(elementsRef.current[item.index], item.index, true),
      );
      const replacement = canNavigate(elementsRef.current[highlightedIndex], highlightedIndex, true)
        ? highlightedIndex
        : elementsRef.current.findIndex((element, index) => canNavigate(element, index, true));
      const fallback =
        replacement === -1
          ? elementsRef.current.findIndex((element, index) => canNavigate(element, index))
          : replacement;
      onHighlightedIndexChange(active?.index ?? Math.max(fallback, 0));
    },
  );

  React.useLayoutEffect(() => {
    const node = focusRequest.current;
    if (node && node === elementsRef.current[highlightedIndex]) {
      focusRequest.current = null;
      node.focus?.();
    }
  }, [highlightedIndex]);

  const relayKeyboardEvent = useStableCallback((event: React.KeyboardEvent) => {
    if (isNativeEventPrevented(event)) {
      return;
    }
    const keyEvent = event.nativeEvent ?? event;
    if (
      Object.entries(modifiers).some(
        ([modifier, prop]) =>
          keyEvent[prop] && !modifierKeys.includes(modifier as keyof typeof modifiers),
      )
    ) {
      return;
    }
    const key = keyEvent.key ?? event.key;
    const homeOrEnd = key === "Home" || key === "End";
    if (!COMPOSITE_KEYS.has(key) || (homeOrEnd && !enableHomeAndEndKeys)) {
      return;
    }
    const elements = elementsRef.current;
    const fromTarget = elements.indexOf(event.target as HTMLElement);
    const from = fromTarget >= 0 ? fromTarget : highlightedIndex;
    const eligible = elements.flatMap((element, index) =>
      canNavigate(element, index) ? [index] : [],
    );
    const fromItem = elements[from];
    if (
      !eligible.length ||
      (fromItem &&
        items.current.get(fromItem)?.canNavigateFromInput?.(key, direction === "rtl") === false)
    ) {
      return;
    }

    const forwardKey = direction === "rtl" ? "ArrowLeft" : "ArrowRight";
    const backwardKey = direction === "rtl" ? "ArrowRight" : "ArrowLeft";
    const forward =
      (orientation !== "vertical" && key === forwardKey) ||
      (orientation !== "horizontal" && key === "ArrowDown");
    const backward =
      (orientation !== "vertical" && key === backwardKey) ||
      (orientation !== "horizontal" && key === "ArrowUp");
    const first = eligible[0];
    const last = eligible[eligible.length - 1];
    let next: number | undefined = from;
    let gridLooped = false;
    if (grid) {
      // Native hosts expose disabled and hidden state through item metadata.
      const gridDisabledIndices = Array.from(
        { length: elements.length },
        (_, index) => index,
      ).filter((index) => !canNavigate(elements[index], index));
      const gridEvent: React.KeyboardEvent =
        event.key === key ? event : Object.create(event, { key: { value: key } });
      next = grid({
        disabledIndices: gridDisabledIndices,
        elementsRef,
        event: gridEvent,
        highlightedIndex: from,
        loopFocus,
        maxIndex: last,
        minIndex: first,
        onLoop: onLoop
          ? (_, prevIndex, nextIndex) => {
              gridLooped = true;
              return onLoop(event, prevIndex, nextIndex, elementsRef);
            }
          : undefined,
        orientation,
        rtl: direction === "rtl",
      });
    }
    if (homeOrEnd) {
      next = key === "Home" ? first : last;
    } else if (next === from && !gridLooped && (forward || backward)) {
      next = forward
        ? eligible.find((index) => index > from)
        : eligible.findLast((index) => index < from);
      if (next === undefined && loopFocus) {
        next = forward ? first : last;
        next = onLoop?.(event, from, next, elementsRef) ?? next;
      }
    }
    if (
      next === undefined ||
      next === from ||
      !elements[next] ||
      (grid && !canNavigate(elements[next], next))
    ) {
      return;
    }
    if (stopEventPropagation) {
      event.stopPropagation();
    }
    event.preventDefault();
    const target = elements[next];
    items.current.get(target)?.onNavigationFocus?.(event);
    items.current.get(target)?.onNavigate?.(event);
    if (next === highlightedIndex) {
      target.focus?.();
    } else {
      focusRequest.current = target;
      onHighlightedIndexChange(next);
    }
  });

  const props: HTMLProps = { ref, onKeyDown: relayKeyboardEvent };
  return {
    props,
    highlightedIndex,
    onHighlightedIndexChange,
    elementsRef,
    onMapChange,
    relayKeyboardEvent,
  };
}
