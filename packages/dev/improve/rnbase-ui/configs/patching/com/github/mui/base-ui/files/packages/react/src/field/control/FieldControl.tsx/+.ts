import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove("import from ../../internals/labelable-provider/useLabelableId");
      module.replace(
        "import from @base-ui/utils/useIsoLayoutEffect",
        `import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";

import { nativeKeyboardEvent } from "../../internals/nativeKeyboardEvent.native";

import type { TextInputProps } from "react-native";

import { useControlled } from "@base-ui/utils/useControlled";`,
      );
      module.remove("import from ../root/FieldRoot");
      module.before(
        "import from ../../internals/labelable-provider/LabelableContext",
        `import { NativeFormContext, useNativeForm, useNativeFormInputSelection } from "../../internals/form-context/NativeFormContext.native";

import { useNativeFieldForm } from "../../internals/form-context/NativeFieldFormProvider.native";`,
      );
      module.before(
        "import from ../../internals/field-constants/constants",
        'import { useNativeLabelAction, useNativeLabelableId } from "../../internals/labelable-provider/NativeLabelContext.native";',
      );
      module.remove("import from ../../internals/types");
      module.before(
        "import from ../../internals/useValueChanged",
        `import { useFieldsetRootContext } from "../../fieldset/root/FieldsetRootContext";

import { useFieldItemContext } from "../item/FieldItemContext";`,
      );
      module.replace(
        'import type { BaseUIChangeEventDetails } from "../../internals/createBaseUIEventDetails" ;',
        `import {
  REQUIRED_CONSTRAINT,
  resetNativeFieldValidation,
  useNativeFieldConstraint,
} from "../root/useFieldValidation.native";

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
  const id = useNativeLabelableId({ id: idProp });
  const disabled = Boolean(fieldDisabled || fieldset?.disabled || item.disabled || disabledProp);
  const name = fieldName ?? nameProp;
  const inputRef = React.useRef<HTMLInputElement>(null);
  const enclosingForm = React.useContext(NativeFormContext);
  const formOwner = useNativeForm(form, inputRef);
  const enterValidationTimeout = useTimeout();
  useNativeFieldForm(form, inputRef);
  const setFocused = useSetFieldFocused(disabled, inputRef);
  const isControlled = React.useRef(valueProp !== undefined).current;
  const [valueOverride, setValueOverride] = useControlled<string>({
    controlled: valueProp === undefined ? undefined : String(valueProp ?? ""),
    default: undefined,
    name: "Field.Control",
    state: "value",
  });
  const controlledValue = isControlled ? valueOverride : undefined;
  const editedValue = React.useRef<string | undefined>(undefined);
  const restoringEdit = React.useRef(false);
  // Once edited, an uncontrolled input owns its text even when the default changes.
  const defaultText = String(defaultValue ?? "");
  const getValue = useStableCallback(() => controlledValue ?? editedValue.current ?? defaultText);
  const value = controlledValue ?? editedValue.current ?? defaultText;
  const [blurredValue, setBlurredValue] = React.useState<{ value: string }>();
  const focus = useStableCallback(() => inputRef.current?.focus?.());
  const label = useNativeLabelAction(id, !disabled, focus);

  const enabled = !disabled;
  const selectionRef = useNativeFormInputSelection(getValue, componentProps);
  const register = useRegisterFieldControl(inputRef, id, controlledValue, getValue, enabled, nameProp);
  const restoreDefault = useStableCallback(() => {
    enterValidationTimeout.clear();
    editedValue.current = undefined;
    // Reconcile the default with the mounted TextInput's last native edit.
    restoringEdit.current = true;
    setValueOverride(defaultText);
    if (resetNativeFieldValidation(validation, inputRef, defaultText)) {
      setTouched(false);
      setDirty(false);
      setFilled(defaultText !== "");
    }
  });
  const registerResetter = formOwner?.registerResetter;
  React.useLayoutEffect(() => {
    if (!isControlled) return registerResetter?.(restoreDefault);
    return undefined;
  }, [isControlled, registerResetter, restoreDefault]);

  useNativeFieldConstraint(validation, inputRef, enabled, (valueToValidate) => {
    let text = String(valueToValidate ?? "");
    if (componentProps.type === "email") {
      // Normalize the constraint input without modifying the text the editor owns.
      const parts = componentProps.multiple ? text.split(",") : [text.replace(/[\\r\\n]/g, "")];
      const addresses = parts.map((part) => part.replace(/^[\\t\\n\\f\\r ]+|[\\t\\n\\f\\r ]+$/g, ""));
      text = addresses.join(",");
      if (text && addresses.some((address) => !EMAIL_ADDRESS.test(address))) {
        return { flag: "typeMismatch", message: "Enter a valid email address." };
      }
    }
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
    setFilled(getValue() !== "");
  }, [controlledValue, defaultText, getValue, setFilled]);
  useValueChanged(controlledValue, () => {
    if (controlledValue === undefined) {
      return;
    }
    clearErrors(name);
    setDirty(controlledValue !== (validityData.initialValue ?? ""));
    validation.change(controlledValue);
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

  // React Native coerces a single-line "newline" to "blurAndSubmit".
  const returnInsertsNewline =
    elementProps.multiline &&
    (elementProps.submitBehavior ?? (elementProps.blurOnSubmit ? "blurAndSubmit" : "newline")) ===
      "newline";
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
      if (isControlled) {
        return;
      }
      if (details.isCanceled || nativePrevented || isNativeEventPrevented(event)) {
        // TextInput reconciles the rejected edit with the native event count when given a value.
        restoringEdit.current = true;
        setValueOverride(getValue());
        return;
      }
      if (restoringEdit.current) {
        restoringEdit.current = false;
        setValueOverride(undefined);
      }
      if (editedValue.current === text) {
        return;
      }
      editedValue.current = text;
      // Keep the active registration reading from getValue so reset can restore its value in place.
      register(undefined);
      clearErrors(name);
      setDirty(text !== (validityData.initialValue ?? ""));
      setFilled(text !== "");
      validation.change(text);
    },
    onFocus() {
      setFocused(true);
    },
    onBlur() {
      setFocused(false);
      if (!disabled) {
        setTouched(true);
        if (validationMode === "onBlur") {
          const text = getValue();
          void validation.commit(text);
          if (isControlled) {
            // Reconcile a value normalized by the consumer after React commits the blur update.
            setBlurredValue({ value: text });
          }
        }
      }
    },
    ...(returnInsertsNewline && {
      onKeyPress(event) {
        if (
          event.nativeEvent.key !== "Enter" ||
          disabled ||
          elementProps.editable === false ||
          componentProps.readOnly ||
          isNativeEventPrevented(event)
        ) {
          return;
        }
        const submitCountRef = formOwner?.context.submitCountRef;
        const before = submitCountRef?.current;
        enclosingForm?.relayKeyDown(nativeKeyboardEvent(event, event.nativeEvent.key));
        setTouched(true);
        // Read after the parent handler and any newline edit update the controlled value.
        enterValidationTimeout.start(0, () => {
          if (submitCountRef?.current === before) void validation.commit(getValue());
        });
      },
    }),
    onSubmitEditing(event) {
      if (disabled || isNativeEventPrevented(event)) {
        return;
      }
      setTouched(true);
      if (!formOwner) {
        void validation.commit(getValue());
        return;
      }
      const { submitCountRef } = formOwner.context;
      const before = submitCountRef.current;
      if (!formOwner.submitDefault(event)) {
        formOwner.submit(event);
      } else if (submitCountRef.current === before) {
        // A disabled submitter or canceled activation still validates this editor's latest value.
        enterValidationTimeout.start(0, () => {
          if (submitCountRef.current === before) void validation.commit(getValue());
        });
      }
    },
  };

  return useRenderElement("input", componentProps, {
    ref: [forwardedRef, inputRef, validation.inputRef, selectionRef],
    state: { ...fieldState, disabled },
    props: [
      {
        ...nativeProps,
        id,
        disabled,
        ...(isControlled || valueOverride !== undefined ? { value } : { defaultValue: value }),
        "aria-labelledby": labelId,
        "aria-required": required,
      } as any,
      elementProps,
      (props) => validation.getValidationProps(disabled, props) as typeof props,
    ],
    stateAttributesMapping: fieldValidityMapping,
  });
});

// HTML email local-part characters and DNS labels (up to 63 characters per label).
const EMAIL_ADDRESS = /^[a-z0-9.!#$%&'*+\\x2f=?^_\\x60{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i;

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
