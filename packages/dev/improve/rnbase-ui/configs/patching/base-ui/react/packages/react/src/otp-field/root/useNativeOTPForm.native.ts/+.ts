import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Register OTP values and focus targets with the native form.",
  `import { useStableCallback } from "@base-ui/utils/useStableCallback";
import type { RefObject } from "react";
import {
  REQUIRED_CONSTRAINT,
  useNativeFieldConstraint,
} from "../../field/root/useFieldValidation.native";
import { useFieldRootContext } from "../../internals/field-root-context/FieldRootContext";
import { useNativeValueForm } from "../../slider/root/useNativeValueForm.native";

export function useNativeOTPForm({
  firstInputRef,
  id,
  form,
  name,
  value,
  disabled,
  required,
  readOnly,
  length,
}: {
  firstInputRef: RefObject<HTMLInputElement | null>;
  id?: string;
  form?: string;
  name?: string;
  value: string;
  disabled: boolean;
  required: boolean;
  readOnly: boolean;
  length: number;
}) {
  const { validation } = useFieldRootContext();
  function getError(currentValue: unknown) {
    if (readOnly) return undefined;
    if (required && !currentValue) return REQUIRED_CONSTRAINT;
    if (
      typeof currentValue === "string" &&
      currentValue.length > 0 &&
      currentValue.length < length
    ) {
      return { flag: "tooShort", message: \`Enter all \${length} characters.\` } as const;
    }
    return undefined;
  }
  const formOwner = useNativeValueForm({
    controlRef: firstInputRef,
    id,
    form,
    name,
    value,
    disabled,
    getError,
  });
  useNativeFieldConstraint(validation, firstInputRef, !disabled, getError);

  return useStableCallback((event: Event) => {
    let prevented = false;
    const target = formOwner?.context.elementRef.current;
    formOwner?.submit({
      nativeEvent: event,
      type: "submit",
      target,
      currentTarget: target,
      get defaultPrevented() {
        return prevented;
      },
      preventDefault() {
        prevented = true;
      },
      isDefaultPrevented() {
        return prevented;
      },
    });
  });
}
`,
);
