/* eslint-disable flatcap/no-workspace-import-bypass, flatcap/no-relative-imports -- Run the built private modules without adding package exports. */
import * as React from "react";
import { jest } from "@jest/globals";
import { ReactStore } from "@rnbase-ui/utils/store";
import { useIsoLayoutEffect } from "@rnbase-ui/utils/useIsoLayoutEffect";
import { act, renderHook } from "@testing-library/react-native";
import {
  createInitialPopupStoreState,
  createPopupStoreContext,
  popupStoreSelectors,
} from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/store.native.js";
import {
  useTriggerDataForwarding,
  useTriggerRegistration,
} from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/popupStoreUtils.js";
import { useNativePopupViewport } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/viewport/useNativePopupViewport.native.js";
import { getActivationDirection } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/viewport/usePopupViewport.native.js";

// Mirrors the pinned popupStoreTestUtils fixtures. The store methods and registration hooks
// resolve to the built native package, and cases can observe the root's close request.
export function createTestPopupStore() {
  const store = new ReactStore(
    createInitialPopupStoreState(),
    createPopupStoreContext(),
    popupStoreSelectors,
  );
  store.setOpen = jest.fn((open) => {
    store.set("open", open);
  });
  return store;
}

export function TestTrigger({ id, store, element, repeat = 1 }) {
  const register = useTriggerRegistration(id, store);
  useIsoLayoutEffect(() => {
    for (let i = 0; i < repeat; i += 1) {
      register(element);
    }
    return () => register(null);
  }, [register, repeat, element, store, id]);
  return null;
}

export function TestForwardedTrigger({ id, store, element, payload }) {
  const elementRef = React.useRef(null);
  const { registerTrigger } = useTriggerDataForwarding(id, elementRef, store, { payload });
  useIsoLayoutEffect(() => {
    elementRef.current = element;
    registerTrigger(element);
    return () => {
      registerTrigger(null);
      elementRef.current = null;
    };
  }, [registerTrigger, element]);
  return null;
}

export async function measureViewportTriggerOffset(from, to) {
  const store = createTestPopupStore();
  const previous = { measureInWindow: (callback) => callback(...from) };
  const next = { measureInWindow: (callback) => callback(...to) };
  store.update({
    open: true,
    mounted: true,
    activeTriggerId: "previous",
    activeTriggerElement: previous,
  });

  let measured;
  function captureDirection(offset) {
    measured = offset;
    return getActivationDirection(offset);
  }
  const { unmount } = await renderHook(() =>
    useNativePopupViewport({ store, side: "bottom", children: null }, captureDirection),
  );
  await act(() => {
    store.update({ activeTriggerId: "next", activeTriggerElement: next });
  });
  await unmount();
  return measured;
}
