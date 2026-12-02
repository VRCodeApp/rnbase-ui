import type { Edit, NamedKinds, SgNode } from "@codemod.com/jssg-types/main";
import type TSX from "@codemod.com/jssg-types/langs/tsx";
import { propertyName } from "#property-name";

type Node = SgNode<TSX>;

export const comboboxPatchTargets = [
  "autocomplete/root/AutocompleteRoot.tsx",
  "combobox/backdrop/ComboboxBackdrop.tsx",
  "combobox/chip/ComboboxChip.tsx",
  "combobox/chip-remove/ComboboxChipRemove.tsx",
  "combobox/chips/ComboboxChips.tsx",
  "combobox/clear/ComboboxClear.tsx",
  "combobox/empty/ComboboxEmpty.tsx",
  "combobox/input/ComboboxInput.tsx",
  "combobox/input-group/ComboboxInputGroup.tsx",
  "combobox/item/ComboboxItem.tsx",
  "combobox/label/ComboboxLabel.tsx",
  "combobox/list/ComboboxList.tsx",
  "combobox/popup/ComboboxPopup.tsx",
  "combobox/portal/ComboboxPortal.tsx",
  "combobox/root/AriaCombobox.tsx",
  "combobox/status/ComboboxStatus.tsx",
  "combobox/store.ts",
  "combobox/trigger/ComboboxTrigger.tsx",
  "combobox/utils/ComboboxInternalDismissButton.tsx",
  "combobox/utils/handleInputPress.ts",
  "combobox/utils/parts.ts",
] as const;

