"use client";
import * as React from "react";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { useFieldRootContext } from "../../internals/field-root-context/FieldRootContext";
import { useLabelableContext } from "../../internals/labelable-provider/LabelableContext";
import {
  getNativeLabelText,
  NativeLabelContext,
} from "../../internals/labelable-provider/NativeLabelContext.native";
import { fieldValidityMapping } from "../../internals/field-constants/constants";
import { useRenderElement } from "../../internals/useRenderElement";
import { useRegisteredLabelId } from "../../utils/useRegisteredLabelId";
import { useFieldItemContext } from "../item/FieldItemContext";
import type { FieldLabelProps, FieldLabelState } from "./FieldLabel.tsx";

export type { FieldLabelProps, FieldLabelState } from "./FieldLabel.tsx";

export const FieldLabel = React.forwardRef(function FieldLabel(
  componentProps: FieldLabelProps,
  forwardedRef: React.ForwardedRef<HTMLLabelElement>,
) {
  const {
    render,
    className,
    style,
    id: idProp,
    nativeLabel = true,
    ...elementProps
  } = componentProps;
  const field = useFieldRootContext(false);
  const item = useFieldItemContext();
  const { controlId, setLabelId } = useLabelableContext();
  const context = React.useContext(NativeLabelContext);
  const id = useRegisteredLabelId({ id: idProp, render }, setLabelId);
  const setLabel = context?.setLabel;
  const disabled = Boolean(field.disabled || item.disabled);
  const renderedChildren = React.isValidElement<{ children?: React.ReactNode }>(render)
    ? render.props.children
    : undefined;
  const label = getNativeLabelText(renderedChildren ?? elementProps.children);

  React.useLayoutEffect(() => {
    if (setLabel && label) {
      setLabel(label);
      return () => setLabel((current) => (current === label ? undefined : current));
    }
    return undefined;
  }, [label, setLabel]);

  return useRenderElement("label", componentProps, {
    ref: forwardedRef,
    state: { ...field.state, disabled },
    props: [
      {
        id,
        onClick(event) {
          if (!disabled && controlId && !isNativeEventPrevented(event)) {
            context?.actions.get(controlId)?.(event, nativeLabel);
          }
        },
      },
      elementProps,
    ],
    stateAttributesMapping: fieldValidityMapping,
  });
});

export namespace FieldLabel {
  export type State = FieldLabelState;
  export type Props = FieldLabelProps;
}
