import { createModule } from "#patch";

export default createModule(
  "Connect TextInput edits, focus and selection to the NumberField input contract.",
  `import * as React from "react";
import {
  findNodeHandle,
  Platform,
  requireNativeComponent,
  StyleSheet,
  TurboModuleRegistry,
  UIManager,
  type AccessibilityActionEvent,
  type NativeSyntheticEvent,
  type TextInputChangeEvent,
  type TextInputKeyPressEvent,
  type TextInputProps,
  type TurboModule,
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

interface NumberFieldPasteModule extends TurboModule {
  watch(tag: number): boolean;
  unwatch(tag: number): void;
  takePaste(tag: number, eventCount: number): boolean;
}

const iosPaste = Platform.OS === "ios"
  ? TurboModuleRegistry.get<NumberFieldPasteModule>("RnbaseNumberFieldPaste")
  : null;

interface RejectedEdit {
  before: string;
  after: string;
  smartDash?: { text: string; caret: number; target: number; eventCount: number };
}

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

export function useNativeNumberFieldInput(
  inputForm?: string,
  controlledSelection?: TextInputProps["selection"],
  classifyNativePaste?: boolean,
) {
  const root = useNumberFieldRootContext();
  const { min, max, state, validationStep } = root;
  const { disabled, readOnly, required, value } = state;
  const step = useNativeNumberFieldStep();
  const label = useNativeLabelAction(root.id, !disabled, root.focusInput);
  const hint = React.useContext(NativeLabelContext)?.hint;
  const selection = React.useRef<{ start: number; end: number } | undefined>(undefined);
  const rejectedEdit = React.useRef<RejectedEdit | undefined>(undefined);
  const pasteTag = React.useRef<number | null>(null);
  const stopWatchingPaste = React.useCallback(() => {
    if (pasteTag.current !== null) iosPaste?.unwatch(pasteTag.current);
    pasteTag.current = null;
  }, []);

  React.useLayoutEffect(() => {
    if (!iosPaste) return;
    let tag: number | null = null;
    if (classifyNativePaste && !disabled && !readOnly && root.inputRef.current !== null) {
      // Render overrides can expose imperative handles with no Fabric host.
      try { tag = findNodeHandle(root.inputRef.current as unknown as React.Component); } catch {}
    }
    if (tag === pasteTag.current) return;
    stopWatchingPaste();
    if (tag !== null && iosPaste.watch(tag)) pasteTag.current = tag;
  });
  React.useLayoutEffect(() => stopWatchingPaste, [stopWatchingPaste]);

  function getSelection() {
    return controlledSelection ?? selection.current;
  }

  function clearRejectedEdit() {
    rejectedEdit.current = undefined;
  }

  function rejectKeyEdit(text: string, { key, eventCount, target }: TextInputKeyPressEvent["nativeEvent"]) {
    const range = getSelection();
    const start = range?.start ?? text.length;
    const end = range?.end ?? start;
    const pending: RejectedEdit = { before: text, after: text.slice(0, start) + key + text.slice(end) };
    // UIKit may replace two adjacent hyphens with an em dash and leave the caret
    // in place. Match that rewrite only when Fabric identifies the same editor and edit.
    if (
      Platform.OS === "ios" && key === "-" && range && start === end &&
      typeof eventCount === "number" && typeof target === "number" && text[start - 1] === "-"
    ) {
      pending.smartDash = {
        text: text.slice(0, start - 1) + "—" + text.slice(end),
        caret: start,
        target,
        eventCount: eventCount + 1,
      };
    }
    rejectedEdit.current = pending;
  }

  function consumeRejectedEdit(before: string, edit: TextInputChangeEvent["nativeEvent"]) {
    // TextInput key notifications cannot veto the native edit. Discard only the matching
    // change payload so separate edits, paste, and composition still use the normal change path.
    const pending = rejectedEdit.current;
    clearRejectedEdit();
    if (pending?.before !== before) return false;
    const dash = pending.smartDash;
    return pending.after === edit.text || (
      dash !== undefined && dash.text === edit.text && dash.target === edit.target &&
      dash.eventCount === edit.eventCount && edit.selection?.start === dash.caret &&
      edit.selection.end === dash.caret
    );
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
    takePaste({ target, eventCount }: TextInputChangeEvent["nativeEvent"]) {
      return target === pasteTag.current && iosPaste?.takePaste(target, eventCount) === true;
    },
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
