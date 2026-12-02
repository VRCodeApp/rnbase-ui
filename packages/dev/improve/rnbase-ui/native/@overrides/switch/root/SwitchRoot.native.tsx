"use client";
import * as React from "react";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { useControlled } from "@base-ui/utils/useControlled";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { useRenderElement } from "../../internals/useRenderElement";
import { useButton } from "../../internals/use-button";
import { useFieldRootContext } from "../../internals/field-root-context/FieldRootContext";
import { useFieldItemContext } from "../../field/item/FieldItemContext";
import { useFieldsetRootContext } from "../../fieldset/root/FieldsetRootContext";
import { useNativeCheckField } from "../../internals/field-root-context/useNativeCheckField.native";
import { useLabelableContext } from "../../internals/labelable-provider/LabelableContext";
import { useLabelableId } from "../../internals/labelable-provider/useLabelableId";
import { useNativeLabelAction } from "../../internals/labelable-provider/NativeLabelContext.native";
import { resolveNativeChoiceLabel } from "../../internals/labelable-provider/resolveNativeChoiceLabel.native";
import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";
import { REASONS } from "../../internals/reasons";
import { stateAttributesMapping } from "../stateAttributesMapping";
import { SwitchRootContext } from "./SwitchRootContext";
import { NativeStandaloneField } from "../../field/root/NativeStandaloneField.native";
import type {
  SwitchRootProps as SharedSwitchRootProps,
  SwitchRootState,
  SwitchRootChangeEventDetails,
  SwitchRootChangeEventReason,
} from "./SwitchRoot.tsx";

export type {
  SwitchRootState,
  SwitchRootChangeEventDetails,
  SwitchRootChangeEventReason,
} from "./SwitchRoot.tsx";

export interface SwitchRootProps extends Omit<SharedSwitchRootProps, "inputRef"> {
  inputRef?: React.Ref<HTMLButtonElement>;
}

export const SwitchRoot = React.forwardRef(function SwitchRoot(
  props: SwitchRootProps,
  ref: React.ForwardedRef<HTMLElement>,
) {
  return (
    <NativeStandaloneField enabled>
      <SwitchRootInner {...props} ref={ref} />
    </NativeStandaloneField>
  );
});

const SwitchRootInner = React.forwardRef(function SwitchRootInner(
  componentProps: SwitchRootProps,
  forwardedRef: React.ForwardedRef<HTMLElement>,
) {
  const {
    render,
    className,
    style,
    checked: checkedProp,
    defaultChecked = false,
    form,
    id: idProp,
    name,
    value,
    uncheckedValue,
    inputRef,
    nativeButton = false,
    disabled: disabledProp = false,
    readOnly = false,
    required = false,
    onCheckedChange,
    "aria-label": ariaLabel,
    ...elementProps
  } = componentProps;

  const field = useFieldRootContext();
  const fieldset = useFieldsetRootContext(true);
  const item = useFieldItemContext();
  const disabled = Boolean(field.disabled || fieldset?.disabled || item.disabled || disabledProp);
  const [checked, setChecked] = useControlled({
    controlled: checkedProp,
    default: defaultChecked,
    name: "Switch",
    state: "checked",
  });
  const { labelId } = useLabelableContext();
  const id = useLabelableId({ id: idProp });
  const controlRef = React.useRef<HTMLElement>(null);
  const fieldEvents = useNativeCheckField({
    checked,
    disabled,
    required,
    form,
    name,
    validation: field.validation,
    controlRef,
  });
  const { getButtonProps, buttonRef } = useButton({ disabled, native: nativeButton });

  const onClick = useStableCallback((event: React.MouseEvent) => {
    if (disabled || readOnly || isNativeEventPrevented(event)) {
      return;
    }
    const details = createChangeEventDetails(REASONS.none, event.nativeEvent);
    onCheckedChange?.(!checked, details);
    if (!details.isCanceled) {
      setChecked(!checked);
    }
  });
  const label = useNativeLabelAction(id, !disabled, onClick, controlRef);
  const explicitLabel = resolveNativeChoiceLabel(render, ariaLabel);
  const state: SwitchRootState = { ...field.state, checked, disabled, readOnly, required };

  const element = useRenderElement(
    "button",
    { ...componentProps, render: explicitLabel.render },
    {
      state,
      ref: [forwardedRef, inputRef, controlRef, buttonRef],
      props: [
        {
          id,
          role: "switch",
          accessibilityLabel: label,
          "aria-label": explicitLabel.label,
          "aria-labelledby": explicitLabel.label ? undefined : labelId,
          "aria-checked": checked,
          "aria-readonly": readOnly || undefined,
          "aria-required": required || undefined,
          onClick,
          ...fieldEvents,
        } as any,
        elementProps,
        getButtonProps,
        (props) => field.validation.getValidationProps(disabled, props),
      ],
      stateAttributesMapping,
    },
  );

  return <SwitchRootContext.Provider value={state}>{element}</SwitchRootContext.Provider>;
});

export namespace SwitchRoot {
  export type State = SwitchRootState;
  export type Props = SwitchRootProps;
  export type ChangeEventReason = SwitchRootChangeEventReason;
  export type ChangeEventDetails = SwitchRootChangeEventDetails;
}
