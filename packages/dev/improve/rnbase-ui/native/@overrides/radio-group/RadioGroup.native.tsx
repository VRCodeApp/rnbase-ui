"use client";
import * as React from "react";
import { useAnimationFrame } from "@base-ui/utils/useAnimationFrame";
import { useControlled } from "@base-ui/utils/useControlled";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { useMergedRefs } from "@base-ui/utils/useMergedRefs";
import { useBaseUiId } from "../internals/useBaseUiId";
import { CompositeRoot } from "../internals/composite/root/CompositeRoot";
import type { CompositeMetadata } from "../internals/composite/list/CompositeList";
import { useFieldRootContext } from "../internals/field-root-context/FieldRootContext";
import { useRegisterFieldControl } from "../internals/field-register-control/useRegisterFieldControl";
import { fieldValidityMapping } from "../internals/field-constants/constants";
import { useFieldsetRootContext } from "../fieldset/root/FieldsetRootContext";
import { useFormContext } from "../internals/form-context/FormContext";
import { useNativeFieldForm } from "../internals/form-context/NativeFieldFormProvider.native";
import { NativeStandaloneField } from "../field/root/NativeStandaloneField.native";
import { useLabelableContext } from "../internals/labelable-provider/LabelableContext";
import { useLabelableId } from "../internals/labelable-provider/useLabelableId";
import { NativeLabelContext } from "../internals/labelable-provider/NativeLabelContext.native";
import { resolveNativeChoiceLabel } from "../internals/labelable-provider/resolveNativeChoiceLabel.native";
import { useValueChanged } from "../internals/useValueChanged";
import {
  REQUIRED_CONSTRAINT,
  useNativeFieldConstraint,
} from "../field/root/useFieldValidation.native";
import { RadioGroupContext } from "./RadioGroupContext.native";
import type { NativeRadioInput, NativeRadioOption } from "./RadioGroupContext.native";
import type {
  RadioGroupProps as SharedRadioGroupProps,
  RadioGroupState,
  RadioGroupChangeEventDetails,
  RadioGroupChangeEventReason,
} from "./RadioGroup.tsx";

export type {
  RadioGroupState,
  RadioGroupChangeEventDetails,
  RadioGroupChangeEventReason,
} from "./RadioGroup.tsx";

export interface RadioGroupProps<Value = any> extends Omit<
  SharedRadioGroupProps<Value>,
  "inputRef"
> {
  inputRef?: React.Ref<HTMLButtonElement>;
}

export const RadioGroup = React.forwardRef(function RadioGroup<Value>(
  props: RadioGroupProps<Value>,
  ref: React.ForwardedRef<HTMLDivElement>,
) {
  return (
    <NativeStandaloneField enabled>
      <RadioGroupInner {...props} ref={ref} />
    </NativeStandaloneField>
  );
}) as {
  <Value>(props: RadioGroupProps<Value> & React.RefAttributes<HTMLDivElement>): React.JSX.Element;
};

