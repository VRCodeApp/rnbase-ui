import { requireNode, definePatch } from "#patch";

import { createSelectsEdits } from "#selects";
export default definePatch({
  native: (root, file) => {
    const {
      edits,
      one,
      kind,
      find,
      replace,
      from,
      removeImports,
      after,
      property,
      pair,
      removeBinding,
    } = createSelectsEdits(root, file);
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
import { focusNativeHardwareMenuTarget, NativePopupViewFocusContext } from '../../internals/NativeHardwareKeyScope.native';
import { getNativeFocusTarget, NativeOverlayFocusContext } from '../../utils/popups/focus/NativeOverlayFocusContext.native';
import { nativeSelectPointerIndex, normalizeSelectKeyEvent, selectItemDisabled, selectHighlightReason, selectPopupContains, useNativeSelectOpenMethod, useSettledNativeSelectHighlight } from '../utils/nativeSelect.native';`,
    );
    edits.push(from("../../utils/getHighlightReason").replace(""));
    // SelectTrigger owns the opening pointer and its release, including drag selection.
    edits.push(pair("event", "'mousedown'").field("value").replace("'click'"));
    const popupRoot = find("const { store, open } = useSingleAnchorPopupRoot($$$ARGS);");
    edits.push({
      startPos: popupRoot.range().start.index,
      endPos: popupRoot.range().start.index,
      insertedText: `const popupActionsRef = React.useRef<SelectRootActions>(null);
  const focusPopupView = React.useContext(NativePopupViewFocusContext);
  const focusScope = React.useContext(NativeOverlayFocusContext);
  `,
    });
    edits.push(
      one(
        popupRoot
          .findAll({ rule: { kind: "shorthand_property_identifier" } })
          .filter((node) => node.text() === "actionsRef"),
        "popup root actionsRef",
      ).replace("actionsRef: popupActionsRef"),
    );
    after(
      popupRoot,
      `
  React.useImperativeHandle(actionsRef, () => ({
    close() {
      popupActionsRef.current?.close();
    },
    unmount() {
      if (!store.select('open')) {
        // A closed trigger can cache its options for typeahead, even after the exit finishes.
        store.set('forceMounted', false);
      }
      popupActionsRef.current?.unmount();
    },
  }), [store]);
  useIsoLayoutEffect(() => {
    if (open) {
      store.set('forceMounted', true);
    } else {
      nativeSelectPointerIndex.delete(store);
    }
  }, [open, store]);`,
    );
    replace("const ref = useMergedRefs(inputRef, validation.inputRef);");
    replace("const hiddenInputName = multiple ? undefined : name;");
    replace("const hiddenInputs = React.useMemo($FN, $DEPS);");
    after(pair("highlightedItem", "undefined"), ",\n          typing: false");
    replace(
      "typingRef.current = typing;",
      "typingRef.current = typing;\n      store.set('typing', typing);",
    );
    replace("const handleScrollArrowVisibility = useStableCallback($FN);");
    replace(
      "store.useContextCallback('handleScrollArrowVisibility', handleScrollArrowVisibility);",
    );
    replace(
      "isElementDisabled(listRef.current[index])",
      "selectItemDisabled(listRef.current[index])",
    );
    replace("getHighlightReason(event)", "selectHighlightReason(event)");
    replace(
      "highlightEventRef.current = event?.nativeEvent;",
      `highlightEventRef.current = event?.nativeEvent === store.context.openEvent ? undefined : event?.nativeEvent;
        if (nextActiveIndex !== null && selectHighlightReason(event?.nativeEvent) === REASONS.pointer) {
          nativeSelectPointerIndex.set(store, nextActiveIndex);
        } else {
          nativeSelectPointerIndex.delete(store);
        }`,
    );
    replace(
      "highlightEventRef.current = event.nativeEvent;",
      "nativeSelectPointerIndex.delete(store);\n          highlightEventRef.current = event.nativeEvent;",
    );
    replace("nextActiveIndex === null && !open", "!store.select('open')");
    replace(
      "filterable ? keyboardOpen || navigationSelectedIndex !== null : undefined",
      "filterable ? keyboardOpen || navigationSelectedIndex !== null : keyboardOpen || undefined",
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
    after(
      pair("focusItemOnHover", "highlightItemOnHover"),
      `,\n    closeOnTab: true,
    deferInitialNavigation: filterable && !navigateFromSelected,
    focusItemFallback: focusPopupView ?? undefined,
    focusOnPointerLeave: filterable ? undefined : () => {
      const focused = getNativeFocusTarget(focusScope?.current.focused);
      if (focused && !selectPopupContains(store, focused)) return;
      const popup = popupRef.current;
      const viewport = store.select('listElement') ?? popup;
      if (viewport && (focusPopupView?.(viewport) || focusNativeHardwareMenuTarget(viewport))) return;
      popup?.focus();
    }`,
    );
    replace(
      "const openTriggerProps = React.useMemo($FN, $DEPS);",
      `const triggerNavigationKeyDown = listNavigation.trigger?.onKeyDown;
  const openTriggerProps = React.useMemo(
    () => triggerNavigationKeyDown ? { onKeyDown: triggerNavigationKeyDown } : EMPTY_OBJECT,
    [triggerNavigationKeyDown],
  );`,
    );
    removeImports("../../utils/popups/interactions/useOpenInteractionType");
    replace(
      "useOpenInteractionType(open)",
      `useNativeSelectOpenMethod(store, open, (index, event) => {
      if (!highlightItemOnHover || index === store.state.activeIndex || (index === null && resetOnPointerLeave === false)) return;
      highlightEventRef.current = event;
      if (index === null) nativeSelectPointerIndex.delete(store);
      else nativeSelectPointerIndex.set(store, index);
      store.set('activeIndex', index);
    })`,
    );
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
      requireNode(property("inputRef").field("type"), "type").replace(
        ": React.Ref<import('react-native').View> | undefined",
      ),
    );
    const itemsType = requireNode(property("items").field("type"), "items type");
    const choice = one(itemsType.findAll({ rule: { kind: "object_type" } }), "labeled item type");
    edits.push(choice.replace("{ label: React.ReactNode; value: any; disabled?: boolean }"));
    const hintDoc = property("autoComplete").prev();
    if (!hintDoc?.is("comment") || !hintDoc.text().includes("autofill")) {
      throw new Error(`Native select patch drift in ${file}: expected autofill hint documentation`);
    }
    edits.push(
      hintDoc.replace(`/**
   * Android autofill hint for a stock Select.Trigger with a configured items catalog.
   * List autofill is available for single selection on Android API 26 and later.
   */`),
    );
    removeBinding("setValidityData", "useFieldRootContext()");
    after(
      pair("itemRoot", "{ props: EMPTY_OBJECT, multiple, disabled, readOnly, isItemEqualToValue }"),
      ",\n          autoComplete",
    );
    after(pair("openMethod", "renderedOpenMethod"), ",\n    autoComplete");
    edits.push(
      from("../../internals/resolveValueLabel", "stringifyAsValue").replace(
        "import { stringifyAsValue } from '../../internals/resolveValueLabel';",
      ),
    );
    const input = kind(
      "jsx_self_closing_element",
      (node) =>
        node.field("name")?.text() === "input" &&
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
      ",\n          listId: undefined, popupNativeId: undefined, triggerId: undefined, nativeLabel: undefined, popupScrollOffset: 0, popupScrollRemaining: 0",
    );
    for (const call of ["mergedTriggerProps", "popupProps"]) {
      const declaration = find(`const ${call} = React.useMemo($FN, $DEPS);`);
      const merge = declaration.find({ rule: { pattern: "mergeProps($$$PROPS)" } });
      edits.push(merge!.replace(`normalizeSelectKeyEvent(${merge!.text()})`));
    }
    return root.commitEdits(edits);
  },
});
