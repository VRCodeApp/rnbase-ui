import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const {
      edits,
      kind,
      find,
      replace,
      after,
      removeProperty,
      from,
      removeImports,
      method,
      property,
      pair,
      highlightReason,
    } = createComboboxesEdits(root, file);
    removeImports("@base-ui/utils/platform");
    highlightReason();
    after(
      from("react"),
      `
import { Platform, type TextInputProps } from 'react-native';
import { useNativeLabelAction } from '../../internals/labelable-provider/NativeLabelContext.native';
import { NativeFormContext, useNativeFormInputSelection } from '../../internals/form-context/NativeFormContext.native';
import { isNativeEventPrevented } from '../../internals/nativeEventPrevented.native';
import { focusNativeOverlayTarget } from '../../utils/popups/focus/FloatingFocusManager.native';
import { dispatchNativeHardwareEscape, NativeOverlayContext, NativePopupEditorEscapeScope } from '../../utils/popups/portal/NativeOverlayLayer.native';
import { NativePortalDestinationContext } from '../../utils/popups/portal/NativePortalHost.native';
import { getNativeHardwareTextInput, isNativeFieldInvalid, hasNativeComboboxChipStartKey, hasNativeReadOnlyInput, NativeHardwareInput, type NativeHardwareKey } from '../../internals/NativeHardwareKeyScope.native';
import { NativeTextInputAutofill } from '../../internals/NativeTextInputAutofill.native';
import { nativeComboboxBoundaryProps, nativeComboboxContains, nativeComboboxKeyEvent, setNativeComboboxInputFocused, useNativeComboboxTouchScrollLock } from '../utils/nativeCombobox.native';
import { nativeComboboxInputProps, nativeComboboxInputAccessibility } from './nativeComboboxInputProps.native';`,
    );
    after(
      kind(
        "shorthand_property_identifier_pattern",
        (node) => node.text() === "style",
        "style prop",
      ),
      ",\n    enableNativeAutofill = Platform.OS === 'android' && Boolean(componentProps.autoComplete) && componentProps.autoComplete !== 'off'",
    );
    after(
      property("disabled"),
      `;
  /**
   * Apply Android 31+ autofill to the combobox or autocomplete value.
   * An explicit autoComplete hint other than "off" enables this on Android.
   * Set false to handle the fill as an ordinary text change.
   */
  enableNativeAutofill?: boolean | undefined`,
    );
    after(
      find("const store = useComboboxRootContext();"),
      "\n  const autofillTargetRef = React.useRef<HTMLInputElement | null>(null);\n  const escapeEditor = store.useState('inputElement');\n  const touchScrollLockProps = useNativeComboboxTouchScrollLock(store, 'input');",
    );
    replace(
      "[forwardedRef, store.context.inputRef, setInputElement]",
      "[forwardedRef, store.context.inputRef, setInputElement, enableNativeAutofill ? autofillTargetRef : null, selectionRef]",
    );
    after(
      find("const inputOwnsFormValue = selectionMode === 'none' && !hasPositionerParent;"),
      `
  const registeredInsidePopup = React.useRef(false);
  const portalDestination = React.useContext(NativePortalDestinationContext);
  const enclosingOverlay = React.useContext(NativeOverlayContext).store;
  const enclosingForm = React.useContext(NativeFormContext);
  React.useLayoutEffect(() => {
    if (!inputOwnsFormValue || form !== undefined || !enclosingForm) return undefined;
    store.set('nativeInputForm', enclosingForm);
    return () => {
      if (store.state.nativeInputForm === enclosingForm) store.set('nativeInputForm', undefined);
    };
  }, [enclosingForm, form, inputOwnsFormValue, store]);`,
    );
    replace(
      "if (nextIsInsidePopup && !store.state.hasInputValue) { $$$BODY }",
      `if (element) {
      if (nextIsInsidePopup && !registeredInsidePopup.current && !store.state.hasInputValue) {
        store.context.setInputValue('', createChangeEventDetails(REASONS.none));
      }
      registeredInsidePopup.current = nextIsInsidePopup;
    }`,
    );
    replace("const [composingValue, setComposingValue] = React.useState<string | null>(null);");
    replace(
      "const isComposingRef = React.useRef(false);",
      "const selectionStartRef = React.useRef<number | undefined>(undefined);",
    );
    edits.push(pair("value", "composingValue ?? inputValue").field("value").replace("inputValue"));
    replace(
      "(event.currentTarget.selectionStart ?? 0) === 0",
      `(comboboxChipStartKey
        ? (event.nativeEvent as KeyboardEvent & { rnbaseComboboxChipStart?: boolean }).rnbaseComboboxChipStart === true
        : (selectionStartRef.current ?? String(inputValue).length) === 0)`,
    );
    replace(
      "if (!comboboxChipsContext) { return undefined; }",
      "if (!comboboxChipsContext || isNativeEventPrevented(event) || event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) { return undefined; }",
    );
    replace(
      "const nextIndex = handleKeyDown(event);",
      "const nextIndex = handleKeyDown(nativeComboboxKeyEvent(event, key));",
    );
    after(
      find("const id = useBaseUiId(idProp ?? (!isInsidePopup ? rootId : undefined));"),
      `
  const selectionRef = useNativeFormInputSelection(() => inputValue, componentProps);
  const focusInput = useStableCallback(() => store.context.inputRef.current?.focus());
  const accessibilityLabel = useNativeLabelAction(id, !disabled && !hasPositionerParent, focusInput, store.context.inputRef);`,
    );
    after(
      pair("aria-labelledby", "fieldLabelId"),
      ",\n        ...nativeComboboxBoundaryProps(store),\n        ...touchScrollLockProps,\n        ...(readOnlyEditor && !render && { __nativeReadOnlyFocusable: true }),\n        'aria-label': hasPositionerParent ? undefined : accessibilityLabel",
    );
    removeProperty(method("onCompositionStart"));
    removeProperty(method("onCompositionEnd"));
    replace(
      "const inputType = (nativeEvent as InputEvent).inputType;",
      "const text = (nativeEvent as Event & { text?: string }).text;\n          if (text === undefined || disabled || readOnly || isNativeEventPrevented(event)) { return; }",
    );
    replace("const autofillLikeInput = !inputType || inputType === 'insertReplacementText';");
    replace("const shouldOpenOnInput = isComposingRef.current || !autofillLikeInput;");
    replace("readOnly || disabled || !trimmed || !shouldOpenOnInput", "!trimmed");
    replace("if (isComposingRef.current) { $$$BODY }");
    const inputValues = root
      .findAll({ rule: { pattern: "event.currentTarget.value" } })
      .filter(
        (node) =>
          node.range().start.index >
          find(
            "const inputChangeDetails = createChangeEventDetails(REASONS.inputChange, nativeEvent);",
          ).range().end.index,
      );
    for (const node of inputValues) {
      edits.push(node.replace("text"));
    }
    replace("const input = event.currentTarget;");
    const compositionGuard = find("if (event.which === 229) { return; }");
    edits.push({
      startPos:
        compositionGuard.prev()?.range().start.index ?? compositionGuard.range().start.index,
      endPos: compositionGuard.range().end.index,
      insertedText: "",
    });
    const modifierGuard = find(
      "if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) { return; }",
    );
    edits.push({
      startPos: modifierGuard.range().start.index,
      endPos: modifierGuard.range().start.index,
      insertedText: `const nativeEvent = event.nativeEvent;
          if (nativeEvent.isComposing || event.which === 229 || event.keyCode === 229 ||
              nativeEvent.which === 229 || nativeEvent.keyCode === 229) {
            event.preventBaseUIHandler();
            return;
          }

          const key = event.key ?? nativeEvent.key;
          if (multiline && (key === 'ArrowUp' || key === 'ArrowDown')) {
            event.preventBaseUIHandler();
            return;
          }

          `,
    });
    replace("const scrollAmount = input.scrollWidth - input.clientWidth;");
    replace("const isRTL = direction === 'rtl';");
    replace(
      "if (event.key === 'Home') { $$$BODY }",
      "if (event.key === 'Home' || event.key === 'End') { event.preventBaseUIHandler(); return; }",
    );
    replace("if (event.key === 'End') { $$$BODY }");
    for (const node of root.findAll({ rule: { pattern: "input.value === ''" } })) {
      edits.push(node.replace("inputValue === ''"));
    }
    replace(
      "clickHighlightedItem(store, store.state.activeIndex, event.nativeEvent);",
      "clickHighlightedItem(store, store.state.activeIndex, event);",
    );
    replace(
      "clickHighlightedItem(store, activeIndex, nativeEvent);",
      "clickHighlightedItem(store, activeIndex, event);",
    );
    replace(
      "comboboxChipsContext?.chipsRef.current[nextIndex]?.focus();",
      "focusNativeOverlayTarget(comboboxChipsContext?.chipsRef.current[nextIndex]);",
    );
    after(
      find("setFocused(true);"),
      "\n          setNativeComboboxInputFocused(store.context.inputRef.current, true);",
    );
    edits.push(method("onBlur").field("parameters").replace("(event)"));
    after(
      find("setFocused(false);"),
      `
          setNativeComboboxInputFocused(store.context.inputRef.current, false);
          const target = event.relatedTarget;
          if (target && !inline && store.select('open') &&
              (Platform.OS !== 'android' || !portalDestination)) {
            const boundaries = [
              store.context.inputRef.current,
              store.state.inputGroupElement,
              store.state.positionerElement,
              store.state.listElement,
              store.state.triggerElement,
              store.context.clearRef.current,
              store.context.chipsContainerRef.current,
            ];
            if (!boundaries.some((element) => nativeComboboxContains(element, target))) {
              store.setOpen(false, createChangeEventDetails(REASONS.focusOut, event.nativeEvent));
            }
          }`,
    );
    const validationProps = kind(
      "identifier",
      (node) => node.text() === "validationProps" && node.parent()?.is("array") === true,
      "validation props array entry",
    );
    after(
      validationProps,
      `,
      (props) => nativeComboboxInputProps(props, selectionStartRef, store.context.requestSubmit, disabled, readOnly, (event) => {
        // The iPhone has no View keyboard focus for Tab to move to, and a popup editor has no
        // known next stop. Only an external editor leaves its popup.
        if (hasPositionerParent) return;
        store.context.inputRef.current?.blur();
        store.setOpen(false, createChangeEventDetails(REASONS.focusOut, event.nativeEvent as Event));
      })`,
    );
    after(
      find("const mounted = store.useState('mounted');"),
      "\n  const grid = store.useState('grid');\n  const activeIndex = store.useState('activeIndex');\n  const activeItemLabel = store.useState('activeItemLabel');",
    );
    const renderedInput = find("const renderedInput = $INPUT;");
    const element = find("const element = useRenderElement($$$ARGS);");
    edits.push({
      startPos: element.range().start.index,
      endPos: element.range().start.index,
      insertedText: `const textInput = Platform.OS === 'android'
    ? getNativeHardwareTextInput(inputValue, readOnly, disabled, componentProps)
    : undefined;
  const readOnlyEditor = hasNativeReadOnlyInput && textInput?.readOnly && !textInput.disabled;
  `,
    });
    after(
      element,
      "\n  const accessibleInput = nativeComboboxInputAccessibility(element, open || inline);",
    );
    const renderedEditors = renderedInput.findAll({
      rule: { kind: "identifier", pattern: "element" },
    });
    if (renderedEditors.length !== 2) {
      throw new Error(
        `Native combobox patch drift in ${file}: expected two rendered editor references`,
      );
    }
    edits.push(...renderedEditors.map((editor) => editor.replace("accessibleInput")));
    after(
      renderedInput,
      `
  const multiline = Boolean((element?.props as { multiline?: boolean } | undefined)?.multiline);
  const comboboxChipStartKey = hasNativeComboboxChipStartKey && !render && textInput &&
    !textInput.readOnly && !textInput.disabled && comboboxChipsContext &&
    Array.isArray(selectedValue) && selectedValue.length > 0 && !(grid && open && activeIndex != null)
    ? getChipNavigationKeys(direction)[0] : undefined;
  const hardwareKeys: NativeHardwareKey[] = [];
  if (!disabled && (!readOnly || readOnlyEditor)) {
    if (!multiline) {
      hardwareKeys.push('ArrowUp', 'ArrowDown');
      if (!readOnly) hardwareKeys.push('ComboboxIme');
    }
    if (!readOnly && !textInput?.disabled && comboboxChipsContext && inputValue === '' &&
        Array.isArray(selectedValue) && selectedValue.length > 0) {
      hardwareKeys.push('EmptyEditor+Backspace');
    }
    if (grid && open && activeIndex != null) {
      hardwareKeys.push('ArrowLeft', 'ArrowRight');
    }
    if (open && !readOnly) {
      hardwareKeys.push('Escape');
      if (!hasPositionerParent) hardwareKeys.push('ComboboxEditorEscape');
      if (inputValue === '') hardwareKeys.push('EmptyEditor+Space');
    }
    // Native TextInput otherwise submits or moves focus before JS can veto the key.
    if (readOnlyEditor && open && activeIndex != null) hardwareKeys.push('Enter');
  }
  function hardwareKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    (element?.props as React.ComponentPropsWithoutRef<'input'> | undefined)?.onKeyDown?.(event);
    // The linked editor receives the Android key outside the popup's bubbling path.
    if (inline && enclosingOverlay && event.key === 'Escape' && !isNativeEventPrevented(event) && !event.isPropagationStopped()) {
      dispatchNativeHardwareEscape(enclosingOverlay, event);
    }
  }
  const hostProps = element?.props as TextInputProps | undefined;
  const receivesAutofill = enableNativeAutofill && !disabled && !readOnly &&
    (open || inline || !hasPositionerParent) && hostProps?.editable !== false && !hostProps?.readOnly;
  const isCurrentAutofillTarget = useStableCallback((target: HTMLInputElement) =>
    receivesAutofill && autofillTargetRef.current === target && store.context.inputRef.current === target,
  );`,
    );
    const renderedInputChild = kind(
      "jsx_expression",
      (node) => node.text() === "{renderedInput}",
      "rendered input child",
    );
    edits.push(
      renderedInputChild.replace(`<NativeHardwareInput
        targetRef={store.context.inputRef}
        keys={hardwareKeys}
        onKeyDown={hardwareKeyDown}
        textInput={textInput}
        editorContentInvalid={isNativeFieldInvalid(element)}
        comboboxChipStartKey={comboboxChipStartKey}
        comboboxActiveOption={(open || inline) && !disabled ? activeItemLabel : undefined}
      >
        <NativePopupEditorEscapeScope
          store={store.interactions}
          // An editor inside the popup only needs the list arrows. Its portal handles Escape.
          enabled={!inline && !disabled && (!hasPositionerParent || (open && !readOnly && !multiline))}
          editor={escapeEditor}
          listNavigation={open && !readOnly && !multiline}
          dismisses={!hasPositionerParent}
        >
          {renderedInput}
        </NativePopupEditorEscapeScope>
      </NativeHardwareInput>
      {receivesAutofill && (
        <NativeTextInputAutofill
          targetRef={autofillTargetRef}
          onAutofill={(event) => {
            const target = autofillTargetRef.current;
            if (target && isCurrentAutofillTarget(target)) {
              store.context.handleNativeAutofill(event, () => isCurrentAutofillTarget(target));
            }
          }}
        />
      )}`),
    );
    return root.commitEdits(edits);
  },
});
