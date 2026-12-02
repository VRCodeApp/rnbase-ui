import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Select the native number keyboard and focus the backing TextInput.",
  `import type { TextInput } from "react-native";
import type { InputMode } from "./NumberFieldRootContext";

export function getNativeNumberInputMode(min: number): InputMode {
  // The decimal pad omits the minus key.
  return min < 0 ? "text" : "decimal";
}

export function focusNativeNumberInput(input: HTMLInputElement | null, length: number) {
  const nativeInput = input as unknown as TextInput | null;
  nativeInput?.setSelection?.(length, length);
  nativeInput?.focus();
}
`,
);
