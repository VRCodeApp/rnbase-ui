import { definePatch } from "#patch";

import { createRangesEdits } from "#ranges";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, importAfter, hiddenField } = createRangesEdits(root, file);
    importAfter(
      "./NumberFieldRootContext",
      "import { focusNativeNumberInput, getNativeNumberInputMode } from './nativeNumberInput.native';",
    );
    replace(
      "const hiddenInputRef = useMergedRefs(inputRefProp, validation.inputRef);",
      "const attachInput = useMergedRefs(inputRef, inputRefProp, validation.inputRef);",
    );
    replace(
      "const [isScrubbing, setIsScrubbing] = React.useState(false);",
      `const [isScrubbing, setIsScrubbing] = React.useState(false);
      const scrubAreaOwnerRef = React.useRef<object | null>(null);`,
    );
    replace(
      "const [inputMode, setInputMode] = React.useState<InputMode>('numeric');",
      "const inputMode = getNativeNumberInputMode(allowOutOfRange ? -1 : minWithDefault);",
    );
    replace("useIsoLayoutEffect(function setDynamicInputModeForIOS() { $$$BODY }, $DEPS);");
    replace(
      "addAll(Array.from(part.value));",
      `addAll(Array.from(part.value));
      if (part.type === 'group' && /['’]/.test(part.value)) {
        addAll(["'", '’']);
      }`,
    );
    replace(
      "const focusInput = useStableCallback(() => { $$$BODY });",
      "const focusInput = useStableCallback(() => focusNativeNumberInput(inputRef.current, inputValue.length));",
    );
    replace(
      "React.useEffect(function registerElementWheelListener() { $$$BODY }, $DEPS);",
      `const handleNativeWheel = useStableCallback((event: WheelEvent, direction: -1 | 1) => {
        if (!allowWheelScrub || readOnly || disabled) return;
        allowInputSyncRef.current = true;
        const amount = getStepAmount(event);
        const changed = incrementValue(amount, { direction, event, reason: REASONS.wheel });
        if (changed) {
          onValueCommitted(
            lastChangedValueRef.current,
            createGenericEventDetails(REASONS.wheel, event),
          );
        }
      });
      const onNativeWheel = allowWheelScrub && !readOnly && !disabled ? handleNativeWheel : undefined;`,
    );
    const refProperty = root.find({
      rule: { kind: "shorthand_property_identifier", regex: "^inputRef$" },
    });
    if (!refProperty)
      throw new Error(`Native range patch drift in ${file}: missing inputRef property`);
    edits.push(
      refProperty.replace(
        "inputRef, attachInput, validationStep: stepProp, onNativeWheel, scrubAreaOwnerRef",
      ),
    );
    const refDependency = root
      .findAll({ rule: { kind: "identifier", regex: "^inputRef$" } })
      .find((node) => node.parent()?.is("array"));
    if (!refDependency)
      throw new Error(`Native range patch drift in ${file}: missing inputRef dependency`);
    edits.push(refDependency.replace("inputRef, attachInput, stepProp, onNativeWheel"));
    edits.push(hiddenField().replace(""));
    return root.commitEdits(edits);
  },
});
