import { createModule } from "#patch";

export default createModule(
  "Distinguish a keyboard-generated native click from touch and pointer opening.",
  `import * as React from "react";
import { Platform } from "react-native";
import type { InteractionType } from "@base-ui/utils/useEnhancedClickHandler";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { isNativeKeyboardActivation } from "../../internals/nativeKeyboardEvent.native";
import { REASONS } from "../../internals/reasons";
import { useValueChanged } from "../../internals/useValueChanged";
import { nativePopupItemPressType } from "../../utils/popups/interactions/nativePopupItemMetadata.native";

const touchPresses = new WeakSet<Event>();

export function isNativeMenuTouchPress(event: Event | undefined): boolean {
  return event != null && (touchPresses.has(event) || (event as PointerEvent).pointerType === "touch");
}

export function isNativeMenuKeyboardPress(event: Event | undefined): boolean {
  if (event && (nativePopupItemPressType.get(event) === "keyboard" || isNativeKeyboardActivation(event))) {
    return true;
  }
  const press = event as { target?: number; timeStamp?: number } | undefined;
  // Android's default View click has an empty payload. Fabric adds the
  // target and timestamp to it; pointer and responder events carry more data.
  return (
    Platform.OS === "android" &&
    typeof press?.target === "number" &&
    typeof press.timeStamp === "number" &&
    Object.keys(press).every((key) => key === "target" || key === "timeStamp")
  );
}

export function isNativeMenuKeyboardClick(reason: string | null, event: Event | undefined): boolean {
  return (reason === REASONS.triggerPress || reason === REASONS.itemPress) &&
    isNativeMenuKeyboardPress(event);
}

export function getNativeMenuPressType(event: Event, pointerType?: string): InteractionType {
  if (isNativeMenuKeyboardPress(event)) return "keyboard";
  const pointer = (event as PointerEvent).pointerType || pointerType;
  return pointer === "mouse" || pointer === "pen" ? pointer : "touch";
}

export function useNativeMenuPressCancellation() {
  const canceledMousePress = React.useRef(false);
  const trackPointerPress = React.useCallback((props: React.HTMLAttributes<HTMLElement>) => ({
    ...props,
    onPointerDown(event: React.PointerEvent<HTMLElement>) {
      canceledMousePress.current = false;
      props.onPointerDown?.(event);
      canceledMousePress.current =
        event.nativeEvent.pointerType === "mouse" && isNativeEventPrevented(event);
    },
    onPointerCancel(event: React.PointerEvent<HTMLElement>) {
      canceledMousePress.current = false;
      props.onPointerCancel?.(event);
    },
  }), []);
  const allowsClick = useStableCallback((event: React.MouseEvent) => {
    // Pressability delivers activation in a separate event from the pointer down.
    const canceled = canceledMousePress.current;
    canceledMousePress.current = false;
    return !canceled || isNativeMenuKeyboardPress(event.nativeEvent);
  });
  return { trackPointerPress, allowsClick };
}

export function useNativeMenuOpenMethod(open: boolean) {
  const [openMethod, setOpenMethod] = React.useState<InteractionType | null>(null);
  const pointerType = React.useRef<string | undefined>(undefined);
  const onPointerDown = useStableCallback((event: React.PointerEvent) => {
    pointerType.current = event.nativeEvent.pointerType;
  });
  const onClick = useStableCallback((event: React.MouseEvent) => {
    const native = event.nativeEvent;
    const pointer = (native as PointerEvent).pointerType || pointerType.current;
    pointerType.current = undefined;
    if (pointer === "touch" || (!pointer && Array.isArray((native as unknown as TouchEvent).changedTouches))) {
      touchPresses.add(native);
    }
    if (!open) {
      setOpenMethod(getNativeMenuPressType(native, pointer));
    }
  });
  useValueChanged(open, (previous) => {
    if (previous && !open) {
      setOpenMethod(null);
    }
  });
  const triggerProps = React.useMemo(() => ({ onClick, onPointerDown }), [onClick, onPointerDown]);
  return { openMethod, triggerProps };
}
`,
);