const RadioGroupInner = React.forwardRef(function RadioGroupInner<Value>(
  componentProps: RadioGroupProps<Value>,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    render,
    className,
    style,
    disabled: disabledProp,
    readOnly = false,
    required = false,
    onValueChange,
    value: valueProp,
    defaultValue,
    form,
    name: nameProp,
    inputRef,
    id: idProp,
    "aria-label": ariaLabel,
    "aria-labelledby": ariaLabelledBy,
    ...elementProps
  } = componentProps;
  const field = useFieldRootContext();
  const fieldset = useFieldsetRootContext(true);
  const { clearErrors } = useFormContext();
  const groupRef = React.useRef<HTMLDivElement>(null);
  useNativeFieldForm(form, groupRef);
  const { labelId, registerControlId } = useLabelableContext();
  useLabelableId({ id: null });
  const label = React.useContext(NativeLabelContext)?.label;
  const explicitLabel = resolveNativeChoiceLabel(render, ariaLabel);
  const disabled = Boolean(field.disabled || fieldset?.disabled || disabledProp);
  const id = useBaseUiId(idProp);
  const [value, setValue] = useControlled({
    controlled: valueProp,
    default: defaultValue,
    name: "RadioGroup",
    state: "value",
  });

  const options = React.useRef(new Map<Element, CompositeMetadata<NativeRadioOption>>());
  const activeControl = React.useRef<HTMLElement | null>(null);
  const blurFrame = useAnimationFrame();
  const getSelectedControl = useStableCallback(() => {
    for (const [control, option] of options.current) {
      if (option.value === value && !option.disabled && !option.hidden) {
        return control as HTMLElement;
      }
    }
    return null;
  });
  const getRepresentative = useStableCallback(() => {
    const selected = getSelectedControl();
    if (selected) {
      return selected;
    }
    for (const [control, option] of options.current) {
      if (!option.disabled && !option.hidden) {
        return control as HTMLElement;
      }
    }
    return null;
  });
  const onMapChange = useStableCallback(
    (map: Map<Element, CompositeMetadata<NativeRadioOption>>) => {
      options.current = map;
    },
  );

  const representativeRef = React.useMemo(
    () => ({
      get current() {
        return getRepresentative();
      },
    }),
    [getRepresentative],
  );

  // Validation consults the composite registry even after the public ref detaches.
  const publicInputRef = React.useRef<HTMLButtonElement>(null);
  const currentInput = React.useRef<NativeRadioInput | null>(null);
  const firstEnabledInput = React.useRef<NativeRadioInput | null>(null);
  const mergedInputRef = useMergedRefs(publicInputRef, inputRef);
  const lastAppliedInputRef = React.useRef(mergedInputRef);
  const setInputRef = useStableCallback((input: NativeRadioInput | null) => {
    if (currentInput.current === input && lastAppliedInputRef.current === mergedInputRef) {
      return;
    }
    currentInput.current = input;
    lastAppliedInputRef.current = mergedInputRef;
    mergedInputRef?.(input?.control ?? null);
  });

  React.useLayoutEffect(() => {
    setInputRef(currentInput.current);
  }, [mergedInputRef, setInputRef]);

  const registerInputRef = useStableCallback((input: NativeRadioInput) => {
    const { checked, disabled: inputDisabled } = input.getState();
    if (inputDisabled) {
      return;
    }

    firstEnabledInput.current ??= input;
    const current = currentInput.current;
    if (checked || current == null || current.getState().disabled) {
      setInputRef(input);
    }
  });

  const unregisterInputRef = useStableCallback(
    (input: NativeRadioInput, isStillAttached: () => boolean) => {
      if (activeControl.current === input.control) {
        // The merged ref can detach and reattach the same host within a commit.
        queueMicrotask(() => {
          if (activeControl.current === input.control && !isStillAttached()) {
            activeControl.current = null;
          }
        });
      }
      if (firstEnabledInput.current === input) {
        firstEnabledInput.current = null;
      }
      if (currentInput.current === input) {
        setInputRef(null);
      }
    },
  );

  const select = useStableCallback((nextValue: unknown, details: RadioGroupChangeEventDetails) => {
    onValueChange?.(nextValue as Value, details);
    if (!details.isCanceled) {
      setValue(nextValue as Value);
      field.setTouched(true);
    }
  });

  const commitFocusExit = useStableCallback(() => {
    if (!disabled) {
      field.setTouched(true);
      if (field.validationMode === "onBlur") {
        void field.validation.commit(value);
      }
    }
  });
  const isFocusedControl = useStableCallback(
    (control: HTMLElement) => activeControl.current === control,
  );
  const onFocusChange = useStableCallback((control: HTMLElement, focused: boolean) => {
    if (focused) {
      blurFrame.cancel();
      activeControl.current = control;
    } else if (control === activeControl.current) {
      activeControl.current = null;
      // Fabric reports focus on the next radio separately and omits relatedTarget.
      blurFrame.request(commitFocusExit);
    }
  });
  React.useLayoutEffect(() => {
    if (disabled) blurFrame.cancel();
  }, [blurFrame, disabled]);

  const getFormValue = useStableCallback(() => (getSelectedControl() ? (value ?? null) : null));
  const enabled = !disabled;
  useRegisterFieldControl(representativeRef, id, value ?? null, getFormValue, enabled, nameProp);
  useNativeFieldConstraint(field.validation, representativeRef, enabled, () => {
    const visible = Array.from(options.current.values()).filter((option) => !option.hidden);
    const eligible = visible.filter((option) => !option.disabled);
    const needsSelection =
      eligible.length > 0 && (required || eligible.some((option) => option.required));
    // A selected, mounted radio satisfies the group constraint even when its disabled
    // value is excluded from Form submission.
    return needsSelection && !visible.some((option) => option.value === value)
      ? REQUIRED_CONSTRAINT
      : undefined;
  });

  React.useLayoutEffect(() => {
    field.setFilled(value != null);
  }, [value, field.setFilled]);

  useValueChanged(value, () => {
    clearErrors(field.name ?? nameProp);
    field.setDirty((value ?? null) !== field.validityData.initialValue);
    field.validation.change(value);

    const fallback = firstEnabledInput.current;
    if (value == null && fallback && !fallback.getState().disabled) {
      setInputRef(fallback);
    }
  });

  const context = React.useMemo(
    () => ({
      value,
      disabled,
      readOnly,
      required,
      select,
      onFocusChange,
      isFocusedControl,
      registerControlId,
      registerInputRef,
      unregisterInputRef,
    }),
    [
      value,
      disabled,
      readOnly,
      required,
      select,
      onFocusChange,
      isFocusedControl,
      registerControlId,
      registerInputRef,
      unregisterInputRef,
    ],
  );
  const state: RadioGroupState = { ...field.state, disabled, required, readOnly };
  return (
    <RadioGroupContext.Provider value={context}>
      <CompositeRoot<NativeRadioOption, RadioGroupState>
        render={explicitLabel.render}
        className={className}
        style={style}
        state={state}
        refs={[forwardedRef]}
        rootRef={groupRef}
        modifierKeys={["Shift"]}
        onMapChange={onMapChange}
        props={[
          {
            id: idProp,
            role: "radiogroup",
            accessibilityLabel: label,
            "aria-label": explicitLabel.label,
            "aria-labelledby":
              ariaLabelledBy ?? (explicitLabel.label ? undefined : (labelId ?? fieldset?.legendId)),
            "aria-disabled": disabled || undefined,
            "aria-required": required || undefined,
            "aria-readonly": readOnly || undefined,
          },
          elementProps,
          (props: React.HTMLAttributes<HTMLElement>) =>
            field.validation.getValidationProps(disabled, props),
        ]}
        stateAttributesMapping={fieldValidityMapping}
      />
    </RadioGroupContext.Provider>
  );
});

export namespace RadioGroup {
  export type State = RadioGroupState;
  export type Props<TValue = any> = RadioGroupProps<TValue>;
  export type ChangeEventReason = RadioGroupChangeEventReason;
  export type ChangeEventDetails = RadioGroupChangeEventDetails;
}
