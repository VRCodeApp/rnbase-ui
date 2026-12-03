import { createModule } from "#patch";

export default createModule(
  "Connect TextInput edits, focus and selection to the NumberField input contract.",
  `import * as React from "react";
import {
  findNodeHandle,
  Platform,
  requireNativeComponent,
  StyleSheet,
  UIManager,
  type AccessibilityActionEvent,
  type NativeSyntheticEvent,
  type TextInputProps,
  type ViewProps,
} from "react-native";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import {
  NativeLabelContext,
  useNativeLabelAction,
} from "../../internals/labelable-provider/NativeLabelContext.native";
import { REASONS } from "../../internals/reasons";
import { REQUIRED_CONSTRAINT } from "../../field/root/useFieldValidation.native";
import { useNativeForm } from "../../internals/form-context/NativeFormContext.native";
import { useNumberFieldRootContext } from "../root/NumberFieldRootContext";
import { PERCENTAGES, PERCENT_RE, PERMILLE, PERMILLE_RE } from "../utils/parse";
import { useNativeValueForm } from "../../slider/root/useNativeValueForm.native";
import {
  commitNativeNumberFieldStep,
  useNativeNumberFieldStep,
} from "../root/useNativeNumberFieldStep.native";

interface WheelRegistrationProps extends ViewProps {
  inputTag: number;
  onNumberFieldWheel: (
    event: NativeSyntheticEvent<{ inputTag: number; direction: -1 | 1 }>,
  ) => void;
}

const wheelManager = "RnbaseNumberFieldWheel";
const WheelRegistration =
  Platform.OS === "android" && UIManager.hasViewManagerConfig?.(wheelManager)
    ? requireNativeComponent<WheelRegistrationProps>(wheelManager)
    : null;

const styles = StyleSheet.create({
  registration: { position: "absolute", width: 0, height: 0 },
});

export function NativeNumberFieldWheel() {
  const { inputRef, onNativeWheel } = useNumberFieldRootContext();
  const [tag, setTag] = React.useState<number | null>(null);
  const active = WheelRegistration !== null && onNativeWheel !== undefined;
  const getInputTag = () => findNodeHandle(inputRef.current as unknown as React.Component | null);

  React.useLayoutEffect(() => {
    setTag(active ? getInputTag() : null);
  });

  if (!WheelRegistration || !onNativeWheel || tag === null) return null;
  return React.createElement(WheelRegistration, {
    inputTag: tag,
    style: styles.registration,
    pointerEvents: "none",
    importantForAccessibility: "no-hide-descendants",
    onNumberFieldWheel(event) {
      const { inputTag, direction } = event.nativeEvent;
      if (inputTag === tag && inputTag === getInputTag()) {
        onNativeWheel(event.nativeEvent as unknown as WheelEvent, direction);
      }
    },
  });
}

export interface NativeNumberFieldAutofillEvent {
  inputTag: number;
  text: string;
}

interface AutofillRegistrationProps extends ViewProps {
  inputTag: number;
  onNumberFieldAutofill: (event: NativeSyntheticEvent<NativeNumberFieldAutofillEvent>) => void;
}

const autofillManager = "RnbaseNumberFieldAutofill";
const AutofillRegistration =
  Platform.OS === "android" &&
  Platform.Version >= 31 &&
  UIManager.hasViewManagerConfig?.(autofillManager)
    ? requireNativeComponent<AutofillRegistrationProps>(autofillManager)
    : null;

export function NativeNumberFieldAutofill({
  onAutofill,
}: {
  onAutofill: (event: NativeNumberFieldAutofillEvent) => void;
}) {
  const { inputRef } = useNumberFieldRootContext();
  const [tag, setTag] = React.useState<number | null>(null);
  const getInputTag = () => findNodeHandle(inputRef.current as unknown as React.Component | null);

  React.useLayoutEffect(() => {
    setTag(AutofillRegistration ? getInputTag() : null);
  });

  if (!AutofillRegistration || tag === null) return null;
  return React.createElement(AutofillRegistration, {
    inputTag: tag,
    style: styles.registration,
    pointerEvents: "none",
    importantForAccessibility: "no-hide-descendants",
    onNumberFieldAutofill(event) {
      const { inputTag } = event.nativeEvent;
      if (inputTag === tag && inputTag === getInputTag()) {
        onAutofill(event.nativeEvent);
      }
    },
  });
}

export function useNativeNumberFieldInput(
  inputForm?: string,
  controlledSelection?: TextInputProps["selection"],
) {
  const root = useNumberFieldRootContext();
  const { min, max, state, validationStep } = root;
  const { disabled, readOnly, required, value } = state;
  const step = useNativeNumberFieldStep();
  const label = useNativeLabelAction(root.id, !disabled, root.focusInput);
  const hint = React.useContext(NativeLabelContext)?.hint;
  const selection = React.useRef<{ start: number; end: number } | undefined>(undefined);
  const rejectedEdit = React.useRef<{ before: string; after: string } | undefined>(undefined);

  function getSelection() {
    return controlledSelection ?? selection.current;
  }

  function clearRejectedEdit() {
    rejectedEdit.current = undefined;
  }

  function rejectKeyEdit(text: string, key: string) {
    const range = getSelection();
    const start = range?.start ?? text.length;
    const end = range?.end ?? start;
    rejectedEdit.current = { before: text, after: text.slice(0, start) + key + text.slice(end) };
  }

  function consumeRejectedEdit(before: string, after: string) {
    // TextInput key notifications cannot veto the native edit. Discard only the matching
    // change payload so separate edits, paste, and composition still use the normal change path.
    const pending = rejectedEdit.current;
    clearRejectedEdit();
    return pending?.before === before && pending.after === after;
  }

  function getBulkNumberKeys(before: string, after: string) {
    if (!PERCENT_RE.test(after) && !PERMILLE_RE.test(after)) return undefined;

    // In RN paste and other replacements arrive as a single change. Allow the parser's
    // scale symbols in that text without adding them to the current format's typing keys.
    const range = getSelection();
    let start = range?.start ?? 0;
    let end = before.length - (range?.end ?? start);
    if (!range || !after.startsWith(before.slice(0, start)) || !after.endsWith(before.slice(before.length - end))) {
      start = 0;
      while (start < before.length && before[start] === after[start]) start += 1;
      end = 0;
      while (end < Math.min(before.length, after.length) - start && before.at(-end - 1) === after.at(-end - 1)) {
        end += 1;
      }
    }
    const isBulk = after.length - start - end > 1;
    const keys = new Set<string>([...PERCENTAGES, ...PERMILLE].filter((key) => isBulk || before.includes(key)));
    // A complete ASCII exponent can accompany a scaled number even without scientific formatting.
    if (/\\d[eE][+-]?\\d/.test(after) && (isBulk || /[eE]/.test(before))) {
      keys.add("e");
      keys.add("E");
    }
    return keys;
  }

  function onAccessibilityAction(event: AccessibilityActionEvent) {
    if (disabled || readOnly || isNativeEventPrevented(event)) return;
    const { actionName } = event.nativeEvent;
    if (actionName === "increment" || actionName === "decrement") {
      const nativeEvent = event.nativeEvent as unknown as Event;
      if (step(nativeEvent, REASONS.keyboard, actionName === "increment" ? 1 : -1)) {
        commitNativeNumberFieldStep(root, REASONS.keyboard, nativeEvent);
      }
    }
  }

  const props: TextInputProps = {
    accessibilityLabel: label,
    accessibilityHint: hint,
    accessibilityRole: "adjustable",
    accessibilityActions:
      disabled || readOnly ? [] : [{ name: "increment" }, { name: "decrement" }],
    accessibilityValue: { min, max, now: value ?? undefined, text: state.inputValue },
    onSelectionChange(event) {
      selection.current = event.nativeEvent.selection;
    },
    onSubmitEditing(event) {
      if (!disabled && !isNativeEventPrevented(event)) {
        const owner = inputForm === undefined ? formOwner : inputFormOwner;
        owner?.submit(event);
      }
    },
  };

  function getError(currentValue: unknown) {
    if (readOnly) return undefined;
    if (required && currentValue == null) return REQUIRED_CONSTRAINT;
    if (typeof currentValue !== "number") return undefined;
    if (min != null && currentValue < min) {
      return {
        flag: "rangeUnderflow",
        message: \`Enter a number greater than or equal to \${min}.\`,
      } as const;
    }
    if (max != null && currentValue > max) {
      return {
        flag: "rangeOverflow",
        message: \`Enter a number less than or equal to \${max}.\`,
      } as const;
    }
    if (min != null && validationStep !== "any" && validationStep > 0) {
      const stepIndex = (currentValue - min) / validationStep;
      if (
        Math.abs(stepIndex - Math.round(stepIndex)) >
        4 * Number.EPSILON * Math.max(1, Math.abs(stepIndex))
      ) {
        return {
          flag: "stepMismatch",
          message: \`Enter a value in increments of \${validationStep} from \${min}.\`,
        } as const;
      }
    }
    return undefined;
  }

  const formOwner = useNativeValueForm({
    controlRef: root.inputRef,
    id: root.id,
    form: root.form,
    name: root.name,
    value,
    disabled,
    getError,
  });
  const inputFormOwner = useNativeForm(inputForm, root.inputRef);
  return {
    attachInput: root.attachInput,
    props,
    onAccessibilityAction,
    getError,
    getSelection,
    clearRejectedEdit,
    rejectKeyEdit,
    consumeRejectedEdit,
    getBulkNumberKeys,
  };
}
`,
);
