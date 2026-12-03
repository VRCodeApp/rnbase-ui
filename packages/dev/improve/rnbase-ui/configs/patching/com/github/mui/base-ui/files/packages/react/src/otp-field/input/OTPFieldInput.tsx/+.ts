import { definePatch } from "#patch";

import { createRangesEdits } from "#ranges";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, prop, inputProps, nativeRenderProps, importAfter, findMethod, method } =
      createRangesEdits(root, file);
    nativeRenderProps("TextInput");
    importAfter(
      "../utils/otp",
      `import { getNativeOTPKeys, isNativeOTPSlotSelected, recordNativeOTPSelection, selectNativeOTPSlot } from '../root/nativeOTPFocus.native';
import { getNativeHardwareTextInput, NativeHardwareInput } from '../../internals/NativeHardwareKeyScope.native';
import { nativeKeyboardEvent } from '../../internals/nativeKeyboardEvent.native';
import { isNativeEventPrevented } from '../../internals/nativeEventPrevented.native';
import { useNativeLabelAction } from '../../internals/labelable-provider/NativeLabelContext.native';
import { useStableCallback } from '@base-ui/utils/useStableCallback';`,
    );
    replace(
      "const [composingValue, setComposingValue] = React.useState<string | null>(null);",
      "const backspaceHandled = React.useRef(false);",
    );
    replace("composingValue ?? slotValue", "slotValue");
    replace("event.currentTarget.value = slotValue;", "");
    replace("event.currentTarget.select();", "selectNativeOTPSlot(inputRef.current, slotValue);");
    prop("maxLength", "submitBehavior: 'submit'");
    prop("autoCorrect", "autoCorrect: false, autoCapitalize: 'none'");
    prop("spellCheck", "spellCheck: false");
    method(
      "onCompositionStart",
      "onSubmitEditing() { if (!disabled && index < length - 1) focusInput(index + 1); }",
    );
    method(
      "onCompositionEnd",
      `onSelectionChange(event: import('react-native').TextInputSelectionChangeEvent) {
      recordNativeOTPSelection(inputRef.current, event.nativeEvent.selection);
    }`,
    );
    method(
      "onChange",
      `onChange(event: import('react-native').TextInputChangeEvent) {
      if (isNativeEventPrevented(event) || disabled || readOnly) return;
      const text = event.nativeEvent.text;
      const ignore = backspaceHandled.current && text === '';
      backspaceHandled.current = false;
      if (!ignore) commitValue(text, REASONS.inputChange, event);
    }`,
    );
    edits.push(
      findMethod("onKeyDown")
        .field("parameters")
        .replace("(event: React.KeyboardEvent<HTMLInputElement>)"),
    );
    replace(
      "event.defaultPrevented || disabled || composingValue != null",
      "isNativeEventPrevented(event) || disabled || event.nativeEvent?.isComposing",
    );
    replace(
      "const firstIndex = 0;",
      `if (event.key == null) {
        event = nativeKeyboardEvent(event, event.nativeEvent?.key);
      }
      const firstIndex = 0;`,
    );
    replace("const inputValue = event.currentTarget.value;");
    replace(
      `const fullSelection = event.currentTarget.selectionStart === 0 && event.currentTarget.selectionEnd === inputValue.length;`,
      "const fullSelection = isNativeOTPSlotSelected(inputRef.current, slotValue);",
    );
    method(
      "onPaste",
      `onEndEditing() { backspaceHandled.current = false; },
    onKeyPress(event: import('react-native').TextInputKeyPressEvent) {
      backspaceHandled.current = false;
      const { key } = event.nativeEvent;
      if (isNativeEventPrevented(event)) return;
      // The soft keyboard can also report the resulting empty text through onChange.
      backspaceHandled.current = key === 'Backspace' && !disabled && !readOnly;
      inputProps.onKeyDown(nativeKeyboardEvent(event, key));
    }`,
    );
    method(
      "onMouseDown",
      `onPressIn(event: import('react-native').GestureResponderEvent) {
      if (!isNativeEventPrevented(event) && !disabled && index > value.length) {
        focusInput(value.length);
      }
    }`,
    );
    replace(
      "const direction = useDirection();",
      `const direction = useDirection();
  const focusFirst = useStableCallback(() => focusInput(0));
  const fieldLabel = useNativeLabelAction(getInputId(index), index === 0 && !disabled, focusFirst);`,
    );
    prop(
      "aria-label",
      "'aria-label': ariaLabel, accessibilityLabel: index === 0 ? fieldLabel : undefined",
    );
    replace(
      "[inputProps, elementProps]",
      "[inputProps, elementProps, readOnly && { inputMode: 'none' }]",
    );
    replace(
      "return element;",
      `const { onKeyDown } = element.props as { onKeyDown?: React.KeyboardEventHandler<HTMLInputElement> };
  return (
    <NativeHardwareInput targetRef={inputRef} keys={getNativeOTPKeys(disabled, readOnly)} onKeyDown={onKeyDown} textInput={getNativeHardwareTextInput(slotValue, readOnly, disabled, componentProps)}>
      {element}
    </NativeHardwareInput>
  );`,
    );
    inputProps();
    return root.commitEdits(edits);
  },
});
