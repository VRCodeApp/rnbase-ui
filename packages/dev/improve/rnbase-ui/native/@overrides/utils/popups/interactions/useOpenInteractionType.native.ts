"use client";

import * as React from "react";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import type { InteractionType } from "@base-ui/utils/useEnhancedClickHandler";
import { useValueChanged } from "../../../internals/useValueChanged";

export function useOpenMethodTriggerProps(
  open: boolean | (() => boolean),
  setOpenMethod: (interactionType: InteractionType | null) => void,
  trackPointerType = false,
) {
  const pointerType = React.useRef<string | undefined>(undefined);
  const onPointerDown = useStableCallback((event: React.PointerEvent) => {
    pointerType.current = event.nativeEvent.pointerType;
  });
  const onPointerCancel = useStableCallback(() => {
    pointerType.current = undefined;
  });
  const onClick = useStableCallback((event: React.MouseEvent) => {
    const pointer = trackPointerType
      ? (event.nativeEvent as PointerEvent).pointerType || pointerType.current
      : undefined;
    pointerType.current = undefined;
    if (!(typeof open === "function" ? open() : open)) {
      setOpenMethod(pointer === "mouse" || pointer === "pen" ? pointer : "touch");
    }
  });
  return React.useMemo(
    () => (trackPointerType ? { onClick, onPointerDown, onPointerCancel } : { onClick }),
    [onClick, onPointerCancel, onPointerDown, trackPointerType],
  );
}

export function useOpenInteractionType(open: boolean, trackPointerType = false) {
  const [openMethod, setOpenMethod] = React.useState<InteractionType | null>(null);
  const triggerProps = useOpenMethodTriggerProps(open, setOpenMethod, trackPointerType);
  useValueChanged(open, (previous) => {
    if (previous && !open) {
      setOpenMethod(null);
    }
  });
  return React.useMemo(() => ({ openMethod, triggerProps }), [openMethod, triggerProps]);
}
