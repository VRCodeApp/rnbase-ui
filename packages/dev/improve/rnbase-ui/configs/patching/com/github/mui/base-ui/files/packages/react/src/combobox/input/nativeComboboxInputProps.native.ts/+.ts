import { createModule } from "#patch";

export default createModule(
  "Translate native Combobox editor events and resolve accessibility semantics for multiline inputs.",
  `import * as React from "react";
import { Platform, type TextInputProps } from "react-native";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { getNativeMouseModifiers, isNativeNonPrimaryMousePress } from "../../internals/nativeMouseModifiers.native";
import { nativeComboboxKeyEvent } from "../utils/nativeCombobox.native";

type InputProps = TextInputProps &
  Pick<React.ComponentPropsWithoutRef<"input">, "onClick" | "onKeyDown">;

type MultilineAccessibilityProps = Pick<TextInputProps, "multiline" | "role" | "accessibilityState"> &
  Pick<React.AriaAttributes, "aria-expanded" | "aria-controls" | "aria-haspopup" | "aria-autocomplete">;

export function nativeComboboxInputAccessibility(element: React.ReactElement | null, expanded: boolean) {
  const input = element as React.ReactElement<MultilineAccessibilityProps> | null;
  if (!input?.props.multiline || expanded) {
    return element;
  }
  return React.cloneElement(input, {
    role: input.props.role === "combobox" ? undefined : input.props.role,
    accessibilityState: { ...input.props.accessibilityState, expanded: undefined },
    "aria-expanded": undefined,
    "aria-controls": undefined,
    "aria-haspopup": undefined,
    "aria-autocomplete": undefined,
  });
}

export function nativeComboboxInputProps(
  props: InputProps,
  selectionStartRef: React.RefObject<number | undefined>,
  requestSubmit: (event: React.SyntheticEvent) => void,
  disabled: boolean,
  readOnly: boolean,
  leaveByTab: (event: React.SyntheticEvent) => void,
): InputProps {
  const { onClick, onKeyDown, ...rest } = props;
  const mouse = !disabled && Platform.OS === "android" ? getNativeMouseModifiers() : null;
  return {
    ...rest,
    onKeyDown(event) {
      if ((event.nativeEvent as { rnbaseComboboxEditorEscape?: boolean })?.rnbaseComboboxEditorEscape) {
        onKeyDown?.(nativeComboboxKeyEvent(event, "Escape"));
      } else {
        onKeyDown?.(event);
      }
    },
    submitBehavior: rest.submitBehavior ?? "submit",
    onPressIn(event) {
      rest.onPressIn?.(event);
      if (!disabled && !isNativeEventPrevented(event) && !isNativeNonPrimaryMousePress(mouse, event)) {
        onClick?.(event as unknown as React.MouseEvent<HTMLInputElement>);
      }
    },
    onSelectionChange(event) {
      selectionStartRef.current = event.nativeEvent.selection.start;
      rest.onSelectionChange?.(event);
    },
    onKeyPress(event) {
      rest.onKeyPress?.(event);
      const { key, rnbasePopupEditorTab } = event.nativeEvent as typeof event.nativeEvent & {
        rnbasePopupEditorTab?: boolean;
      };
      if (key.length > 1 && key !== "Enter" && !isNativeEventPrevented(event)) {
        const keyEvent = nativeComboboxKeyEvent(event, key);
        onKeyDown?.(keyEvent);
        // The iPhone binding replaces UIKit's Tab, so its default action happens here.
        if (rnbasePopupEditorTab && !isNativeEventPrevented(keyEvent)) leaveByTab(event);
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
