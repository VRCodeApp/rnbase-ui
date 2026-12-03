import { createModule } from "#patch";

export default createModule(
  "Run a caller-owned native animation until it completes or is interrupted.",
  `"use client";
import * as React from "react";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { useOpenChangeComplete } from "./useOpenChangeComplete";

export type NativeAnimation = (complete: () => void) => void | (() => void);

export function useNativeAnimation(
  animation: NativeAnimation | undefined,
  onComplete: () => void,
  onPendingChange?: (pending: boolean) => void,
) {
  const complete = useStableCallback(onComplete);
  const setPending = useStableCallback(onPendingChange);

  React.useLayoutEffect(() => {
    if (!animation) return undefined;

    let active = true;
    setPending(true);
    const stop = animation(() => {
      if (!active) return;
      active = false;
      setPending(false);
      complete();
    });
    return () => {
      if (!active) return;
      active = false;
      stop?.();
      setPending(false);
    };
  }, [animation, complete, setPending]);
}

export function useNativePopupEnter(
  open: boolean,
  ref: React.RefObject<HTMLElement | null>,
  enter: NativeAnimation | undefined,
  onComplete: () => void,
  animationEnabled = true,
  onPendingChange?: (pending: boolean) => void,
) {
  const completed = React.useRef(false);
  const complete = useStableCallback(() => {
    if (open && !completed.current) {
      completed.current = true;
      onComplete();
    }
  });

  const registered = animationEnabled ? enter : undefined;
  useOpenChangeComplete({ enabled: registered == null, open, ref, onComplete: complete });

  React.useLayoutEffect(() => {
    if (!open) completed.current = false;
  }, [open]);

  useNativeAnimation(open && !completed.current ? registered : undefined, complete, onPendingChange);
}
`,
);
