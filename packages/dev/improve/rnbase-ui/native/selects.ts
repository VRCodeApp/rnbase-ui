import type { Edit, NamedKinds, SgNode } from "@codemod.com/jssg-types/main";
import type TSX from "@codemod.com/jssg-types/langs/tsx";
import { propertyName } from "#property-name";

type Node = SgNode<TSX>;

export const selectPatchTargets = [
  "filter-dropdown/empty/FilterDropdownEmpty.tsx",
  "select/backdrop/SelectBackdrop.tsx",
  "select/filter-root/SelectFilterDropdown.tsx",
  "select/filter-root/SelectFilterItem.tsx",
  "select/filter-root/SelectFilterPopup.tsx",
  "select/filter-root/useSelectFilterKeyDown.ts",
  "select/filter-root/useSelectFilterTriggerProps.ts",
  "select/input/SelectInput.tsx",
  "select/item/SelectItem.tsx",
  "select/label/SelectLabel.tsx",
  "select/list/SelectList.tsx",
  "select/portal/SelectPortal.tsx",
  "select/positioner/SelectPositioner.tsx",
  "select/root/SelectRoot.tsx",
  "select/store.ts",
  "select/trigger/SelectTrigger.tsx",
] as const;

export function patchSelects(root: Node, file: string) {
  if (
    !file.startsWith("select/") &&
    file !== "filter-dropdown/empty/FilterDropdownEmpty.native.tsx"
  ) {
    return null;
  }
  const edits: Edit[] = [];

  function one<N extends Node>(matches: N[], description: string) {
    if (matches.length !== 1) {
      throw new Error(
        `Native select patch drift in ${file}: expected one ${description}, found ${matches.length}`,
      );
    }
    return matches[0];
  }

  function kind<K extends NamedKinds<TSX>>(
    type: K,
    predicate: (node: SgNode<TSX, K>) => boolean,
    description: string,
  ) {
    const nodes = root.findAll({ rule: { kind: type } }) as SgNode<TSX, K>[];
    return one(nodes.filter(predicate), description);
  }

  function find(pattern: string) {
    return one(root.findAll({ rule: { pattern } }), pattern);
  }

  function replace(pattern: string, replacement = "") {
    edits.push(find(pattern).replace(replacement));
  }

  function from(module: string, binding?: string) {
    return kind(
      "import_statement",
      (node) =>
        node.field("source").text().slice(1, -1) === module &&
        (!binding ||
          node
            .findAll<"import_specifier">({ rule: { kind: "import_specifier" } })
            .some((specifier) => specifier.field("name").text() === binding)),
      `import from ${module}`,
    );
  }

  function removeImports(...modules: string[]) {
    modules.forEach((module) => edits.push(from(module).replace("")));
  }

  function after(node: Node, insertedText: string) {
    const index = node.range().end.index;
    edits.push({ startPos: index, endPos: index, insertedText });
  }

  function property(name: string) {
    return kind("property_signature", (node) => node.field("name").text() === name, name);
  }

  function method(name: string) {
    return kind(
      "method_definition",
      (node) => node.field("name").text() === name,
      `method ${name}`,
    );
  }

  function pair(key: string, value: string) {
    return kind(
      "pair",
      (node) =>
        propertyName(node.field("key")) === key &&
        node.field("value").matches({ rule: { pattern: value } }),
      `property ${key} with value ${value}`,
    );
  }

  function removeBinding(name: string, initializer: string) {
    const declaration = kind(
      "variable_declarator",
      (node) =>
        node.field("name").is("object_pattern") &&
        node.field("value")?.matches({ rule: { pattern: initializer } }) === true,
      `destructuring from ${initializer}`,
    );
    const binding = one(
      declaration
        .field("name")
        .children()
        .filter((node) => node.is("shorthand_property_identifier_pattern") && node.text() === name),
      `${name} binding`,
    );
    edits.push(binding.replace(""));
    const nextToken = binding.nextAll().find((node) => !node.is("comment"));
    if (nextToken?.is(",")) {
      edits.push(nextToken.replace(""));
    }
  }

  switch (file) {
    case "filter-dropdown/empty/FilterDropdownEmpty.native.tsx": {
      removeImports("../../internals/useInitialLiveRegionTextMutation");
      after(
        from("react"),
        "\nimport { useNativeLiveRegionAnnouncement } from '../../internals/useNativeLiveRegionAnnouncement.native';",
      );
      replace(
        "const emptyRef = useInitialLiveRegionTextMutation<HTMLDivElement>(visible);",
        "const live = useNativeLiveRegionAnnouncement(elementProps.children, componentProps, visible);",
      );
      edits.push(pair("ref", "[forwardedRef, emptyRef]").replace("ref: forwardedRef"));
      edits.push(pair("aria-live", "'polite'").replace("'aria-live': live"));
      break;
    }
    case "select/root/SelectRoot.native.tsx": {
      removeImports(
        "@base-ui/utils/visuallyHidden",
        "@base-ui/utils/isElementDisabled",
        "../../utils/scrollEdges",
        "../../internals/getHiddenInputType",
        "../../internals/handleHiddenInputInvalid",
      );
      after(
        from("react"),
        `
import { useNativeValueForm } from '../../slider/root/useNativeValueForm.native';
import { REQUIRED_CONSTRAINT, useNativeFieldConstraint } from '../../field/root/useFieldValidation.native';
import { normalizeSelectKeyEvent, selectItemDisabled, selectHighlightReason, useNativeSelectOpenMethod, useSettledNativeSelectHighlight } from '../utils/nativeSelect.native';`,
      );
      edits.push(from("../../utils/getHighlightReason").replace(""));
      after(
        find("const { store, open } = useSingleAnchorPopupRoot($$$ARGS);"),
        `
  useIsoLayoutEffect(() => {
    if (open) {
      store.set('forceMounted', true);
    }
  }, [open, store]);`,
      );
      replace("const ref = useMergedRefs(inputRef, validation.inputRef);");
      replace("const hiddenInputName = multiple ? undefined : name;");
      replace("const hiddenInputs = React.useMemo($FN, $DEPS);");
      replace("const handleScrollArrowVisibility = useStableCallback($FN);");
      replace(
        "store.useContextCallback('handleScrollArrowVisibility', handleScrollArrowVisibility);",
      );
      replace(
        "isElementDisabled(listRef.current[index])",
        "selectItemDisabled(listRef.current[index])",
      );
      replace("getHighlightReason(event)", "selectHighlightReason(event)");
      // The opening key determines the initial index. Moving within the list reports its own event.
      replace(
        "highlightEventRef.current = event?.nativeEvent;",
        "highlightEventRef.current = filterable && event?.nativeEvent === store.context.openEvent ? undefined : event?.nativeEvent;",
      );
      after(
        kind(
          "function_declaration",
          (node) => node.field("name").text() === "syncHighlight",
          "highlight synchronization",
        ),
        "\n  const syncNativeHighlight = useSettledNativeSelectHighlight(filterable, highlightEventRef, syncHighlight);",
      );
      replace(
        "store.useContextCallback('syncHighlight', syncHighlight);",
        "store.useContextCallback('syncHighlight', syncNativeHighlight);",
      );
      edits.push(
        pair("disabledIndices", "EMPTY_ARRAY").replace(
          "disabledIndices: filterable ? EMPTY_ARRAY : (index) => selectItemDisabled(listRef.current[index])",
        ),
      );
      after(pair("focusItemOnHover", "highlightItemOnHover"), ",\n    closeOnTab: true");
      removeImports("../../utils/popups/interactions/useOpenInteractionType");
      replace("useOpenInteractionType(open)", "useNativeSelectOpenMethod(store, open)");
      replace(
        "const renderedOpenMethod = openMethod ?? previousOpenMethod;",
        "const renderedOpenMethod = keyboardOpen ? 'keyboard' : openMethod ?? previousOpenMethod;",
      );
      after(
        find("const hasSelectedValue = $COND;"),
        `
  const getRequiredError = () => required && !hasSelectedValue ? REQUIRED_CONSTRAINT : undefined;
  useNativeValueForm({
    controlRef, id: generatedId, form, name, value: fieldStringValue, disabled, getError: getRequiredError,
  });
  useNativeFieldConstraint(validation, controlRef, !disabled && required, getRequiredError);
  const controlInputRef = useMergedRefs(inputRef, validation.inputRef);
  useIsoLayoutEffect(() => {
    controlInputRef?.(triggerElement as unknown as import('react-native').View | null);
    return () => controlInputRef?.(null);
  }, [controlInputRef, triggerElement]);`,
      );
      edits.push(
        property("inputRef")
          .field("type")
          .replace(": React.Ref<import('react-native').View> | undefined"),
      );
      removeBinding("setValidityData", "useFieldRootContext()");
      removeBinding("autoComplete", "props");
      edits.push(
        from("../../internals/resolveValueLabel", "stringifyAsValue").replace(
          "import { stringifyAsValue } from '../../internals/resolveValueLabel';",
        ),
      );
      const input = kind(
        "jsx_self_closing_element",
        (node) =>
          node.field("name").text() === "input" &&
          node.find({ rule: { pattern: "validation.getValidationProps(disabled, $$$ARGS)" } }) !==
            null,
        "hidden form input",
      );
      edits.push(input.replace(""));
      edits.push(
        one(
          root.findAll({
            rule: {
              pattern: { context: "<>{hiddenInputs}</>", selector: "jsx_expression" },
            },
          }),
          "hidden inputs",
        ).replace(""),
      );
      const initial = pair("highlightedItem", "undefined");
      after(
        initial,
        ",\n          listId: undefined, popupNativeId: undefined, triggerId: undefined, nativeLabel: undefined",
      );
      for (const call of ["mergedTriggerProps", "popupProps"]) {
        const declaration = find(`const ${call} = React.useMemo($FN, $DEPS);`);
        const merge = declaration.find({ rule: { pattern: "mergeProps($$$PROPS)" } });
        edits.push(merge!.replace(`normalizeSelectKeyEvent(${merge!.text()})`));
      }
      break;
    }
    case "select/item/SelectItem.native.tsx": {
      removeImports(
        "@base-ui/utils/useIsoLayoutEffect",
        "../../utils/popups/event",
        "../../utils/dispatchClickWithModifiers",
        "../../internals/itemEquality",
      );
      after(
        from("react"),
        `
import { removeItem } from '../../internals/itemEquality';
import { resolveRenderedId } from '../../internals/resolveRenderedId';
import { mergeProps } from '../../merge-props';
import { getNativeSelectItemText, useNativeSelectItemRef } from '../utils/nativeSelect.native';`,
      );
      const collection = find("const listItem = useCompositeListItem($PARAMS);");
      edits.push(collection.replace(""));
      const disabled = find("const disabled = selectDisabled || disabledProp;");
      after(
        disabled,
        `
  const id = resolveRenderedId(componentProps, componentProps.id);
  const metadata = React.useMemo(() => ({ value: itemValue, disabled }), [itemValue, disabled]);
  const renderedChildren = React.isValidElement<{ children?: React.ReactNode }>(render) ? render.props.children : undefined;
  const itemText = getNativeSelectItemText(renderedChildren ?? elementProps.children);
  const listItem = useCompositeListItem({
    guess: true, label: label ?? itemText, textRef, metadata,
  });`,
      );
      const effects = root.findAll({ rule: { pattern: "useIsoLayoutEffect($FN, $DEPS);" } });
      if (effects.length !== 2) throw new Error(`Unexpected item effects in ${file}`);
      effects.forEach((effect) => edits.push(effect.replace("")));
      replace("const pointerTypeRef = React.useRef<$TYPE>('mouse');");
      replace("const allowMouseSelectionRef = React.useRef(false);");
      replace("const activeWhileOpen = store.useState('isActiveWhileOpen', listItem.index);");
      replace("const itemRef = React.useRef<HTMLDivElement | null>(null);");
      replace("function resetDragMovement() { $$$BODY }");
      replace(
        "if (selectDisabled || readOnly) { return; }",
        "if (disabled || readOnly || !store.state.open) { return; }",
      );
      replace(
        "const defaultProps: HTMLProps = $OBJECT;",
        `
  const defaultProps: HTMLProps = {
    role: 'option',
    'aria-label': itemText,
    'aria-selected': selected,
    'aria-disabled': disabled || undefined,
    focusable: !store.context.filterable && !disabled,
    onKeyDown(event) {
      if ((event.key ?? event.nativeEvent.key) === ' ' && store.context.typingRef.current) {
        event.preventDefault();
      }
    },
    onClick(event) {
      commitSelection(event.nativeEvent);
    },
  };`,
      );
      after(
        find("const defaultProps: HTMLProps = $OBJECT;"),
        `
  const itemRef = useNativeSelectItemRef(id, disabled, (event) => {
    const handlers = getButtonProps(mergeProps(defaultProps, elementProps)) as HTMLProps & {
      onPress?: (event: React.SyntheticEvent) => void;
    };
    handlers.onPress?.(event);
    handlers.onClick?.(event as never);
  });`,
      );
      break;
    }
    case "select/store.native.ts": {
      after(
        from("../internals/itemEquality"),
        "\nimport { nativePopupItemMetadata } from '../utils/popups/interactions/nativePopupItemMetadata.native';",
      );
      after(
        property("highlightedItem"),
        `;
  listId: string | undefined;
  popupNativeId: string | undefined;
  triggerId: string | undefined;
  nativeLabel: string | undefined`,
      );
      edits.push(
        pair(
          "highlightedItemId",
          "(state: State) => state.highlightedItem?.id || undefined",
        ).replace(
          "highlightedItemId: (state: State) => state.highlightedItem ? nativePopupItemMetadata.get(state.highlightedItem)?.id : undefined",
        ),
      );
      for (const name of ["listId", "popupNativeId", "triggerId", "nativeLabel"]) {
        after(
          pair("inputProps", "(state: State) => state.inputProps"),
          `,\n  ${name}: (state: State) => state.${name}`,
        );
      }
      after(
        from("../utils/isKeyboardOpen"),
        "\nimport { isNativeKeyboardActivation } from '../internals/nativeKeyboardEvent.native';",
      );
      replace(
        "isKeyboardOpen(eventDetails.reason, eventDetails.event)",
        "(isKeyboardOpen(eventDetails.reason, eventDetails.event) || isNativeKeyboardActivation(eventDetails.event))",
      );
      break;
    }
    case "select/portal/SelectPortal.native.tsx": {
      after(
        from("react"),
        `
import { useNativeSelectPortalBridge } from './useNativeSelectPortalBridge.native';
import type { NativePortalContainer, PortalContextBridge } from '../../utils/popups/portal/NativePortalHost.native';`,
      );
      after(
        find("const forceMount = store.useState('forceMounted');"),
        `
  const modal = store.useState('modal');
  const bridge = useNativeSelectPortalBridge();
  const { keepMounted, ...props } = portalProps;`,
      );
      replace(
        "const shouldRender = mounted || forceMount;",
        "const shouldRender = mounted || forceMount || keepMounted;",
      );
      replace(
        "<FloatingPortal ref={forwardedRef} {...portalProps} />",
        "<FloatingPortal ref={forwardedRef} {...props} store={store} hidden={!mounted} modal={modal && mounted} bridge={bridge} />",
      );
      edits.push(
        property("container").field("type").replace(": NativePortalContainer | undefined"),
      );
      after(
        property("container"),
        ";\n  keepMounted?: boolean | undefined;\n  contextBridge?: PortalContextBridge | undefined",
      );
      break;
    }
    case "select/backdrop/SelectBackdrop.native.tsx": {
      after(
        from("react"),
        "\nimport { NativeBackdropStyle, useNativeBackdropProps } from '../../utils/popups/InternalBackdrop.native';",
      );
      after(
        find("const store = useSelectRootContext();"),
        "\n  const backdropProps = useNativeBackdropProps(store);",
      );
      edits.push(
        pair("style", "{ userSelect: 'none', WebkitUserSelect: 'none' }").replace(
          "style: NativeBackdropStyle, 'aria-hidden': true, ...(open ? backdropProps : undefined), pointerEvents: open ? 'auto' : 'none'",
        ),
      );
      break;
    }
    case "select/positioner/SelectPositioner.native.tsx": {
      removeImports(
        "@base-ui/utils/inertValue",
        "../popup/utils",
        "../../internals/createBaseUIEventDetails",
        "../../internals/reasons",
        "../../internals/itemEquality",
        "../../utils/popups/useAnchoredPopupScrollLock",
      );
      after(
        from("react"),
        `
import { mergeProps } from '../../merge-props';
import { useNativeSelectCollection } from '../utils/nativeSelect.native';
import { useNativeSelectAlignment } from '../utils/useNativeSelectAlignment.native';`,
      );
      replace("const FIXED: React.CSSProperties = { position: 'fixed' };");
      replace("const selection = useSelectSelectionContext();");
      edits.push(
        from("../root/SelectRootContext").replace(
          "import { useSelectRootContext } from '../root/SelectRootContext';",
        ),
      );
      replace("useAnchoredPopupScrollLock($$$ARGS);");
      replace(
        "const alignItemWithTriggerActive = $EXPR;",
        "const alignItemWithTriggerActive = mounted && controlledAlignItemWithTrigger && openMethod === 'mouse';",
      );
      replace("disableAnchorTracking ?? alignItemWithTriggerActive", "disableAnchorTracking");
      replace(
        "const renderedSide = alignItemWithTriggerActive ? 'none' : positioning.side;",
        `const nativeAlignment = useNativeSelectAlignment(store, alignItemWithTriggerActive, positionerElement, triggerElement, positioning.positionerStyles);
  const renderedSide = nativeAlignment ? 'none' : positioning.side;`,
      );
      replace(
        "const positionerStyles = alignItemWithTriggerActive ? FIXED : positioning.positionerStyles;",
        "const positionerStyles = nativeAlignment ?? positioning.positionerStyles;",
      );
      edits.push(
        pair("props", "elementProps").replace(
          "props: mergeProps({ onLayout: positioning.onLayout, collapsable: false, pointerEvents: open ? 'box-none' : 'none' }, elementProps)",
        ),
      );
      replace("const prevMapSizeRef = React.useRef(0);");
      replace(
        "const onMapChange = useStableCallback($CB);",
        "const onMapChange = useNativeSelectCollection();",
      );
      removeImports("@base-ui/utils/useStableCallback");
      replace(
        "<InternalBackdrop inert={inertValue(!open)} cutout={triggerElement} />",
        "<InternalBackdrop inert={!open} cutout={triggerElement} />",
      );
      replace(
        "store.set('popupSide', positioning.side);",
        "store.set('popupSide', renderedSide === 'none' ? null : renderedSide);",
      );
      replace("[store, positioning.side]", "[store, renderedSide]");
      break;
    }
    case "select/trigger/SelectTrigger.native.tsx": {
      removeImports(
        "@base-ui/utils/owner",
        "@base-ui/utils/useTimeout",
        "@base-ui/utils/useValueAsRef",
        "@base-ui/utils/shadowDom",
        "../../utils/getPseudoElementBounds",
        "../../utils/popups/element",
        "../../internals/createBaseUIEventDetails",
        "../../internals/reasons",
      );
      after(
        from("react"),
        `
import { useNativeLabelAction } from '../../internals/labelable-provider/NativeLabelContext.native';
import { resolveRenderedId } from '../../internals/resolveRenderedId';
import { nativeSelectInputMethod, selectContains } from '../utils/nativeSelect.native';`,
      );
      replace("const SELECTED_DELAY = 400;");
      replace(
        "const listElement = store.useState('listElement');",
        `
  const listId = store.useState('listId');
  const popupId = store.useState('popupNativeId');
  const nativeLabel = store.useState('nativeLabel');`,
      );
      replace(
        "const id = idProp ?? rootId;",
        "const id = resolveRenderedId(componentProps, rootId);",
      );
      replace(
        "useLabelableId({ id: idProp });",
        `
  useLabelableId({ id: idProp ?? (id !== rootId ? id : undefined) });
  store.useSyncedValue('triggerId', id);`,
      );
      replace("const positionerRef = useValueAsRef(positionerElement);");
      replace("const timeoutFocus = useTimeout();");
      replace("const selectedDelayTimeout = useTimeout();");
      replace("React.useEffect($FN, [open, store, selectedDelayTimeout]);");
      after(
        find("const setFocused = useSetFieldFocused(disabled, triggerRef);"),
        `
  const fieldLabel = useNativeLabelAction(id, !disabled, () => triggerRef.current?.focus?.(), triggerRef);`,
      );
      edits.push(
        pair(
          "aria-controls",
          "open ? (listElement?.id ?? getFloatingFocusElement(positionerElement)?.id) : undefined",
        ).replace("'aria-controls': open ? (listId ?? popupId) || undefined : undefined"),
      );
      after(
        pair("aria-labelledby", "ariaLabelledBy"),
        ",\n      'aria-label': nativeLabel ?? fieldLabel",
      );
      edits.push(
        method("onFocus").replace(`onFocus() {
        setFocused(true);
        store.set('forceMounted', true);
      }`),
      );
      replace(
        "contains(positionerElement, event.relatedTarget)",
        "selectContains(positionerElement, event.relatedTarget)",
      );
      edits.push(
        method("onMouseDown").replace(`onPointerDown(event) {
        nativeSelectInputMethod.set(store, event.nativeEvent.pointerType);
      }`),
      );
      const triggerProps = find("mergeProps<'button'>(triggerProps, $$$ARGS)").field("arguments");
      for (const part of triggerProps.children()) {
        if (["triggerProps", "filterTriggerProps"].includes(part.text())) {
          const name = part.text();
          edits.push(
            part.replace(
              `disabled ? { ...${name}, onKeyDown: undefined, onKeyUp: undefined } : ${name}`,
            ),
          );
        }
      }
      break;
    }
    case "select/label/SelectLabel.native.tsx": {
      removeImports("../../internals/labelable-provider/useLabel");
      after(
        from("react"),
        `
import { getNativeLabelText } from '../../internals/labelable-provider/NativeLabelContext.native';
import { useRegisteredLabelId } from '../../utils/useRegisteredLabelId';`,
      );
      replace(
        "const labelProps = useLabel($PROPS);",
        `
  const id = useRegisteredLabelId({ id: defaultLabelId, render }, setLabelId);
  const rendered = React.isValidElement<{ children?: React.ReactNode }>(render) ? render.props.children : undefined;
  const label = getNativeLabelText(rendered ?? elementProps.children);
  React.useLayoutEffect(() => {
    store.set('nativeLabel', label);
    return () => { if (store.state.nativeLabel === label) store.set('nativeLabel', undefined); };
  }, [store, label]);
  const labelProps = {
    id,
    onClick() { focusNativeOverlayTarget(triggerElement); },
  };`,
      );
      after(
        from("react"),
        "\nimport { focusNativeOverlayTarget } from '../../utils/popups/focus/FloatingFocusManager.native';",
      );
      break;
    }
    case "select/list/SelectList.native.tsx": {
      removeImports(
        "../../utils/styles",
        "../popup/utils",
        "../positioner/SelectPositionerContext",
      );
      after(
        from("react"),
        `
import { useNativeSelectScroll } from '../utils/useNativeSelectScroll.native';
import { resolveRenderedId } from '../../internals/resolveRenderedId';`,
      );
      replace("const { alignItemWithTriggerActive } = useSelectPositionerContext();");
      replace("const hasScrollArrows = store.useState('hasScrollArrows');");
      replace("const openMethod = store.useState('openMethod');");
      replace(
        "const defaultProps: HTMLProps = $OBJ;",
        `
  const listId = resolveRenderedId(componentProps, id ? \`\${id}-list\` : undefined);
  const setListId = store.useStateSetter('listId');
  const scroll = useNativeSelectScroll(store, true);
  const listRef = React.useCallback((node: HTMLDivElement | null) => {
    scroll.ref(node);
    setListId(node ? listId : undefined);
  }, [scroll.ref, listId, setListId]);
  const defaultProps: HTMLProps = {
    id: listId, role: 'listbox',
    'aria-multiselectable': multiple || undefined, 'aria-readonly': readOnly || undefined,
  };`,
      );
      replace(
        "useRenderElement('div', componentProps, $OPTS)",
        `useRenderElement('rn-scroll-view' as 'div', componentProps, {
    ref: [forwardedRef, setListElement, listRef],
    props: [defaultProps, scroll.props, elementProps],
  })`,
      );
      break;
    }
    case "select/filter-root/SelectFilterDropdown.native.tsx": {
      replace("const triggerElement = store.useState('triggerElement');");
      // Native list navigation runs as soon as the next popup's initial rows are available.
      replace(
        "store.useSyncedValue('navigateFromSelected', value === '' && !queryChanged);",
        "store.useSyncedValue('navigateFromSelected', value === '' && (!mounted || !queryChanged));",
      );
      replace(
        "const triggerId = triggerElement ? triggerElement.id || null : id;",
        "const triggerId = store.useState('triggerId') ?? id;",
      );
      break;
    }
    case "select/filter-root/SelectFilterItem.native.tsx": {
      after(
        from("react"),
        "\nimport { useNativeSelectFilterItemOrder } from '../utils/nativeSelect.native';",
      );
      replace(
        "const ref = useMergedRefs(forwardedRef, filterRef);",
        `const orderRef = useNativeSelectFilterItemOrder();
  const ref = useMergedRefs(forwardedRef, filterRef, orderRef);`,
      );
      break;
    }
    case "select/filter-root/SelectFilterPopup.native.tsx": {
      replace(
        "const triggerElement = store.useState('triggerElement');",
        "const triggerId = store.useState('triggerId');",
      );
      replace("triggerElement?.id", "triggerId");
      break;
    }
    case "select/filter-root/useSelectFilterKeyDown.native.ts": {
      removeImports("../../utils/dispatchClickWithModifiers");
      after(
        from("../../internals/reasons"),
        `
import { activateNativeSelectItem, normalizeSelectKeyboardEvent } from '../utils/nativeSelect.native';
import { dismissNativeBack } from '../../utils/popups/portal/NativeOverlayLayer.native';
import { isNativeEventPrevented } from '../../internals/nativeEventPrevented.native';`,
      );
      after(
        find("const activeItem = store.state.highlightedItem;"),
        `
    event = normalizeSelectKeyboardEvent(event);
    if (isNativeEventPrevented(event) || event.nativeEvent?.isComposing) return;
    if (event.key === 'Escape') {
      if (dismissNativeBack(event.nativeEvent)) stopEvent(event);
      return;
    }`,
      );
      replace(
        "dispatchClickWithModifiers(activeItem!, event);",
        "if (activeItem) activateNativeSelectItem(activeItem, event);",
      );
      replace("store.state.triggerElement?.focus();", "store.state.triggerElement?.focus?.();");
      break;
    }
    case "select/filter-root/useSelectFilterTriggerProps.native.ts": {
      removeImports("../../utils/popups/element");
      replace(
        "const positionerElement = store.useState('positionerElement');",
        "const popupId = store.useState('popupNativeId');",
      );
      replace("getFloatingFocusElement(positionerElement)?.id", "popupId || undefined");
      replace(
        "[open, positionerElement, store, focusOwnerRef, virtualPressRef, handleInputKeyDown]",
        "[open, popupId, store, focusOwnerRef, virtualPressRef, handleInputKeyDown]",
      );
      after(
        method("onKeyDown").field("body").children()[0],
        "\n        event = normalizeSelectKeyboardEvent(event);",
      );
      after(
        from("react"),
        "\nimport { normalizeSelectKeyboardEvent } from '../utils/nativeSelect.native';",
      );
      break;
    }
    case "select/input/SelectInput.native.tsx": {
      after(
        from("react"),
        `
import type { TextInputKeyPressEvent, TextInputSubmitEditingEvent } from 'react-native';
import { nativeKeyboardEvent } from '../../internals/nativeKeyboardEvent.native';
import { normalizeSelectKeyboardEvent } from '../utils/nativeSelect.native';`,
      );
      edits.push(
        from("../../filter-dropdown/root/FilterDropdownRootContext").replace(
          "import { useFilterDropdownRootContext, useFilterDropdownValueContext } from '../../filter-dropdown/root/FilterDropdownRootContext';",
        ),
      );
      after(
        find("const value = useFilterDropdownValueContext();"),
        "\n  const { setKeyboardModality } = useFilterDropdownRootContext();",
      );
      edits.push(
        pair("onKeyDown", "handleKeyDown").replace(`onKeyDown: handleKeyDown,
      submitBehavior: 'submit',
      onSubmitEditing(event: TextInputSubmitEditingEvent) {
        setKeyboardModality(true);
        inputProps.onKeyDown?.(nativeKeyboardEvent(event, 'Enter'));
      },
      onKeyPress(event: TextInputKeyPressEvent) {
        const key = event.nativeEvent.key;
        // The native return key emits submitEditing as well.
        if (key !== 'Enter') {
          setKeyboardModality(true);
          inputProps.onKeyDown?.(nativeKeyboardEvent(event, key));
        }
      }`),
      );
      const input = kind(
        "jsx_self_closing_element",
        (node) => node.field("name").text() === "FilterDropdownInput",
        "filter dropdown input",
      );
      const fields = one(
        input.children().filter((node) => node.kind() === "jsx_expression"),
        "input props spread",
      );
      after(
        fields,
        "\n      onKeyDown={(event) => inputProps.onKeyDown?.(normalizeSelectKeyboardEvent(event))}",
      );
      break;
    }
  }
  return edits.length ? root.commitEdits(edits) : null;
}
