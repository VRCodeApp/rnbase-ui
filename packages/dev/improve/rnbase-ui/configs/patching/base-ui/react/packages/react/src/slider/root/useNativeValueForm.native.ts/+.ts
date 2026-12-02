import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Register the slider value and focus target with the native form.",
  `import * as React from "react";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { DEFAULT_VALIDITY_STATE } from "../../internals/field-constants/constants";
import {
  DEFAULT_FIELD_ROOT_CONTEXT,
  useFieldRootContext,
} from "../../internals/field-root-context/FieldRootContext";
import { useNativeFieldForm } from "../../internals/form-context/NativeFieldFormProvider.native";
import { useNativeForm } from "../../internals/form-context/NativeFormContext.native";
import type { FieldValidityData } from "../../field/root/FieldRoot";

interface Constraint {
  flag: keyof Omit<FieldValidityData["state"], "valid" | "customError">;
  message: string;
}

export function useNativeValueForm({
  controlRef,
  id,
  form,
  name,
  value,
  disabled,
  getError,
}: {
  controlRef: React.RefObject<HTMLElement | null>;
  id?: string;
  form?: string;
  name?: string;
  value: unknown;
  disabled: boolean;
  getError?: (value: unknown) => Constraint | undefined;
}) {
  const formOwner = useNativeForm(form, controlRef);
  useNativeFieldForm(form, controlRef);
  const inField = useFieldRootContext() !== DEFAULT_FIELD_ROOT_CONTEXT;
  const readValue = useStableCallback(() => value);
  const validate = useStableCallback((currentValue: unknown) => getError?.(currentValue));

  React.useLayoutEffect(() => {
    if (!id || inField || !formOwner || disabled) return undefined;
    const fields = formOwner.context.formRef.current.fields;
    const initialValue = readValue();
    const field = {
      name,
      controlRef,
      getValue: readValue,
      validityData: {
        initialValue,
        value: initialValue,
        error: "",
        errors: [],
        state: DEFAULT_VALIDITY_STATE,
      },
      validate() {
        const currentValue = readValue();
        const error = validate(currentValue);
        const state = { ...DEFAULT_VALIDITY_STATE, valid: !error };
        if (error) state[error.flag] = true;
        field.validityData = {
          initialValue,
          value: currentValue,
          state,
          error: error?.message ?? "",
          errors: error ? [error.message] : [],
        };
      },
    };
    fields.set(id, field);
    return () => {
      if (fields.get(id) === field) fields.delete(id);
    };
  }, [controlRef, disabled, formOwner, id, inField, name, readValue, validate]);

  return formOwner;
}
`,
);
