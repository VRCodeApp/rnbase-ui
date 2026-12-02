import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Track native OTP slot selection and focus through TextInput refs.",
  `import type { TextInput } from "react-native";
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
`,
);
