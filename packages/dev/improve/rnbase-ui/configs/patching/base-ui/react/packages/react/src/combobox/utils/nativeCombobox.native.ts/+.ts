import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Coordinate virtualized option refs, editor focus and highlight ownership without a DOM list.",
  `import type * as React from "react";
import { TextInput } from "react-native";
import type { GestureResponderEvent } from "react-native";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { REASONS } from "../../internals/reasons";
import { getHighlightReason } from "../../utils/getHighlightReason";
import { nativePopupItemMetadata } from "../../utils/popups/interactions/nativePopupItemMetadata.native";
import { markNativePortalTouch } from "../../utils/popups/portal/NativePortalHost.native";
import type { ComboboxStore } from "../store";

export const nativeComboboxItemActivation = new WeakMap<
  Element,
  {
    onClick?: React.MouseEventHandler | undefined;
    onPress?: ((event: GestureResponderEvent) => void) | undefined;
  }
>();

export function activateNativeComboboxItem(item: HTMLElement, source: React.KeyboardEvent) {
  if (nativePopupItemMetadata.get(item)?.disabled) {
    return;
  }
  let prevented = false;
  const event = {
    ...source,
    type: "click",
    currentTarget: item,
    target: item,
    nativeEvent: source.nativeEvent,
    get defaultPrevented() {
      return prevented;
    },
    baseUIHandlerPrevented: false,
    preventDefault() {
      prevented = true;
    },
    isDefaultPrevented: () => prevented,
    stopPropagation: () => source.stopPropagation(),
    isPropagationStopped: () => source.isPropagationStopped?.(),
    persist: () => source.persist?.(),
  };
  const handlers = nativeComboboxItemActivation.get(item);
  handlers?.onPress?.(event as unknown as GestureResponderEvent);
  if (!isNativeEventPrevented(event)) {
    handlers?.onClick?.(event as unknown as React.MouseEvent);
  }
}

export function nativeComboboxContains(parent?: Element | null, target?: Element | null) {
  return (
    target != null &&
    (parent === target || (typeof target === "object" && parent?.contains?.(target) === true))
  );
}

export function nativeComboboxBoundaryProps(store: ComboboxStore) {
  const markTouch = (event: GestureResponderEvent) =>
    markNativePortalTouch(event, store.interactions);
  return { onTouchStart: markTouch, onTouchEnd: markTouch };
}

export function nativeComboboxHighlightReason(event?: Event | React.SyntheticEvent) {
  return typeof event?.type === "string" ? getHighlightReason(event) : REASONS.none;
}

const focusedInputs = new WeakSet<HTMLInputElement>();

export function setNativeComboboxInputFocused(input: HTMLInputElement | null, focused: boolean) {
  if (input) {
    if (focused) {
      focusedInputs.add(input);
    } else {
      focusedInputs.delete(input);
    }
  }
}

export function isNativeComboboxInputFocused(input: HTMLInputElement) {
  return focusedInputs.has(input) || TextInput.State.currentlyFocusedInput() === (input as unknown);
}

export { nativeKeyboardEvent as nativeComboboxKeyEvent } from "../../internals/nativeKeyboardEvent.native";
`,
);
