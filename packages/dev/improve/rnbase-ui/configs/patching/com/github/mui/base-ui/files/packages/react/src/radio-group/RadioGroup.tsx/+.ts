import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.before(
        "import from @base-ui/utils/useControlled",
        'import { useAnimationFrame } from "@base-ui/utils/useAnimationFrame";',
      );
      module.replace(
        "import from @base-ui/utils/useIsoLayoutEffect",
        'import { useStableCallback } from "@base-ui/utils/useStableCallback";',
      );
      module.remove(
        "import from @base-ui/utils/useStableCallback",
        "import from @base-ui/utils/shadowDom",
        "import from ../internals/types",
      );
      module.remove("import from ../internals/composite/composite");
      module.replace(
        "import from ../internals/field-root-context/FieldRootContext",
        `import type { CompositeMetadata } from "../internals/composite/list/CompositeList";

import { nativeCompositeOrder } from "../internals/composite/list/compareNativeOrder.native";

import { DEFAULT_FIELD_ROOT_CONTEXT, useFieldRootContext } from "../internals/field-root-context/FieldRootContext";`,
      );
      module.remove(
        "import from ../field/root/FieldRoot",
        "import from ../field/root/useFieldValidation",
      );
      module.before(
        "import from ../internals/labelable-provider/LabelableContext",
        `import { hasNativeRadioGroup } from "../rn-host";

import { NativeFormContext } from "../internals/form-context/NativeFormContext.native";
import { useNativeValueForm } from "../slider/root/useNativeValueForm.native";

import { NativeStandaloneField } from "../field/root/NativeStandaloneField.native";`,
      );
      module.before(
        "import from ../internals/useValueChanged",
        `import { useLabelableId } from "../internals/labelable-provider/useLabelableId";

import { NativeLabelContext } from "../internals/labelable-provider/NativeLabelContext.native";

import { resolveNativeChoiceLabel } from "../internals/labelable-provider/resolveNativeChoiceLabel.native";`,
      );
      module.replace(
        "import from ./RadioGroupContext",
        `import {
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
}`,
      );
      module.remove(
        "import from ../internals/createBaseUIEventDetails",
        "import from ../internals/reasons",
        "const MODIFIER_KEYS",
      );
      module.signature(
        "export const RadioGroup",
        `export const RadioGroup = React.forwardRef(function RadioGroup<Value>(
  props: RadioGroupProps<Value>,
  ref: React.ForwardedRef<HTMLDivElement>,
) `,
      );
      module.ending(
        "export const RadioGroup",
        `) as {
  <Value>(props: RadioGroupProps<Value> & React.RefAttributes<HTMLDivElement>): React.JSX.Element;
};`,
      );
      {
        const body = module.body("export const RadioGroup");
        body.remove(
          "const { render",
          "const { setTouched",
          "const { labelId",
          "const { clearErrors",
          "const fieldsetContext",
          "const disabled",
          "const name",
          "const id",
          "const [ checkedValue",
          "const [ touched",
          "const setCheckedValue",
          "const getInputControl",
          "const controlRef",
          "const groupInputRef",
          "const firstEnabledInputRef",
          "const mergedInputRef",
          "const lastAppliedInputRef",
          "const setInputRef",
          "useIsoLayoutEffect ( ( )",
          "const registerInputRef",
          "const getFormValue",
          "useRegisterFieldControl ( controlRef ,",
          "useValueChanged ( checkedValue ,",
          "const ariaLabelledby",
          "const state",
          "const contextValue",
          "const defaultProps",
        );
        body.replace(
          "return",
          `const insideField = useFieldRootContext() !== DEFAULT_FIELD_ROOT_CONTEXT;
  return (
    <NativeStandaloneField enabled>
      <RadioGroupInner {...props} insideField={insideField} ref={ref} />
    </NativeStandaloneField>
  );`,
        );
      }
      module.replace(
        "export interface RadioGroupState",
        `const RadioGroupInner = React.forwardRef(function RadioGroupInner<Value>(
  componentProps: RadioGroupProps<Value> & { insideField: boolean },
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    insideField,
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
  const enclosingForm = React.useContext(NativeFormContext);
  const enclosingFieldKey = React.useId();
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
  const radioOrder = React.useRef({ nextOrdinal: 0 });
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
    // A checked-state change reattaches the same host ref. On renderers that
    // cannot compare native view order, keep its original place in the group.
    const collection = radioOrder.current;
    if (nativeCompositeOrder.get(input.control)?.collection !== collection) {
      nativeCompositeOrder.set(input.control, { collection, ordinal: collection.nextOrdinal++ });
    }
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
  // An explicit Field with an externally owned radio still contributes its named, empty
  // selection to the enclosing Form. Its selected value and constraints belong to the owner.
  useNativeValueForm({
    controlRef: groupRef,
    id: enclosingFieldKey,
    form,
    nativeOwner: enclosingForm ?? undefined,
    name: field.name ?? nameProp,
    value: null,
    disabled: disabled || !insideField || !enclosingForm || form === undefined,
  });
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
        tag={hasNativeRadioGroup ? "rn-radio-group" as "div" : "div"}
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
});`,
      );
      module.remove(
        "export interface RadioGroupProps",
        "export type RadioGroupChangeEventReason",
        "export type RadioGroupChangeEventDetails",
      );
    });
  },
});
