import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Forward native keyboard navigation from the toolbar input.",
  `"use client";
import * as React from "react";
import type { TextInputProps } from "react-native";
import { useStableCallback } from "@base-ui/utils/useStableCallback";

export function useToolbarInputNavigation(
  { defaultValue, value, selection }: Pick<TextInputProps, "defaultValue" | "value" | "selection">,
  disabled: boolean,
  orientation: "horizontal" | "vertical",
) {
  const text = React.useRef(defaultValue ?? "");
  const cursor = React.useRef({ start: 0, end: 0 });
  const canNavigateFromInput = useStableCallback((key: string, rtl: boolean) => {
    if (disabled) {
      return true;
    }
    const { start, end } = selection ?? cursor.current;
    if (start !== end) {
      return false;
    }
    const backward = orientation === "vertical" ? "ArrowUp" : rtl ? "ArrowRight" : "ArrowLeft";
    const forward = orientation === "vertical" ? "ArrowDown" : rtl ? "ArrowLeft" : "ArrowRight";
    return (
      (key === backward && start === 0) ||
      (key === forward && end === String(value ?? text.current).length)
    );
  });
  const inputNavigationProps: Pick<
    TextInputProps,
    "onSelectionChange" | "onChangeText" | "selectTextOnFocus"
  > = {
    selectTextOnFocus: !disabled,
    onSelectionChange(event) {
      cursor.current = event.nativeEvent.selection;
    },
    onChangeText(next) {
      text.current = next;
    },
  };
  return { canNavigateFromInput, inputNavigationProps };
}
`,
);
