import { createModule } from "#patch";

export default createModule(
  "Transfer focus and validation ownership between native slider thumbs.",
  `"use client";
import * as React from "react";
import { useAnimationFrame } from "@base-ui/utils/useAnimationFrame";
import { useRefWithInit } from "@base-ui/utils/useRefWithInit";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { useSetFieldFocused } from "../../internals/field-root-context/useSetFieldFocused";
import { focusNativeSliderThumb } from "../../internals/NativeHardwareKeyScope.native";

export function useNativeSliderFocus(
  disabled: boolean,
  onExit: (reason: "blur" | "detach") => void,
) {
  const thumbs = useRefWithInit(() => new Map<HTMLElement, number>()).current;
  const focusedThumb = React.useRef<HTMLElement>(null);
  const pendingBlur = React.useRef<HTMLElement>(null);
  const frame = useAnimationFrame();
  const setFocused = useSetFieldFocused(disabled, focusedThumb);

  const clearPendingBlur = React.useCallback(() => {
    frame.cancel();
    pendingBlur.current = null;
  }, [frame]);

  const exit = useStableCallback((reason: "blur" | "detach") => {
    clearPendingBlur();
    focusedThumb.current = null;
    setFocused(false);
    onExit(reason);
  });

  const detachThumb = useStableCallback((thumb: HTMLElement) => {
    thumbs.delete(thumb);
    if (focusedThumb.current === thumb || pendingBlur.current === thumb) {
      exit("detach");
    }
  });

  const updateThumb = useStableCallback((thumb: HTMLElement, index: number, enabled: boolean) => {
    if (enabled) {
      thumbs.set(thumb, index);
    } else {
      const wasFocused = focusedThumb.current === thumb;
      detachThumb(thumb);
      if (wasFocused) thumb.blur?.();
    }
  });

  const focusThumb = useStableCallback((thumb: HTMLElement | null) => {
    clearPendingBlur();
    focusedThumb.current = thumb;
    setFocused(true);
  });

  const requestThumbFocus = useStableCallback((index: number) => {
    for (const [thumb, thumbIndex] of thumbs) {
      if (thumbIndex === index) {
        if (focusedThumb.current !== thumb && !focusNativeSliderThumb(thumb)) thumb.focus?.();
        return;
      }
    }
  });

  const blurThumb = useStableCallback((thumb: HTMLElement | null) => {
    if (pendingBlur.current || (focusedThumb.current && focusedThumb.current !== thumb)) return;
    focusedThumb.current = null;
    if (thumbs.size < 2) {
      exit("blur");
      return;
    }

    // Fabric's focus events omit relatedTarget. A following thumb focus cancels this exit.
    pendingBlur.current = thumb;
    frame.request(() => exit("blur"));
  });

  const fieldRef = React.useMemo(
    () => ({
      get current() {
        if (focusedThumb.current && thumbs.has(focusedThumb.current)) return focusedThumb.current;
        let first: HTMLElement | null = null;
        let lowest = Infinity;
        for (const [thumb, index] of thumbs) {
          if (index < lowest) {
            first = thumb;
            lowest = index;
          }
        }
        return first;
      },
    }),
    [thumbs],
  );

  return React.useMemo(
    () => ({
      fieldRef,
      detachThumb,
      updateThumb,
      focusThumb,
      blurThumb,
      requestThumbFocus,
      isThumbFocused: (thumb: HTMLElement | null) => thumb != null && focusedThumb.current === thumb,
    }),
    [fieldRef, detachThumb, updateThumb, focusThumb, blurThumb, requestThumbFocus],
  );
}
`,
);
