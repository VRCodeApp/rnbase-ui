"use client";
import * as React from "react";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import {
  NativeHardwareViewTarget,
  type NativeHardwareKey,
} from "../../internals/NativeHardwareKeyScope.native";
import { useControlled } from "@base-ui/utils/useControlled";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { getCheckboxStateAttributesMapping } from "../utils/getCheckboxStateAttributesMapping";
import { useRenderElement } from "../../internals/useRenderElement";
import { useButton } from "../../internals/use-button/useButton";
import { useFieldRootContext } from "../../internals/field-root-context/FieldRootContext";
import { useNativeCheckField } from "../../internals/field-root-context/useNativeCheckField.native";
import { useNativeForm } from "../../internals/form-context/NativeFormContext.native";
import { useFieldItemContext } from "../../field/item/FieldItemContext";
import { useFieldsetRootContext } from "../../fieldset/root/FieldsetRootContext";
import { useLabelableContext } from "../../internals/labelable-provider/LabelableContext";
import { useLabelableId } from "../../internals/labelable-provider/useLabelableId";
import { useNativeLabelAction } from "../../internals/labelable-provider/NativeLabelContext.native";
import { resolveNativeChoiceLabel } from "../../internals/labelable-provider/resolveNativeChoiceLabel.native";
import { useCheckboxGroupContext } from "../../checkbox-group/CheckboxGroupContext";
import { CheckboxRootContext } from "./CheckboxRootContext";
import { NativeStandaloneField } from "../../field/root/NativeStandaloneField.native";
import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";
import { REASONS } from "../../internals/reasons";
import type {
  CheckboxRootProps as SharedCheckboxRootProps,
  CheckboxRootState,
  CheckboxRootChangeEventDetails,
  CheckboxRootChangeEventReason,
} from "./CheckboxRoot.tsx";

export type {
  CheckboxRootState,
  CheckboxRootChangeEventDetails,
  CheckboxRootChangeEventReason,
} from "./CheckboxRoot.tsx";
export const PARENT_CHECKBOX = "data-parent";
const enterKey: readonly NativeHardwareKey[] = ["Enter"];
const noKeys: readonly NativeHardwareKey[] = [];

export interface CheckboxRootProps extends Omit<SharedCheckboxRootProps, "inputRef"> {
  inputRef?: React.Ref<HTMLButtonElement>;
}

export const CheckboxRoot = React.forwardRef(function CheckboxRoot(
  props: CheckboxRootProps,
  ref: React.ForwardedRef<HTMLElement>,
) {
  const group = useCheckboxGroupContext();
  return (
    <NativeStandaloneField enabled={!group}>
      <CheckboxRootInner {...props} ref={ref} />
    </NativeStandaloneField>
  );
});

const CheckboxRootInner = React.forwardRef(function CheckboxRootInner(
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
  const id = useLabelableId({ id: idProp || undefined, enabled: ownsControlId });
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
  const { getButtonProps, buttonRef } = useButton({ disabled, native: nativeButton });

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
  const explicitLabel = resolveNativeChoiceLabel(render, ariaLabel);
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
          accessibilityLabel: ownsControlId ? label : undefined,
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
  const renderedId = (element as React.ReactElement<{ id?: string }>).props.id;
  React.useLayoutEffect(() => {
    if (registerChildId && !parent && value !== undefined && renderedId) {
      return registerChildId(value, renderedId);
    }
    return undefined;
  }, [registerChildId, parent, value, renderedId]);

  return (
    <CheckboxRootContext.Provider value={state}>
      <NativeHardwareViewTarget
        keys={disabled ? noKeys : enterKey}
        targetRef={controlRef}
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
});

export namespace CheckboxRoot {
  export type State = CheckboxRootState;
  export type Props = CheckboxRootProps;
  export type ChangeEventReason = CheckboxRootChangeEventReason;
  export type ChangeEventDetails = CheckboxRootChangeEventDetails;
}
