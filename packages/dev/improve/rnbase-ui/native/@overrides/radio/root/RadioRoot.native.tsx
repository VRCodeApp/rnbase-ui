"use client";
import * as React from "react";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { useRenderElement } from "../../internals/useRenderElement";
import { useButton } from "../../internals/use-button";
import { useFieldRootContext } from "../../internals/field-root-context/FieldRootContext";
import { useSetFieldFocused } from "../../internals/field-root-context/useSetFieldFocused";
import { useFieldItemContext } from "../../field/item/FieldItemContext";
import { useFieldsetRootContext } from "../../fieldset/root/FieldsetRootContext";
import { useLabelableContext } from "../../internals/labelable-provider/LabelableContext";
import { useLabelableId } from "../../internals/labelable-provider/useLabelableId";
import { useNativeLabelAction } from "../../internals/labelable-provider/NativeLabelContext.native";
import { resolveNativeChoiceLabel } from "../../internals/labelable-provider/resolveNativeChoiceLabel.native";
import { useRadioGroupContext } from "../../radio-group/RadioGroupContext.native";
import type { NativeRadioInput } from "../../radio-group/RadioGroupContext.native";
import { useCompositeItem } from "../../internals/composite/item/useCompositeItem";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";
import { REASONS } from "../../internals/reasons";
import { RadioRootContext } from "./RadioRootContext";
import { stateAttributesMapping } from "../utils/stateAttributesMapping";
import type { RadioRootProps as SharedRadioRootProps, RadioRootState } from "./RadioRoot.tsx";

export type { RadioRootState } from "./RadioRoot.tsx";

export interface RadioRootProps<Value = any> extends Omit<SharedRadioRootProps<Value>, "inputRef"> {
  inputRef?: React.Ref<HTMLButtonElement>;
}

export const RadioRoot = React.forwardRef(function RadioRoot<Value>(
  componentProps: RadioRootProps<Value>,
  forwardedRef: React.ForwardedRef<HTMLElement>,
) {
  const {
    render,
    className,
    style,
    disabled: disabledProp,
    readOnly: readOnlyProp,
    required: requiredProp,
    value,
    inputRef,
    nativeButton = false,
    id: idProp,
    "aria-label": ariaLabel,
    ...elementProps
  } = componentProps;
  const field = useFieldRootContext();
  const fieldset = useFieldsetRootContext(true);
  const item = useFieldItemContext();
  const group = useRadioGroupContext();
  const { labelId, getDescriptionProps, registerControlId } = useLabelableContext();
  const disabled = Boolean(
    field.disabled || fieldset?.disabled || item.disabled || group?.disabled || disabledProp,
  );
  const readOnly = Boolean(group?.readOnly || readOnlyProp);
  const required = Boolean(group?.required || requiredProp);
  const checked = group ? group.value === value : value === "";
  const controlRef = React.useRef<HTMLElement>(null);
  const groupInput = React.useRef<NativeRadioInput | null>(null);
  const registerInputRef = group?.registerInputRef;
  const unregisterInputRef = group?.unregisterInputRef;
  const hidden = Boolean(componentProps.hidden);
  const getInputState = useStableCallback(() => ({ checked, disabled: disabled || hidden }));
  const attachGroupInput = React.useCallback(
    (control: HTMLButtonElement | null) => {
      if (!control || !registerInputRef || !unregisterInputRef) {
        return undefined;
      }
      const input = { control, getState: getInputState };
      groupInput.current = input;
      registerInputRef(input);
      return () => {
        groupInput.current = null;
        unregisterInputRef(input, () => controlRef.current === control);
      };
    },
    [getInputState, registerInputRef, unregisterInputRef],
  );
  React.useLayoutEffect(() => {
    if (groupInput.current) {
      registerInputRef?.(groupInput.current);
    }
  }, [checked, disabled, hidden, registerInputRef]);
  const setFocused = useSetFieldFocused(disabled, controlRef);
  const isFocusedControl = group?.isFocusedControl;
  React.useLayoutEffect(() => {
    const control = controlRef.current;
    // A stock Fabric View does not expose isFocused(). Use the group's delivered events.
    if (!disabled && control && isFocusedControl?.(control)) {
      setFocused(true);
    }
  }, [disabled, isFocusedControl, setFocused]);
  const { getButtonProps, buttonRef } = useButton({
    disabled,
    native: nativeButton,
    composite: group !== undefined,
  });
  const ownsControlId = group?.registerControlId !== registerControlId;
  const id = useLabelableId({ id: idProp, enabled: ownsControlId });
  const select = useStableCallback((event: React.SyntheticEvent) => {
    if (group && !disabled && !readOnly && !checked) {
      group.select(value, createChangeEventDetails(REASONS.none, event.nativeEvent));
    }
  });
  const metadata = React.useMemo(
    () => ({
      value,
      required,
      disabled,
      active: checked,
      hidden: componentProps.hidden,
      onNavigate: select,
    }),
    [value, required, disabled, checked, componentProps.hidden, select],
  );
  const { compositeProps, compositeRef, index } = useCompositeItem({
    enabled: group !== undefined,
    metadata,
  });
  const onClick = useStableCallback((event: React.MouseEvent) => {
    if (!isNativeEventPrevented(event)) {
      select(event);
    }
  });
  const label = useNativeLabelAction(id, !disabled && ownsControlId, onClick, controlRef);
  const explicitLabel = resolveNativeChoiceLabel(render, ariaLabel);
  const state: RadioRootState = { ...field.state, checked, disabled, readOnly, required };

  const element = useRenderElement(
    "button",
    { ...componentProps, render: explicitLabel.render },
    {
      state,
      ref: [forwardedRef, controlRef, buttonRef, inputRef, compositeRef, attachGroupInput],
      props: [
        {
          id,
          role: "radio",
          accessibilityLabel: ownsControlId ? label : undefined,
          "aria-label": explicitLabel.label,
          "aria-labelledby": ownsControlId && !explicitLabel.label ? labelId : undefined,
          "aria-checked": checked,
          "aria-disabled": disabled || undefined,
          "aria-required": required || undefined,
          "aria-readonly": readOnly || undefined,
          onClick,
          onFocus() {
            const control = controlRef.current;
            if (control) group?.onFocusChange(control, true);
            if (!disabled) setFocused(true);
          },
          onBlur() {
            setFocused(false);
            const control = controlRef.current;
            if (control) group?.onFocusChange(control, false);
          },
        } as any,
        index >= 0 ? compositeProps : { ...compositeProps, onFocus: undefined },
        elementProps,
        getButtonProps,
        getDescriptionProps,
        (props) => field.validation.getValidationProps(disabled, props),
      ],
      stateAttributesMapping,
    },
  );

  return <RadioRootContext.Provider value={state}>{element}</RadioRootContext.Provider>;
}) as {
  <Value>(props: RadioRootProps<Value> & React.RefAttributes<HTMLElement>): React.JSX.Element;
};

export namespace RadioRoot {
  export type State = RadioRootState;
  export type Props<TValue = any> = RadioRootProps<TValue>;
}
