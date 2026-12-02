import type { Edit, NamedKinds, SgNode } from "@codemod.com/jssg-types/main";
import type TSX from "@codemod.com/jssg-types/langs/tsx";

type Node = SgNode<TSX>;
type NodeKind = NamedKinds<TSX>;

export const menuPatchTargets = [
  "context-menu/root/ContextMenuRoot.tsx",
  "context-menu/trigger/ContextMenuTrigger.tsx",
  "filter-dropdown/input/FilterDropdownInput.tsx",
  "filter-dropdown/item/useFilterDropdownItem.ts",
  "filter-dropdown/list/FilterDropdownList.tsx",
  "filter-dropdown/popup/useFilterDropdownPopup.ts",
  "internals/composite/listIndex.ts",
  "menu/backdrop/MenuBackdrop.tsx",
  "menu/checkbox-item/MenuCheckboxItem.tsx",
  "menu/filter-root/MenuFilterDropdown.tsx",
  "menu/filter-root/MenuFilterContext.ts",
  "menu/filter-root/MenuFilterList.tsx",
  "menu/filter-root/useMenuFilterKeyDown.ts",
  "menu/filter-root/useVirtualFocusParentHandoff.ts",
  "menu/filter-submenu-root/MenuFilterSubmenuRoot.tsx",
  "menu/input/MenuInput.tsx",
  "menu/item/MenuItem.tsx",
  "menu/item/useMenuItem.ts",
  "menu/item/useMenuItemCommonProps.ts",
  "menu/link-item/MenuLinkItem.tsx",
  "menu/list/MenuList.tsx",
  "menu/popup/MenuPopup.tsx",
  "menu/portal/MenuPortal.tsx",
  "menu/positioner/MenuPositioner.tsx",
  "menu/radio-item/MenuRadioItem.tsx",
  "menu/root/MenuRoot.tsx",
  "menu/store/MenuStore.ts",
  "menu/submenu-trigger/MenuSubmenuTrigger.tsx",
  "menu/trigger/MenuTrigger.tsx",
  "utils/popups/interactions/useTypeahead.ts",
] as const;

