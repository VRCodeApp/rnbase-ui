import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createRangesEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, prop, inputProps, nativeRenderProps, importAfter, method } =
      createRangesEdits(root, file);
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
    return root.commitEdits(edits);
  },
});
