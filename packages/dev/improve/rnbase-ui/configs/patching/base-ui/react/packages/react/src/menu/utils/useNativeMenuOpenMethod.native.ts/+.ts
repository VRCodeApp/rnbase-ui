import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Distinguish a keyboard-generated native click from touch and pointer opening.",
  `import * as React from "react";
import { Platform } from "react-native";
import type { InteractionType } from "@base-ui/utils/useEnhancedClickHandler";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { isNativeKeyboardActivation } from "../../internals/nativeKeyboardEvent.native";
import { useValueChanged } from "../../internals/useValueChanged";

export function isNativeMenuKeyboardPress(event: Event | undefined): boolean {
  if (isNativeKeyboardActivation(event)) {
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
    if (!open) {
      setOpenMethod(
        isNativeMenuKeyboardPress(native)
          ? "keyboard"
          : pointer === "mouse" || pointer === "pen"
            ? pointer
            : "touch",
      );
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
