import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const {
      edits,
      one,
      kind,
      find,
      replace,
      after,
      from,
      removeImports,
      property,
      pair,
      highlightReason,
    } = createComboboxesEdits(root, file);
    after(
      pair("orientation", "grid ? 'horizontal' : undefined"),
      ",\n    triggerOrientation: grid ? 'vertical' : undefined",
    );
    replace(
      `if (grid && store.state.activeIndex == null &&
          (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) { $$$BODY }`,
      `const key = event.key ?? event.nativeEvent.key;
      const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
      const vertical = key === 'ArrowUp' || key === 'ArrowDown';
      // Android's generic key events carry the key and modifiers on nativeEvent.
      // Shift+arrow belongs to the editor's text selection even with an active cell.
      if (grid && ((horizontal && store.state.activeIndex == null) ||
          ((horizontal || vertical) && (event.shiftKey || event.nativeEvent.shiftKey)))) {
        event.preventBaseUIHandler();
      }`,
    );
    removeImports(
      "@base-ui/utils/visuallyHidden",
      "@floating-ui/utils/dom",
      "@floating-ui/react-dom",
      "../../utils/scrollable",
      "../../internals/getHiddenInputType",
      "../../internals/handleHiddenInputInvalid",
    );
    edits.push(
      from("@base-ui/utils/shadowDom").replace(
        "import { getTarget } from '@base-ui/utils/shadowDom';",
      ),
    );
    highlightReason();
    after(
      from("react"),
      `
import { useNativeValueForm } from '../../slider/root/useNativeValueForm.native';
import { useForcedRerendering } from '@base-ui/utils/useForcedRerendering';
import type { NativeTextInputAutofillEvent } from '../../internals/NativeTextInputAutofill.native';
import { REQUIRED_CONSTRAINT, useNativeFieldConstraint } from '../../field/root/useFieldValidation.native';
import { nativePopupItemMetadata } from '../../utils/popups/interactions/nativePopupItemMetadata.native';
import { nativePortalContains, useAcceptedNativePortalFocusOut } from '../../utils/popups/portal/NativePortalHost.native';
import { setNativeListPointerHighlight, useNativeListHighlightScroll } from '../../utils/popups/viewport/useNativeListHighlightScroll.native';
import { clearNativeComboboxOpeningDrag, hasNativeComboboxOpeningDrag, isNativeComboboxInputFocused, nativeComboboxContains, nativeComboboxDialog } from '../utils/nativeCombobox.native';`,
    );
    edits.push(
      pair("disabledIndices", "EMPTY_ARRAY").replace(`disabledIndices(index) {
      const item = listRef.current[index];
      if (item == null) return !virtualized || grid;
      // Start on an enabled suggestion. An active linear list also visits disabled
      // options so their names and disabled state can be announced.
      return (grid || store.state.activeIndex == null) && nativePopupItemMetadata.get(item)?.disabled === true;
    },
    navigateUnmounted: virtualized && !grid`),
    );
    replace("const hiddenInputElementRef = React.useRef<HTMLInputElement | null>(null);");
    replace("const positionerElement = store.useState('positionerElement');");
    replace("const inputOwnsFormValue = store.useState('inputOwnsFormValue');");
    after(pair("requestSubmit", "NOOP"), ",\n          handleNativeAutofill: NOOP");
    after(
      find("const inline = store.useState('inline');"),
      `
  useAcceptedNativePortalFocusOut(store.interactions, !disabled && !inline, (target) =>
    [
      store.context.inputRef.current,
      store.state.inputGroupElement,
      store.state.positionerElement,
      store.state.listElement,
      store.state.triggerElement,
      store.context.clearRef.current,
      store.context.chipsContainerRef.current,
    ].some((boundary) => nativePortalContains(boundary, target)),
  );`,
    );
    after(
      find("const triggerRef = useValueAsRef(triggerElement);"),
      `
  const currentInputValue = useValueAsRef(String(inputValue));
  const controlRef = inputInsidePopup ? triggerRef : inputRef;
  const nativeInputForm = store.useState('nativeInputForm');
  const getRequiredError = () =>
    required && (fieldRawValue == null || fieldRawValue === '' ||
      (Array.isArray(fieldRawValue) && fieldRawValue.length === 0)) ? REQUIRED_CONSTRAINT : undefined;
  const nativeForm = useNativeValueForm({
    controlRef, id, form, nativeOwner: nativeInputForm, name, value: fieldStringValue, disabled, getError: getRequiredError,
  });
  useNativeFieldConstraint(validation, controlRef, !disabled && required, getRequiredError);
  const mergedInputRef = useMergedRefs(inputRefProp, setValidityData === NOOP ? undefined : validation.inputRef);
  useIsoLayoutEffect(() => mergedInputRef?.(inputElement), [inputElement, mergedInputRef]);`,
    );
    replace(
      "const { openMethod, triggerProps } = useOpenInteractionType(open);",
      `const { openMethod: pressMethod, triggerProps } = useOpenInteractionType(open, true);
  const openChangeReason = store.useState('openChangeReason');
  const openMethod = open && openChangeReason === REASONS.listNavigation
    ? 'keyboard'
    : open && openChangeReason === REASONS.triggerPress && hasNativeComboboxOpeningDrag(store) ? 'mouse' : pressMethod;`,
    );
    after(
      find("pointerDownItemRef.current = null;"),
      "\n      clearNativeComboboxOpeningDrag(store);",
    );
    replace("const isTypedInput = $TYPE;", "");
    after(
      find("hadInputClearRef.current = eventDetails.reason === REASONS.inputClear;"),
      "\n      nativeAutofilledLabel.current = null;",
    );
    replace("const event = eventDetails.event as Event;");
    replace("const inputType = (event as InputEvent).inputType;");
    const typed = find("if (isTypedInput) { $$$BODY }");
    const body = typed.field("consequence")!;
    const browserStatements = [
      "const list = store.state.listElement;",
      "if (!store.state.virtualized && list) { $$$BODY }",
    ].map((pattern) => one(body.findAll({ rule: { pattern } }), pattern));
    const removed = new Set<number>();
    for (const statement of browserStatements) {
      removed.add(statement.id());
      for (let comment = statement.prev(); comment?.is("comment"); comment = comment.prev()) {
        removed.add(comment.id());
      }
    }
    const typedBody = body.children().filter((node) => node.isNamed() && !removed.has(node.id()));
    edits.push(
      typed.replace(`viewportQuery.current = { previous: String(inputValue), value: next };
        ${typedBody.map((node) => node.text()).join("\n        ")}`),
    );
    replace("const targetEl = getTarget(event) as HTMLElement | null;");
    replace("const href = closest(targetEl, 'a')?.getAttribute('href');");
    replace("if (href) { $$$BODY }");
    replace("setSelectedValueUnwrapped(nextValue);");
    const selectValue = find("const setSelectedValue = useStableCallback($CALLBACK);");
    const selectionParameters = selectValue.find({
      rule: {
        pattern:
          "(nextValue: Value | Value[] | null, eventDetails: AriaCombobox.ChangeEventDetails)",
      },
    });
    if (!selectionParameters)
      throw new Error(`Native combobox patch drift in ${file}: missing selection parameters`);
    edits.push(
      selectionParameters.replace(
        "(nextValue: Value | Value[] | null, eventDetails: AriaCombobox.ChangeEventDetails, fillSelectedLabel = true)",
      ),
    );
    const shouldFillInput = find("if (shouldFillInput) { $$$BODY }");
    edits.push(
      shouldFillInput.replace(`if (shouldFillInput && fillSelectedLabel) {
        const inputDetails = createChangeEventDetails(eventDetails.reason, eventDetails.event);
        setInputValue(stringifyValueLabel(nextValue), inputDetails);
        if (selectionMode === 'none' && inputDetails.isCanceled) {
          eventDetails.cancel();
          return;
        }
      }
      setSelectedValueUnwrapped(nextValue);`),
    );
    replace(
      "inputRef.current ? inputRef.current.value.trim() !== '' : false",
      "inputRef.current != null && String(inputValue).trim() !== ''",
    );
    replace(
      "const requestSubmit = useStableCallback(() => { $$$BODY });",
      `const [submitRequest, setSubmitRequest] = React.useState<React.SyntheticEvent>();
  const requestSubmit = useStableCallback((event: React.SyntheticEvent) => {
    if (nativeForm) {
      event.persist?.();
      setSubmitRequest(event);
    }
  });
  const submit = useStableCallback((event: React.SyntheticEvent) => nativeForm?.submit(event));
  React.useEffect(() => {
    if (submitRequest) {
      setSubmitRequest(undefined);
      submit(submitRequest);
    }
  }, [submit, submitRequest]);`,
    );
    for (const [right, expected] of [
      ["''", 2],
      ["stringVal", 1],
    ] as const) {
      const expression = `inputRef.current.value !== ${right}`;
      const nodes = root.findAll<"binary_expression">({ rule: { pattern: expression } });
      if (nodes.length !== expected) {
        throw new Error(
          `Native combobox patch drift in ${file}: expected ${expected} ${expression}`,
        );
      }
      for (const node of nodes) {
        edits.push(node.field("left").replace("String(inputValue)"));
      }
    }
    replace(
      "inputRef.current && inputRef.current.value.trim() !== ''",
      "currentInputValue.current.trim() !== ''",
    );
    const restoredIndex = find(
      "store.set('activeIndex', toggledIndex !== -1 ? toggledIndex : findSelectionIndex($$$ARGS));",
    );
    const restoredSelection = restoredIndex.find({
      rule: { pattern: "toggledIndex !== -1 ? toggledIndex : findSelectionIndex($$$ARGS)" },
    })!;
    edits.push(restoredIndex.replace(`setIndices({ activeIndex: ${restoredSelection.text()} });`));
    const clearRestore = kind(
      "expression_statement",
      (node) => node.text().startsWith("queueMicrotask(") && node.text().includes("toggledIndex"),
      "async query-clear highlight restoration",
    );
    after(clearRestore, "\n        if (!hasItems && !hasFilteredItemsProp) return;");
    replace(
      "const listIsNavigable = open || inline || store.state.positionerElement?.hidden === false;",
      `const directList = store.state.listElement;
      const listIsNavigable = open || inline ||
        (directList != null && store.state.positionerElement === directList);`,
    );
    replace(
      "const resolvedPopupRef: React.RefObject<HTMLElement | null> = React.useMemo($FACTORY, $DEPS);",
      "const resolvedPopupRef = popupRef;",
    );
    replace(
      "if (!open && inline && resolvedPopupRef.current) { $$$BODY }",
      `if (inline && nativeComboboxDialog.get(store)?.select('open') === false) {
      pendingQueryHighlightRef.current = null;
      setIndices({ activeIndex: null });
      return;
    }`,
    );
    replace(
      "(!store.select('open') && (!store.state.inline || resolvedPopupRef.current))",
      `(store.state.inline && nativeComboboxDialog.get(store)?.select('open') === false) ||
      (!store.select('open') && !store.state.inline)`,
    );
    const highlightDependencies = find(
      "[activeIndex, autoHighlightMode, emitHighlight, hasFilteredItemsProp, hasItems, flatFilteredValues, inline, open, resolvedPopupRef, store, inputValue]",
    );
    after(
      highlightDependencies.children().find((node) => node.text() === "resolvedPopupRef")!,
      ", listId, setIndices",
    );
    replace("activeElement(input.ownerDocument) !== input", "!isNativeComboboxInputFocused(input)");
    replace(
      "const listElement = store.useState('listElement');",
      "const listId = store.useState('listId');",
    );
    replace(
      "const ariaControls = expanded ? listElement?.id : undefined;",
      "const ariaControls = expanded ? listId : undefined;",
    );
    after(
      pair("listElement", "null"),
      ",\n          listId: undefined,\n          activeItemId: undefined,\n          activeItemLabel: undefined",
    );
    after(pair("labelId", "undefined"), ",\n          nativeLabel: undefined");
    after(
      find("const activeIndex = store.useState('activeIndex');"),
      "\n  const activeItemId = store.useState('activeItemId');",
    );
    after(
      find("const inline = store.useState('inline');"),
      `
  const viewportQuery = React.useRef<{previous: string; value: string} | null>(null);
  const resetViewport = useNativeListHighlightScroll(store, (open || inline) && !virtualized, activeIndex, () => ({
    list: store.state.listElement,
    boundary: popupRef.current,
    input: inputRef.current,
    item: listRef.current[store.state.activeIndex ?? -1] ?? null,
  }));
  useIsoLayoutEffect(() => {
    const request = viewportQuery.current;
    if (!request) return;
    const value = String(inputValue);
    if (value === request.value) {
      viewportQuery.current = null;
      if (value !== request.previous) resetViewport();
    } else if (value !== request.previous || (!open && !inline)) {
      viewportQuery.current = null;
    }
  }, [inline, inputValue, open, resetViewport]);`,
    );
    replace(
      "if (options.activeIndex !== undefined) { update.activeIndex = options.activeIndex; }",
      `if (options.activeIndex !== undefined) {
        update.activeIndex = options.activeIndex;
        setNativeListPointerHighlight(store, options.type === REASONS.pointer
          ? listRef.current[options.activeIndex ?? -1] ?? null : null);
      }`,
    );
    replace("const ariaExpanded = expanded ? 'true' : 'false';");
    replace(
      "const role: ElementProps = React.useMemo($FACTORY, $DEPS);",
      `const role: ElementProps = React.useMemo(() => ({
    reference: {
      autoComplete: formAutoComplete ?? 'off',
      spellCheck: false,
      autoCorrect: false,
      autoCapitalize: 'none',
      role: 'combobox',
      'aria-expanded': expanded,
      'aria-haspopup': ariaHasPopup,
      'aria-controls': ariaControls,
      'aria-activedescendant': expanded ? activeItemId : undefined,
      'aria-autocomplete': readOnly ? 'none' : autoComplete,
    },
    floating: { role: 'presentation' },
  }), [activeItemId, ariaControls, ariaHasPopup, autoComplete, expanded, formAutoComplete, readOnly]);`,
    );
    edits.push(pair("touchOpenDelay", "inputInsidePopup ? 0 : 100").field("value").replace("0"));
    for (const element of [
      "triggerElement",
      "clearRef.current",
      "chipsContainerRef.current",
      "inputGroupElement",
    ]) {
      replace(`contains(${element}, target)`, `nativeComboboxContains(${element}, target)`);
    }
    replace(
      "const hiddenInputRef = useMergedRefs(inputRefProp, validation.inputRef, hiddenInputElementRef);",
    );
    replace("const serializedValue = React.useMemo($CALLBACK, $DEPS);");
    replace("const hasMultipleSelection = $VALUE;");
    replace("const hiddenInputName = $VALUE;");
    replace("const hiddenInputs = React.useMemo($CALLBACK, $DEPS);");
    // Reuse the pinned HTML handler's two lookups with the native editor transport.
    const serializedAutofillLookup = find("const findSerializedMatchIndex = $LOOKUP;")
      .getMatch("LOOKUP")!
      .text();
    const renderedAutofillLookup = find("matchingIndex = $LOOKUP;").getMatch("LOOKUP")!.text();
    after(
      find("const [queryChangedAfterOpen, setQueryChangedAfterOpen] = React.useState(false);"),
      "\n  const nativeAutofilledLabel = React.useRef<string | null>(null);",
    );
    replace(
      "query !== String(initialDefaultInputValue)",
      "query !== String(initialDefaultInputValue) && query !== nativeAutofilledLabel.current",
    );
    after(
      find("store.useContextCallback('requestSubmit', requestSubmit);"),
      `

  const pendingNativeAutofill = React.useRef<(() => void) | null>(null);
  const resolveNativeAutofillAfterCommit = useForcedRerendering();
  const handleNativeAutofill = useStableCallback(
    (event: NativeTextInputAutofillEvent, isCurrentTarget: () => boolean) => {
      pendingNativeAutofill.current = null;
      if (disabled || readOnly || multiple) return;

      const nextValue = event.text;
      const details = createChangeEventDetails(REASONS.none, event as unknown as Event);
      if (selectionMode === 'none') {
        setInputValue(nextValue, details);
        return;
      }

      const nextValueLower = nextValue.toLowerCase();
      const findSerializedMatchIndex = ${serializedAutofillLookup};
      const applyMatch = (index: number) => {
        const matchingValue: Value | undefined = valuesRef.current[index];
        // A fill matching the current label can update its spelling without turning it into a query.
        if (selectedValue != null && selectedLabelString.toLowerCase() === nextValueLower &&
            (matchingValue == null || compareItemEquality(matchingValue, selectedValue, isItemEqualToValue))) {
          if (nextValue === inputValue) return;
          setInputValue(nextValue, details);
          if (!details.isCanceled) {
            nativeAutofilledLabel.current = nextValue;
            setQueryChangedAfterOpen(false);
          }
        } else if (matchingValue != null) {
          // An owner-controlled selection fills its label when the new value is committed.
          setSelectedValue(matchingValue, details, selectedValueProp === undefined);
        }
      };
      const findRenderedMatchIndex = () => ${renderedAutofillLookup};
      const serializedIndex = findSerializedMatchIndex();
      if (serializedIndex !== -1) {
        applyMatch(serializedIndex);
      } else if (virtualized || (store.state.listElement && (!items || store.state.forceMounted))) {
        applyMatch(findRenderedMatchIndex());
      } else {
        // A closed List can provide rendered labels only after its item registry commits.
        pendingNativeAutofill.current = () => {
          if (isCurrentTarget() && store.select('open') === open &&
              store.state.selectedValue === selectedValue && currentInputValue.current === inputValue) {
            const index = findSerializedMatchIndex();
            applyMatch(index === -1 ? findRenderedMatchIndex() : index);
          }
        };
        store.set('forceMounted', true);
        resolveNativeAutofillAfterCommit();
      }
    },
  );
  useIsoLayoutEffect(() => {
    const pending = pendingNativeAutofill.current;
    if (!pending) return;
    queueMicrotask(() => {
      if (pendingNativeAutofill.current !== pending) return;
      pendingNativeAutofill.current = null;
      pending();
    });
  });
  store.useContextCallback('handleNativeAutofill', handleNativeAutofill);`,
    );
    replace("const children = $FRAGMENT;", "const children = props.children;");
    const inputRefType = property("inputRef").field("type")!;
    edits.push(inputRefType.replace(": React.Ref<import('react-native').TextInput> | undefined"));
    return root.commitEdits(edits);
  },
});
