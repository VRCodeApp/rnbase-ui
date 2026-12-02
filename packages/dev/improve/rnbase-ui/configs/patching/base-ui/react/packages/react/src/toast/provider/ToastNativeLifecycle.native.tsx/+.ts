import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Drive toast expiry and exit from native app and view lifecycle events.",
  `"use client";
import * as React from "react";
import { AppState } from "react-native";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import type { ToastStore } from "../store";

const exitOwners = new WeakMap<ToastStore, Map<string, { custom: boolean }>>();

export function useToastExit(
  store: ToastStore,
  id: string,
  ending: boolean,
  onExit: ((complete: () => void) => void | (() => void)) | undefined,
) {
  const ownsExit = onExit !== undefined;
  const endingToast = ending ? store.select("toast", id) : undefined;
  const runExit = useStableCallback((complete: () => void) => onExit?.(complete));
  React.useLayoutEffect(() => {
    let owners = exitOwners.get(store);
    if (!owners) {
      owners = new Map();
      exitOwners.set(store, owners);
    }
    const owner = { custom: ownsExit };
    owners.set(id, owner);
    return () => {
      if (owners.get(id) !== owner) {
        return;
      }
      owners.delete(id);
      const toast = store.select("toast", id);
      if (toast?.transitionStatus === "ending") {
        queueMicrotask(() => {
          if (!owners.has(id) && store.select("toast", id) === toast) {
            store.removeToast(id);
          }
        });
      }
    };
  }, [id, ownsExit, store]);

  React.useEffect(() => {
    if (endingToast?.transitionStatus !== "ending" || !ownsExit) {
      return undefined;
    }
    let active = true;
    const cancel = runExit(() => {
      if (active && store.select("toast", id) === endingToast) {
        active = false;
        store.removeToast(id);
      }
    });
    return () => {
      active = false;
      cancel?.();
    };
  }, [endingToast, id, ownsExit, runExit, store]);
}

export function ToastNativeLifecycle({ store }: { store: ToastStore }) {
  const toasts = store.useState("toasts");
  const hasViewport = React.useSyncExternalStore(store.subscribe, () =>
    Boolean(store.state.viewport),
  );

  React.useEffect(() => {
    for (const toast of toasts) {
      const owner = exitOwners.get(store)?.get(toast.id);
      // An unrendered toast can be replaced by ID before its viewport mounts.
      // Mounted roots outside a viewport still complete their own lifecycle.
      if (toast.transitionStatus === "ending" && !owner?.custom && (owner || hasViewport)) {
        store.removeToast(toast.id);
      }
    }
  }, [store, toasts, hasViewport]);

  React.useEffect(() => {
    const syncAppState = (state: string | null) => {
      const foreground = state == null || state === "active";
      store.set("isWindowFocused", foreground);
      if (!foreground) {
        store.pauseTimers();
      } else if (!store.select("expandedOrOutOfFocus")) {
        store.resumeTimers();
      }
    };

    syncAppState(AppState.currentState);
    const subscription = AppState.addEventListener("change", syncAppState);
    return () => subscription.remove();
  }, [store]);
  return null;
}
`,
);
