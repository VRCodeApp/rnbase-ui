import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @base-ui/utils/useIsoLayoutEffect",
        `import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";

import type { TextInputProps } from "react-native";

import { useControlled } from "@base-ui/utils/useControlled";`,
      );
      module.remove("import from @base-ui/utils/useTimeout", "import from ../root/FieldRoot");
      module.before(
        "import from ../../internals/labelable-provider/LabelableContext",
        `import { useNativeForm } from "../../internals/form-context/NativeFormContext.native";

import { useNativeFieldForm } from "../../internals/form-context/NativeFieldFormProvider.native";`,
      );
      module.before(
        "import from ../../internals/field-constants/constants",
        'import { useNativeLabelAction } from "../../internals/labelable-provider/NativeLabelContext.native";',
      );
      module.remove("import from ../../internals/types");
      module.before(
        "import from ../../internals/useValueChanged",
        `import { useFieldsetRootContext } from "../../fieldset/root/FieldsetRootContext";

import { useFieldItemContext } from "../item/FieldItemContext";`,
      );
      module.replace(
        'import type { BaseUIChangeEventDetails } from "../../internals/createBaseUIEventDetails" ;',
        `import { REQUIRED_CONSTRAINT, useNativeFieldConstraint } from "../root/useFieldValidation.native";

import { NativeStandaloneField } from "../root/NativeStandaloneField.native";

import type {
  FieldControlProps as SharedFieldControlProps,
  FieldControlState,
  FieldControlChangeEventDetails,
  FieldControlChangeEventReason,
} from "./FieldControl.tsx";

export type {
  FieldControlState,
  FieldControlChangeEventDetails,
  FieldControlChangeEventReason,
} from "./FieldControl.tsx";

export interface FieldControlProps extends Omit<SharedFieldControlProps, "render"> {
  render?:
    | React.ReactElement
    | ((
        props: TextInputProps & { ref?: React.Ref<HTMLInputElement> },
        state: FieldControlState,
      ) => React.ReactElement);
}`,
      );
      module.signature(
        "export const FieldControl",
        `export const FieldControl = React.forwardRef(function FieldControl(
  props: FieldControlProps,
  ref: React.ForwardedRef<HTMLInputElement>,
) `,
      );
      {
        const body = module.body("export const FieldControl");
        body.remove(
          "const { render",
          "const { state",
          "const { clearErrors",
          "const disabled",
          "const name",
          "const state",
          "const { labelId",
          "const id",
          "const isControlled",
          "const serializedValue",
          "const getValueFromInput",
          "useRegisterFieldControl ( validation .",
          "useIsoLayoutEffect ( ( )",
          "useValueChanged ( serializedValue ,",
          "const inputRef",
          "const setFocused",
          "const enterValidationTimeout",
          "const element",
        );
        body.replace(
          "return",
          `return (
    <NativeStandaloneField enabled>
      <FieldControlInner {...props} ref={ref} />
    </NativeStandaloneField>
  );`,
        );
      }
      module.replace(
        "export interface FieldControlState",
        `const FieldControlInner = React.forwardRef(function FieldControlInner(
  componentProps: FieldControlProps,
  forwardedRef: React.ForwardedRef<HTMLInputElement>,
) {
  const {
    render,
    className,
    style,
    id: idProp,
    name: nameProp,
    form,
    value: valueProp,
    defaultValue,
    onValueChange,
    disabled: disabledProp,
    required,
    minLength,
    maxLength,
    pattern,
    ...elementProps
  } = componentProps;
  const {
    state: fieldState,
    name: fieldName,
    disabled: fieldDisabled,
    setTouched,
    setDirty,
    validityData,
    setFilled,
    validationMode,
    validation,
  } = useFieldRootContext();
  const { clearErrors } = useFormContext();
  const fieldset = useFieldsetRootContext(true);
  const item = useFieldItemContext();
  const { labelId } = useLabelableContext();
  const registeredId = useLabelableId({ id: idProp });
  // The selected label action is shared by the field. Each explicitly named
  // TextInput still needs its own host ID and action during that selection.
  const id = idProp ?? registeredId;
  const disabled = Boolean(fieldDisabled || fieldset?.disabled || item.disabled || disabledProp);
  const name = fieldName ?? nameProp;
  const inputRef = React.useRef<HTMLInputElement>(null);
  const formOwner = useNativeForm(form, inputRef);
  useNativeFieldForm(form, inputRef);
  const setFocused = useSetFieldFocused(disabled, inputRef);
  const [editedValue, setValue] = useControlled<string>({
    controlled: valueProp === undefined ? undefined : String(valueProp ?? ""),
    default: undefined,
    name: "Field.Control",
    state: "value",
  });
  // Follow the supplied default until an uncontrolled input accepts an edit.
  const value = editedValue ?? String(defaultValue ?? "");
  const [blurredValue, setBlurredValue] = React.useState<{ value: string }>();
  const focus = useStableCallback(() => inputRef.current?.focus?.());
  const label = useNativeLabelAction(id, !disabled, focus);

  const enabled = !disabled;
  useRegisterFieldControl(inputRef, id, value, undefined, enabled, nameProp);
  useNativeFieldConstraint(validation, inputRef, enabled, (valueToValidate) => {
    const text = String(valueToValidate ?? "");
    if (text === "") {
      return required ? REQUIRED_CONSTRAINT : undefined;
    }
    if (minLength !== undefined && text.length < minLength) {
      return { flag: "tooShort", message: \`Enter at least \${minLength} characters.\` };
    }
    if (maxLength !== undefined && text.length > maxLength) {
      return { flag: "tooLong", message: \`Enter at most \${maxLength} characters.\` };
    }
    if (pattern) {
      let matcher: RegExp | undefined;
      try {
        matcher = new RegExp(\`^(?:\${pattern})$\`, "u");
      } catch {
        // An invalid author pattern has no validation effect.
      }
      if (matcher && !matcher.test(text)) {
        return { flag: "patternMismatch", message: "Enter a value in the required format." };
      }
    }
    return undefined;
  });

  React.useLayoutEffect(() => {
    setFilled(value !== "");
  }, [value, setFilled]);
  useValueChanged(editedValue, () => {
    if (editedValue === undefined) {
      return;
    }
    clearErrors(name);
    setDirty(value !== (validityData.initialValue ?? ""));
    validation.change(value);
  });
  useValueChanged(blurredValue, () => {
    if (
      blurredValue &&
      value !== blurredValue.value &&
      value !== (validityData.initialValue ?? "")
    ) {
      void validation.commit(value);
    }
  });

  const nativeProps: TextInputProps = {
    editable: !disabled && !componentProps.readOnly,
    accessibilityLabel: label,
    maxLength,
    keyboardType: getKeyboardType(componentProps.type),
    onChange(event) {
      if (disabled || componentProps.readOnly) {
        return;
      }
      const text = event.nativeEvent.text;
      const details = createChangeEventDetails(REASONS.none, event.nativeEvent as unknown as Event);
      onValueChange?.(text, details);
      const nativePrevented =
        "defaultPrevented" in event.nativeEvent && event.nativeEvent.defaultPrevented === true;
      if (!details.isCanceled && !nativePrevented && !isNativeEventPrevented(event)) {
        setValue(text);
      }
    },
    onFocus() {
      setFocused(true);
    },
    onBlur() {
      setFocused(false);
      if (!disabled) {
        setTouched(true);
        if (validationMode === "onBlur") {
          void validation.commit(value);
          if (valueProp !== undefined) {
            // Reconcile a value normalized by the consumer after React commits the blur update.
            setBlurredValue({ value });
          }
        }
      }
    },
    onSubmitEditing(event) {
      if (disabled || isNativeEventPrevented(event)) {
        return;
      }
      setTouched(true);
      if (formOwner) {
        formOwner.submit(event);
      } else {
        void validation.commit(value);
      }
    },
  };

  return useRenderElement("input", componentProps, {
    ref: [forwardedRef, inputRef, validation.inputRef],
    state: { ...fieldState, disabled },
    props: [
      {
        ...nativeProps,
        id,
        disabled,
        value,
        "aria-labelledby": labelId,
        "aria-required": required,
      } as any,
      elementProps,
      (props) => validation.getValidationProps(disabled, props) as typeof props,
    ],
    stateAttributesMapping: fieldValidityMapping,
  });
});

function getKeyboardType(type: FieldControlProps["type"]): TextInputProps["keyboardType"] {
  switch (type) {
    case "email":
      return "email-address";
    case "tel":
      return "phone-pad";
    case "number":
      return "decimal-pad";
    case "url":
      return "url";
    default:
      return undefined;
  }
}`,
      );
      module.remove(
        "export interface FieldControlProps",
        "export type FieldControlChangeEventReason",
        "export type FieldControlChangeEventDetails",
      );
    });
  },
});
