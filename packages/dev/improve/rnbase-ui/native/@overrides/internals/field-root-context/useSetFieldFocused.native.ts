"use client";
import * as React from "react";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { useFieldRootContext } from "./FieldRootContext";

export function useSetFieldFocused(
  disabled: boolean | undefined,
  focusTargetRef: React.RefObject<Element | null>,
  onFocusedChange?: (focused: boolean) => void,
) {
  const { setFocused, focusOwnerRef } = useFieldRootContext();
  const setFieldFocused = useStableCallback((focused: boolean) => {
    if (focused ? !disabled : focusOwnerRef.current === setFieldFocused) {
      focusOwnerRef.current = focused && setFieldFocused;
      onFocusedChange?.(focused);
      setFocused(focused);
    }
  });

  React.useLayoutEffect(() => {
    const input = focusTargetRef.current as { isFocused?: () => boolean } | null;
    if (input?.isFocused?.()) {
      setFieldFocused(true);
    }
    return () => setFieldFocused(false);
  }, [disabled, focusTargetRef, setFieldFocused]);

  return setFieldFocused;
}
