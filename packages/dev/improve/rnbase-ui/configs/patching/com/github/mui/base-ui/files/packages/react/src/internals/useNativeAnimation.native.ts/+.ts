import { createModule } from "#patch";

export default createModule(
  "Run a caller-owned native animation until it completes or is interrupted.",
  `"use client";
import * as React from "react";
import { unstable_batchedUpdates } from "react-native";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { NOOP } from "@base-ui/utils/empty";
import { useOpenChangeComplete } from "./useOpenChangeComplete";
import { useTransitionStatus } from "./useTransitionStatus";

export type NativeAnimation = (complete: () => void) => void | (() => void);

let pendingCompletions: Array<() => void> = [];

// Exits that finish together should detach their hosts in one native commit.
function enqueueCompletion(complete: () => void) {
  pendingCompletions.push(complete);
  if (pendingCompletions.length !== 1) return;

  queueMicrotask(() => {
    const completions = pendingCompletions;
    pendingCompletions = [];
    unstable_batchedUpdates((batch) => {
      for (const callback of batch) callback();
    }, completions);
  });
}

export function useNativeAnimation(
  animation: NativeAnimation | undefined,
  onComplete: () => void,
  onPendingChange?: (pending: boolean) => void,
  { batchCompletion = false }: { batchCompletion?: boolean } = {},
) {
  const complete = useStableCallback(onComplete);
  const setPending = useStableCallback(onPendingChange);

  React.useLayoutEffect(() => {
    if (!animation) return undefined;

    let active = true;
    setPending(true);
    const finish = () => {
      if (!active) return;
      active = false;
      setPending(false);
      complete();
    };
    const stop = animation(() => {
      if (!active) return;
      if (batchCompletion) enqueueCompletion(finish);
      else finish();
    });
    return () => {
      if (!active) return;
      active = false;
      stop?.();
      setPending(false);
    };
  }, [animation, batchCompletion, complete, setPending]);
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

export function useNativeAnimatedPresence(
  open: boolean,
  ref: React.RefObject<HTMLElement | null>,
  onEnter: NativeAnimation | undefined,
  onExit: NativeAnimation | undefined,
  batchCompletion = false,
) {
  const { mounted, transitionStatus: status, setMounted } = useTransitionStatus(open);
  const transitionStatus = open && status === "ending" ? undefined : status;
  const [entry, setEntry] = React.useState<"closed" | "animated" | "unanimated">(
    open ? "unanimated" : "closed",
  );
  if (!open && entry !== "closed") setEntry("closed");
  // A retained host can reopen before it goes through the starting phase again.
  if (open && (entry === "closed" || (onEnter && status === "starting" && entry === "unanimated"))) {
    setEntry(onEnter ? "animated" : "unanimated");
  }

  useNativePopupEnter(open, ref, entry === "animated" ? onEnter : undefined, NOOP);
  useNativeAnimation(transitionStatus === "ending" ? onExit : undefined, () => setMounted(false), undefined, { batchCompletion });
  return { mounted, transitionStatus, setMounted };
}

`,
);
