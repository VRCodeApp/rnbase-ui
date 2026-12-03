/* eslint-disable flatcap/no-workspace-import-bypass, flatcap/no-relative-imports -- Exercise the shipped private stores without adding package exports. */
import { fireEvent } from "@testing-library/react-native";
import {
  BasePopupStore,
  createInitialPopupStoreState,
  createPopupStoreContext,
  popupStoreSelectors,
} from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/store.native.js";

export function createPrivateListStore(open) {
  return new BasePopupStore(
    { ...createInitialPopupStoreState(), open },
    createPopupStoreContext(),
    popupStoreSelectors,
  );
}

export async function deliverPrivateListKey(host, key, currentTarget) {
  const event = {
    type: "keydown",
    nativeEvent: { key },
    currentTarget,
    defaultPrevented: false,
    propagationStopped: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    stopPropagation() {
      this.propagationStopped = true;
    },
  };
  await fireEvent(host, "keyDown", event);
  return event;
}
