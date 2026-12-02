import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Track focus ownership across nested native overlay roots.",
  `import * as React from "react";
import type { TextInput, View } from "react-native";

export type NativeFocusTarget =
  | React.ComponentRef<typeof View>
  | React.ComponentRef<typeof TextInput>;

export interface NativeOverlayFocusScope {
  focused: NativeFocusTarget | null;
  interactions: number;
}

export const NativeOverlayFocusContext =
  React.createContext<React.RefObject<NativeOverlayFocusScope> | null>(null);

export function getNativeFocusTarget(value: unknown): NativeFocusTarget | null {
  const node = value as NativeFocusTarget | null;
  return typeof node?.focus === "function" && node.isConnected !== false ? node : null;
}

// The popup can unmount before it is safe to focus its underlay. Let the root
// own that work so removing the whole subtree cancels it.
const pendingFocus = new WeakMap<object, (() => void) | null>();

export function hasNativeOverlayFocusOwner(store: object) {
  return pendingFocus.has(store);
}

export function useNativeOverlayFocusOwner(store: object, open: boolean) {
  React.useLayoutEffect(() => {
    pendingFocus.set(store, null);
    return () => {
      pendingFocus.get(store)?.();
      pendingFocus.delete(store);
    };
  }, [store]);

  React.useLayoutEffect(() => {
    if (open) {
      pendingFocus.get(store)?.();
      pendingFocus.set(store, null);
    }
  }, [open, store]);
}

export function deferNativeOverlayFocus(store: object, restore: () => void) {
  if (!pendingFocus.has(store)) {
    return false;
  }
  pendingFocus.get(store)?.();
  // The first frame can still precede the native underlay update. Wait one
  // more frame before issuing the focus command.
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(() => {
      pendingFocus.set(store, null);
      restore();
    });
  });
  pendingFocus.set(store, () => cancelAnimationFrame(frame));
  return true;
}
`,
);
