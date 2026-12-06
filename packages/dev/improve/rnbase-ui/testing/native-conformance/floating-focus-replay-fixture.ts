import { dirname, join } from "node:path";
import type * as React from "react";
import type { FocusOption, Host, Interaction } from "#popup-focus-dismiss-fixture";
import { act, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { nativeBubble, nativePublicHost } from "#overlay-fixture";

const native = join(dirname(require.resolve("@rnbase-ui/react/package.json")), "dist/native");

export function privateNative<T extends object>(file: string): T {
  return jest.requireActual<T>(join(native, file));
}

type ExistingFixture = typeof import("#popup-focus-dismiss-fixture");
export type FocusStore = ReturnType<ExistingFixture["useFloatingRootStore"]>;

export const { useFloatingRootStore } = privateNative<
  Pick<ExistingFixture, "useFloatingRootStore">
>("utils/popups/floating-root/useFloatingRootStore.js");
export const { useDismiss } = privateNative<Pick<ExistingFixture, "useDismiss">>(
  "utils/popups/interactions/useDismiss.native.js",
);

export const { FloatingFocusManager, useRestoreNativePopupFocusOnRemoval } = privateNative<{
  FloatingFocusManager: React.ComponentType<{
    store: FocusStore;
    disabled?: boolean;
    initialFocus?: FocusOption;
    initialFocusCandidates?: ReadonlySet<Host>;
    initialFocusViaScope?: boolean;
    returnFocus?: FocusOption;
    explicitReturnFocus?: boolean;
    modal?: boolean;
    closeOnFocusOut?: boolean;
    nextFocusableElement?: Host | React.RefObject<Host | null> | null;
    previousFocusableElement?: Host | React.RefObject<Host | null> | null;
    restoreFocus?: boolean | "popup";
    openInteractionType?: Interaction;
    children: React.ReactNode;
  }>;
  useRestoreNativePopupFocusOnRemoval: (
    store: FocusStore,
    isPopover: boolean,
  ) => { restoreAfterRemoval: (event: { currentTarget: unknown; target: unknown }) => void };
}>("utils/popups/focus/FloatingFocusManager.native.js");

export const {
  NativeInitialFocusContext,
  useNativeOverlayFocusOwner,
  getPreviousNativeOverlayFocus,
} = privateNative<{
  NativeInitialFocusContext: React.Context<Set<Host> | null>;
  useNativeOverlayFocusOwner: (store: FocusStore, open: boolean) => void;
  getPreviousNativeOverlayFocus: (event: { nativeEvent: object }) => Host | undefined;
}>("utils/popups/focus/NativeOverlayFocusContext.native.js");

export function observeFocusRequests() {
  return jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockClear();
}

export type FocusRequests = ReturnType<typeof observeFocusRequests>;
export type MountedNode = ReturnType<typeof screen.getByTestId>;

export function expectRequests(requests: FocusRequests, ...ids: string[]) {
  expect(requests.mock.calls.length).toBe(ids.length);
  ids.forEach((id, index) => {
    const [host, event] = requests.mock.calls[index]!;
    expect(event).toBe("focus");
    if (host !== nativePublicHost(screen.getByTestId(id))) {
      throw new Error(`Focus request ${index + 1} did not target ${id}`);
    }
  });
}

export async function deliverFocus(node: MountedNode, nativeEvent = {}) {
  await nativeBubble(node, "onFocusCapture", { nativeEvent });
  await nativeBubble(node, "onFocus", { nativeEvent });
  return nativeEvent;
}

export function holdFrames() {
  const pending = new Map<number, FrameRequestCallback>();
  let id = 0;
  jest.spyOn(globalThis, "requestAnimationFrame").mockImplementation((callback) => {
    pending.set(++id, callback);
    return id;
  });
  const cancel = jest.spyOn(globalThis, "cancelAnimationFrame").mockImplementation((handle) => {
    if (handle != null) pending.delete(handle);
  });
  return {
    pending,
    cancel,
    async next() {
      const frame = [...pending.values()];
      pending.clear();
      await act(() => {
        for (const run of frame) run(0);
      });
    },
  };
}
