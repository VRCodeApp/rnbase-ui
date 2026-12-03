import { createModule } from "#patch";

export default createModule(
  "Track native panel transitions and allow an exit animation to retain the panel until completion.",
  `"use client";
import * as React from "react";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import type { TransitionStatus } from "../../internals/useTransitionStatus";

export function useNativeCollapsibleTransition(open: boolean) {
  const [previousOpen, setPreviousOpen] = React.useState(open);
  const [mounted, setMounted] = React.useState(open);
  const [starting, setStarting] = React.useState(false);
  if (previousOpen !== open) {
    setPreviousOpen(open);
    setStarting(open);
    if (open) setMounted(true);
  }
  const transitionStatus: TransitionStatus = open
    ? starting ? "starting" : "idle"
    : mounted ? "ending" : undefined;

  React.useLayoutEffect(() => {
    if (!starting) return undefined;
    const frame = requestAnimationFrame(() => setStarting(false));
    return () => cancelAnimationFrame(frame);
  }, [starting]);

  const retainedExits = React.useRef(0);
  const [, scheduleSettlement] = React.useReducer((version: number) => version + 1, 0);
  const retainExit = React.useCallback(() => {
    retainedExits.current += 1;
    let retained = true;
    return () => {
      if (!retained) return;
      retained = false;
      retainedExits.current -= 1;
      if (retainedExits.current === 0) scheduleSettlement();
    };
  }, []);

  // Panels acquire their hold in a child layout effect. If there is no host
  // left to animate, the root can finish closing on the same commit.
  React.useLayoutEffect(() => {
    if (!open && mounted && retainedExits.current === 0) {
      setMounted(false);
    }
  });

  return { mounted, retainExit, setMounted, transitionStatus };
}

export function useNativePanelExit(
  onExit: ((complete: () => void) => void | (() => void)) | undefined,
  enabled: boolean,
  retainExit: () => () => void,
  panelHost: React.RefObject<unknown>,
) {
  const startExit = useStableCallback(onExit);

  React.useLayoutEffect(() => {
    if (!enabled || !panelHost.current) return undefined;
    const release = retainExit();
    const cleanup = startExit(release);
    return () => {
      release();
      cleanup?.();
    };
  }, [enabled, panelHost, retainExit, startExit]);
}
`,
);
