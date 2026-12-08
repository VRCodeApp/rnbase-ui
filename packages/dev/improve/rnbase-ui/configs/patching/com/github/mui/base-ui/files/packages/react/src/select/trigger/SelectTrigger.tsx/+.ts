import type { Edit } from "#patch";
import type { Node } from "#patch";
import { requireNode, definePatch } from "#patch";

import { createSelectsEdits } from "#selects";
const selectTrigger = "select/trigger/SelectTrigger.tsx";

const prepareTypeahead = (flush: string) => `onKeyDown(event) {
        if (
          timeoutFocus.isStarted() &&
          !store.state.mounted &&
          !store.state.forceMounted &&
          !disabled &&
          !readOnly &&
          !store.state.multiple &&
          event.key.length === 1 &&
          event.key !== ' ' &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.altKey
        ) {
          timeoutFocus.clear();
          ${flush}(() => store.set('forceMounted', true));
        }
      }`;

function patchSelectTriggerFocus(
  root: Node,
  file: string,
  edits: Edit[],
  uniqueName: (name: string) => string,
) {
  if (file !== selectTrigger) return undefined;

  const [timer, duplicate] = root.findAll({
    rule: { pattern: "timeoutFocus.start(0, () => { store.set('forceMounted', true); })" },
  });
  const focus = timer?.parent()?.parent()?.parent();
  if (!focus?.is("method_definition") || focus.field("name")?.text() !== "onFocus" || duplicate) {
    throw new Error(
      `Select trigger typeahead patch drift in ${file}: expected the focus mount timer`,
    );
  }

  const [keydown, extraKeydown] =
    focus
      .parent()
      ?.children()
      .filter(
        (node) => node.is("method_definition") && node.field("name")?.text() === "onKeyDown",
      ) ?? [];
  if (keydown) {
    if (
      !extraKeydown &&
      keydown.matches({
        rule: {
          pattern: {
            context: `({ ${prepareTypeahead("$FLUSH")} })`,
            selector: "method_definition",
          },
        },
        constraints: { FLUSH: { regex: "^flushSync(_[0-9]+)?$" } },
      })
    ) {
      return undefined;
    }
    throw new Error(`Select trigger typeahead patch drift in ${file}: unexpected keydown handler`);
  }

  // Preserve deferred registration on pointer focus. If a character arrives first, commit
  // the options before mergeProps calls the root's typeahead handler for that same key.
  const flush = uniqueName("flushSync");
  const end = focus.range().end.index;
  edits.push({ startPos: end, endPos: end, insertedText: `,\n      ${prepareTypeahead(flush)}` });
  const specifier = flush === "flushSync" ? flush : `flushSync as ${flush}`;
  return `import { ${specifier} } from "../../rn-react-dom";`;
}
export default definePatch({
  shared(root, file, context) {
    const declaration = patchSelectTriggerFocus(root, file, context.edits, context.uniqueName);
    if (declaration) context.declarations.push(declaration);
  },
  native: (root, file) => {
    const { edits, find, replace, from, removeImports, after, method, pair } = createSelectsEdits(
      root,
      file,
    );
    removeImports(
      "@base-ui/utils/owner",
      "@base-ui/utils/useTimeout",
      "@base-ui/utils/useValueAsRef",
      "@base-ui/utils/shadowDom",
      "../../utils/getPseudoElementBounds",
      "../../utils/popups/element",
    );
    after(
      from("react"),
      `
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { hasNativeFilterTrigger, hasNativeMenuTab, isNativeFieldInvalid, NativeHardwareViewTarget } from '../../internals/NativeHardwareKeyScope.native';
import { useNativeLabelAction } from '../../internals/labelable-provider/NativeLabelContext.native';
import { resolveRenderedId } from '../../internals/resolveRenderedId';
import { NativePortalDestinationContext } from '../../utils/popups/portal/NativePortalHost.native';
import { hasNativeSelectAutofill, NativeSelectAutofill, nativeSelectInputMethod, selectPopupContains, useNativeSelectBlurTarget, isNativeSelectOpeningMouse, releaseNativeSelectMouseTrigger, resetNativeSelectMouse, startNativeSelectMouse, startNativeSelectResponderDrag, useNativeSelectTouchScrollLock } from '../utils/nativeSelect.native';`,
    );
    after(
      pair("native", "nativeButton"),
      ", androidStockSpaceClick: nativeButton && !render ? 'non-composite' : undefined",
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
  const resolveBlurTarget = useNativeSelectBlurTarget();
  const touchScrollLockProps = useNativeSelectTouchScrollLock(store);
  // A \`<label>\` forwards its click to its button, which opens the list. A label that is not native
  // only focuses the trigger.
  const fieldLabel = useNativeLabelAction(id, !disabled, (event: any) => {
    if (!store.select('open')) {
      store.setOpen(true, createChangeEventDetails(
        REASONS.triggerPress, event.nativeEvent, (triggerRef.current ?? undefined) as any));
    }
  }, triggerRef);
  const destination = React.useContext(NativePortalDestinationContext);
  useIsoLayoutEffect(() => () => resetNativeSelectMouse(store), [store, destination]);
  useIsoLayoutEffect(() => {
    if (open) return () => resetNativeSelectMouse(store, true);
    return undefined;
  }, [store, open]);`,
    );
    replace(
      "const props = validation.getValidationProps(disabled, mergedProps);",
      `
  const props = validation.getValidationProps(disabled,
    touchScrollLockProps ? mergeProps(mergedProps, touchScrollLockProps) : mergedProps);
  if (hasNativeSelectAutofill && !render && typeof props.children !== 'function') {
    props.children = <>{props.children}<NativeSelectAutofill triggerRef={triggerRef} disabled={disabled} /></>;
  }`,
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
      method("onFocus").replace(`onFocus(event) {
        setFocused(true);
        if (open && store.context.alignItemWithTriggerActiveRef.current && !isNativeSelectOpeningMouse(store)) {
          store.setOpen(false, createChangeEventDetails(REASONS.none, event.nativeEvent));
        }
        store.set('forceMounted', true);
      }`),
    );
    edits.push(
      method("onBlur").replace(`onBlur(event) {
        resolveBlurTarget(event, (target) => {
          if ((target != null && target === triggerRef.current) || selectPopupContains(store, target)) return;
          if (target == null && isNativeSelectOpeningMouse(store)) return;
          setTouched(true);
          setFocused(false);
          if (validationMode === 'onBlur') validation.commit(value);
        });
      }`),
    );
    edits.push(
      method("onMouseDown").replace(`onTouchStart(event) {
        startNativeSelectResponderDrag(store, event, disabled);
      },
      onPointerDown(event) {
        nativeSelectInputMethod.set(store, event.nativeEvent.pointerType);
        startNativeSelectMouse(store, event, disabled, destination);
      },
      onPointerUp(event) {
        releaseNativeSelectMouseTrigger(store, event);
      },
      onPointerCancel(event) {
        releaseNativeSelectMouseTrigger(store, event, true);
      }`),
    );
    const triggerProps = find("mergeProps<'button'>(triggerProps, $$$ARGS)").field("arguments");
    const render = find("useRenderElement('button', componentProps, $OPTIONS)");
    edits.push(
      requireNode(render.parent(), "trigger return").replace(`const element = ${render.text()};
  const tabAnchor = hasNativeMenuTab && !store.context.filterable;
  const filterTrigger = hasNativeFilterTrigger && store.context.filterable;
  if (!tabAnchor && !filterTrigger) return element;
  return <NativeHardwareViewTarget targetRef={triggerRef}
    viewContentInvalid={isNativeFieldInvalid(element)}
    keys={(tabAnchor || (filterTrigger && !readOnly)) && !open && !disabled ? ['ArrowUp', 'ArrowDown'] : []} menuFocus={tabAnchor}
    imperativeFocus={nativeButton && !render && !disabled && !componentProps.hidden}
    filterTrigger={filterTrigger && open && !disabled && !readOnly}
    onKeyDown={(element?.props as React.HTMLAttributes<HTMLElement> | undefined)?.onKeyDown}
  >{element}</NativeHardwareViewTarget>;`),
    );
    for (const part of requireNode(triggerProps, "triggerProps").children()) {
      if (["triggerProps", "filterTriggerProps"].includes(part.text())) {
        const name = part.text();
        edits.push(
          part.replace(
            `disabled ? { ...${name}, onKeyDown: undefined, onKeyUp: undefined } : ${name}`,
          ),
        );
      }
    }
    return root.commitEdits(edits);
  },
});
