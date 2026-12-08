import { definePatch } from "#patch";

import { createRangesEdits } from "#ranges";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, prop, inputProps, nativeRenderProps, importAfter, findMethod, method } =
      createRangesEdits(root, file);
    nativeRenderProps("TextInput");
    replace(
      "[forwardedRef, listItemRef, inputRef]",
      "[forwardedRef, listItemRef, inputRef, selectionRef, pasteRef]",
    );
    importAfter(
      "../utils/otp",
      `import { useNativeFormInputSelection } from '../../internals/form-context/NativeFormContext.native';
import { findNodeHandle, NativeModules, Platform, type GestureResponderEvent } from 'react-native';
import { getNativeOTPKeys, isNativeOTPSlotSelected, recordNativeOTPSelection, selectNativeOTPSlot, useIOSOtpPasteRef, type IOSOtpPaste } from '../root/nativeOTPFocus.native';
import { getNativeHardwareTextInput, NativeHardwareInput, type NativeOtpCompositionEvent, type NativeOtpPasteEvent } from '../../internals/NativeHardwareKeyScope.native';
import { nativeKeyboardEvent } from '../../internals/nativeKeyboardEvent.native';
import { isNativeEventPrevented } from '../../internals/nativeEventPrevented.native';
import { useNativeLabelAction } from '../../internals/labelable-provider/NativeLabelContext.native';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
type IOSMarkedText = {
  watch(tag: number): boolean;
  unwatch(tag: number): void;
  takePhase(tag: number, eventCount: number): 'marked' | 'finish' | null;
};
const iosMarkedText: IOSMarkedText | undefined =
  Platform.OS === 'ios' ? NativeModules.RnbaseOtpMarkedText : undefined;`,
    );
    replace(
      "const [composingValue, setComposingValue] = React.useState<string | null>(null);",
      `const [composingValue, setComposingValue] = React.useState<string | null>(null);
    const composition = React.useRef<{ acceptedText: string; preventedText?: string } | null>(null);
    const backspaceHandled = React.useRef(false);
    const markedBackspaceTime = React.useRef<number | undefined>(undefined);
    const selectionPress = React.useRef<GestureResponderEvent['nativeEvent']['identifier'] | null>(null);
    const vetoedPress = React.useRef<GestureResponderEvent['nativeEvent']['identifier'] | null>(null);
    const observedTag = React.useRef<number | null>(null);
    const clearComposition = useStableCallback(() => {
      if (composition.current) {
        composition.current = null;
        setComposingValue(null);
      }
    });
    const observeEditor = React.useCallback((host: HTMLInputElement | null) => {
      if (!iosMarkedText) return;
      let tag: number | null = null;
      if (host) {
        // A custom render can expose an imperative handle instead of a Fabric host.
        try { tag = findNodeHandle(host as unknown as React.Component); } catch { /* no native editor */ }
      }
      if (observedTag.current === tag) return;
      if (observedTag.current != null) {
        iosMarkedText.unwatch(observedTag.current);
      }
      if (host) clearComposition();
      observedTag.current = tag != null && iosMarkedText.watch(tag) ? tag : null;
    }, [clearComposition]);
    // A consumer can change its callback ref while retaining the same editor.
    React.useLayoutEffect(() => { observeEditor(inputRef.current); });
    React.useLayoutEffect(() => () => observeEditor(null), [observeEditor]);`,
    );
    replace(
      "const inputState = getOTPFieldInputState(state, slotValue, index);",
      `const inputState = getOTPFieldInputState(state, slotValue, index);
    const selectionRef = useNativeFormInputSelection(() => composingValue ?? slotValue, componentProps);
    const hardwareInput = getNativeHardwareTextInput(slotValue, readOnly, disabled, componentProps);
    const canCompose = !hardwareInput.disabled && !hardwareInput.readOnly;
    const commitPaste = useStableCallback((nativeEvent: NativeOtpPasteEvent['nativeEvent'] | IOSOtpPaste) => {
      if (!canCompose) return;
      backspaceHandled.current = false;
      clearComposition();
      commitValue(nativeEvent.text, REASONS.inputPaste, { nativeEvent } as unknown as React.SyntheticEvent<HTMLInputElement>);
    });
    const pasteRef = useIOSOtpPasteRef(canCompose, commitPaste);
    React.useLayoutEffect(() => {
      if (!canCompose) clearComposition();
    }, [canCompose, clearComposition]);
    function onOtpComposition(event: NativeOtpCompositionEvent) {
      const { phase, text } = event.nativeEvent;
      if (phase === 'start') {
        if (canCompose) {
          backspaceHandled.current = false;
          composition.current = { acceptedText: slotValue };
        }
        return;
      }
      const pending = composition.current;
      clearComposition();
      // The editor's regular onChange owns consumer cancellation. Check its accepted text
      // before committing the bridge's final sample, including a finish with no text change.
      if (phase === 'finish' && canCompose && pending && pending.preventedText === undefined &&
          pending.acceptedText === text) {
        commitValue(text, REASONS.inputChange, event as unknown as React.SyntheticEvent<HTMLInputElement>);
      }
    }`,
    );
    replace("event.currentTarget.value = slotValue;", "");
    replace("event.currentTarget.select();", "selectNativeOTPSlot(inputRef.current, slotValue);");
    replace("handleInputBlur(event);", "clearComposition(); handleInputBlur(event);");
    prop("maxLength", "submitBehavior: 'submit'");
    prop("autoCorrect", "autoCorrect: false, autoCapitalize: 'none'");
    prop("spellCheck", "spellCheck: false");
    method(
      "onCompositionStart",
      "onSubmitEditing() { if (!composition.current && !disabled && index < length - 1) focusInput(index + 1); }",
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
      const text = event.nativeEvent.text;
      const prevented = isNativeEventPrevented(event);
      const tag = observedTag.current;
      const phase = tag != null && tag === event.nativeEvent.target
        ? iosMarkedText?.takePhase(tag, event.nativeEvent.eventCount) : null;
      if (phase === 'marked' && !canCompose) return;
      if (phase === 'marked' && !composition.current) {
        backspaceHandled.current = false;
        composition.current = { acceptedText: slotValue };
      }
      if (phase === 'finish') {
        const pending = composition.current;
        clearComposition();
        if (pending && canCompose && !prevented && pending.preventedText !== text) {
          commitValue(text, REASONS.inputChange, event);
        }
        return;
      }
      if (composition.current) {
        composition.current.preventedText = prevented ? text : undefined;
        if (!prevented && canCompose) {
          composition.current.acceptedText = text;
          setComposingValue(text);
        }
        return;
      }
      if (prevented || disabled || readOnly) return;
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
      "isNativeEventPrevented(event) || disabled || composition.current || event.nativeEvent?.isComposing",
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
      `onEndEditing() {
      backspaceHandled.current = false;
      markedBackspaceTime.current = undefined;
      clearComposition();
    },
    onKeyPress(event: import('react-native').TextInputKeyPressEvent) {
      backspaceHandled.current = false;
      const { key } = event.nativeEvent;
      const markedTime = markedBackspaceTime.current;
      markedBackspaceTime.current = undefined;
      if (key === 'Backspace' && markedTime !== undefined &&
          markedTime === (event.nativeEvent as { timeStamp?: number }).timeStamp) return;
      if (composition.current || isNativeEventPrevented(event)) return;
      // The soft keyboard can also report the resulting empty text through onChange.
      backspaceHandled.current = key === 'Backspace' && !disabled && !readOnly;
      inputProps.onKeyDown(nativeKeyboardEvent(event, key));
    }`,
    );
    method(
      "onMouseDown",
      `onPressIn(event: GestureResponderEvent) {
      selectionPress.current = null;
      vetoedPress.current = isNativeEventPrevented(event) ? event.nativeEvent.identifier ?? null : null;
      if (isNativeEventPrevented(event) || disabled) return;
      if (index > value.length) {
        focusInput(value.length);
      } else if (slotValue) {
        selectionPress.current = event.nativeEvent.identifier ?? null;
        selectNativeOTPSlot(inputRef.current, slotValue);
      }
    },
    onPress(event: GestureResponderEvent) {
      const vetoed = vetoedPress.current;
      vetoedPress.current = null;
      const host = inputRef.current as unknown as { focus?: () => void } | null;
      if (host && vetoed != null && vetoed === event.nativeEvent.identifier) {
        // TextInput calls focus() right after this handler returns. Ignore only that call.
        const own = Object.getOwnPropertyDescriptor(host, 'focus');
        Object.defineProperty(host, 'focus', { configurable: true, writable: true, value: () => {} });
        queueMicrotask(() => {
          if (own) Object.defineProperty(host, 'focus', own);
          else delete host.focus;
        });
      }
      const identifier = selectionPress.current;
      selectionPress.current = null;
      // The stock editor can place its caret on release even after the press selected the slot.
      if (identifier != null && identifier === event.nativeEvent.identifier &&
          !disabled && slotValue && !isNativeEventPrevented(event)) {
        selectNativeOTPSlot(inputRef.current, slotValue);
      }
    }`,
    );
    replace(
      "const direction = useDirection();",
      `const direction = useDirection();
  const focusFirst = useStableCallback(() => focusInput(0));
  const fieldLabel = useNativeLabelAction(getInputId(index), index === 0 && !disabled, focusFirst);`,
    );
    prop("aria-label", "'aria-label': ariaLabel, accessibilityLabel: inheritedFieldLabel");
    replace(
      "const inheritedLabel = externalAriaLabelledBy ?? inputAriaLabelledBy;",
      `const nativeLabelledBy = Platform.OS === 'android' ? elementProps.accessibilityLabelledBy : undefined;
  const inheritedLabel = externalAriaLabelledBy ?? (nativeLabelledBy == null ? inputAriaLabelledBy : undefined);`,
    );
    replace(
      "const ariaLabel = index === 0 ? undefined : slotAriaLabel;",
      `const ariaLabel = index === 0 ? undefined : slotAriaLabel;
  // iOS TextInput needs label text because it cannot resolve accessibilityLabelledBy.
  const usesFieldLabel = Platform.OS === 'ios' && inputAriaLabelledBy != null &&
    ariaLabel == null && externalAriaLabelledBy == null && elementProps.accessibilityLabelledBy == null;
  const hasExplicitAndroidLabelId = Platform.OS === 'android' &&
    (externalAriaLabelledBy != null || nativeLabelledBy != null);
  const inheritedFieldLabel = (index === 0 && !hasExplicitAndroidLabelId) || usesFieldLabel
    ? fieldLabel : undefined;
  const hasFieldLabel = fieldLabel != null || inputAriaLabelledBy != null;
  const readHasFieldLabel = useStableCallback(() => hasFieldLabel);`,
    );
    replace(
      "React.useEffect(() => { $$$CHECKS }, [index, slotAriaLabel]);",
      `React.useEffect(() => {
      if (index !== 0 || slotAriaLabel == null || hasFieldLabel) return undefined;
      const ownerStackMessage = SafeReact.captureOwnerStack?.() || '';
      let canceled = false;
      // Field.Label registers in a layout effect. Read the committed association after it settles.
      queueMicrotask(() => {
        if (!canceled && !readHasFieldLabel()) {
          warn('<OTPField.Input> ignores \`aria-label\` on the first input. Use \`<Field.Label>\` to label the OTP field.', ownerStackMessage);
        }
      });
      return () => { canceled = true; };
    }, [index, slotAriaLabel, hasFieldLabel, readHasFieldLabel]);`,
    );
    replace(
      "[inputProps, elementProps]",
      `[
    inputProps,
    elementProps,
    // A null label leaves React Android's previous content description on the editor.
    Platform.OS === 'android' && {
      accessibilityLabel: elementProps.accessibilityLabel ?? inheritedFieldLabel ?? '',
    },
    readOnly && { inputMode: 'none' },
    // UIKit focuses a touched text field before JS can veto the press. Keep the touch on the
    // React host until the slot is focused, so only React Native's press handling can focus it.
    Platform.OS === 'ios' && elementProps.onPressIn != null &&
      (elementProps.pointerEvents == null || elementProps.pointerEvents === 'auto') &&
      !(state.focused && activeIndex === index) && { pointerEvents: 'box-only' },
  ]`,
    );
    replace(
      "return element;",
      `const { onKeyDown } = element.props as { onKeyDown?: React.KeyboardEventHandler<HTMLInputElement> };
  return (
    <NativeHardwareInput targetRef={inputRef} keys={getNativeOTPKeys(disabled, readOnly)} onKeyDown={onKeyDown} textInput={hardwareInput} onOtpComposition={onOtpComposition}
      deferReleaseFocus={elementProps.onPressIn != null}
      onOtpBatchBackspace={(event) => {
        const { marked, timeStamp } = event.nativeEvent;
        markedBackspaceTime.current = marked ? timeStamp : undefined;
      }}
      onOtpPaste={(event: NativeOtpPasteEvent) => commitPaste(event.nativeEvent)}
    >
      {element}
    </NativeHardwareInput>
  );`,
    );
    inputProps();
    return root.commitEdits(edits);
  },
});
