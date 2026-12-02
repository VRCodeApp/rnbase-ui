import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Register native checked state and validation with Field.",
  `import * as React from "react";
import { useValueChanged } from "../useValueChanged";
import { useBaseUiId } from "../useBaseUiId";
import { useRegisterFieldControl } from "../field-register-control/useRegisterFieldControl";
import { useFormContext } from "../form-context/FormContext";
import { useNativeForm } from "../form-context/NativeFormContext.native";
import { useNativeFieldForm } from "../form-context/NativeFieldFormProvider.native";
import { useFieldRootContext } from "./FieldRootContext";
import { useSetFieldFocused } from "./useSetFieldFocused";
import {
  REQUIRED_CONSTRAINT,
  useNativeFieldConstraint,
} from "../../field/root/useFieldValidation.native";
import type { UseFieldValidationReturnValue } from "../../field/root/useFieldValidation.ts";

export function useNativeCheckField({
  checked,
  disabled,
  required,
  form,
  name: nameProp,
  validation,
  controlRef,
  group,
  value,
  parent,
}: {
  checked: boolean;
  disabled: boolean;
  required: boolean;
  form?: string;
  name?: string;
  validation: UseFieldValidationReturnValue;
  controlRef: React.RefObject<HTMLElement | null>;
  group?: readonly string[];
  value?: string;
  parent?: boolean;
}) {
  const {
    name: fieldName,
    setTouched,
    setFilled,
    setDirty,
    validityData,
    validationMode,
  } = useFieldRootContext();
  const { clearErrors } = useFormContext();
  const owner = useNativeForm(form, controlRef);
  const groupOwner = useNativeForm();
  useNativeFieldForm(group || parent ? undefined : form, controlRef);
  const setFocused = useSetFieldFocused(disabled, controlRef);
  const registrationId = useBaseUiId();
  const enabled = !disabled && !parent && (!group || form === undefined || owner === groupOwner);
  useRegisterFieldControl(
    controlRef,
    registrationId,
    checked,
    undefined,
    enabled && !group,
    nameProp,
  );

  useNativeFieldConstraint(
    validation,
    controlRef,
    enabled,
    (valueToValidate) => {
      const isChecked = group
        ? Array.isArray(valueToValidate) && valueToValidate.includes(value)
        : Boolean(valueToValidate);
      return required && !isChecked ? REQUIRED_CONSTRAINT : undefined;
    },
    group && value !== undefined ? () => (checked ? value : undefined) : undefined,
  );

  React.useLayoutEffect(() => {
    if (!group) {
      setFilled(checked);
    }
  }, [checked, group, setFilled]);

  useValueChanged(checked, () => {
    if (!group) {
      clearErrors(fieldName ?? nameProp);
      setDirty(checked !== validityData.initialValue);
      validation.change(checked);
    }
  });

  return {
    onFocus() {
      setFocused(true);
    },
    onBlur() {
      setFocused(false);
      if (!disabled) {
        setTouched(true);
        if (validationMode === "onBlur") {
          void validation.commit(group ?? checked);
        }
      }
    },
  };
}
`,
);
