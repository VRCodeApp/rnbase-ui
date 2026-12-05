import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove("import from ../../internals/labelable-provider/useLabelableId");
      module.replace(
        "import from @base-ui/utils/empty",
        `import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";

import {
  NativeHardwareViewTarget,
  useNativeChoiceKeyboard,
  type NativeHardwareKey,
} from "../../internals/NativeHardwareKeyScope.native";`,
      );
      module.replace(
        "import from @base-ui/utils/useIsoLayoutEffect",
        'import { useStableCallback } from "@base-ui/utils/useStableCallback";',
      );
      module.remove(
        "import from @base-ui/utils/useMergedRefs",
        "import from @base-ui/utils/visuallyHidden",
        "import from @base-ui/utils/owner",
        "import from @base-ui/utils/getDefaultFormSubmitter",
      );
      module.remove("import from ../../utils/dispatchClickWithModifiers");
      module.remove(
        "import from ../../internals/useBaseUiId",
        "import from ../../internals/types",
        "import from ../../merge-props",
      );
      module.remove("import from ../../field/root/FieldRoot");
      module.replace(
        "import from ../../internals/field-root-context/useSetFieldFocused",
        `import { useNativeCheckField } from "../../internals/field-root-context/useNativeCheckField.native";

import { useNativeForm } from "../../internals/form-context/NativeFormContext.native";`,
      );
      module.remove("import from ../../internals/field-register-control/useRegisterFieldControl");
      module.replace(
        "import from ../../internals/form-context/FormContext",
        'import { useFieldsetRootContext } from "../../fieldset/root/FieldsetRootContext";',
      );
      module.remove(
        "import from ../../internals/labelable-provider/useAriaLabelledBy",
        "import from ../../internals/resolveRenderedAriaLabel",
      );
      module.before(
        "import from ../../checkbox-group/CheckboxGroupContext",
        `import { useNativeLabelAction, useNativeLabelableId } from "../../internals/labelable-provider/NativeLabelContext.native";

import { resolveNativeChoiceLabel } from "../../internals/labelable-provider/resolveNativeChoiceLabel.native";`,
      );
      module.replace(
        'import type { BaseUIChangeEventDetails } from "../../internals/createBaseUIEventDetails" ;',
        'import { NativeStandaloneField } from "../../field/root/NativeStandaloneField.native";',
      );
      module.replace(
        "import from ../../internals/useValueChanged",
        `import type {
  CheckboxRootProps as SharedCheckboxRootProps,
  CheckboxRootState,
  CheckboxRootChangeEventDetails,
  CheckboxRootChangeEventReason,
} from "./CheckboxRoot.tsx";

export type {
  CheckboxRootState,
  CheckboxRootChangeEventDetails,
  CheckboxRootChangeEventReason,
} from "./CheckboxRoot.tsx";`,
      );
      module.remove("import from ../../internals/handleHiddenInputInvalid");
      module.before(
        "export const CheckboxRoot",
        `const enterKey: readonly NativeHardwareKey[] = ["Enter"];

const noKeys: readonly NativeHardwareKey[] = [];

export interface CheckboxRootProps extends Omit<SharedCheckboxRootProps, "inputRef"> {
  inputRef?: React.Ref<HTMLButtonElement>;
}`,
      );
      module.signature(
        "export const CheckboxRoot",
        `export const CheckboxRoot = React.forwardRef(function CheckboxRoot(
  props: CheckboxRootProps,
  ref: React.ForwardedRef<HTMLElement>,
) `,
      );
      {
        const body = module.body("export const CheckboxRoot");
        body.replace("const { checked : checkedProp", "const group = useCheckboxGroupContext();");
        body.remove(
          "const { clearErrors",
          "const { disabled",
          "const fieldItemContext",
          "const { labelId",
          "const groupContext",
          "const parentContext",
          "const isGroupedWithParent",
          "const disabled",
          "const name",
          "const value",
          "const id",
          "const ownsControlId",
          "const controlId",
          "const rootId",
          "let groupProps",
          "if ( isGroupedWithParent )",
          "const { checked : groupChecked",
          "const groupValue",
          "const controlRef",
          "const setFocused",
          "const { getButtonProps",
          "const validation",
          "const [ checked",
          "const computedChecked",
          "const computedIndeterminate",
          "useRegisterFieldControl ( controlRef ,",
          "const registerChildId",
          "const inputRef",
          "const registerFieldInput",
          "const registeredInputValue",
          "const registerInput",
          "const mergedInputRef",
          "const ariaLabelledBy",
          "useIsoLayoutEffect ( ( ) => { if ( inputRef",
          "useValueChanged ( checked ,",
          "const inputProps",
          "React . useEffect ( ( ) => {",
          "const state",
          "const stateAttributesMapping",
          "const element",
          "const renderedId",
          "useIsoLayoutEffect ( ( ) => { if ( !",
        );
        body.replace(
          "return",
          `return (
    <NativeStandaloneField enabled={!group}>
      <CheckboxRootInner {...props} ref={ref} />
    </NativeStandaloneField>
  );`,
        );
      }
      module.replace(
        "export interface CheckboxRootState",
        `const CheckboxRootInner = React.forwardRef(function CheckboxRootInner(
  componentProps: CheckboxRootProps,
  forwardedRef: React.ForwardedRef<HTMLElement>,
) {
  const {
    render,
    className,
    style,
    id: idProp,
    checked: checkedProp,
    defaultChecked = false,
    form,
    disabled: disabledProp = false,
    indeterminate = false,
    inputRef,
    name: nameProp,
    onCheckedChange,
    parent = false,
    readOnly = false,
    required = false,
    uncheckedValue,
    value: valueProp,
    nativeButton = false,
    "aria-label": ariaLabel,
    ...elementProps
  } = componentProps;

  const field = useFieldRootContext();
  const fieldset = useFieldsetRootContext(true);
  const item = useFieldItemContext();
  const group = useCheckboxGroupContext();
  const parentContext = group?.allValues === undefined ? undefined : group.parent;
  const { labelId, registerControlId, getDescriptionProps } = useLabelableContext();
  const ownsControlId = group?.registerControlId !== registerControlId;
  const id = useNativeLabelableId({ id: idProp || undefined, enabled: ownsControlId });
  const disabled = Boolean(
    field.disabled || fieldset?.disabled || item.disabled || group?.disabled || disabledProp,
  );
  const value = valueProp ?? field.name ?? nameProp;
  const groupProps =
    parentContext &&
    (parent
      ? parentContext.getParentProps()
      : value === undefined
        ? undefined
        : parentContext.getChildProps(value));

  const [checkedState, setChecked] = useControlled({
    controlled:
      value !== undefined && group && !parent
        ? group.value.includes(value)
        : (groupProps?.checked ?? checkedProp),
    default: defaultChecked,
    name: "Checkbox",
    state: "checked",
  });
  const checked = parentContext ? Boolean(groupProps?.checked ?? checkedProp) : checkedState;
  const mixed =
    indeterminate ||
    (groupProps && "indeterminate" in groupProps && groupProps.indeterminate) ||
    false;
  const controlRef = React.useRef<HTMLElement>(null);
  const nativeForm = useNativeForm(form, controlRef);
  const enclosingForm = useNativeForm();
  const validation = group?.validation ?? field.validation;
  const fieldEvents = useNativeCheckField({
    checked,
    disabled,
    form,
    name: nameProp,
    required,
    controlRef,
    validation,
    group: group?.value,
    value,
    parent,
  });
  const { choiceScopeRef, activate } = useNativeChoiceKeyboard(controlRef, !disabled && !componentProps.hidden);
  const { getButtonProps, buttonRef } = useButton({
    disabled, native: nativeButton, androidChoiceKeys: choiceScopeRef ? "checkbox" : undefined, activateKeyboardClick: activate,
  });

  const onClick = useStableCallback((event: React.MouseEvent) => {
    if (disabled || readOnly || isNativeEventPrevented(event)) {
      return;
    }

    const nextChecked = !checked;
    const details = createChangeEventDetails(REASONS.none, event.nativeEvent);
    onCheckedChange?.(nextChecked, details);
    if (details.isCanceled) {
      return;
    }

    groupProps?.onCheckedChange(nextChecked, details);
    if (details.isCanceled) {
      return;
    }

    if (group && value !== undefined && !parent && !parentContext) {
      const nextGroupValue = nextChecked
        ? [...group.value, value]
        : group.value.filter((itemValue) => itemValue !== value);
      group.setValue(nextGroupValue, details);
    }

    if (!details.isCanceled) {
      setChecked(nextChecked);
    }
  });

  const disabledStates = parentContext?.disabledStatesRef.current;
  React.useLayoutEffect(() => {
    if (!disabledStates || value === undefined || parent) {
      return undefined;
    }
    disabledStates.set(value, disabled);
    return () => {
      disabledStates.delete(value);
    };
  }, [disabledStates, disabled, value, parent]);

  const label = useNativeLabelAction(id, !disabled && ownsControlId, onClick, controlRef);
  const explicitLabel = resolveNativeChoiceLabel(render, ariaLabel, ownsControlId ? label : undefined);
  const state: CheckboxRootState = {
    ...field.state,
    checked,
    disabled,
    readOnly,
    required,
    indeterminate: mixed,
  };

  const element = useRenderElement(
    "button",
    { ...componentProps, render: explicitLabel.render },
    {
      state,
      ref: [buttonRef, controlRef, forwardedRef, inputRef],
      props: [
        {
          id,
          role: "checkbox",
          accessibilityLabel: explicitLabel.accessibilityLabel,
          "aria-label": explicitLabel.label,
          "aria-checked": mixed ? "mixed" : checked,
          "aria-readonly": readOnly || undefined,
          "aria-required": required || undefined,
          "aria-labelledby": ownsControlId && !explicitLabel.label ? labelId : undefined,
          "aria-controls":
            groupProps && "aria-controls" in groupProps ? groupProps["aria-controls"] : undefined,
          [PARENT_CHECKBOX as string]: parent ? "" : undefined,
          onClick,
          onKeyDown(event: React.KeyboardEvent) {
            const host = controlRef.current;
            const { key, repeat } = event.nativeEvent;
            if (
              !host ||
              disabled ||
              (event.target != null && event.target !== event.currentTarget) ||
              (key ?? event.key) !== "Enter" ||
              repeat ||
              isNativeEventPrevented(event)
            ) {
              return;
            }
            event.persist?.();
            queueMicrotask(() => {
              if (controlRef.current === host && !isNativeEventPrevented(event)) {
                nativeForm?.submitDefault(event);
              }
            });
          },
          ...fieldEvents,
        } as any,
        elementProps,
        getButtonProps,
        getDescriptionProps,
        (props) => validation.getValidationProps(disabled, props),
      ],
      stateAttributesMapping: getCheckboxStateAttributesMapping(state),
    },
  );

  const registerChildId = parentContext?.registerChildId;
  const renderedProps = (element as React.ReactElement<{ id?: string; nativeID?: string }>).props;
  const renderedId = renderedProps.id ?? renderedProps.nativeID ?? id;
  React.useLayoutEffect(() => {
    if (registerChildId && !parent && value !== undefined && renderedId) {
      return registerChildId(value, renderedId);
    }
    return undefined;
  }, [registerChildId, parent, value, renderedId]);

  return (
    <CheckboxRootContext.Provider value={state}>
      <NativeHardwareViewTarget
        keys={disabled || choiceScopeRef ? noKeys : enterKey}
        choiceScopeRef={choiceScopeRef}
        targetRef={controlRef}
        imperativeFocus={!disabled && !componentProps.hidden}
        onKeyDown={(event) => {
          const keyDown = (element.props as React.HTMLAttributes<HTMLElement>).onKeyDown;
          keyDown?.(event);
          // The linked Android registration dispatches directly, outside host bubbling.
          enclosingForm?.relayKeyDown(event);
        }}
      >
        {element}
      </NativeHardwareViewTarget>
    </CheckboxRootContext.Provider>
  );
});`,
      );
      module.remove(
        "export interface CheckboxRootProps",
        "export type CheckboxRootChangeEventReason",
        "export type CheckboxRootChangeEventDetails",
      );
    });
  },
});
