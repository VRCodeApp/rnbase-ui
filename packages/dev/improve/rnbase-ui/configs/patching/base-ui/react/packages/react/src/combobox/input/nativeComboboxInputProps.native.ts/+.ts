import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Translate editor key and submit events delivered by TextInput into Combobox input actions.",
  `import type * as React from "react";
import type { TextInputProps } from "react-native";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { nativeComboboxKeyEvent } from "../utils/nativeCombobox.native";

type InputProps = TextInputProps &
  Pick<React.ComponentPropsWithoutRef<"input">, "onClick" | "onKeyDown">;

export function nativeComboboxInputProps(
  props: InputProps,
  selectionStartRef: React.RefObject<number | undefined>,
  requestSubmit: (event: React.SyntheticEvent) => void,
  disabled: boolean,
  readOnly: boolean,
): InputProps {
  const { onClick, onKeyDown, ...rest } = props;
  return {
    ...rest,
    onKeyDown,
    submitBehavior: rest.submitBehavior ?? "submit",
    onPressIn(event) {
      rest.onPressIn?.(event);
      if (!disabled && !isNativeEventPrevented(event)) {
        onClick?.(event as unknown as React.MouseEvent<HTMLInputElement>);
      }
    },
    onSelectionChange(event) {
      selectionStartRef.current = event.nativeEvent.selection.start;
      rest.onSelectionChange?.(event);
    },
    onKeyPress(event) {
      rest.onKeyPress?.(event);
      const { key } = event.nativeEvent;
      if (key.length > 1 && key !== "Enter" && !isNativeEventPrevented(event)) {
        onKeyDown?.(nativeComboboxKeyEvent(event, key));
      }
    },
    onSubmitEditing(event) {
      rest.onSubmitEditing?.(event);
      if (disabled || readOnly || isNativeEventPrevented(event)) {
        return;
      }
      const keyEvent = nativeComboboxKeyEvent(event, "Enter");
      onKeyDown?.(keyEvent);
      if (!isNativeEventPrevented(keyEvent)) {
        requestSubmit(event);
      }
    },
  };
}
`,
);
