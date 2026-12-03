import { createModule } from "#patch";

export default createModule(
  "Scope native pointer exclusion to the parent of a hovered submenu.",
  `import * as React from "react";
import { REASONS } from "../../internals/reasons";
import type { MenuStore } from "../store/MenuStore";

type Boundary = { submenu: MenuStore<unknown>; trigger: Element };

function createBoundaryStore() {
  let boundary: Boundary | null = null;
  const listeners = new Set<() => void>();
  return {
    snapshot: () => boundary,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    set(next: Boundary | null) {
      boundary = next;
      for (const listener of listeners) listener();
    },
  };
}

const boundaries = new WeakMap<MenuStore<unknown>, ReturnType<typeof createBoundaryStore>>();

function boundaryStore(store: MenuStore<unknown>) {
  let boundary = boundaries.get(store);
  if (!boundary) {
    boundary = createBoundaryStore();
    boundaries.set(store, boundary);
  }
  return boundary;
}

export function useNativeMenuHoverBoundary(store: MenuStore<unknown>) {
  const boundary = boundaryStore(store);
  return React.useSyncExternalStore(boundary.subscribe, boundary.snapshot, () => null);
}

export function useNativeMenuSubmenuHoverBoundary(
  store: MenuStore<unknown>,
  parent: MenuStore<unknown> | undefined,
  trigger: Element | null,
  open: boolean,
  reason: string | null,
) {
  React.useLayoutEffect(() => {
    if (!parent || !trigger || !open || reason !== REASONS.triggerHover) return undefined;
    const boundary = boundaryStore(parent);
    const owner = { submenu: store, trigger };
    boundary.set(owner);
    return () => {
      if (boundary.snapshot() === owner) boundary.set(null);
    };
  }, [open, parent, reason, store, trigger]);
}

export function landInNativeMenuSubmenu(store: MenuStore<unknown>) {
  const parent = store.select("parent");
  const boundary = parent.type === "menu" ? boundaries.get(parent.store) : undefined;
  if (boundary?.snapshot()?.submenu === store) boundary.set(null);
}
`,
);
