import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove('"use client" ;');
      module.replace(
        "import from ../field/root/useFieldValidation",
        `import type { LabelableContext } from "../internals/labelable-provider/LabelableContext";

import type { NativeCompositeItemMetadata } from "../internals/composite/root/useCompositeRoot.native";
import type { CompositeListContext } from "../internals/composite/list/CompositeListContext";
import type { CompositeRootContext } from "../internals/composite/root/CompositeRootContext";

import type { RadioGroupChangeEventDetails } from "./RadioGroup.tsx";

export interface NativeRadioOption extends NativeCompositeItemMetadata {
  value: unknown;
  required: boolean;
}

export interface NativeRadioInput {
  control: HTMLButtonElement;
  getState: () => { checked: boolean; disabled: boolean };
}`,
      );
      module.remove(
        "import from ../internals/createBaseUIEventDetails",
        "import from ../internals/reasons",
      );
      module.replace(
        "export interface RadioGroupContext",
        `export interface RadioGroupContext {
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
}`,
      );
      module.replace(
        "export const RadioGroupContext",
        `export const RadioGroupContext = React.createContext<RadioGroupContext | undefined>(undefined);

export const RadioPortalContext = React.createContext<{
  group: RadioGroupContext;
  list: React.ContextType<typeof CompositeListContext>;
  root: React.ContextType<typeof CompositeRootContext>;
} | undefined>(undefined);`,
      );
    });
  },
});
