import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Propagate drawer drag state to a separately rendered native backdrop.",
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
`,
);
