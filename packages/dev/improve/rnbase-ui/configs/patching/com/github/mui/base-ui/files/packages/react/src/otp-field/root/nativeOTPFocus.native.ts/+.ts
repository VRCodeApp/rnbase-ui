import { createModule } from "#patch";

export default createModule(
  "Track native OTP slot selection and focus through TextInput refs.",
  `import * as React from "react";
import { findNodeHandle, NativeEventEmitter, NativeModules, Platform } from "react-native";
import type { TextInput } from "react-native";
import {
  hasNativeReadOnlyInput,
  type NativeHardwareKey,
} from "../../internals/NativeHardwareKeyScope.native";

const slotSelections = new WeakMap<HTMLInputElement, { start: number; end: number }>();

const editingKeys = [
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Home",
  "End",
  "Mod+ArrowLeft",
  "Mod+ArrowRight",
  "Backspace",
  "Mod+Backspace",
  "Delete",
] as const satisfies readonly NativeHardwareKey[];

export function getNativeOTPKeys(
  disabled: boolean,
  readOnly: boolean,
): readonly NativeHardwareKey[] {
  return disabled || (readOnly && !hasNativeReadOnlyInput) ? [] : editingKeys;
}

export function recordNativeOTPSelection(
  input: HTMLInputElement | null,
  selection: { start: number; end: number },
) {
  if (input) {
    slotSelections.set(input, selection);
  }
}

export function isNativeOTPSlotSelected(input: HTMLInputElement | null, value: string) {
  const selection = input ? slotSelections.get(input) : undefined;
  return selection?.start === 0 && selection.end === value.length;
}

export function selectNativeOTPSlot(input: HTMLInputElement | null, value: string) {
  recordNativeOTPSelection(input, { start: 0, end: value.length });
  (input as unknown as TextInput | null)?.setSelection?.(0, value.length);
}

export function focusNativeOTPSlot(input: HTMLInputElement | null, value: string) {
  input?.focus();
  selectNativeOTPSlot(input, value);
}
type PasteModule = {
  watch(tag: number, registration: number): void;
  unwatch(tag: number, registration: number): void;
  addListener(name: string): void;
  removeListeners(count: number): void;
};
export type IOSOtpPaste = { target: number; registration: number; text: string };
const bridge: PasteModule | undefined = Platform.OS === 'ios' ? NativeModules.RnbaseOtpPaste : undefined;
const emitter = bridge ? new NativeEventEmitter(bridge) : undefined;
let nextRegistration = 0;

export function useIOSOtpPasteRef(enabled: boolean, onPaste: (event: IOSOtpPaste) => void) {
  const cleanup = React.useRef<(() => void) | null>(null);
  return React.useCallback((host: HTMLInputElement | null) => {
    cleanup.current?.();
    cleanup.current = null;
    if (!bridge || !emitter || !enabled || !host) return;
    let tag: number | null;
    try { tag = findNodeHandle(host as unknown as React.Component); } catch { return; }
    if (tag == null) return;
    const registration = ++nextRegistration;
    const subscription = emitter.addListener('rnbaseOtpPaste', (event: IOSOtpPaste) => {
      if (event.target === tag && event.registration === registration) onPaste(event);
    });
    bridge.watch(tag, registration);
    cleanup.current = () => {
      bridge.unwatch(tag, registration);
      subscription.remove();
    };
  }, [enabled, onPaste]);
}
`,
);
