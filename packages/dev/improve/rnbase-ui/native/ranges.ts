import type { Edit, SgNode } from "@codemod.com/jssg-types/main";
import type TSX from "@codemod.com/jssg-types/langs/tsx";
import { propertyName } from "#property-name";

type Node = SgNode<TSX>;

export const rangePatchTargets = [
  "slider/root/SliderRoot.tsx",
  "slider/label/SliderLabel.tsx",
  "number-field/root/NumberFieldRoot.tsx",
  "number-field/root/NumberFieldRootContext.ts",
  "number-field/input/NumberFieldInput.tsx",
  "otp-field/root/OTPFieldRoot.tsx",
  "otp-field/input/OTPFieldInput.tsx",
  "avatar/root/AvatarRoot.tsx",
  "scroll-area/content/ScrollAreaContent.tsx",
  "scroll-area/corner/ScrollAreaCorner.tsx",
  "meter/root/MeterRoot.tsx",
  "meter/indicator/MeterIndicator.tsx",
  "progress/root/ProgressRoot.tsx",
  "progress/indicator/ProgressIndicator.tsx",
] as const;

export function patchRanges(root: Node, file: string) {
  const edits: Edit[] = [];

  function one(pattern: string, kind?: string) {
    const matches = root
      .findAll({ rule: { pattern } })
      .filter((node) => !kind || node.kind() === kind);
    if (matches.length !== 1) {
      throw new Error(
        `Native range patch drift in ${file}: expected one ${pattern}, found ${matches.length}`,
      );
    }
    return matches[0];
  }

  function replace(pattern: string, text = "", kind?: string) {
    edits.push(one(pattern, kind).replace(text));
  }

  function prop(name: string, text: string) {
    const matches = root
      .findAll<"pair">({ rule: { kind: "pair" } })
      .filter((node) => propertyName(node.field("key")) === name);
    if (matches.length !== 1) {
      throw new Error(
        `Native range patch drift in ${file}: expected one property ${name}, found ${matches.length}`,
      );
    }
    edits.push(matches[0].replace(text));
  }

  function inputProps(spread = "") {
    const declaration = root
      .findAll<"variable_declarator">({ rule: { kind: "variable_declarator" } })
      .find((node) => node.field("name").text() === "inputProps");
    if (!declaration) throw new Error(`Native range patch drift in ${file}: missing inputProps`);
    edits.push(declaration.field("type").replace(""));
    const start = declaration.field("value").range().start.index + 1;
    if (spread) edits.push({ startPos: start, endPos: start, insertedText: ` ${spread},` });
  }

  function nativeRenderProps(host: "TextInput" | "View") {
    const generic = root
      .findAll<"generic_type">({ rule: { kind: "generic_type" } })
      .find((node) => node.field("name").text() === "BaseUIComponentProps");
    if (!generic)
      throw new Error(`Native range patch drift in ${file}: missing BaseUIComponentProps`);
    const argumentsList = generic
      .field("type_arguments")
      .children()
      .filter((node) => node.isNamed());
    const nativeProps = `React.ComponentPropsWithRef<typeof import('react-native').${host}>`;
    if (argumentsList.length === 3) {
      edits.push(argumentsList[2].replace(nativeProps));
    } else if (argumentsList.length === 2) {
      const state = argumentsList[1];
      edits.push(state.replace(`${state.text()}, ${nativeProps}`));
    } else {
      throw new Error(
        `Native range patch drift in ${file}: unexpected BaseUIComponentProps arguments`,
      );
    }
  }

  function importAfter(source: string, text: string) {
    const anchors = root
      .findAll<"import_statement">({ rule: { kind: "import_statement" } })
      .filter((node) => node.field("source").text().slice(1, -1) === source);
    if (anchors.length === 0) {
      throw new Error(`Native range patch drift in ${file}: expected import from ${source}`);
    }
    edits.push(anchors[0].replace(`${anchors[0].text()}\n${text}`));
  }

  function findMethod(name: string) {
    const methods = root
      .findAll<"method_definition">({ rule: { kind: "method_definition" } })
      .filter((node) => node.field("name").text() === name);
    if (methods.length !== 1) {
      throw new Error(
        `Native range patch drift in ${file}: expected one method ${name}, found ${methods.length}`,
      );
    }
    return methods[0];
  }

  function method(name: string, text: string) {
    edits.push(findMethod(name).replace(text));
  }

  function hiddenField() {
    const inputs = root
      .findAll<"jsx_self_closing_element">({ rule: { kind: "jsx_self_closing_element" } })
      .filter((node) => node.field("name").text() === "input");
    if (inputs.length !== 1) {
      throw new Error(`Native range patch drift in ${file}: expected one hidden input`);
    }
    return inputs[0];
  }

  switch (file) {
    case "slider/root/SliderRoot.native.tsx":
      importAfter(
        "./SliderRootContext",
        `import { NativeSliderProvider } from './NativeSliderContext.native';
import { useNativeSliderFocus } from './useNativeSliderFocus.native';
import { useNativeValueForm } from './useNativeValueForm.native';`,
      );
      replace("areValuesEqual(newValue, valueUnwrapped)", "areValuesEqual(newValue, fieldValue)");
      replace(`const EventConstructor = nativeEvent.constructor as typeof Event;`);
      replace(
        "const clonedEvent = new EventConstructor(nativeEvent.type, nativeEvent);",
        "const clonedEvent = { ...nativeEvent } as typeof nativeEvent;",
      );
      replace("const activeEl = activeElement(ownerDocument(sliderRef.current));");
      replace("if (contains(sliderRef.current, activeEl)) { $$$BODY }");
      replace(
        "const { state: fieldState, disabled: fieldDisabled, name: fieldName, setTouched, setDirty, validityData, validation } = useFieldRootContext();",
        "const { state: fieldState, disabled: fieldDisabled, name: fieldName, setTouched, setDirty, validityData, validation, validationMode } = useFieldRootContext();",
      );
      replace(
        "useRegisterFieldControl(validation.inputRef, id, fieldValue, undefined, !disabled, nameProp);",
        `const focus = useNativeSliderFocus(disabled, (reason) => {
    setActive(-1);
    if (reason === 'blur' && !disabled) {
      setTouched(true);
      if (validationMode === 'onBlur') void validation.commit(fieldValue);
    }
  });
  useRegisterFieldControl(focus.fieldRef, id, fieldValue, undefined, !disabled, nameProp);
  useNativeValueForm({ controlRef: focus.fieldRef, id, form, name, value: fieldValue, disabled });`,
      );
      replace(
        "<CompositeList elementsRef={thumbRefs} onMapChange={setThumbMap}>{element}</CompositeList>",
        "<NativeSliderProvider focus={focus}><CompositeList elementsRef={thumbRefs} onMapChange={setThumbMap}>{element}</CompositeList></NativeSliderProvider>",
      );
      break;
    case "slider/label/SliderLabel.native.tsx":
      replace(
        "function focusControl(event: React.MouseEvent, controlId: string | undefined) { $$$BODY }",
        "function focusControl() { if (state.values.length === 1) { thumbRefs.current[0]?.focus?.(); } }",
      );
      replace(
        "const { state, setLabelId, controlRef, rootLabelId } = useSliderRootContext();",
        "const { state, setLabelId, thumbRefs, rootLabelId } = useSliderRootContext();",
      );
      break;
    case "number-field/root/NumberFieldRoot.native.tsx":
      importAfter(
        "./NumberFieldRootContext",
        "import { focusNativeNumberInput, getNativeNumberInputMode } from './nativeNumberInput.native';",
      );
      replace(
        "const hiddenInputRef = useMergedRefs(inputRefProp, validation.inputRef);",
        "const attachInput = useMergedRefs(inputRef, inputRefProp, validation.inputRef);",
      );
      replace(
        "const [inputMode, setInputMode] = React.useState<InputMode>('numeric');",
        "const inputMode = getNativeNumberInputMode(allowOutOfRange ? -1 : minWithDefault);",
      );
      replace("useIsoLayoutEffect(function setDynamicInputModeForIOS() { $$$BODY }, $DEPS);");
      replace(
        "const focusInput = useStableCallback(() => { $$$BODY });",
        "const focusInput = useStableCallback(() => focusNativeNumberInput(inputRef.current, inputValue.length));",
      );
      replace("React.useEffect(function registerElementWheelListener() { $$$BODY }, $DEPS);");
      const refProperty = root.find({
        rule: { kind: "shorthand_property_identifier", regex: "^inputRef$" },
      });
      if (!refProperty)
        throw new Error(`Native range patch drift in ${file}: missing inputRef property`);
      edits.push(refProperty.replace("inputRef, attachInput, validationStep: stepProp"));
      const refDependency = root
        .findAll({ rule: { kind: "identifier", regex: "^inputRef$" } })
        .find((node) => node.parent()?.is("array"));
      if (!refDependency)
        throw new Error(`Native range patch drift in ${file}: missing inputRef dependency`);
      edits.push(refDependency.replace("inputRef, attachInput, stepProp"));
      edits.push(hiddenField().replace(""));
      break;
    case "number-field/root/NumberFieldRootContext.native.ts": {
      const inputRef = root
        .findAll<"property_signature">({ rule: { kind: "property_signature" } })
        .find((node) => node.field("name").text() === "inputRef");
      if (!inputRef) throw new Error(`Native range patch drift in ${file}: missing inputRef`);
      edits.push(
        inputRef.replace(
          `${inputRef.text()}; attachInput: React.RefCallback<HTMLInputElement>; validationStep: number | 'any'`,
        ),
      );
      break;
    }
    case "number-field/input/NumberFieldInput.native.tsx":
      nativeRenderProps("TextInput");
      importAfter(
        "../root/NumberFieldRootContext",
        `import { isNativeEventPrevented } from '../../internals/nativeEventPrevented.native';
import { getNativeHardwareTextInput, NativeHardwareInput } from '../../internals/NativeHardwareKeyScope.native';
import { useNativeNumberFieldInput } from './useNativeNumberFieldInput.native';
import { useNativeFieldConstraint } from '../../field/root/useFieldValidation.native';`,
      );
      replace(
        "const pendingCaretRef = React.useRef<number | null>(null);",
        "const nativeInput = useNativeNumberFieldInput();",
      );
      replace("useIsoLayoutEffect(() => { if (pendingCaretRef.current != null) { $$$BODY } });");
      inputProps("...nativeInput.props");
      prop("autoCorrect", "autoCorrect: false");
      prop("spellCheck", "spellCheck: false");
      // Read the full native text. RN delivers typing, paste, and autofill through the same event.
      replace(
        "const targetValue = event.currentTarget.value;",
        "const targetValue = event.nativeEvent.text;",
      );
      replace(
        "if (event.nativeEvent.defaultPrevented) { return; }",
        "if (isNativeEventPrevented(event) || disabled || readOnly) { return; }",
      );
      method("onKeyDown", "onKeyPress: nativeInput.onKeyPress");
      method("onPaste", "onAccessibilityAction: nativeInput.onAccessibilityAction");
      replace("[forwardedRef, inputRef]", "[forwardedRef, nativeInput.attachInput]");
      replace(
        "return element;",
        `return (
    <NativeHardwareInput targetRef={inputRef} keys={[]} textInput={getNativeHardwareTextInput(inputValue, readOnly, disabled, componentProps)}>
      {element}
    </NativeHardwareInput>
  );`,
      );
      replace(
        "useRegisterFieldControl(inputRef, id, value, undefined, !disabled, nameProp);",
        `useRegisterFieldControl(inputRef, id, value, undefined, !disabled, nameProp);
  useNativeFieldConstraint(validation, inputRef, !disabled, nativeInput.getError);`,
      );
      break;
    case "otp-field/root/OTPFieldRoot.native.tsx":
      importAfter(
        "./OTPFieldRootContext",
        `import { focusNativeOTPSlot, selectNativeOTPSlot } from './nativeOTPFocus.native';
import { useNativeOTPForm } from './useNativeOTPForm.native';
import { commitNativeFieldBlur } from '../../field/root/useFieldValidation.native';`,
      );
      replace("const hiddenInputElementRef = React.useRef<HTMLInputElement | null>(null);", "");
      replace("target?.focus();");
      replace(
        "target?.select();",
        "focusNativeOTPSlot(target, valueRef.current[targetIndex] ?? '');",
      );
      replace("function requestSubmit() { $$$BODY }");
      replace("requestSubmit();", "submitForm(eventDetails.event);");
      replace(
        "useRegisterFieldControl(firstInputRef, id, value, undefined, !disabled, nameProp);",
        `useRegisterFieldControl(firstInputRef, id, value, undefined, !disabled, nameProp);
  const submitForm = useNativeOTPForm({ firstInputRef, id, form, name, value, disabled, required, readOnly, length });`,
      );
      replace(
        "const focusedElement = activeElement(ownerDocument(rootRef.current));",
        "const focusedElement = inputRefs.current.find((input) => input && input.isFocused?.());",
      );
      replace(
        "event.currentTarget.select();",
        "selectNativeOTPSlot(inputRefs.current[index], valueRef.current[index] ?? '');",
      );
      replace(
        `if (contains(rootRef.current, event.relatedTarget)) { return; }
`,
        "if (inputRefs.current.some((input) => input?.isFocused?.())) { return; }",
      );
      replace(
        "validation.commit(valueRef.current);",
        "void commitNativeFieldBlur(validation, valueRef.current, 'tooShort');",
      );
      replace("const hiddenInputRef = useMergedRefs(validation.inputRef, hiddenInputElementRef);");
      const hiddenWrapper = hiddenField()
        .ancestors()
        .find((node) => node.is("jsx_expression"));
      if (!hiddenWrapper)
        throw new Error(`Native range patch drift in ${file}: missing hidden input wrapper`);
      edits.push(hiddenWrapper.replace(""));
      break;
    case "otp-field/input/OTPFieldInput.native.tsx":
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
        "isNativeEventPrevented(event) || disabled",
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
        "onPressIn() { if (!disabled && index > value.length) focusInput(value.length); }",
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
      break;
    case "meter/root/MeterRoot.native.tsx":
      nativeRenderProps("View");
      prop("role", "role: 'meter', accessible: true");
      prop("children", "children");
      break;
    case "progress/root/ProgressRoot.native.tsx":
      nativeRenderProps("View");
      prop("role", "role: 'progressbar', accessible: true");
      prop("children", "children");
      break;
    case "meter/indicator/MeterIndicator.native.tsx":
    case "progress/indicator/ProgressIndicator.native.tsx":
      prop("insetInlineStart", "start: 0");
      prop("height", "height: '100%'");
      break;
    case "avatar/root/AvatarRoot.native.tsx":
      edits.push(
        one("useRenderElement('span', componentProps, $OPTIONS)")
          .field("arguments")
          .children()
          .find((node) => node.is("string"))!
          .replace("'div'"),
      );
      break;
    case "scroll-area/content/ScrollAreaContent.native.tsx":
      replace(
        "const { computeThumbPosition } = useScrollAreaViewportContext();",
        "useScrollAreaViewportContext();",
      );
      replace(
        "const { hasMeasuredScrollbar, viewportState } = useScrollAreaRootContext();",
        "const { state: viewportState } = useScrollAreaRootContext();",
      );
      replace("const computeOnInitialResizeRef = React.useRef(hasMeasuredScrollbar);");
      replace("useIsoLayoutEffect(() => { $$$BODY }, [computeThumbPosition]);");
      prop("minWidth", "minWidth: '100%'");
      break;
    case "scroll-area/corner/ScrollAreaCorner.native.tsx":
      replace(
        "const { cornerRef, cornerSize, hiddenState } = useScrollAreaRootContext();",
        "const { cornerSize, state } = useScrollAreaRootContext();",
      );
      replace("[forwardedRef, cornerRef]", "forwardedRef");
      replace("hiddenState.corner", "state.cornerHidden");
      prop("insetInlineEnd", "end: 0");
      break;
  }

  return edits.length > 0 ? root.commitEdits(edits) : null;
}
