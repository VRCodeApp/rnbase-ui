import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Associate keyboard events with the owning drawer across native modal roots.",
  `import * as React from "react";

function createKeyboardScope() {
  const listeners = new Set<() => void>();
  let providers = 0;
  return {
    getSnapshot: () => providers > 0,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    attach() {
      providers += 1;
      if (providers === 1) listeners.forEach((listener) => listener());
      return () => {
        providers -= 1;
        if (providers === 0) listeners.forEach((listener) => listener());
      };
    },
  };
}

const keyboardScopes = new WeakMap<object, ReturnType<typeof createKeyboardScope>>();

export function getDrawerKeyboardScope(dialog: object) {
  let scope = keyboardScopes.get(dialog);
  if (!scope) {
    scope = createKeyboardScope();
    keyboardScopes.set(dialog, scope);
  }
  return scope;
}

export function useDrawerKeyboardEnabled(dialog: object) {
  const scope = getDrawerKeyboardScope(dialog);
  return React.useSyncExternalStore(scope.subscribe, scope.getSnapshot);
}
`,
);
