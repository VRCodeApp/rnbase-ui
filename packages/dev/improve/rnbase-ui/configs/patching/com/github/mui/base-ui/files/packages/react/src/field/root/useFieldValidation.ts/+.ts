import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @base-ui/utils/empty",
        'import { useStableCallback } from "@base-ui/utils/useStableCallback";',
      );
      module.remove(
        "import from @base-ui/utils/useStableCallback",
        "import from @base-ui/utils/useRefWithInit",
        "import from ../../internals/labelable-provider/LabelableContext",
        "import from ../../merge-props",
      );
      module.replace(
        "import from ../../form",
        `import { useLabelableContext } from "../../internals/labelable-provider/LabelableContext";

import { NativeLabelContext } from "../../internals/labelable-provider/NativeLabelContext.native";

import { compareNativeOrder } from "../../internals/composite/list/compareNativeOrder.native";`,
      );
      module.remove("import from ../../internals/types");
      module.replace(
        "import from ./FieldRoot",
        'import type { FieldValidityData } from "./FieldRoot";',
      );
      module.replace(
        "const validityKeys",
        `import type {
  RegisteredInputs,
  UseFieldValidationParameters,
  UseFieldValidationReturnValue,
} from "./useFieldValidation.ts";

export type {
  RegisteredInput,
  RegisteredInputs,
  UseFieldValidationParameters,
  UseFieldValidationReturnValue,
} from "./useFieldValidation.ts";

type Constraint = {
  flag: keyof Omit<FieldValidityData["state"], "valid" | "customError">;
  message: string;
};

export const REQUIRED_CONSTRAINT = {
  flag: "valueMissing",
  message: "This field is required.",
} as const;

export interface NativeFieldConstraint {
  controlRef: React.RefObject<HTMLElement | null>;
  getError: (value: unknown) => Constraint | undefined;
  getCheckedValue?: () => string | undefined;
}

interface NativeFieldValidation extends UseFieldValidationReturnValue {
  commit: (
    value: unknown,
    revalidate?: boolean,
    validateWithConstraint?: Constraint["flag"],
  ) => Promise<void>;
  registerConstraint: (constraint: NativeFieldConstraint) => () => void;
  getCheckedValues: () => Set<string>;
  reset: (controlRef: NativeFieldConstraint["controlRef"], value: unknown) => boolean;
}

export function resetNativeFieldValidation(
  validation: UseFieldValidationReturnValue,
  controlRef: NativeFieldConstraint["controlRef"],
  value: unknown,
) {
  return (validation as NativeFieldValidation).reset(controlRef, value);
}

export function getNativeCheckedValues(validation: UseFieldValidationReturnValue) {
  return (validation as Partial<NativeFieldValidation>).getCheckedValues?.();
}

export function commitNativeFieldBlur(
  validation: UseFieldValidationReturnValue,
  value: unknown,
  validateWithConstraint: Constraint["flag"],
) {
  return (validation as NativeFieldValidation).commit(value, false, validateWithConstraint);
}

export function useNativeFieldConstraint(
  validation: UseFieldValidationReturnValue,
  controlRef: NativeFieldConstraint["controlRef"],
  enabled: boolean,
  getError: NativeFieldConstraint["getError"],
  getCheckedValue?: NativeFieldConstraint["getCheckedValue"],
) {
  const register = (validation as Partial<NativeFieldValidation>).registerConstraint;
  const stableGetError = useStableCallback(getError);
  const stableGetCheckedValue = useStableCallback(() => getCheckedValue?.());
  React.useLayoutEffect(() => {
    if (enabled && register) {
      return register({
        controlRef,
        getError: stableGetError,
        getCheckedValue: stableGetCheckedValue,
      });
    }
    return undefined;
  }, [controlRef, enabled, register, stableGetError, stableGetCheckedValue]);
}`,
      );
      module.remove(
        "export type RegisteredInput",
        "export type RegisteredInputs",
        "export function isEligibleInput",
        "function findRepresentativeInput",
        "function makeState",
        "function getNativeErrors",
      );
      module.signature(
        "export function useFieldValidation",
        `export function useFieldValidation({
  setValidityData,
  validate,
  validityData,
  validationDebounceTime,
  invalid,
  markedDirtyRef,
  state,
  shouldValidateOnChange,
  validationMode,
  registeredFieldIdRef,
}: UseFieldValidationParameters): NativeFieldValidation `,
      );
      {
        const body = module.body("export function useFieldValidation");
        body.replace("const { elementRef", "const { formRef } = useFormContext();");
        body.remove("const { setValidityData");
        body.before(
          "const timeout",
          `const hint = React.useContext(NativeLabelContext)?.hint;

const [constraints] = React.useState(() => new Set<NativeFieldConstraint>());

const [registeredInputs] = React.useState<RegisteredInputs>(() => new Map());

const inputRef = React.useRef<HTMLInputElement>(null);`,
        );
        body.replace(
          "const inputRef",
          `const commitIdRef = React.useRef(0);

React.useLayoutEffect(
    () => () => {
      commitIdRef.current += 1;
      timeout.clear();
    },
    [formRef, timeout],
  );

const registerConstraint = React.useCallback(
    (constraint: NativeFieldConstraint) => {
      constraints.add(constraint);
      return () => {
        constraints.delete(constraint);
      };
    },
    [constraints],
  );`,
        );
        body.remove(
          "const registeredInputs",
          "const validationCommitIdRef",
          "const customValidityRef",
          "const registerInput",
        );
        body.replace(
          "const getInputControl",
          `const getInputControl = useStableCallback(() => {
    let firstControl: HTMLElement | null = null;
    let firstInvalid: HTMLElement | null = null;
    for (const constraint of constraints) {
      const control = constraint.controlRef.current;
      if (control) {
        if (!firstControl || compareNativeOrder(control, firstControl) < 0) {
          firstControl = control;
        }
        if (
          constraint.getError(validityData.value) &&
          (!firstInvalid || compareNativeOrder(control, firstInvalid) < 0)
        ) {
          firstInvalid = control;
        }
      }
    }
    return firstInvalid ?? firstControl;
  });`,
        );
        body.before(
          "const commit",
          `const getCheckedValues = React.useCallback(() => {
    const values = new Set<string>();
    for (const constraint of constraints) {
      const value = constraint.getCheckedValue?.();
      if (value !== undefined && constraint.controlRef.current) {
        values.add(value);
      }
    }
    return values;
  }, [constraints]);

const commitValidation = async (
    value: unknown,
    revalidate = false,
    validateWithConstraint?: Constraint["flag"],
  ) => {
    const commitId = ++commitIdRef.current;

    function readConstraint() {
      const constraint = Array.from(constraints, (item) => item.getError(value)).find(
        (error) => error && (error.flag !== "valueMissing" || markedDirtyRef.current),
      );
      const nextState = { ...DEFAULT_VALIDITY_STATE, valid: !constraint as boolean | null };
      const errors = constraint ? [constraint.message] : [];
      if (constraint) {
        nextState[constraint.flag] = true;
      }
      return { constraint, nextState, errors };
    }

    function publish(
      nextState: FieldValidityData["state"],
      errors: string[],
      externalInvalid = invalid,
    ) {
      const data = {
        initialValue: validityData.initialValue,
        state: nextState,
        error: errors[0] ?? "",
        errors,
        value,
      };

      const id = registeredFieldIdRef.current ?? controlId;
      const field = id ? formRef.current.fields.get(id) : undefined;
      if (id && field) {
        formRef.current.fields.set(id, {
          ...field,
          validityData: getCombinedFieldValidityData(data, externalInvalid),
        });
      }
      setValidityData(data);
    }

    let { constraint, nextState, errors } = readConstraint();

    if (revalidate) {
      if (state.valid !== false || constraints.size === 0) {
        return;
      }
      if (constraint?.flag === "valueMissing") {
        publish(nextState, errors);
      } else if (!constraint || validityData.state.valueMissing) {
        // Clearing a published required error defers other constraints until the next blur or submit.
        publish({ ...DEFAULT_VALIDITY_STATE, valid: true }, [], false);
      }
      return;
    }

    timeout.clear();
    if (constraint && constraint.flag !== validateWithConstraint && !shouldValidateOnChange()) {
      publish(nextState, errors);
      return;
    }

    const values = Object.fromEntries(
      Array.from(formRef.current.fields.values())
        .filter((field) => field.name !== undefined)
        .map((field) => [field.name!, field.getValue()]),
    );

    const validationResult = validate(value, values);
    let result: string | string[] | null | void;
    if (validationResult && typeof validationResult === "object" && "then" in validationResult) {
      if (constraint) {
        publish(nextState, errors);
      } else if (validationMode === "onSubmit" || !validityData.state.customError) {
        publish({ ...nextState, valid: null }, []);
      }

      result = await validationResult;
      if (commitId !== commitIdRef.current) {
        return;
      }
      ({ nextState, errors } = readConstraint());
    } else {
      result = validationResult;
    }

    const customErrors = result ? ([] as string[]).concat(result).filter(Boolean) : [];
    if (customErrors.length > 0) {
      publish({ ...nextState, valid: false, customError: true }, customErrors);
    } else {
      publish(nextState, errors);
    }
  };`,
        );
        body.replace(
          "const commit",
          `const commit = useStableCallback((...args: Parameters<NativeFieldValidation["commit"]>) => {
    const pending = commitValidation(...args);
    // Native UI events don't await validation. Keep the published state on rejection and let any
    // caller awaiting the original promise observe the failure.
    void pending.catch(() => {});
    return pending;
  });`,
        );
        body.replace(
          "const change",
          `const change = useStableCallback((value: unknown, cancelPending = false) => {
    timeout.clear();
    commitIdRef.current += 1;
    if (!cancelPending) {
      const validateOnChange = shouldValidateOnChange();
      if (validateOnChange && value !== "" && validationDebounceTime) {
        timeout.start(validationDebounceTime, () => {
          void commit(value);
        });
      } else {
        void commit(value, !validateOnChange);
      }
    }
  });`,
        );
        body.replace(
          "const getValidationProps",
          `const reset = useStableCallback((controlRef: NativeFieldConstraint["controlRef"], value: unknown) => {
    const id = registeredFieldIdRef.current;
    const activeField = id ? formRef.current.fields.get(id) : undefined;
    if (activeField && activeField.controlRef !== controlRef) return false;
    change(value, true);
    setValidityData({ initialValue: value, state: DEFAULT_VALIDITY_STATE, error: "", errors: [], value });
    return true;
  });

const getValidationProps = React.useCallback<UseFieldValidationReturnValue["getValidationProps"]>(
    (disabled, props = {}) => {
      const described = getDescriptionProps(hint ? { accessibilityHint: hint, ...props } : props);
      return state.valid === false && !state.disabled && !disabled
        ? { ...described, "aria-invalid": true }
        : described;
    },
    [getDescriptionProps, hint, state.disabled, state.valid],
  );`,
        );
        body.replace(
          "return",
          `return React.useMemo(
    () => ({
      getValidationProps,
      inputRef,
      registeredInputs,
      registerInput() {},
      registerConstraint,
      getCheckedValues,
      getInputControl,
      commit,
      change,
      reset,
    }),
    [
      getValidationProps,
      registeredInputs,
      registerConstraint,
      getCheckedValues,
      getInputControl,
      commit,
      change,
      reset,
    ],
  );`,
        );
      }
      module.remove(
        "export interface UseFieldValidationParameters",
        "export interface UseFieldValidationReturnValue",
      );
    });
  },
});
