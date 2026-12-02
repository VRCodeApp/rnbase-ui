import * as React from "react";
import type { LabelableContext } from "../internals/labelable-provider/LabelableContext";
import type { NativeCompositeItemMetadata } from "../internals/composite/root/useCompositeRoot.native";
import type { RadioGroupChangeEventDetails } from "./RadioGroup.tsx";

export interface NativeRadioOption extends NativeCompositeItemMetadata {
  value: unknown;
  required: boolean;
}

export interface NativeRadioInput {
  control: HTMLButtonElement;
  getState: () => { checked: boolean; disabled: boolean };
}

export interface RadioGroupContext {
  value: unknown;
  disabled: boolean;
  readOnly: boolean;
  required: boolean;
  registerControlId: LabelableContext["registerControlId"];
  registerInputRef: (input: NativeRadioInput) => void;
  unregisterInputRef: (input: NativeRadioInput, isStillAttached: () => boolean) => void;
  select: (value: unknown, eventDetails: RadioGroupChangeEventDetails) => void;
  onFocusChange: (control: HTMLElement, focused: boolean) => void;
  isFocusedControl: (control: HTMLElement) => boolean;
}

export const RadioGroupContext = React.createContext<RadioGroupContext | undefined>(undefined);

export function useRadioGroupContext() {
  return React.useContext(RadioGroupContext);
}
