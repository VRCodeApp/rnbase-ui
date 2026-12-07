import { definePatch } from "#patch";

import { createRangesEdits } from "#ranges";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, prop, inputProps, nativeRenderProps, importAfter, findMethod, method } =
      createRangesEdits(root, file);
    nativeRenderProps("TextInput");
    importAfter(
      "../root/NumberFieldRootContext",
      `import { isNativeEventPrevented } from '../../internals/nativeEventPrevented.native';
import { useNativeFormInputSelection } from '../../internals/form-context/NativeFormContext.native';
import { nativeKeyboardEvent } from '../../internals/nativeKeyboardEvent.native';
import { getNativeHardwareTextInput, isNativeEditorInvalid, hasNativeNumberFieldPaste, NativeHardwareInput, type NativeHardwareKey, type NativeNumberFieldPasteEvent } from '../../internals/NativeHardwareKeyScope.native';
import { NativeTextInputAutofill, type NativeTextInputAutofillEvent } from '../../internals/NativeTextInputAutofill.native';
import { NativeNumberFieldWheel, useNativeNumberFieldInput } from './useNativeNumberFieldInput.native';
import { useNativeFieldConstraint } from '../../field/root/useFieldValidation.native';
import { SPACE_SEPARATOR_RE } from '../utils/parse';`,
    );
    replace(
      "const { render, className, style, ...elementProps } = componentProps;",
      "const { render, className, style, classifyNativePaste, validateNativeAutofill, ...elementProps } = componentProps;",
    );
    const publicProps = root
      .findAll({ rule: { kind: "interface_declaration" } })
      .find((node) => node.field("name")?.text() === "NumberFieldInputProps");
    const propsBody = publicProps?.field("body");
    if (!propsBody) throw new Error(`Native range patch drift in ${file}: missing input interface`);
    const propStart = propsBody.range().start.index + 1;
    edits.push({
      startPos: propStart,
      endPos: propStart,
      insertedText: `
  /**
   * Validate an attempted Android 31+ autofill value even when its numeric change is canceled.
   * Set an Android autofill hint with autoComplete to make the editor discoverable.
   * @default false
   */
  validateNativeAutofill?: boolean | undefined;
  /**
   * Classify native UIKit paste edits on this iOS TextInput when supported by the installed app.
   * @default false
   */
  classifyNativePaste?: boolean | undefined;
`,
    });
    replace(
      "const pendingCaretRef = React.useRef<number | null>(null);",
      `const nativeInput = useNativeNumberFieldInput(componentProps.form, componentProps.selection, classifyNativePaste);
  const selectionRef = useNativeFormInputSelection(() => inputValue, componentProps);
  type NativeEdit = import('react-native').TextInputChangeEvent['nativeEvent'];
  const clipboardEdit = React.useRef<{ target: number; firstCount: number; change?: NativeEdit } | null>(null);

  function onNumberFieldPaste({ nativeEvent }: NativeNumberFieldPasteEvent) {
    const { target, eventCount, complete } = nativeEvent;
    if (!complete) {
      clipboardEdit.current = { target, firstCount: eventCount };
      return;
    }

    const edit = clipboardEdit.current;
    clipboardEdit.current = null;
    if (!edit || edit.target !== target || edit.change?.eventCount !== eventCount || disabled || readOnly) return;
    applyPaste(edit.change);
  }

  function applyPaste(change: NativeEdit) {
    const { text } = change;
    const parsed = parseNumber(text, locale, formatOptionsRef.current);
    if (parsed === null) return;

    allowInputSyncRef.current = false;
    setValue(parsed, createChangeEventDetails(REASONS.inputPaste, change));
    setInputValue(text);
  }`,
    );
    replace("useIsoLayoutEffect(() => { if (pendingCaretRef.current != null) { $$$BODY } });");
    replace("import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';");
    replace("import { SafeReact } from '@base-ui/utils/safeReact';");
    replace("import { warn } from '@base-ui/utils/warn';");
    inputProps("...nativeInput.props");
    inputProps("...(hasNativeNumberFieldPaste && { onNumberFieldPaste })");
    prop("autoCorrect", "autoCorrect: false");
    prop("spellCheck", "spellCheck: false");
    replace(
      "const targetValue = event.currentTarget.value;",
      `const targetValue = event.nativeEvent.text;
      const bulkNumberKeys = nativeInput.getBulkNumberKeys(inputValue, targetValue);`,
    );
    replace(
      "if (event.nativeEvent.defaultPrevented) { return; }",
      `const pasted = nativeInput.takePaste(event.nativeEvent);
      const rejectedEdit = nativeInput.consumeRejectedEdit(inputValue, event.nativeEvent);
      const edit = clipboardEdit.current;
      if (edit && edit.target === event.nativeEvent.target && event.nativeEvent.eventCount >= edit.firstCount) {
        if (!event.nativeEvent.defaultPrevented && !isNativeEventPrevented(event)) {
          edit.change = event.nativeEvent;
        }
        return;
      }
      if (event.nativeEvent.defaultPrevented || isNativeEventPrevented(event) || disabled || readOnly) { return; }
      if (pasted) {
        applyPaste(event.nativeEvent);
        return;
      }
      if (rejectedEdit) return;`,
    );
    replace(
      "allowedNonNumericKeys.has(ch)",
      "(allowedNonNumericKeys.has(ch) || bulkNumberKeys?.has(ch) || (allowedNonNumericKeys.has(' ') && SPACE_SEPARATOR_RE.test(ch)))",
    );
    const keyDown = findMethod("onKeyDown");
    edits.push(keyDown.field("name").replace("onKeyPress"));
    edits.push(
      keyDown
        .field("parameters")
        .replace("(keyEvent: import('react-native').TextInputKeyPressEvent)"),
    );
    const keyGuard = keyDown.find({
      rule: { pattern: "if (event.defaultPrevented || readOnly || disabled) { return; }" },
    });
    if (!keyGuard) throw new Error(`Native range patch drift in ${file}: missing key guard`);
    edits.push(
      keyGuard.replace(`nativeInput.clearRejectedEdit();
      if (isNativeEventPrevented(keyEvent) || readOnly || disabled) { return; }
      const event = nativeKeyboardEvent(keyEvent, keyEvent.nativeEvent.key);`),
    );
    replace(
      "const selectionStart = event.currentTarget.selectionStart;",
      "const { start: selectionStart, end: selectionEnd } = nativeInput.getSelection() ?? {};",
    );
    replace("const selectionEnd = event.currentTarget.selectionEnd;");
    replace(
      "event.which === 229",
      "nativeEvent.isComposing || event.which === 229 || event.keyCode === 229",
    );
    replace(
      "let changed = false;",
      `if (!isStepKey && boundaryValue === null) {
        nativeInput.rejectKeyEdit(inputValue, keyEvent.nativeEvent);
        return;
      }

      let changed = false;`,
    );
    replace(
      "changed = setValue(boundaryValue, createChangeEventDetails(REASONS.keyboard, nativeEvent));",
      `const details = createChangeEventDetails(REASONS.keyboard, nativeEvent);
      changed = setValue(boundaryValue, details);
      if (details.isCanceled && hadManualInput) allowInputSyncRef.current = false;`,
    );
    const stepEnd = keyDown
      .find({ rule: { pattern: "changed = incrementValue(amount, { $$$PROPS });" } })
      ?.range().end.index;
    if (stepEnd === undefined)
      throw new Error(`Native range patch drift in ${file}: missing key step`);
    edits.push({
      startPos: stepEnd,
      endPos: stepEnd,
      insertedText: "\n        if (!changed && hadManualInput) allowInputSyncRef.current = false;",
    });
    for (const name of ["onFocus", "onBlur"]) {
      const start = findMethod(name).field("body").range().start.index + 1;
      edits.push({
        startPos: start,
        endPos: start,
        insertedText: "\n      nativeInput.clearRejectedEdit();",
      });
    }
    method("onPaste", "onAccessibilityAction: nativeInput.onAccessibilityAction");
    replace("[forwardedRef, inputRef]", "[forwardedRef, nativeInput.attachInput, selectionRef]");
    replace(
      "return element;",
      `const textInput = getNativeHardwareTextInput(inputValue, readOnly, disabled, componentProps);
  const hardwareKeys: NativeHardwareKey[] = [];
  if (!textInput.readOnly && !textInput.disabled) {
    hardwareKeys.push('ArrowUp', 'ArrowDown');
    if (min != null) hardwareKeys.push('Home');
    if (max != null) hardwareKeys.push('End');
  }

  function handleNativeAutofill(event: NativeTextInputAutofillEvent) {
    const parsed = parseNumber(event.text, locale, formatOptionsRef.current);
    if (parsed === null && event.text.trim() !== '') return;

    const previousSync = allowInputSyncRef.current;
    allowInputSyncRef.current = true;
    const details = createChangeEventDetails(REASONS.none, event as unknown as Event);
    const changed = setValue(parsed, details);
    if (details.isCanceled) allowInputSyncRef.current = previousSync;
    if (!changed) {
      clearErrors(name);
      validation.change(details.isCanceled ? parsed : lastChangedValueRef.current);
    }
  }

  return (
    <>
      <NativeHardwareInput<HTMLInputElement>
        targetRef={inputRef}
        keys={hardwareKeys}
        textInput={textInput}
        editorContentInvalid={isNativeEditorInvalid(element)}
        numberFieldPaste
        onKeyDown={(event) => {
          // The Android scope handles keys that the TextInput does not emit as keypress events.
          const props = element?.props as import('react-native').TextInputProps | undefined;
          const handle = props?.onKeyPress ?? inputProps.onKeyPress;
          handle(event as unknown as import('react-native').TextInputKeyPressEvent);
        }}
      >
        {element}
      </NativeHardwareInput>
      {!textInput.disabled && !textInput.readOnly && <NativeNumberFieldWheel />}
      {validateNativeAutofill && !textInput.disabled && !textInput.readOnly && (
        <NativeTextInputAutofill targetRef={inputRef} onAutofill={handleNativeAutofill} />
      )}
    </>
  );`,
    );
    replace(
      "useRegisterFieldControl(inputRef, id, value, undefined, !disabled, nameProp);",
      `useRegisterFieldControl(inputRef, id, value, undefined, !disabled, nameProp);
  useNativeFieldConstraint(validation, inputRef, !disabled, nativeInput.getError);`,
    );
    return root.commitEdits(edits);
  },
});
