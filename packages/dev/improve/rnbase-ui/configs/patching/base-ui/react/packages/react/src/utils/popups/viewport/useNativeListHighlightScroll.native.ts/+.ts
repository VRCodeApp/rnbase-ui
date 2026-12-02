import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Scroll a native list on keyboard highlight while preserving pointer scrolling.",
  `import * as React from "react";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import {
  findNativeListViewport,
  registerNativeListViewportRefresh,
  revealNativeListItem,
} from "./nativeListViewport.native";

const pointerHighlights = new WeakMap<object, HTMLElement>();

export function setNativeListPointerHighlight(owner: object, element: HTMLElement | null) {
  if (element) pointerHighlights.set(owner, element);
  else pointerHighlights.delete(owner);
}

interface ListSnapshot {
  list: HTMLElement | null;
  boundary: HTMLElement | null;
  input: HTMLElement | null;
  item: HTMLElement | null;
}

export function useNativeListHighlightScroll(
  owner: object,
  enabled: boolean,
  activeIndex: number | null,
  read: () => ListSnapshot,
) {
  const resetPending = React.useRef(false);
  const frame = React.useRef<number | null>(null);
  const revision = React.useRef(0);
  const applied = React.useRef<{
    item: HTMLElement;
    index: number | null;
    viewport: unknown;
  } | null>(null);

  const schedule = useStableCallback((invalidate = false) => {
    if (invalidate) applied.current = null;
    revision.current++;
    if (!enabled || frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      const snapshot = read();
      const { list, boundary, input, item } = snapshot;
      const start = item ?? list;
      const viewport =
        findNativeListViewport(owner, start, boundary, input) ??
        (start !== list ? findNativeListViewport(owner, list, boundary, input) : undefined);
      if (!viewport || viewport.metrics().height <= 0) return;

      if (resetPending.current) {
        resetPending.current = false;
        applied.current = null;
        if (viewport.metrics().offset !== 0) {
          viewport.scrollTo(0);
          // The native command and the next measurements must use the same scroll position.
          schedule();
          return;
        }
      }

      if (!item || item === pointerHighlights.get(owner)) return;
      if (
        applied.current?.item === item &&
        applied.current.index === activeIndex &&
        applied.current.viewport === viewport.node
      )
        return;
      const version = revision.current;
      const isCurrent = () => version === revision.current && read().item === item;
      revealNativeListItem(viewport, item, isCurrent, () => {
        applied.current = { item, index: activeIndex, viewport: viewport.node };
      });
    });
  });

  React.useLayoutEffect(
    () => registerNativeListViewportRefresh(owner, schedule),
    [owner, schedule],
  );
  React.useLayoutEffect(() => {
    if (enabled) {
      if (activeIndex === null) applied.current = null;
      schedule();
    }
    return () => {
      revision.current++;
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    };
  }, [activeIndex, enabled, schedule]);
  React.useLayoutEffect(() => {
    if (!enabled) {
      applied.current = null;
      resetPending.current = false;
      pointerHighlights.delete(owner);
    }
  }, [enabled, owner]);

  return useStableCallback(() => {
    resetPending.current = true;
    pointerHighlights.delete(owner);
    schedule();
  });
}
`,
);
