"use client";
import * as React from "react";
import { FieldControl } from "../field/control/FieldControl";
import type { FieldControlProps } from "../field/control/FieldControl";
import type {
  InputProps as SharedInputProps,
  InputState,
  InputChangeEventDetails,
  InputChangeEventReason,
} from "./Input.tsx";

export type { InputState, InputChangeEventDetails, InputChangeEventReason } from "./Input.tsx";

export interface InputProps extends Omit<SharedInputProps, "render"> {
  render?: FieldControlProps["render"];
}

export const Input = React.forwardRef(function Input(
  props: InputProps,
  forwardedRef: React.ForwardedRef<HTMLInputElement>,
) {
  return <FieldControl ref={forwardedRef} {...props} />;
});

export namespace Input {
  export type State = InputState;
  export type Props = InputProps;
  export type ChangeEventReason = InputChangeEventReason;
  export type ChangeEventDetails = InputChangeEventDetails;
}