export function patchMenus(root: Node, file: string) {
  const edits: Edit[] = [];

  function one<N extends Node>(matches: N[], description: string): N {
    if (matches.length !== 1) {
      throw new Error(
        `Native menu patch drift in ${file}: expected one ${description}, found ${matches.length}`,
      );
    }
    return matches[0];
  }

  function kind<K extends NodeKind>(
    kindName: K,
    predicate: (node: SgNode<TSX, K>) => boolean,
    description: string,
  ) {
    const matches = root.findAll({ rule: { kind: kindName } }) as SgNode<TSX, K>[];
    return one(matches.filter(predicate), description);
  }

  function find(pattern: string) {
    return one(root.findAll({ rule: { pattern } }), pattern);
  }

  function replace(pattern: string, source = "") {
    edits.push(find(pattern).replace(source));
  }

  function importFrom(source: string) {
    return kind(
      "import_statement",
      (node) => node.field("source")?.text().slice(1, -1) === source,
      `import from ${source}`,
    );
  }

  function removeImports(...sources: string[]) {
    sources.forEach((source) => edits.push(importFrom(source).replace("")));
  }

  function after(node: Node, insertedText: string) {
    const index = node.range().end.index;
    edits.push({ startPos: index, endPos: index, insertedText });
  }

  function effect(callee: string, bodyPattern: string) {
    return kind(
      "expression_statement",
      (node) => {
        const call = node.children().find((child) => child.is("call_expression"));
        if (!call?.field("function").matches({ rule: { pattern: callee } })) {
          return false;
        }
        const callback = call
          .field("arguments")
          .children()
          .find((child) => child.isNamed() && !child.is("comment"));
        return !!callback?.find({ rule: { pattern: bodyPattern } });
      },
      `${callee} effect containing ${bodyPattern}`,
    );
  }

  function variable(name: string) {
    return kind(
      "variable_declarator",
      (node) => node.field("name").text() === name,
      `declaration of ${name}`,
    ).parent()!;
  }

  function prop(name: string, value: string) {
    return kind(
      "pair",
      (node) =>
        node.field("key").text() === name &&
        node.field("value").matches({ rule: { pattern: value } }),
      `property ${name} with value ${value}`,
    );
  }

  function removeProperty(node: Node) {
    const comma = node.next();
    edits.push({
      startPos: node.range().start.index,
      endPos: comma?.is(",") ? comma.range().end.index : node.range().end.index,
      insertedText: "",
    });
  }

  function method(name: string, bodyPattern: string) {
    return kind(
      "method_definition",
      (node) =>
        node.field("name").text() === name &&
        node.field("body").find({ rule: { pattern: bodyPattern } }) !== null,
      `method ${name}`,
    );
  }

  switch (file) {
    case "filter-dropdown/list/FilterDropdownList.native.tsx": {
      after(
        importFrom("../../internals/useRenderElement"),
        "\nimport { nativeListHost } from '../../utils/popups/viewport/nativeListViewport.native';",
      );
      const render = find("useRenderElement('div', componentProps, $OPTIONS)");
      const tag = render
        .field("arguments")
        .children()
        .find((node) => node.is("string"))!;
      edits.push(tag.replace("nativeListHost(style)"));
      break;
    }
    case "filter-dropdown/input/FilterDropdownInput.native.tsx": {
      edits.push(prop("autoCorrect", "'off'").replace("autoCorrect: false"));
      edits.push(prop("spellCheck", "'false'").replace("spellCheck: false"));
      replace(
        "event.key.startsWith('Arrow')",
        "(event.key ?? event.nativeEvent?.key ?? '').startsWith('Arrow')",
      );
      const change = method("onChange", "commitValue($$$ARGS)");
      edits.push(
        change.replace(`onChange(event: React.ChangeEvent<HTMLInputElement>) {
          const text = (event.nativeEvent as Event & { text?: string }).text;
          if (text !== undefined) {
            commitValue(text, event.nativeEvent);
          }
        }`),
      );
      break;
    }
    case "filter-dropdown/item/useFilterDropdownItem.native.ts": {
      replace(
        "return ref.current.textContent ?? '';",
        "return ref.current.textContent ?? fromChildren;",
      );
      replace(
        "registeredTextRef.current = ref.current.textContent ?? '';",
        "registeredTextRef.current = ref.current.textContent ?? childrenTextRef.current;",
      );
      break;
    }
    case "filter-dropdown/popup/useFilterDropdownPopup.native.ts": {
      after(
        importFrom("@base-ui/utils/owner"),
        "\nimport { TextInput } from 'react-native';\nimport { getNativeFocusTarget } from '../../utils/popups/focus/NativeOverlayFocusContext.native';",
      );
      removeImports("@base-ui/utils/owner", "../../utils/popups/element");
      replace(
        "activeElement(ownerDocument(event.currentTarget))",
        "TextInput.State.currentlyFocusedInput() as unknown as HTMLElement | null",
      );
      for (const args of [
        "event.currentTarget, activeEl",
        "submenuTrigger, event.relatedTarget",
        "event.currentTarget, target",
      ]) {
        const [parent, child] = args.split(", ");
        replace(`contains(${args})`, `${parent}?.contains?.(${child})`);
      }
      const composedPath = find("event.nativeEvent.composedPath()");
      edits.push(composedPath.replace("event.nativeEvent.composedPath?.()"));
      const focus = method("onFocus", "isHTMLElement(target)");
      edits.push(
        one(
          focus.findAll({ rule: { pattern: "getTarget(event.nativeEvent)" } }),
          "filter popup focus target",
        ).replace(
          "(getNativeFocusTarget(event.target) ?? getNativeFocusTarget(TextInput.State.currentlyFocusedInput())) as unknown as HTMLElement | null",
        ),
      );
      replace("isHTMLElement(target)", "target !== null");
      const keyDown = method("onKeyDown", "isTypeableElement(target)");
      const keyTarget = one(
        keyDown.findAll({ rule: { pattern: "getTarget(event.nativeEvent)" } }),
        "filter popup key target",
      );
      edits.push(keyTarget.replace("event.target ?? getTarget(event.nativeEvent)"));
      replace(
        "isTypeableElement(target)",
        "target != null && target === (TextInput.State.currentlyFocusedInput() as unknown)",
      );
      break;
    }
    case "menu/input/MenuInput.native.tsx": {
      removeImports("@base-ui/utils/owner", "@base-ui/utils/shadowDom");
      after(
        importFrom("react"),
        `
import { TextInput } from 'react-native';
import type { TextInputKeyPressEvent, TextInputSelectionChangeEvent, TextInputSubmitEditingEvent } from 'react-native';
import { isNativeEventPrevented } from '../../internals/nativeEventPrevented.native';
import { dispatchNativeHardwareEscape as dispatchNativePopupKey } from '../../utils/popups/portal/NativeOverlayLayer.native';
import { NativeHardwareInput } from '../../internals/NativeHardwareKeyScope.native';
import { useDirection } from '../../internals/direction-context/DirectionContext';
import { nativeMenuItems } from '../item/useNativeMenuItemProps.native';
import { nativeMenuInputKeys, nativeMenuInputSelections, nativeMenuKeyEvent } from './nativeMenuInput.native';`,
      );
      replace(
        "activeElement(ownerDocument(input)) === input",
        "TextInput.State.currentlyFocusedInput() as unknown === input",
      );
      replace("useMenuFilterKeyDown(value !== '')", "useMenuFilterKeyDown(value)");
      replace(
        "const { store } = useMenuRootContext();",
        "const { store, orientation } = useMenuRootContext();",
      );
      replace(
        "import { useFilterDropdownValueContext } from '../../filter-dropdown/root/FilterDropdownRootContext';",
        "import { useFilterDropdownRootContext, useFilterDropdownValueContext } from '../../filter-dropdown/root/FilterDropdownRootContext';",
      );
      after(
        find("const activeItemId = store.useState('highlightedItemId');"),
        `
  const { setKeyboardModality } = useFilterDropdownRootContext();
  const open = store.useState('open');
  const disabled = store.useState('disabled');
  const activeItem = store.useState('highlightedItem');
  const direction = useDirection();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [selection, setSelection] = React.useState<{ start: number; end: number }>();
  const caret = selection?.start === selection?.end ? selection?.start ?? value.length : null;
  const hardwareKeys = open && !disabled && !componentProps.disabled && !componentProps.readOnly &&
      componentProps.editable !== false
    ? nativeMenuInputKeys({
        orientation,
        rtl: direction === 'rtl',
        hasActiveItem: activeItem != null,
        activeItemOpensSubmenu: (activeItem && nativeMenuItems.get(activeItem)?.opensSubmenu) === true,
        hasValue: value !== '',
        caretAtStart: caret === 0,
        caretAtEnd: caret === value.length,
      })
    : [];`,
      );
      replace(
        "useMergedRefs(forwardedRef, handleInputRef)",
        "useMergedRefs(forwardedRef, handleInputRef, inputRef)",
      );
      replace(
        "<FilterDropdownInput {...inputProps} activeItemId={activeItemId} navigationProps={navigationProps} ref={mergedRefs} />",
        `<NativeHardwareInput
      keys={hardwareKeys}
      targetRef={inputRef}
      onKeyDown={handleNativeKeyDown}
    >
      <FilterDropdownInput {...inputProps} activeItemId={activeItemId} navigationProps={navigationProps} ref={mergedRefs} />
    </NativeHardwareInput>`,
      );
      after(
        find("const inputProps = mergeProps<typeof FilterDropdownInput>($$$ARGS);"),
        `

  function handleNativeKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    setKeyboardModality(true);
    inputProps.onKeyDown?.(event);
    if (!isNativeEventPrevented(event) && !event.isPropagationStopped()) {
      dispatchNativePopupKey(store, event);
    }
  }`,
      );
      after(
        prop("onKeyDown", "handleKeyDown"),
        `,
      submitBehavior: 'submit',
      onSelectionChange(event: TextInputSelectionChangeEvent) {
        const input = store.context.virtualFocusRef?.current;
        if (input) {
          nativeMenuInputSelections.set(input, event.nativeEvent.selection);
          setSelection(event.nativeEvent.selection);
        }
      },
      onSubmitEditing(event: TextInputSubmitEditingEvent) {
        handleNativeKeyDown(nativeMenuKeyEvent(event, 'Enter'));
      },
      onKeyPress(event: TextInputKeyPressEvent) {
        const { key } = event.nativeEvent;
        // The return key also emits submitEditing on the native input.
        if (key === 'Enter') {
          return;
        }
        handleNativeKeyDown(nativeMenuKeyEvent(event, key));
      }`,
      );
      break;
    }
    case "menu/filter-root/useMenuFilterKeyDown.native.ts": {
      removeImports(
        "@base-ui/utils/owner",
        "@floating-ui/utils/dom",
        "../../utils/dispatchClickWithModifiers",
      );
      after(
        importFrom("../../filter-dropdown/utils/getFilterKeyAction"),
        "\nimport { nativeMenuItems, normalizeMenuKeyEvent } from '../item/useNativeMenuItemProps.native';\nimport { nativeMenuInputSelections } from '../input/nativeMenuInput.native';\nimport { isDisabledNativeMenuItem } from '../utils/nativeMenuHardware.native';\nimport { isNativeEventPrevented } from '../../internals/nativeEventPrevented.native';",
      );
      after(
        find("const activeItem = store.state.highlightedItem;"),
        "\n    event = normalizeMenuKeyEvent(event);\n    if (isNativeEventPrevented(event) || event.nativeEvent.isComposing) { return; }\n    const item = activeItem && nativeMenuItems.get(activeItem);",
      );
      replace("activeItem?.hasAttribute('aria-haspopup') ?? false", "item?.opensSubmenu ?? false");
      for (const helper of ["getMinListIndex", "getMaxListIndex"]) {
        replace(
          `${helper}(listRef, EMPTY_ARRAY)`,
          `${helper}(listRef, (index) => isDisabledNativeMenuItem(listRef.current[index]))`,
        );
      }
      removeImports("@base-ui/utils/empty");
      const handler = kind(
        "function_declaration",
        (node) => node.field("name").text() === "useMenuFilterKeyDown",
        "filter key hook",
      );
      edits.push(handler.field("parameters").replace("(value: string)"));
      replace(
        "const caretCollapsed = input != null && input.selectionStart === input.selectionEnd;",
        "const selection = input && nativeMenuInputSelections.get(input);\n    const caret = selection?.start === selection?.end ? selection?.start ?? value.length : null;",
      );
      edits.push(
        prop("caretAtStart", "caretCollapsed && $CHECK").replace("caretAtStart: caret === 0"),
      );
      edits.push(
        prop("caretAtEnd", "caretCollapsed && $CHECK").replace(
          "caretAtEnd: caret === value.length",
        ),
      );
      const hasValue = kind(
        "shorthand_property_identifier",
        (node) => node.text() === "hasValue",
        "filter query flag",
      );
      edits.push(hasValue.replace("hasValue: value !== ''"));
      replace("const KeyboardEventConstructor = ownerWindow(activeItem).KeyboardEvent;");
      replace(
        "activeItem!.dispatchEvent(new KeyboardEventConstructor(event.type, event.nativeEvent));",
        "item?.keyDown(event);",
      );
      replace("dispatchClickWithModifiers(activeItem!, event);", "item?.activate(event);");
      replace(
        "!details.isCanceled && isHTMLElement(returnElement)",
        "!details.isCanceled && returnElement",
      );
      replace("returnElement.focus();", "(returnElement as HTMLElement).focus?.();");
      break;
    }
    case "menu/filter-root/MenuFilterDropdown.native.tsx": {
      after(
        importFrom("../root/MenuRootContext"),
        "\nimport { normalizeMenuKeyEvent } from '../item/useNativeMenuItemProps.native';",
      );
      after(
        importFrom("../root/MenuRootContext"),
        "\nimport { useNativeOverlayFocusOwner } from '../../utils/popups/focus/NativeOverlayFocusContext.native';",
      );
      after(
        find("const open = store.useState('open');"),
        "\n  useNativeOverlayFocusOwner(store, open);",
      );
      replace("const activeTriggerElement = store.useState('activeTriggerElement');");
      replace(
        "const activeTriggerId = store.useState('activeTriggerId');",
        "const activeTriggerId = store.useState('activeTriggerLabelId');",
      );
      replace("useFilterTriggerProps(value !== '')", "useFilterTriggerProps(value)");
      replace("useMenuFilterKeyDown(hasValue)", "useMenuFilterKeyDown(value)");
      const triggerProps = kind(
        "function_declaration",
        (node) => node.field("name").text() === "useFilterTriggerProps",
        "filter trigger handler",
      );
      edits.push(triggerProps.field("parameters").replace("(value: string)"));
      replace(
        "const triggerId = activeTriggerElement ? activeTriggerElement.id || null : activeTriggerId;",
        "const triggerId = activeTriggerId;",
      );
      const keyDown = method("onKeyDown", "const focusOwner = $VALUE;");
      after(
        keyDown
          .field("body")
          .children()
          .find((node) => node.is("{"))!,
        "\n        event = normalizeMenuKeyEvent(event);",
      );
      break;
    }
    case "menu/filter-root/MenuFilterContext.native.ts": {
      after(
        importFrom("@base-ui/utils/useMergedRefs"),
        "\nimport { useNativeFilteredMenuItemOrder } from './nativeFilteredMenuOrder.native';",
      );
      replace(
        "const ref = useMergedRefs(forwardedRef, item.ref);",
        "const orderRef = useNativeFilteredMenuItemOrder();\n  const ref = useMergedRefs(forwardedRef, item.ref, orderRef);",
      );
      break;
    }
    case "menu/filter-root/MenuFilterList.native.tsx": {
      replace("useMenuFilterKeyDown(value !== '')", "useMenuFilterKeyDown(value)");
      removeImports("@base-ui/utils/owner", "@base-ui/utils/shadowDom", "@floating-ui/utils/dom");
      after(
        importFrom("react"),
        "\nimport { TextInput } from 'react-native';\nimport { useMergedRefs } from '@base-ui/utils/useMergedRefs';\nimport { normalizeMenuKeyEvent } from '../item/useNativeMenuItemProps.native';\nimport { useNativeListViewport } from '../../utils/popups/viewport/nativeListViewport.native';\nimport { NativeFilteredMenuOrderContext } from './nativeFilteredMenuOrder.native';",
      );
      after(
        find("const { store, orientation, loopFocus, allowEscape } = useMenuRootContext();"),
        `
  const viewport = useNativeListViewport(store, true);
  const mergedRef = useMergedRefs(forwardedRef, viewport.ref);
  const nativeOrder = React.useRef(0);`,
      );
      const merge = find("mergeProps<typeof FilterDropdownList>($$$ARGS)");
      after(merge.field("arguments").children()[0], "viewport.props, ");
      replace(
        "<FilterDropdownList {...listProps} ref={forwardedRef} />",
        `(
    <NativeFilteredMenuOrderContext.Provider value={nativeOrder}>
      <FilterDropdownList {...listProps} ref={mergedRef} />
    </NativeFilteredMenuOrderContext.Provider>
  )`,
      );
      replace(
        "const target = getTarget(event.nativeEvent) as Element;",
        "const target = event.target as Element;",
      );
      after(variable("target"), "\n    event = normalizeMenuKeyEvent(event);");
      replace(
        "activeElement(ownerDocument(owner)) === owner",
        "TextInput.State.currentlyFocusedInput() as unknown === owner",
      );
      replace(
        "!contains(event.currentTarget, target)",
        "event.currentTarget.contains?.(target) === false",
      );
      const nested = kind(
        "function_declaration",
        (node) => node.field("name").text() === "getNestedPopupTrigger",
        "nested popup trigger lookup",
      );
      edits.push(
        nested.replace(`function getNestedPopupTrigger(target: Element) {
    const tree = store.select('popupTree');
    const child = tree.descendants(store.select('popupNodeId')).find(({ context }) => {
      const positioner = context?.elements.floating;
      return positioner && (positioner === target || positioner.contains?.(target));
    });
    return child?.context?.elements.domReference as HTMLElement | undefined;
  }`),
      );
      break;
    }
    case "menu/filter-root/useVirtualFocusParentHandoff.native.ts": {
      removeImports("@base-ui/utils/owner", "@base-ui/utils/shadowDom");
      after(
        importFrom("@base-ui/utils/useStableCallback"),
        "\nimport { TextInput } from 'react-native';",
      );
      replace(
        "contains(store.context.popupRef.current, activeElement(ownerDocument(focusOwner)))",
        "!TextInput.State.currentlyFocusedInput() || store.context.popupRef.current?.contains?.(TextInput.State.currentlyFocusedInput() as unknown as HTMLElement)",
      );
      break;
    }
    case "menu/filter-submenu-root/MenuFilterSubmenuRoot.native.tsx": {
      removeImports("@base-ui/utils/owner", "@base-ui/utils/shadowDom", "@floating-ui/utils/dom");
      after(
        importFrom("react"),
        "\nimport { TextInput } from 'react-native';\nimport { normalizeMenuKeyEvent } from '../item/useNativeMenuItemProps.native';",
      );
      replace("activeElement(ownerDocument(trigger))", "trigger");
      replace("const doc = ownerDocument(returnElement);");
      replace(
        "const activeEl = activeElement(doc);",
        "const activeEl = TextInput.State.currentlyFocusedInput() as unknown as HTMLElement | null;",
      );
      replace(
        "activeEl === doc.body || contains(store.select('popupElement'), activeEl)",
        "activeEl == null || store.select('popupElement')?.contains?.(activeEl)",
      );
      replace(
        "activeElement(ownerDocument(returnElement)) !== returnElement",
        "TextInput.State.currentlyFocusedInput() as unknown !== returnElement",
      );
      for (const node of root.findAll({ rule: { pattern: "isHTMLElement($VALUE)" } })) {
        edits.push(node.replace(`isMenuFocusTarget(${node.getMatch("VALUE")?.text()})`));
      }
      const trigger = find(
        "const handleTriggerKeyDown = useStableCallback($CALLBACK);",
      ).getMatch<"arrow_function">("CALLBACK")!;
      const popup = find(
        "const handlePopupKeyDown = useStableCallback($CALLBACK);",
      ).getMatch<"arrow_function">("CALLBACK")!;
      for (const handler of [trigger, popup]) {
        after(
          handler
            .field("body")
            .children()
            .find((node) => node.is("{"))!,
          "\n    event = normalizeMenuKeyEvent(event);",
        );
      }
      after(
        importFrom("../submenu-root/MenuSubmenuRootContext"),
        "\n\nfunction isMenuFocusTarget(element: Element | null | undefined): element is HTMLElement {\n  return typeof (element as HTMLElement | null | undefined)?.focus === 'function';\n}",
      );
      break;
    }
    case "internals/composite/listIndex.native.ts": {
      after(
        importFrom("../../utils/popups/event"),
        "\nimport { nativePopupItemMetadata } from '../../utils/popups/interactions/nativePopupItemMetadata.native';",
      );
      replace("element.matches(':disabled')", "element.matches?.(':disabled')");
      // Native grid rows come from the configured column count and item sizes.
      replace("closest(el, '[role=\"row\"]')", "null as Element | null");
      replace(
        "!disabledIndices && isElementDisabled(element)",
        "!disabledIndices && (nativePopupItemMetadata.get(element)?.disabled ?? false)",
      );
      edits.push(
        kind(
          "function_declaration",
          (node) => node.field("name").text() === "isElementVisible",
          "item visibility helper",
        ).replace(`function isElementVisible(element: Element | null) {
  return element != null && element.isConnected !== false &&
    !nativePopupItemMetadata.get(element)?.hidden;
}`),
      );
      removeImports(
        "@floating-ui/utils/dom",
        "@base-ui/utils/isElementDisabled",
        "@base-ui/utils/shadowDom",
      );
      replace(
        "if (!element) { return false; }",
        "if (!element) { return (disabledIndices as DisabledIndices & { includeUnmounted?: boolean })?.includeUnmounted !== true; }",
      );
      break;
    }
    case "menu/checkbox-item/MenuCheckboxItem.native.tsx":
    case "menu/item/MenuItem.native.tsx":
    case "menu/link-item/MenuLinkItem.native.tsx":
    case "menu/radio-item/MenuRadioItem.native.tsx":
    case "menu/submenu-trigger/MenuSubmenuTrigger.native.tsx": {
      after(
        importFrom("../../internals/composite/list/useCompositeListItem"),
        "\nimport { nativeMenuLabel } from '../utils/nativeMenuLabel.native';",
      );
      replace(
        "useCompositeListItem({ guess: true, label })",
        "useCompositeListItem({ guess: true, label: label ?? nativeMenuLabel(componentProps) })",
      );
      if (file === "menu/item/MenuItem.native.tsx") {
        after(
          importFrom("../../internals/useBaseUiId"),
          "\nimport { resolveRenderedId } from '../../internals/resolveRenderedId';",
        );
        replace(
          "const id = useBaseUiId(idProp);",
          "const id = resolveRenderedId(componentProps, useBaseUiId(idProp));",
        );
        replace(
          "const disabled = disabledProp || rootDisabled;",
          `const renderedDisabled = nativeButton &&
    React.isValidElement<{ disabled?: boolean }>(componentProps.render) &&
    componentProps.render.props.disabled === true;
  const disabled = disabledProp || rootDisabled || renderedDisabled;`,
        );
      }
      break;
    }
    default:
      break;
  }

  switch (file) {
    case "menu/item/useMenuItem.native.ts": {
      after(
        importFrom("./useMenuItemCommonProps"),
        "\nimport { useNativeMenuItemProps } from './useNativeMenuItemProps.native';",
      );
      after(
        variable("itemRef"),
        "\n  const registerItemProps = useNativeMenuItemProps(itemRef, id, disabled, itemMetadata.type === 'submenu-trigger');",
      );
      const merge = find("mergeProps<'div'>($$$ARGS)");
      edits.push(merge.replace(`registerItemProps(${merge.text()})`));
      replace(
        "[commonProps, getButtonProps, itemMetadata]",
        "[commonProps, getButtonProps, itemMetadata, registerItemProps]",
      );
      break;
    }
    case "menu/item/useMenuItemCommonProps.native.ts": {
      removeImports(
        "@base-ui/utils/platform",
        "../../utils/dispatchClickWithModifiers",
        "../../context-menu/root/ContextMenuRootContext",
      );
      replace("const contextMenuContext = useContextMenuRootContext(true);");
      replace("const isContextMenu = contextMenuContext !== undefined;");
      const move = method("onMouseMove", "menuEvents.emit('nodeItemHover', $ITEM)");
      edits.push(move.field("name").replace("onPointerMove"));
      removeProperty(method("onMouseUp", "store.context.allowMouseUpTriggerRef.current"));
      replace("const tabIndex = !virtualFocus && highlightedWhileOpen ? 0 : -1;");
      const property = kind(
        "shorthand_property_identifier",
        (node) => node.text() === "tabIndex",
        "item tabIndex",
      );
      edits.push(property.replace("focusable: !virtualFocus"));
      replace("const highlightedWhileOpen = store.useState('highlightedWhileOpen', highlighted);");
      for (const dependency of [
        "tabIndex",
        "contextMenuContext",
        "isContextMenu",
        "itemRef",
        "itemMetadata.type",
      ]) {
        const matches = root
          .findAll({ rule: { pattern: dependency } })
          .filter((node) => node.parent()?.is("array"));
        removeProperty(one(matches, dependency));
      }
      removeProperty(
        one(
          root
            .findAll({ rule: { pattern: "store.context.allowMouseUpTriggerRef" } })
            .filter((node) => node.parent()?.is("array")),
          "mouseup dependency",
        ),
      );
      break;
    }
    case "menu/link-item/MenuLinkItem.native.tsx": {
      after(
        importFrom("../../merge-props"),
        "\nimport { useNativeMenuItemProps } from '../item/useNativeMenuItemProps.native';",
      );
      after(
        variable("id"),
        "\n  const registerItemProps = useNativeMenuItemProps(linkRef, id, false);",
      );
      replace(
        "mergeProps<'a'>(commonProps, externalProps, getButtonProps)",
        "registerItemProps(mergeProps<'a'>(commonProps, externalProps, getButtonProps))",
      );
      break;
    }
    case "utils/popups/interactions/useTypeahead.native.ts": {
      removeImports("@base-ui/utils/shadowDom", "@base-ui/utils/empty");
      edits.push(
        kind(
          "import_statement",
          (node) =>
            node.field("source").text().slice(1, -1) === "../../../internals/composite/listIndex" &&
            node
              .findAll<"import_specifier">({ rule: { kind: "import_specifier" } })
              .some((specifier) => specifier.field("name").text() === "isListIndexDisabled"),
          "list-index helpers import",
        ).replace("import { isElementVisible } from '../../../internals/composite/listIndex';"),
      );
      replace("element?.matches(':disabled')", "element?.matches?.(':disabled')");
      replace(
        "disabledIndices == null || !isListIndexDisabled(EMPTY_ARRAY, index, disabledIndices)",
        "!(typeof disabledIndices === 'function' ? disabledIndices(index) : disabledIndices?.includes(index))",
      );
      for (const comment of root.findAll({ rule: { kind: "comment" } })) {
        if (
          [
            "Visibility and native disabled state are handled above",
            "`disabledIndices` (array/predicate)",
            "Consumers that don't pass `disabledIndices`",
            "item except native disabled elements",
          ].some((text) => comment.text().includes(text))
        ) {
          edits.push(comment.replace(""));
        }
      }
      const handler = find(
        "const onKeyDown = useStableCallback($CALLBACK);",
      ).getMatch<"arrow_function">("CALLBACK")!;
      after(
        handler
          .field("body")
          .children()
          .find((node) => node.is("{"))!,
        "\n    const key = event.key ?? event.nativeEvent.key;\n    if (typeof key !== 'string') { return; }",
      );
      root
        .findAll({ rule: { pattern: "event.key" } })
        .forEach((node) => edits.push(node.replace("key")));
      replace(
        "contains(currentDomReferenceElement, next) || contains(currentFloatingElement, next)",
        "next != null && typeof next === 'object' && (currentDomReferenceElement === next || currentDomReferenceElement?.contains?.(next) || currentFloatingElement?.contains?.(next))",
      );
      break;
    }
    case "menu/trigger/MenuTrigger.native.tsx": {
      after(
        importFrom("../../internals/useRenderElement"),
        `
import { NativeHardwareMenuTrigger } from '../../internals/NativeHardwareKeyScope.native';
import { menuOpeningKeys } from '../utils/nativeMenuHardware.native';`,
      );
      replace(
        "return <React.Fragment key={thisTriggerId}>{element}</React.Fragment>;",
        `return <NativeHardwareMenuTrigger
    key={thisTriggerId}
    targetRef={triggerElementRef}
    keys={disabled ? [] : store.context.virtualFocusRef
      ? isOpenedByThisTrigger ? ['Escape'] : []
      : menuOpeningKeys(rootContext?.orientation ?? 'vertical')}
    onKeyDown={(element?.props as React.HTMLAttributes<HTMLElement> | undefined)?.onKeyDown}
  >{element}</NativeHardwareMenuTrigger>;`,
      );
      removeImports(
        "@base-ui/utils/owner",
        "@base-ui/utils/shadowDom",
        "@base-ui/utils/useStableCallback",
        "../../utils/popups/interactions/safePolygon",
        "../../utils/getPseudoElementBounds",
        "../utils/findRootOwnerId",
        "../../utils/popups/useTriggerFocusGuards",
        "./useMixedToggleClickHandler",
        "../../utils/popups/focus/FocusGuard",
        "../utils/menuTreeEvents",
      );
      edits.push(variable("handleDocumentMouseUp").replace(""));
      edits.push(effect("React.useEffect", "doc.addEventListener('mouseup', $$$ARGS)").replace(""));
      replace("const allowMouseUpTriggerTimeout = useTimeout();");
      replace("const triggerRef = React.useRef<HTMLElement | null>(null);");
      after(
        importFrom("../../internals/reasons"),
        "\nimport { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';\nimport { resolveRenderedId } from '../../internals/resolveRenderedId';",
      );
      after(
        variable("thisTriggerId"),
        `
  const renderedTriggerId = resolveRenderedId(componentProps, thisTriggerId);
  const nativeTriggerLabel = React.useMemo(
    () => ({ owner: thisTriggerId, id: renderedTriggerId }),
    [thisTriggerId, renderedTriggerId],
  );`,
      );
      const forwardedData = find("useTriggerDataForwarding($ID, $REF, $STORE, $DATA)").getMatch(
        "DATA",
      )!;
      after(
        forwardedData.children().find((child) => child.is("{"))!,
        "\n      nativeTriggerLabel,",
      );
      replace(
        "[triggerRef, forwardedRef, buttonRef, registerTrigger, triggerElementRef]",
        "[forwardedRef, buttonRef, registerTrigger, triggerElementRef]",
      );
      replace(
        "const { handlePreFocusGuardFocus, handleFocusTargetFocus } = useTriggerFocusGuards($$$ARGS);",
      );
      edits.push(variable("mixedToggleHandlers").replace(""));
      const mixed = kind(
        "identifier",
        (node) => node.text() === "mixedToggleHandlers" && node.parent()?.is("array") === true,
        "mixed toggle props",
      );
      removeProperty(mixed);
      removeProperty(
        kind(
          "pair",
          (node) =>
            node.field("key").text() === "onMouseDown" &&
            node
              .field("value")
              .find({ rule: { pattern: "allowMouseUpTriggerTimeout.start($$$ARGS)" } }) !== null,
          "mouseup timeout handler",
        ),
      );
      removeProperty(prop("handleClose", "safePolygon($$$ARGS)"));
      after(
        prop("stickIfOpen", "parent.type === undefined ? stickIfOpen : false"),
        ", triggerElementRef",
      );
      replace(
        "useFocus(store, { enabled: !disabled && parentMenubarHasSubmenuOpen })",
        "useFocus(store, { enabled: !disabled && parentMenubarHasSubmenuOpen, triggerElementRef })",
      );
      const triggerProps = find("const props = [$$$PROPS];").find({
        rule: { kind: "array" },
      })!;
      for (const part of triggerProps.children()) {
        if (["rootTriggerProps", "filterTriggerProps"].includes(part.text())) {
          const name = part.text();
          edits.push(
            part.replace(
              `disabled ? { ...${name}, onKeyDown: undefined, onKeyUp: undefined } : ${name}`,
            ),
          );
        }
      }
      const composite = kind(
        "jsx_self_closing_element",
        (node) => node.field("name")?.text() === "CompositeItem",
        "menubar trigger item",
      );
      after(
        composite.field("name")!,
        ` metadata={{
          disabled,
          active: isOpenedByThisTrigger,
          onNavigationFocus: (event: React.KeyboardEvent) => {
            const trigger = triggerElementRef.current;
            if (parent.context.hasSubmenuOpen && trigger && !disabled && !isOpenedByThisTrigger) {
              store.setOpen(true, createChangeEventDetails(REASONS.triggerFocus, event.nativeEvent, trigger));
            }
          },
        }}`,
      );
      const focusGuards = kind(
        "if_statement",
        (node) =>
          node.field("condition").matches({ rule: { pattern: "(isOpenedByThisTrigger)" } }) &&
          node.field("consequence").find({ rule: { pattern: "<FocusGuard $$$ATTRS />" } }) !== null,
        "trigger focus guards",
      );
      edits.push(focusGuards.replace(""));
      break;
    }
    case "menu/submenu-trigger/MenuSubmenuTrigger.native.tsx": {
      after(
        importFrom("../../internals/useRenderElement"),
        "\nimport { hasNativeHardwareMenu } from '../../internals/NativeHardwareKeyScope.native';",
      );
      edits.push(
        prop("tabIndex", "parentVirtualFocus || !(open || highlighted) ? -1 : 0").replace(
          "tabIndex: hasNativeHardwareMenu && !parentVirtualFocus ? (disabled ? -1 : 0) : parentVirtualFocus || !(open || highlighted) ? -1 : 0",
        ),
      );
      removeImports(
        "@base-ui/utils/shadowDom",
        "@base-ui/utils/isElementDisabled",
        "@base-ui/utils/warn",
        "@base-ui/utils/safeReact",
        "../../utils/popups/interactions/safePolygon",
      );
      replace("const focusReturnedThroughGuardRef = React.useRef(false);");
      replace("const positionerElement = store.useState('positionerElement');");
      edits.push(
        effect(
          "useIsoLayoutEffect",
          "positionerElement.addEventListener('focusout', $$$ARGS)",
        ).replace(""),
      );
      replace("if (process.env.NODE_ENV !== 'production') { $$$BODY }");
      const focus = method("onFocus", "focusReturnedThroughGuardRef.current = false;");
      removeProperty(focus);
      removeProperty(prop("handleClose", "safePolygon($$$ARGS)"));
      after(prop("stickIfOpen", "openOnHover"), ", triggerElementRef");
      break;
    }
    case "menu/portal/MenuPortal.native.tsx": {
      after(
        importFrom("./MenuPortalContext"),
        `
import type { NativePortalContainer, PortalContextBridge } from '../../utils/popups/portal/NativePortalHost.native';
import { useDirection } from '../../internals/direction-context/DirectionContext';
import { useNativeMenuPortalHardware } from '../utils/nativeMenuHardware.native';
import { useNativeMenuPortalBridge } from './useNativeMenuPortalBridge.native';`,
      );
      replace(
        "const { store, parent } = useMenuRootContext();",
        "const { store, orientation, virtualFocus } = useMenuRootContext();",
      );
      after(
        find("const mounted = store.useState('mounted');"),
        `
  const modal = store.useState('modal');
  const parent = store.useState('parent');
  const disabled = store.useState('disabled');
  const direction = useDirection();
  const hardwareMenu = useNativeMenuPortalHardware(store, !disabled && !virtualFocus && (parent.type === undefined || parent.type === 'menu'), orientation, direction === 'rtl');
  const reason = store.useState('lastOpenChangeReason');
  const isModal = modal && parent.type === 'context-menu' && reason !== 'trigger-hover';
  const bridge = useNativeMenuPortalBridge(keepMounted);`,
      );
      edits.push(variable("portalOwnerRole").replace(""));
      replace(
        "<FloatingPortal ref={forwardedRef} {...portalProps} portalOwnerRole={portalOwnerRole} />",
        "<FloatingPortal ref={forwardedRef} {...portalProps} store={store} hidden={!mounted} modal={isModal} bridge={bridge} hardwareMenu={hardwareMenu} />",
      );
      const container = kind(
        "property_signature",
        (node) => node.field("name").text() === "container",
        "portal container",
      );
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
    case "menu/positioner/MenuPositioner.native.tsx": {
      // The portal supplies a full-screen layer. Keep pointer events on its backdrop rather
      // than applying web inert/cutout attributes to native hosts.
      removeImports("@base-ui/utils/inertValue");
      after(
        importFrom("./MenuPositionerContext"),
        "\nimport { nativeMenuOrigin } from '../utils/nativeMenuAnchor.native';",
      );
      replace(
        "let anchor = componentProps.anchor;",
        "let anchor = componentProps.anchor ?? (domReference == null && parent.type !== 'context-menu' ? nativeMenuOrigin : undefined);",
      );
      after(
        prop("positionMethod", "contextMenuContext ? $FIXED : $PROP"),
        `,
      disableAnchorTracking: componentProps.disableAnchorTracking ??
        (anchor === nativeMenuOrigin || (contextMenu && anchor === contextMenuContext?.anchor))`,
      );
      const inert = kind(
        "jsx_attribute",
        (node) =>
          node
            .children()
            .some((child) => child.is("property_identifier") && child.text() === "inert"),
        "backdrop inert attribute",
      );
      edits.push(inert.replace("hidden={!open}"));
      break;
    }
    case "menu/popup/MenuPopup.native.tsx": {
      after(
        importFrom("../../internals/useRenderElement"),
        "\nimport { useNativeMenuDefaultInitialFocus } from '../utils/nativeMenuHardware.native';\nimport { hasNativeHardwareMenu } from '../../internals/NativeHardwareKeyScope.native';",
      );
      const manager = kind(
        "jsx_opening_element",
        (node) => node.field("name").text() === "FloatingFocusManager",
        "Menu FocusManager",
      );
      after(
        manager.field("name"),
        "\n      restoreOnUnmount={hasNativeHardwareMenu && Boolean(store.context.virtualFocusRef)}",
      );
      after(
        find("const listElement = store.useState('listElement');"),
        "\n  useNativeMenuDefaultInitialFocus(store, initialFocusProp === undefined || initialFocusProp === true);",
      );
      after(
        importFrom("../../internals/useRenderElement"),
        "\nimport { nativeListHost, useNativeListViewport } from '../../utils/popups/viewport/nativeListViewport.native';",
      );
      after(
        find("const listElement = store.useState('listElement');"),
        "\n  const viewport = useNativeListViewport(store, true);",
      );
      const render = find("useRenderElement('div', componentProps, $OPTIONS)");
      const tag = render
        .field("arguments")
        .children()
        .find((node) => node.is("string"))!;
      edits.push(tag.replace("nativeListHost(style)"));
      replace(
        "[forwardedRef, store.context.popupRef, setPopupElement, registerIdRef]",
        "[forwardedRef, store.context.popupRef, setPopupElement, registerIdRef, viewport.ref]",
      );
      const hover = find("useHoverPopupInteraction(store, $$$ARGS);");
      edits.push(hover.replace(`const nativeHoverProps = ${hover.text()}`));
      const props = kind(
        "identifier",
        (node) => node.text() === "popupProps" && node.parent()?.is("array") === true,
        "popup render props",
      );
      edits.push(props.replace("viewport.props, popupProps, nativeHoverProps"));
      replace(
        "const activeTriggerId = store.useState('activeTriggerId');",
        "const activeTriggerId = store.useState('activeTriggerLabelId');",
      );
      replace(
        "resolvePopupLabel(componentProps, activeTriggerElement, activeTriggerId)",
        "resolvePopupLabel(componentProps, null, activeTriggerId)",
      );
      replace("getDisabledMountTransitionStyles(transitionStatus)", "undefined");
      removeImports("../../internals/getDisabledMountTransitionStyles");
      break;
    }
    case "menu/list/MenuList.native.tsx": {
      after(
        importFrom("../../internals/resolvePopupLabel"),
        "\nimport { useNativeMenuListKeyDown } from '../utils/nativeMenuHardware.native';",
      );
      after(
        importFrom("../../internals/resolvePopupLabel"),
        "\nimport { resolveRenderedId } from '../../internals/resolveRenderedId';\nimport { useStableCallback } from '@base-ui/utils/useStableCallback';\nimport { nativeListHost, useNativeListViewport } from '../../utils/popups/viewport/nativeListViewport.native';",
      );
      after(
        find("const { store, orientation } = useMenuRootContext();"),
        "\n  const viewport = useNativeListViewport(store, true);",
      );
      const render = find("useRenderElement('div', componentProps, $OPTIONS)");
      const menuListReturn = render.parent()!;
      after(
        menuListReturn,
        "\n  useNativeMenuListKeyDown(store, (element.props as React.HTMLAttributes<HTMLElement>).onKeyDown);\n  return element;",
      );
      edits.push({
        startPos: menuListReturn.range().start.index,
        endPos: render.range().start.index,
        insertedText: "const element = ",
      });
      const tag = render
        .field("arguments")
        .children()
        .find((node) => node.is("string"))!;
      edits.push(tag.replace("nativeListHost(style)"));
      replace("[forwardedRef, setListElement]", "[forwardedRef, setListElement, viewport.ref]");
      const props = prop("props", "[$$$ARGS]");
      after(props.field("value").children()[0], "viewport.props, ");
      replace("const activeTriggerElement = store.useState('activeTriggerElement');");
      replace(
        "const activeTriggerId = store.useState('activeTriggerId');",
        "const activeTriggerId = store.useState('activeTriggerLabelId');",
      );
      replace(
        "resolvePopupLabel(componentProps, activeTriggerElement, activeTriggerId)",
        "resolvePopupLabel(componentProps, null, activeTriggerId)",
      );
      replace("const setListElement = store.useStateSetter('listElement');");
      replace(
        "const id = useBaseUiId(idProp);",
        `const id = resolveRenderedId(componentProps, useBaseUiId(idProp));
  const setListElement = useStableCallback((node: HTMLElement | null) => {
    store.update({ listElement: node, listNativeId: node ? id : undefined });
  });`,
      );
      replace("store.notifyAll();", "store.set('listNativeId', id);");
      break;
    }
    case "menu/store/MenuStore.native.ts": {
      after(
        importFrom("../../internals/reasons"),
        "\nimport { nativePopupItemMetadata } from '../../utils/popups/interactions/nativePopupItemMetadata.native';\nimport { isNativeMenuKeyboardPress } from '../utils/useNativeMenuOpenMethod.native';",
      );
      removeImports("../../utils/isKeyboardOpen");
      removeProperty(
        kind(
          "import_specifier",
          (node) => node.field("name").text() === "getPressPopupInstantType",
          "press popup instant helper import",
        ),
      );
      after(
        find("let instantType: State<Payload>['instantType'];"),
        "\n    const keyboardPress = (reason === REASONS.triggerPress || reason === REASONS.itemPress) && isNativeMenuKeyboardPress(nativeEvent);",
      );
      replace(
        "getPressPopupInstantType(nextOpen, reason, nativeEvent)",
        "keyboardPress ? 'click' : !nextOpen && (reason === REASONS.escapeKey || reason == null) ? 'dismiss' : undefined",
      );
      replace(
        "isKeyboardOpen(reason, nativeEvent)",
        "(reason === REASONS.listNavigation || keyboardPress)",
      );
      after(
        kind(
          "property_signature",
          (node) => node.field("name").text() === "listElement",
          "list element state",
        ),
        `;
  listNativeId: string | undefined;
  nativeTriggerLabel: { owner: string | undefined; id: string | undefined } | undefined`,
      );
      after(
        prop("listElement", "null"),
        ", listNativeId: undefined, nativeTriggerLabel: undefined",
      );
      after(
        prop("listElement", "(state: State<unknown>) => state.listElement"),
        `,
  activeTriggerLabelId: (state: State<unknown>) => {
    const activeId = popupStoreSelectors.activeTriggerId(state);
    const label = state.nativeTriggerLabel;
    return label?.owner === activeId ? (label?.id ?? activeId) : activeId;
  }`,
      );
      replace("state.listElement?.id || popupId", "state.listNativeId || popupId");
      after(
        prop("highlightedItemId", "$SELECTOR"),
        ",\n  highlightedItem: (state: State<unknown>) => state.highlightedItem",
      );
      replace(
        "state.highlightedItem?.id || undefined",
        "state.highlightedItem && nativePopupItemMetadata.get(state.highlightedItem)?.id",
      );
      break;
    }
    case "menu/root/MenuRoot.native.tsx": {
      edits.push(
        importFrom("../../utils/popups/interactions/useOpenInteractionType").replace(
          "import { useNativeMenuOpenMethod as useOpenInteractionType } from '../utils/useNativeMenuOpenMethod.native';",
        ),
      );
      after(
        importFrom("../../utils/popups/interactions/useOpenInteractionType"),
        "\nimport { useSettledNativeMenuHighlight } from '../utils/useSettledNativeMenuHighlight.native';",
      );
      replace(
        "getHighlightReason(event)",
        "typeof event?.type === 'string' ? getHighlightReason(event) : REASONS.none",
      );
      after(
        importFrom("../../internals/reasons"),
        `
import { refreshNativeListViewport } from '../../utils/popups/viewport/nativeListViewport.native';
import { setNativeListPointerHighlight, useNativeListHighlightScroll } from '../../utils/popups/viewport/useNativeListHighlightScroll.native';
import { hasNativeHardwareMenu } from '../../internals/NativeHardwareKeyScope.native';
import { isDisabledNativeMenuItem, nativeMenuHardwareState, requestNativeMenuItemFocus } from '../utils/nativeMenuHardware.native';`,
      );
      after(
        find("const activeIndex = store.useState('activeIndex');"),
        `
  useNativeListHighlightScroll(store, open, activeIndex, () => ({
    list: store.state.listElement ?? store.context.popupRef.current,
    boundary: store.context.popupRef.current,
    input: store.context.virtualFocusRef?.current ?? null,
    item: store.context.itemDomElements.current[store.state.activeIndex ?? -1] ?? null,
  }));`,
      );
      after(
        variable("syncHighlightedItem"),
        "\n  const syncHighlightedItem = useSettledNativeMenuHighlight(store, virtualFocus, flushHighlightedItem);",
      );
      const highlightSync = kind(
        "variable_declarator",
        (node) => node.field("name").text() === "syncHighlightedItem",
        "highlight sync declaration",
      );
      edits.push(highlightSync.field("name").replace("flushHighlightedItem"));
      after(
        find("const direction = useDirection();"),
        "\n  const hardwareMenu = hasNativeHardwareMenu && !disabled && !virtualFocus && (parent.type === undefined || parent.type === 'menu');",
      );
      edits.push(
        prop("disabledIndices", "EMPTY_ARRAY")
          .replace(`disabledIndices: hardwareMenu || (virtualFocus && hasNativeHardwareMenu)
      ? (index) => isDisabledNativeMenuItem(store.context.itemDomElements.current[index])
      : EMPTY_ARRAY,
    nativeInitialItem: hardwareMenu ? nativeMenuHardwareState(store) : undefined`),
      );
      after(
        find(
          "store.setActiveIndex(nextActiveIndex, getHighlightReason(event), event?.nativeEvent);",
        ),
        "\n      if (hardwareMenu) requestNativeMenuItemFocus(store, nextActiveIndex, event);",
      );
      after(
        find("const index = store.state.activeIndex;"),
        "\n    if (hardwareMenu) nativeMenuHardwareState(store).refresh();",
      );
      after(
        find("const { highlightReason, highlightEvent } = store.context;"),
        `
    setNativeListPointerHighlight(store, highlightReason === REASONS.pointer ? item ?? null : null);
    refreshNativeListViewport(store);`,
      );
      after(
        variable("openTriggerProps"),
        "\n  const triggerNavigationKeyDown = listNavigation.trigger?.onKeyDown;",
      );
      replace(
        "mergeProps(listNavigation.trigger, dismiss.trigger, interactionTypeProps)",
        "mergeProps({ onKeyDown: triggerNavigationKeyDown }, dismiss.trigger, interactionTypeProps)",
      );
      replace(
        "[listNavigation.trigger, dismiss.trigger, interactionTypeProps]",
        "[triggerNavigationKeyDown, dismiss.trigger, interactionTypeProps]",
      );
      for (const node of root.findAll<"method_definition">({
        rule: { kind: "method_definition" },
      })) {
        if (node.field("name").text() === "onMouseMove") {
          edits.push(node.field("name").replace("onPointerMove"));
        }
      }
      // A native long press already suppresses the release press.
      replace(
        "const allowOutsidePressDismissalRef = React.useRef(parent.type !== 'context-menu');",
      );
      replace("const allowOutsidePressDismissalTimeout = useTimeout();");
      removeImports("@base-ui/utils/useTimeout");
      const outside = method("outsidePress", "allowOutsidePressDismissalRef.current");
      removeProperty(outside);
      replace("if (parent.type !== 'context-menu') { return; }");
      replace("if (!open) { allowOutsidePressDismissalTimeout.clear(); $$$BODY }");
      replace("allowOutsidePressDismissalTimeout.start(500, $CALLBACK);");
      replace("[allowOutsidePressDismissalTimeout, open, parent.type, store]", "[open, store]");
      // Read the parent menu's orientation even before its positioning snapshot is published.
      edits.push(
        prop(
          "parentOrientation",
          "parent.type === 'menubar' ? parent.context.orientation : $OTHER",
        ).replace(
          "parentOrientation: parent.type === 'menubar' ? parent.context.orientation : parentMenuStore?.context.orientation",
        ),
      );
      break;
    }
    case "menu/backdrop/MenuBackdrop.native.tsx": {
      after(
        importFrom("../../internals/useRenderElement"),
        `
import { NativeBackdropStyle, useNativeBackdropProps } from '../../utils/popups/InternalBackdrop.native';`,
      );
      after(
        find("const open = store.useState('open');"),
        "\n  const backdropProps = useNativeBackdropProps(store);",
      );
      edits.push(
        kind(
          "pair",
          (node) =>
            node.field("key").text() === "style" &&
            node
              .field("value")
              .children()
              .some(
                (child) => child.is("pair") && child.field("key").text() === "WebkitUserSelect",
              ),
          "backdrop styles",
        ).replace(`style: NativeBackdropStyle,
        pointerEvents: open && lastOpenChangeReason !== REASONS.triggerHover ? 'auto' : 'none',
        ...(open ? backdropProps : undefined)`),
      );
      break;
    }
    case "context-menu/root/ContextMenuRoot.native.tsx": {
      after(
        importFrom("./ContextMenuRootContext"),
        "\nimport { nativeMenuOrigin } from '../../menu/utils/nativeMenuAnchor.native';",
      );
      replace(
        "React.useState<ContextMenuRootContext['anchor']>($ANCHOR)",
        "React.useState<ContextMenuRootContext['anchor']>(nativeMenuOrigin)",
      );
      break;
    }
    case "context-menu/trigger/ContextMenuTrigger.native.tsx": {
      removeImports(
        "@base-ui/utils/addEventListener",
        "@base-ui/utils/owner",
        "@base-ui/utils/useTimeout",
        "@base-ui/utils/shadowDom",
        "../../utils/popups/event",
        "../../internals/createBaseUIEventDetails",
        "../../internals/reasons",
        "../../menu/utils/findRootOwnerId",
      );
      after(
        importFrom("../../internals/useRenderElement"),
        "\nimport { useNativeContextMenuTrigger } from './useNativeContextMenuTrigger.native';\nimport type { PressableProps, View } from 'react-native';",
      );
      const triggerProps = kind(
        "generic_type",
        (node) => node.field("name").text() === "BaseUIComponentProps",
        "context menu trigger render props",
      );
      edits.push(
        triggerProps.replace(
          "BaseUIComponentProps<'div', ContextMenuTriggerState, React.ComponentPropsWithRef<typeof View> & Pick<PressableProps, 'onLongPress' | 'delayLongPress'>>",
        ),
      );
      replace("const LONG_PRESS_DELAY = 500;");
      const context = kind(
        "variable_declarator",
        (node) =>
          node.field("value")?.matches({ rule: { pattern: "useContextMenuRootContext(false)" } }) ??
          false,
        "context menu context",
      ).parent()!;
      edits.push(context.replace("const context = useContextMenuRootContext(false);"));
      const first = variable("triggerRef");
      const last = effect(
        "React.useEffect",
        "addEventListener(doc, 'contextmenu', handleDocumentContextMenu)",
      );
      edits.push({
        startPos: first.range().start.index,
        endPos: last.range().end.index,
        insertedText:
          "const { triggerRef, triggerProps } = useNativeContextMenuTrigger(store, context, disabled);",
      });
      const renderProps = prop(
        "props",
        "[{ onContextMenu: handleContextMenu, $$$HANDLERS }, $$$PROPS]",
      );
      edits.push(renderProps.replace("props: [triggerProps, elementProps]"));
      break;
    }
  }

  return edits.length ? root.commitEdits(edits) : undefined;
}
