import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Route editor navigation and selection through the Android key bridge.",
  `import type * as React from "react";
import {
  getFilterKeyAction,
  type FilterKeyContext,
} from "../../filter-dropdown/utils/getFilterKeyAction";
import type { NativeHardwareKey } from "../../internals/NativeHardwareKeyScope.native";

export { nativeKeyboardEvent as nativeMenuKeyEvent } from "../../internals/nativeKeyboardEvent.native";

export const nativeMenuInputSelections = new WeakMap<HTMLElement, { start: number; end: number }>();

const navigationKeys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"] as const;

export function nativeMenuInputKeys(context: FilterKeyContext): NativeHardwareKey[] {
  return [
    ...navigationKeys.filter(
      (key) => getFilterKeyAction({ key } as React.KeyboardEvent, context) !== "edit",
    ),
    "Escape",
    ...(!context.hasValue ? ([" "] as const) : []),
  ];
}
`,
);
