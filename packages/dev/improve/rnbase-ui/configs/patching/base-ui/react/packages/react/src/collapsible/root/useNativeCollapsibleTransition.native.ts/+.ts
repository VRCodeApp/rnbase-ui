import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Observe the native layout transition without DOM animation events.",
  `"use client";
import * as React from "react";
import type { TransitionStatus } from "../../internals/useTransitionStatus";

export function useNativeCollapsibleTransition(open: boolean) {
  const [mounted, setMounted] = React.useState(open);
  if (open && !mounted) {
    setMounted(true);
  }
  const transitionStatus: TransitionStatus = open ? "idle" : mounted ? "ending" : undefined;

  // Give the render callback the ending state even when the callback removes
  // its host element. Native settlement must not depend on a panel ref.
  React.useLayoutEffect(() => {
    if (!open && mounted) {
      setMounted(false);
    }
  }, [mounted, open]);

  return { mounted, setMounted, transitionStatus };
}
`,
);
