import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Coordinate toast control touches, positions and accessible labels across native parts.",
  `"use client";
import * as React from "react";
import type { GestureResponderEvent } from "react-native";
import { getNativeLabelText } from "../../internals/labelable-provider/NativeLabelContext.native";
import type { ToastStore } from "../store";
import type { ToastRootToastObject } from "../root/ToastRoot.tsx";

const controlTouches = new WeakSet<object>();

export function markToastControlTouch(event: GestureResponderEvent) {
  controlTouches.add(event.nativeEvent);
}

export function isToastControlTouch(event: GestureResponderEvent) {
  return controlTouches.has(event.nativeEvent);
}

export function useToastIndex(
  store: ToastStore,
  toast: ToastRootToastObject,
  visibleIndex: number,
) {
  const index = store.useState("toastIndex", toast.id);
  return toast.transitionStatus === "ending" ? index : visibleIndex;
}

export const ToastNativeLabelsContext = React.createContext<
  ((id: string, text: string) => () => void) | undefined
>(undefined);

export function useToastNativeLabel(
  element: React.ReactElement<{
    "aria-label"?: string;
    accessibilityLabel?: string;
    children?: React.ReactNode;
  }> | null,
  id: string | undefined,
  visible: boolean,
) {
  const registerLabel = React.useContext(ToastNativeLabelsContext);
  const text = visible
    ? (element?.props["aria-label"] ??
      element?.props.accessibilityLabel ??
      getNativeLabelText(element))
    : undefined;
  React.useLayoutEffect(() => {
    if (text && id) {
      return registerLabel?.(id, text);
    }
    return undefined;
  }, [id, registerLabel, text]);
}
`,
);
