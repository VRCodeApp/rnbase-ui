import { definePatch } from "#patch";

import { createMenusEdits } from "#menus";
export default definePatch({
  native: (root, file) => {
    const { edits, find, replace, importFrom, removeImports, after, prop, method } =
      createMenusEdits(root, file);
    removeImports("@base-ui/utils/owner", "@base-ui/utils/shadowDom");
    after(
      importFrom("react"),
      `
import { TextInput } from 'react-native';
import { isRefocusingOwner } from '../../filter-dropdown/utils/refocusOwner';
import { getPreviousNativeOverlayFocus } from '../../utils/popups/focus/NativeOverlayFocusContext.native';
import { REASONS } from '../../internals/reasons';
import type { TextInputKeyPressEvent, TextInputSelectionChangeEvent, TextInputSubmitEditingEvent } from 'react-native';
import { isNativeEventPrevented } from '../../internals/nativeEventPrevented.native';
import { dispatchNativeHardwareEscape as dispatchNativePopupKey } from '../../utils/popups/portal/NativeOverlayLayer.native';
import { useNativeFilterItemName } from '../../filter-dropdown/item/nativeFilterItemName.native';
import type { NativeFilterComposition } from '../../filter-dropdown/input/FilterDropdownInput';
import { getNativeHardwareTextInput, NativeHardwareInput } from '../../internals/NativeHardwareKeyScope.native';
import { useDirection } from '../../internals/direction-context/DirectionContext';
import { nativeMenuItems } from '../item/useNativeMenuItemProps.native';
import { nativeMenuHoverParents, nativeMenuInputKeys, nativeMenuInputSelections, nativeMenuKeyEvent } from './nativeMenuInput.native';`,
    );
    replace(
      "activeElement(ownerDocument(input)) === input",
      "TextInput.State.currentlyFocusedInput() as unknown === input",
    );
    edits.push(
      method("onBlur", "store.set('inputFocused', false)").replace(`onBlur(event) {
        nativeMenuHoverParents.delete(event.currentTarget);
        store.set('inputFocused', false);
      }`),
    );
    edits.push(
      method("onFocus", "store.set('inputFocused', true)").replace(`onFocus(event) {
        store.set('inputFocused', true);
        const previous = getPreviousNativeOverlayFocus(event);
        // Native key replay can request focus before its updated highlight is committed.
        if (
          previous &&
          autoHighlight !== 'always' &&
          !isRefocusingOwner() &&
          store.select('highlightedItem') === previous
        ) {
          store.setActiveIndex(null, REASONS.none);
        }
      }`),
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
  const { autoHighlight, setKeyboardModality } = useFilterDropdownRootContext();
  const open = store.useState('open');
  const retainExit = store.useState('preventUnmountingOnClose');
  const heldEditor = !open && retainExit;
  const disabled = store.useState('disabled');
  const activeItem = store.useState('highlightedItem');
  const activeItemName = useNativeFilterItemName(open ? activeItem : undefined);
  const direction = useDirection();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const nativeCompositionRef = React.useRef<NativeFilterComposition | null>(null);
  const [selection, setSelection] = React.useState<{ start: number; end: number }>();
  const caret = selection?.start === selection?.end ? selection?.start ?? value.length : null;
  const allowEditing = !disabled && !componentProps.disabled && !componentProps.readOnly &&
    componentProps.editable !== false;
  const hardwareKeys = open && allowEditing
    ? nativeMenuInputKeys({
        orientation,
        rtl: direction === 'rtl',
        hasActiveItem: activeItem != null,
        activeItemOpensSubmenu: (activeItem && nativeMenuItems.get(activeItem)?.opensSubmenu) === true,
        hasValue: value !== '',
        caretAtStart: caret === 0,
        caretAtEnd: caret === value.length,
      })
    // Stock Android can move focus on editor submit, even in read-only mode.
    : heldEditor && allowEditing ? (['Enter'] as const) : [];`,
    );
    replace(
      "useMergedRefs(forwardedRef, handleInputRef)",
      "useMergedRefs(forwardedRef, handleInputRef, inputRef)",
    );
    replace(
      "<FilterDropdownInput {...inputProps} activeItemId={activeItemId} navigationProps={navigationProps} ref={mergedRefs} />",
      `<NativeHardwareInput
      keys={hardwareKeys}
      comboboxActiveOption={activeItemName}
      textInput={allowEditing && (open || retainExit)
        ? getNativeHardwareTextInput(value, heldEditor, false, componentProps) : undefined}
      targetRef={inputRef}
      onKeyDown={handleNativeKeyDown}
      onOtpComposition={open && allowEditing
        ? (event) => nativeCompositionRef.current?.handle(event) : undefined}
    >
      <FilterDropdownInput {...inputProps} activeItemId={activeItemId} navigationProps={navigationProps}
        nativeCompositionRef={nativeCompositionRef} ref={mergedRefs} />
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
    edits.push(
      prop("onKeyDown", "handleKeyDown").field("value").replace(`(event) => {
        const key = event.key ?? event.nativeEvent.key;
        if (nativeCompositionRef.current?.isActive() &&
            (key === 'Enter' || key === ' ' || key?.startsWith('Arrow'))) return;
        handleKeyDown(event);
      }`),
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
    return root.commitEdits(edits);
  },
});
