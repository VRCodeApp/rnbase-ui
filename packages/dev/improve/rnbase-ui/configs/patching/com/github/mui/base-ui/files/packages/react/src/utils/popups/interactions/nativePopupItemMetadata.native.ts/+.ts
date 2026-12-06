import { createModule } from "#patch";

export default createModule(
  "Associate popup item state with its native view independently of DOM attributes.",
  `import * as React from "react";
import { Platform } from "react-native";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { getNativeMouseModifiers, isNativePrimaryResponderClick } from "../../../internals/nativeMouseModifiers.native";
import { hasAndroidViewClickPayload, isNativeKeyboardActivation } from "../../../internals/nativeKeyboardEvent.native";
import type { InteractionType } from "@base-ui/utils/useEnhancedClickHandler";

interface NativePopupItemMetadata {
  id?: string | undefined;
  disabled?: boolean | undefined;
  hidden?: boolean | undefined;
  row?: object | undefined;
}

export const nativePopupItemMetadata = new WeakMap<Element, NativePopupItemMetadata>();
export const nativePopupItemPressType = new WeakMap<Event, InteractionType>();
export const nativePopupClosePressType = new WeakMap<Event, InteractionType>();

export function useNativePopupClosePressProps(androidViewKeyboardClick = false) {
  const mouse = Platform.OS === "android" ? getNativeMouseModifiers() : null;
  const contact = React.useRef<Pick<PointerEvent, "pointerId" | "pointerType"> | null>(null);
  const onPointerDown = useStableCallback((event: React.PointerEvent) => {
    const { pointerId, pointerType, button, isPrimary } = event.nativeEvent;
    if (isPrimary !== false && button === 0) contact.current = { pointerId, pointerType };
  });
  const onPointerCancel = useStableCallback((event: React.PointerEvent) => {
    if (event.nativeEvent.pointerId === contact.current?.pointerId) contact.current = null;
  });
  const onClick = useStableCallback((event: React.MouseEvent) => {
    const native = event.nativeEvent;
    const pointer = (native as PointerEvent).pointerType ||
      ("changedTouches" in native ? contact.current?.pointerType : undefined);
    contact.current = null;
    // A Fabric responder release can follow a mouse or pen contact. An independent
    // Android click has no touch payload and must not inherit an earlier contact.
    const keyboard = isNativeKeyboardActivation(native) ||
      (androidViewKeyboardClick && Platform.OS === "android" && hasAndroidViewClickPayload(native));
    const type = keyboard ? "keyboard" :
      pointer === "mouse" || pointer === "pen" ? pointer :
      isNativePrimaryResponderClick(mouse, event) ? "mouse" : "touch";
    nativePopupClosePressType.set(native, type);
  });
  return React.useMemo(() => ({ onPointerDown, onPointerCancel, onClick }), [
    onPointerDown, onPointerCancel, onClick,
  ]);
}
`,
);