export function patchComboboxes(root: Node, file: string) {
  if (!file.startsWith("combobox/") && !file.startsWith("autocomplete/")) {
    return null;
  }
  const edits: Edit[] = [];

  function one<N extends Node>(nodes: N[], description: string) {
    if (nodes.length !== 1) {
      throw new Error(
        `Native combobox patch drift in ${file}: expected one ${description}, found ${nodes.length}`,
      );
    }
    return nodes[0];
  }

  function kind<K extends NamedKinds<TSX>>(
    type: K,
    predicate: (node: SgNode<TSX, K>) => boolean,
    description: string,
  ) {
    const matches = root.findAll({ rule: { kind: type } }) as SgNode<TSX, K>[];
    return one(matches.filter(predicate), description);
  }

  function find(pattern: string) {
    return one(root.findAll({ rule: { pattern } }), pattern);
  }

  function replace(pattern: string, source = "") {
    edits.push(find(pattern).replace(source));
  }

  function after(node: Node, insertedText: string) {
    const index = node.range().end.index;
    edits.push({ startPos: index, endPos: index, insertedText });
  }

  function removeProperty(node: Node) {
    const comma = node.next();
    edits.push({
      startPos: node.range().start.index,
      endPos: comma?.is(",") ? comma.range().end.index : node.range().end.index,
      insertedText: "",
    });
  }

  function from(module: string) {
    return kind(
      "import_statement",
      (node) => node.field("source")?.text().slice(1, -1) === module,
      `import from ${module}`,
    );
  }

  function removeImports(...modules: string[]) {
    modules.forEach((module) => edits.push(from(module).replace("")));
  }

  function method(name: string) {
    return kind(
      "method_definition",
      (node) => node.field("name").text() === name,
      `method ${name}`,
    );
  }

  function property(name: string) {
    return kind("property_signature", (node) => node.field("name").text() === name, name);
  }

  function pair(name: string, value: string) {
    return kind(
      "pair",
      (node) =>
        propertyName(node.field("key")) === name &&
        node.field("value").matches({ rule: { pattern: value } }),
      `property ${name} with value ${value}`,
    );
  }

  function highlightReason() {
    edits.push(
      from("../../utils/getHighlightReason").replace(
        "import { nativeComboboxHighlightReason as getHighlightReason } from '../utils/nativeCombobox.native';",
      ),
    );
  }

  switch (file) {
    case "autocomplete/root/AutocompleteRoot.native.tsx": {
      const handler = find(
        "function handleValueChange(nextValue: string, eventDetails: AutocompleteRoot.ChangeEventDetails) { $$$BODY }",
      );
      const body = handler.field("body");
      const callback = find("onValueChange?.(nextValue, eventDetails);");
      edits.push(callback.replace(""));
      after(
        body!.children()[0],
        `
    onValueChange?.(nextValue, eventDetails);
    if (eventDetails.isCanceled) {
      return;
    }`,
      );
      break;
    }
    case "combobox/root/AriaCombobox.native.tsx": {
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
import { REQUIRED_CONSTRAINT, useNativeFieldConstraint } from '../../field/root/useFieldValidation.native';
import { nativePopupItemMetadata } from '../../utils/popups/interactions/nativePopupItemMetadata.native';
import { setNativeListPointerHighlight, useNativeListHighlightScroll } from '../../utils/popups/viewport/useNativeListHighlightScroll.native';
import { isNativeComboboxInputFocused, nativeComboboxContains } from '../utils/nativeCombobox.native';`,
      );
      edits.push(
        pair("disabledIndices", "EMPTY_ARRAY").replace(`disabledIndices(index) {
      const item = listRef.current[index];
      return item == null ? !virtualized || grid : nativePopupItemMetadata.get(item)?.disabled === true;
    },
    navigateUnmounted: virtualized && !grid`),
      );
      replace("const hiddenInputElementRef = React.useRef<HTMLInputElement | null>(null);");
      replace("const positionerElement = store.useState('positionerElement');");
      replace("const inputOwnsFormValue = store.useState('inputOwnsFormValue');");
      after(
        find("const triggerRef = useValueAsRef(triggerElement);"),
        `
  const currentInputValue = useValueAsRef(String(inputValue));
  const controlRef = inputInsidePopup ? triggerRef : inputRef;
  const getRequiredError = () =>
    required && (fieldRawValue == null || fieldRawValue === '' ||
      (Array.isArray(fieldRawValue) && fieldRawValue.length === 0)) ? REQUIRED_CONSTRAINT : undefined;
  const nativeForm = useNativeValueForm({
    controlRef, id, form, name, value: fieldStringValue, disabled, getError: getRequiredError,
  });
  useNativeFieldConstraint(validation, controlRef, !disabled && required, getRequiredError);
  const mergedInputRef = useMergedRefs(inputRefProp, setValidityData === NOOP ? undefined : validation.inputRef);
  useIsoLayoutEffect(() => mergedInputRef?.(inputElement), [inputElement, mergedInputRef]);`,
      );
      replace(
        "const { openMethod, triggerProps } = useOpenInteractionType(open);",
        `const { openMethod: pressMethod, triggerProps } = useOpenInteractionType(open, true);
  const openChangeReason = store.useState('openChangeReason');
  const openMethod = open && openChangeReason === REASONS.listNavigation ? 'keyboard' : pressMethod;`,
      );
      replace("const isTypedInput = $TYPE;", "");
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
      const shouldFillInput = find("if (shouldFillInput) { $$$BODY }");
      edits.push(
        shouldFillInput.replace(`if (shouldFillInput) {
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
      edits.push(
        restoredIndex.replace(`setIndices({ activeIndex: ${restoredSelection.text()} });`),
      );
      const clearRestore = kind(
        "expression_statement",
        (node) => node.text().startsWith("queueMicrotask(") && node.text().includes("toggledIndex"),
        "async query-clear highlight restoration",
      );
      // The registry still contains the filtered items until the composite flushes its refs.
      after(clearRestore, "\n        if (!hasItems && !hasFilteredItemsProp) return;");
      replace(
        "const resolvedPopupRef: React.RefObject<HTMLElement | null> = React.useMemo($FACTORY, $DEPS);",
        "const resolvedPopupRef = popupRef;",
      );
      replace(
        "activeElement(input.ownerDocument) !== input",
        "!isNativeComboboxInputFocused(input)",
      );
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
        ",\n          listId: undefined,\n          activeItemId: undefined",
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
      replace("const children = $FRAGMENT;", "const children = props.children;");
      const inputRefType = property("inputRef").field("type")!;
      edits.push(inputRefType.replace(": React.Ref<import('react-native').TextInput> | undefined"));
      break;
    }
    case "combobox/input/ComboboxInput.native.tsx": {
      removeImports("@base-ui/utils/platform");
      highlightReason();
      after(
        from("react"),
        `
import { useNativeLabelAction } from '../../internals/labelable-provider/NativeLabelContext.native';
import { isNativeEventPrevented } from '../../internals/nativeEventPrevented.native';
import { focusNativeOverlayTarget } from '../../utils/popups/focus/FloatingFocusManager.native';
import { NativeHardwareInput, type NativeHardwareKey } from '../../internals/NativeHardwareKeyScope.native';
import { nativeComboboxBoundaryProps, setNativeComboboxInputFocused } from '../utils/nativeCombobox.native';
import { nativeComboboxInputProps } from './nativeComboboxInputProps.native';`,
      );
      after(
        find("const inputOwnsFormValue = selectionMode === 'none' && !hasPositionerParent;"),
        "\n  const registeredInsidePopup = React.useRef(false);",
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
      edits.push(
        pair("value", "composingValue ?? inputValue").field("value").replace("inputValue"),
      );
      replace(
        "(event.currentTarget.selectionStart ?? 0) === 0",
        "(selectionStartRef.current ?? String(inputValue).length) === 0",
      );
      after(
        find("const id = useBaseUiId(idProp ?? (!isInsidePopup ? rootId : undefined));"),
        `
  const focusInput = useStableCallback(() => store.context.inputRef.current?.focus());
  const accessibilityLabel = useNativeLabelAction(id, !disabled && !hasPositionerParent, focusInput, store.context.inputRef);`,
      );
      after(
        pair("aria-labelledby", "fieldLabelId"),
        ",\n        ...nativeComboboxBoundaryProps(store),\n        'aria-label': hasPositionerParent ? undefined : accessibilityLabel",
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
      after(
        find("setFocused(false);"),
        "\n          setNativeComboboxInputFocused(store.context.inputRef.current, false);",
      );
      const validationProps = kind(
        "identifier",
        (node) => node.text() === "validationProps" && node.parent()?.is("array") === true,
        "validation props array entry",
      );
      after(
        validationProps,
        ",\n      (props) => nativeComboboxInputProps(props, selectionStartRef, store.context.requestSubmit, disabled, readOnly)",
      );
      after(
        find("const mounted = store.useState('mounted');"),
        "\n  const grid = store.useState('grid');\n  const activeIndex = store.useState('activeIndex');",
      );
      const renderedInput = find("const renderedInput = $INPUT;");
      after(
        renderedInput,
        `
  const hardwareKeys: NativeHardwareKey[] = [];
  if (!disabled && !readOnly) {
    if (!grid) {
      hardwareKeys.push('ArrowUp', 'ArrowDown');
    } else if (open && activeIndex != null) {
      hardwareKeys.push('ArrowLeft', 'ArrowRight');
    }
    if (open) {
      hardwareKeys.push('Escape');
    }
  }
  const hardwareKeyDown = (element?.props as React.ComponentPropsWithoutRef<'input'> | undefined)?.onKeyDown;`,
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
      >
        {renderedInput}
      </NativeHardwareInput>`),
      );
      break;
    }
    case "combobox/item/ComboboxItem.native.tsx": {
      removeImports("react-dom");
      after(
        from("react"),
        `
import { nativePopupItemMetadata } from '../../utils/popups/interactions/nativePopupItemMetadata.native';
import { nativeComboboxItemActivation } from '../utils/nativeCombobox.native';`,
      );
      replace(
        "function commitSelection(nativeEvent: MouseEvent) { $$$BODY }",
        `function commitSelection(event: React.MouseEvent) {
    store.context.handleSelection(event.nativeEvent, itemValue);
    if (store.state.submitOnItemClick) {
      store.context.requestSubmit(event);
    }
  }`,
      );
      const click = method("onClick");
      const clickCommit = one(
        click.findAll({ rule: { pattern: "commitSelection(event.nativeEvent);" } }),
        "item click selection",
      );
      edits.push(clickCommit.replace("commitSelection(event);"));
      removeProperty(method("onPointerDownCapture"));
      removeProperty(method("onMouseDown"));
      removeProperty(method("onMouseUp"));
      after(
        find("const element = useRenderElement('div', componentProps, $PARAMS);"),
        `
  const { onClick, onPress } = element.props;
  useIsoLayoutEffect(() => {
    const node = itemRef.current;
    if (!node) {
      return undefined;
    }
    nativePopupItemMetadata.set(node, { id, disabled });
    nativeComboboxItemActivation.set(node, { onClick, onPress });
    return () => {
      nativePopupItemMetadata.delete(node);
      nativeComboboxItemActivation.delete(node);
    };
  }, [disabled, id, onClick, onPress]);
  useIsoLayoutEffect(() => {
    if (!highlighted || !id) {
      return undefined;
    }
    store.set('activeItemId', id);
    return () => {
      if (store.state.activeItemId === id) {
        store.set('activeItemId', undefined);
      }
    };
  }, [highlighted, id, store]);`,
      );
      break;
    }
    case "combobox/utils/parts.native.ts": {
      after(
        from("../root/ComboboxRootContext"),
        `
import { activateNativeComboboxItem } from './nativeCombobox.native';`,
      );
      const handler = kind(
        "function_declaration",
        (node) => node.field("name").text() === "clickHighlightedItem",
        "highlighted item activation",
      );
      edits.push(
        handler
          .field("parameters")
          .replace("(store: ComboboxStore, activeIndex: number, event: React.KeyboardEvent)"),
      );
      edits.push(
        handler.field("body").replace(`{
  const listItem = store.context.listRef.current[activeIndex];
  if (listItem) {
    activateNativeComboboxItem(listItem, event);
  }
}`),
      );
      break;
    }
    case "combobox/list/ComboboxList.native.tsx": {
      after(
        from("react"),
        `
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { resolveRenderedId } from '../../internals/resolveRenderedId';
import { nativeListHost, refreshNativeListViewport, useNativeListViewport } from '../../utils/popups/viewport/nativeListViewport.native';`,
      );
      replace(
        "clickHighlightedItem(store, activeIndex, event.nativeEvent);",
        "clickHighlightedItem(store, activeIndex, event);",
      );
      after(
        find("const defaultPopupId = store.useState('defaultPopupId');"),
        `
  const id = resolveRenderedId(componentProps, defaultPopupId);
  const viewport = useNativeListViewport(store, !virtualized);
  const onMapChange = React.useCallback(() => refreshNativeListViewport(store), [store]);
  useIsoLayoutEffect(() => {
    store.set('listId', id || undefined);
    return () => { store.set('listId', undefined); };
  }, [store, id]);`,
      );
      edits.push(pair("id", "defaultPopupId").replace("id"));
      const render = find("useRenderElement('div', componentProps, $OPTIONS)");
      const tag = render
        .field("arguments")
        .children()
        .find((node) => node.is("string"))!;
      edits.push(tag.replace("virtualized ? 'div' : nativeListHost(style)"));
      replace(
        "[forwardedRef, setListElement, hasPositionerContext ? null : setPositionerElement]",
        "[forwardedRef, viewport.ref, setListElement, hasPositionerContext ? null : setPositionerElement]",
      );
      const props = pair("props", "[listProps, $$$REST]");
      after(props.field("value").children()[0], "viewport.props, ");
      const composite = kind(
        "jsx_opening_element",
        (node) => node.field("name").text() === "CompositeList",
        "combobox composite list",
      );
      after(composite.field("name"), " onMapChange={onMapChange}");
      break;
    }
    case "combobox/trigger/ComboboxTrigger.native.tsx": {
      removeImports(
        "@base-ui/utils/owner",
        "@base-ui/utils/shadowDom",
        "../../utils/getPseudoElementBounds",
      );
      after(
        from("react"),
        `
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useNativeLabelAction } from '../../internals/labelable-provider/NativeLabelContext.native';
import { focusNativeOverlayTarget } from '../../utils/popups/focus/FloatingFocusManager.native';
import { nativeComboboxBoundaryProps, nativeComboboxContains, nativeComboboxKeyEvent } from '../utils/nativeCombobox.native';`,
      );
      replace(
        "const listElement = store.useState('listElement');",
        "const listId = store.useState('listId');",
      );
      replace("ariaControls = listElement?.id;", "ariaControls = listId;");
      after(
        find("const id = inputInsidePopup ? (idProp ?? rootId) : idProp;"),
        `
  const triggerLabel = store.useState('nativeLabel');
  const focusTrigger = useStableCallback(() => focusNativeOverlayTarget(triggerRef.current));
  const fieldLabel = useNativeLabelAction(id, inputInsidePopup && !disabled, focusTrigger);`,
      );
      after(
        pair("aria-labelledby", "ariaLabelledBy"),
        ",\n        ...nativeComboboxBoundaryProps(store),\n        'aria-label': inputInsidePopup ? fieldLabel ?? triggerLabel : undefined",
      );
      replace("const currentPointerTypeRef = React.useRef<PointerEvent['pointerType']>('');");
      replace("function trackPointerType(event: React.PointerEvent) { $$$BODY }");
      for (const key of ["onPointerDown", "onPointerEnter"]) {
        removeProperty(pair(key, "trackPointerType"));
      }
      replace(
        "contains(positionerElement, event.relatedTarget)",
        "nativeComboboxContains(positionerElement, event.relatedTarget)",
      );
      edits.push(
        method("onMouseDown").replace(`onClick() {
          if (!disabled) {
            store.context.forceMount();
            if (!inputInsidePopup) {
              store.context.inputRef.current?.focus();
            }
          }
        }`),
      );
      edits.push(pair("enabled", "!comboboxDisabled").field("value").replace("!disabled"));
      after(
        pair("stickIfOpen", "false"),
        ",\n    singleAnchor: true,\n    triggerElementRef: triggerRef",
      );
      after(
        method("onKeyDown").field("body").children()[0],
        "\n          event = nativeComboboxKeyEvent(event, event.key ?? event.nativeEvent.key);",
      );
      break;
    }
    case "combobox/popup/ComboboxPopup.native.tsx": {
      removeImports("@base-ui/utils/shadowDom");
      after(
        from("react"),
        "\nimport { resolveRenderedId } from '../../internals/resolveRenderedId';",
      );
      replace(
        "const popupId = elementProps.id ?? (inputInsidePopup ? getComboboxPopupId(rootId) : undefined);",
        "const popupId = resolveRenderedId(componentProps, inputInsidePopup ? getComboboxPopupId(rootId) : undefined);",
      );
      replace("store.context.popupRef.current?.id || popupId", "popupId || undefined");
      removeProperty(method("onFocus"));
      break;
    }
    case "combobox/portal/ComboboxPortal.native.tsx": {
      after(
        from("react"),
        `
import { useNativeComboboxPortalBridge } from './useNativeComboboxPortalBridge.native';
import type { NativePortalContainer, PortalContextBridge } from '../../utils/popups/portal/NativePortalHost.native';`,
      );
      after(
        find("const mounted = store.useState('mounted');"),
        `
  const modal = store.useState('modal');
  const inputInsidePopup = store.useState('inputInsidePopup');
  const bridge = useNativeComboboxPortalBridge(keepMounted);`,
      );
      replace(
        "<FloatingPortal ref={forwardedRef} {...portalProps} />",
        "<FloatingPortal ref={forwardedRef} {...portalProps} store={store.interactions} hidden={!mounted} modal={modal && inputInsidePopup} bridge={bridge} />",
      );
      const container = property("container");
      edits.push(
        container.replace(
          "container?: NativePortalContainer | undefined;\n  contextBridge?: PortalContextBridge | undefined",
        ),
      );
      const comment = container.prev();
      if (comment?.is("comment")) {
        edits.push(
          comment.replace(
            "/** The mounted PortalHost destination. Defaults to the nearest host. */",
          ),
        );
      }
      break;
    }
    case "combobox/store.native.ts": {
      after(
        property("popupElementId"),
        ";\n  listId: string | undefined;\n  activeItemId: string | undefined",
      );
      after(
        pair("popupElementId", "(state: State) => state.popupElementId"),
        ",\n  listId: (state: State) => state.listId,\n  activeItemId: (state: State) => state.activeItemId",
      );
      after(property("listProps"), ";\n  nativeLabel: string | undefined");
      after(
        pair("listProps", "(state: State) => state.listProps"),
        ",\n  nativeLabel: (state: State) => state.nativeLabel,\n  openChangeReason: (state: State) => state.openChangeReason",
      );
      replace(
        "state.inputInsidePopup ? state.triggerElement : state.inputElement",
        "state.inputInsidePopup ? state.triggerElement : (state.inputGroupElement ?? state.inputElement)",
      );
      edits.push(
        property("requestSubmit").field("type")!.replace(": (event: React.SyntheticEvent) => void"),
      );
      break;
    }
    case "combobox/backdrop/ComboboxBackdrop.native.tsx": {
      after(
        from("react"),
        "\nimport { NativeBackdropStyle, useNativeBackdropProps } from '../../utils/popups/InternalBackdrop.native';",
      );
      after(
        find("const store = useComboboxRootContext();"),
        "\n  const backdropProps = useNativeBackdropProps(store.interactions);",
      );
      edits.push(
        pair("style", "{ userSelect: 'none', WebkitUserSelect: 'none' }").replace(
          "style: NativeBackdropStyle, accessible: false, 'aria-hidden': true, ...(open ? backdropProps : undefined), pointerEvents: open ? 'auto' : 'none'",
        ),
      );
      break;
    }
    case "combobox/chip/ComboboxChip.native.tsx": {
      after(
        from("react"),
        "\nimport { focusNativeOverlayTarget } from '../../utils/popups/focus/FloatingFocusManager.native';\nimport { nativeComboboxKeyEvent } from '../utils/nativeCombobox.native';",
      );
      replace(
        "chipsRef.current[nextIndex]?.focus();",
        "focusNativeOverlayTarget(chipsRef.current[nextIndex]);",
      );
      const keyDown = method("onKeyDown");
      after(
        keyDown.field("body").children()[0],
        "\n          event = nativeComboboxKeyEvent(event, event.key ?? event.nativeEvent.key);",
      );
      break;
    }
    case "combobox/chips/ComboboxChips.native.tsx":
    case "combobox/input-group/ComboboxInputGroup.native.tsx": {
      if (file.startsWith("combobox/input-group/")) {
        removeImports("@base-ui/utils/shadowDom");
      }
      after(
        from("react"),
        "\nimport { nativeComboboxBoundaryProps } from '../utils/nativeCombobox.native';",
      );
      const target = method("onMouseDown");
      edits.push(
        target.replace(`...nativeComboboxBoundaryProps(store),
        onClick(event) {
          handleInputPress(event, store, store.state.disabled);
        }`),
      );
      break;
    }
    case "combobox/clear/ComboboxClear.native.tsx": {
      highlightReason();
      after(
        from("react"),
        "\nimport { nativeComboboxBoundaryProps } from '../utils/nativeCombobox.native';",
      );
      after(
        pair("tabIndex", "-1"),
        ",\n        hidden: !visible,\n        ...nativeComboboxBoundaryProps(store)",
      );
      break;
    }
    case "combobox/chip-remove/ComboboxChipRemove.native.tsx": {
      highlightReason();
      break;
    }
    case "combobox/label/ComboboxLabel.native.tsx": {
      after(
        from("react"),
        `
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { getNativeLabelText } from '../../internals/labelable-provider/NativeLabelContext.native';
import { focusNativeOverlayTarget } from '../../utils/popups/focus/FloatingFocusManager.native';`,
      );
      after(
        find("const defaultLabelId = getDefaultLabelId(rootId);"),
        `
  const label = getNativeLabelText(
    React.isValidElement<{ children?: React.ReactNode }>(render)
      ? render.props.children ?? elementProps.children
      : elementProps.children,
  );
  useIsoLayoutEffect(() => {
    store.set('nativeLabel', label);
    return () => {
      if (store.state.nativeLabel === label) {
        store.set('nativeLabel', undefined);
      }
    };
  }, [label, store]);`,
      );
      after(
        pair("fallbackControlId", "localControlId"),
        ",\n    focusControl: () => focusNativeOverlayTarget(triggerElement)",
      );
      break;
    }
    case "combobox/utils/ComboboxInternalDismissButton.native.tsx": {
      removeImports("@base-ui/utils/visuallyHidden");
      const style = one(
        root.findAll({
          rule: {
            pattern: {
              context: "<button style={visuallyHiddenInput} />",
              selector: "jsx_attribute",
            },
          },
        }),
        "dismiss style",
      );
      edits.push(style.replace("accessible style={{ position: 'absolute', width: 1, height: 1 }}"));
      break;
    }
    case "combobox/empty/ComboboxEmpty.native.tsx": {
      edits.push(
        from("../../internals/useInitialLiveRegionTextMutation").replace(
          "import { useNativeLiveRegionAnnouncement } from '../../internals/useNativeLiveRegionAnnouncement.native';",
        ),
      );
      replace("const emptyRef = useInitialLiveRegionTextMutation<HTMLDivElement>();");
      after(
        find("const children = filteredItems.length === 0 ? childrenProp : null;"),
        "\n  const live = useNativeLiveRegionAnnouncement(children, componentProps);",
      );
      replace(
        "[forwardedRef, store.context.emptyRef, emptyRef]",
        "[forwardedRef, store.context.emptyRef]",
      );
      edits.push(pair("aria-live", "'polite'").replace("'aria-live': live"));
      break;
    }
    case "combobox/status/ComboboxStatus.native.tsx": {
      edits.push(
        from("../../internals/useInitialLiveRegionTextMutation").replace(
          "import { useNativeLiveRegionAnnouncement } from '../../internals/useNativeLiveRegionAnnouncement.native';",
        ),
      );
      replace(
        "const statusRef = useInitialLiveRegionTextMutation<HTMLDivElement>();",
        "const live = useNativeLiveRegionAnnouncement(childrenProp, componentProps);",
      );
      replace("[forwardedRef, statusRef]", "forwardedRef");
      edits.push(pair("aria-live", "'polite'").replace("'aria-live': live"));
      break;
    }
    case "combobox/utils/handleInputPress.native.ts": {
      removeImports(
        "@floating-ui/utils/dom",
        "@base-ui/utils/shadowDom",
        "../../utils/popups/element",
      );
      after(
        from("../../internals/reasons"),
        "\nimport { isNativeEventPrevented } from '../../internals/nativeEventPrevented.native';",
      );
      const handler = kind(
        "function_declaration",
        (node) => node.field("name").text() === "handleInputPress",
        "input group press handler",
      );
      edits.push(
        handler
          .field("parameters")
          .replace(
            "(event: React.MouseEvent<HTMLElement>, store: ComboboxStore, disabled: boolean)",
          ),
      );
      edits.push(
        handler.field("body").replace(`{
  if (disabled || isNativeEventPrevented(event)) {
    return;
  }
  const input = store.context.inputRef.current;
  input?.focus();
  if (store.state.openOnInputClick) {
    store.setOpen(true, createChangeEventDetails(REASONS.inputPress, event.nativeEvent, input ?? undefined));
  }
}`),
      );
      break;
    }
  }

  return edits.length ? root.commitEdits(edits) : null;
}
