import { createModule } from "#patch";

export default createModule(
  "Propagate drawer drag state across native opening and dismissal surfaces.",
  `import * as React from "react";

const idle = { swiping: false, dismissed: false, swipeProgress: 0, frontmostHeight: 0 };

function createBackdropState() {
  let state = idle;
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set(swiping: boolean, dismissed: boolean, swipeProgress: number, frontmostHeight: number) {
      if (
        state.swiping !== swiping ||
        state.dismissed !== dismissed ||
        state.swipeProgress !== swipeProgress ||
        state.frontmostHeight !== frontmostHeight
      ) {
        state = { swiping, dismissed, swipeProgress, frontmostHeight };
        listeners.forEach((listener) => listener());
      }
    },
  };
}

const states = new WeakMap<object, ReturnType<typeof createBackdropState>>();

export function getNativeDrawerBackdropState(store: object) {
  let state = states.get(store);
  if (!state) {
    state = createBackdropState();
    states.set(store, state);
  }
  return state;
}

export function useNativeDrawerBackdropState(store: object) {
  const state = getNativeDrawerBackdropState(store);
  return React.useSyncExternalStore(state.subscribe, state.getSnapshot);
}

type OpeningDirection = "left" | "right";

type Opening = {
  owner: object;
  direction: OpeningDirection;
  distance: number;
  closedOffset: number | null;
};

function createOpeningState() {
  let opening: Opening | null = null;
  const listeners = new Set<() => void>();
  function publish(next: Opening | null) {
    opening = next;
    listeners.forEach((listener) => listener());
  }
  return {
    getSnapshot: () => opening,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    move(owner: object, direction: OpeningDirection, distance: number) {
      const previous = opening?.owner === owner && opening.direction === direction ? opening : null;
      if (previous?.distance !== distance) {
        publish({ owner, direction, distance, closedOffset: previous?.closedOffset ?? null });
      }
    },
    setClosedOffset(owner: object, closedOffset: number | null) {
      if (opening?.owner === owner && opening.closedOffset !== closedOffset) {
        publish({ ...opening, closedOffset });
      }
    },
    finish(owner: object) {
      if (opening?.owner === owner) publish(null);
    },
  };
}

const openings = new WeakMap<object, ReturnType<typeof createOpeningState>>();

export function getNativeDrawerOpeningState(store: object) {
  let state = openings.get(store);
  if (!state) {
    state = createOpeningState();
    openings.set(store, state);
  }
  return state;
}

export function useNativeDrawerOpening(store: object) {
  const state = getNativeDrawerOpeningState(store);
  return React.useSyncExternalStore(state.subscribe, state.getSnapshot);
}
`,
);
