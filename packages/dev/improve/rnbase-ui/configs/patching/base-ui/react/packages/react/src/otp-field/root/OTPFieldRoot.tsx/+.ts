import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createRangesEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, importAfter, hiddenField } = createRangesEdits(root, file);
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
    return root.commitEdits(edits);
  },
});
