import { definePatch } from "#patch";

import { createSelectsEdits } from "#selects";
export default definePatch({
  native: (root, file) => {
    const { edits, one, kind, find, from, after, pair } = createSelectsEdits(root, file);
    after(
      from("react"),
      `
import type { TextInputKeyPressEvent, TextInputSubmitEditingEvent } from 'react-native';
import { useMergedRefs } from '@base-ui/utils/useMergedRefs';
import { useNativeFilterItemName } from '../../filter-dropdown/item/nativeFilterItemName.native';
import { getNativeHardwareTextInput, NativeHardwareInput, type NativeHardwareKey } from '../../internals/NativeHardwareKeyScope.native';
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
      `
  const { setKeyboardModality } = useFilterDropdownRootContext();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const mergedRef = useMergedRefs(forwardedRef, inputRef);
  const open = store.useState('open');
  const retainExit = store.useState('preventUnmountingOnClose');
  const activeItem = store.useState('highlightedItem');
  const activeItemName = useNativeFilterItemName(open ? activeItem : undefined);
  const heldEditor = !open && retainExit;
  const disabled = store.useState('disabled');
  const readOnly = store.useState('readOnly');
  const allowEditing = !disabled && !readOnly && !componentProps.disabled && !componentProps.readOnly &&
    componentProps.editable !== false;
  const hardwareKeys: NativeHardwareKey[] = [];
  if (open && !disabled && !componentProps.disabled) hardwareKeys.push('Shift+Tab');
  if (open && allowEditing) {
    hardwareKeys.push('ArrowUp', 'ArrowDown');
    if (value === '') hardwareKeys.push('EmptyEditor+Space');
  } else if (heldEditor && allowEditing) {
    // Keep the stock editor action from moving focus during the held exit.
    hardwareKeys.push('Enter');
  }`,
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
      (node) => node.field("name")?.text() === "FilterDropdownInput",
      "filter dropdown input",
    );
    const spread = one(
      input.children().filter((node) => node.kind() === "jsx_expression"),
      "input props spread",
    );
    const ref = one(
      input
        .children()
        .filter((node) => node.kind() === "jsx_attribute" && node.text() === "ref={forwardedRef}"),
      "forwarded input ref",
    );
    after(spread, " onKeyDown={handleNativeKeyDown}");
    edits.push(ref.replace("ref={mergedRef}"));
    after(
      find("const inputProps = mergeProps<typeof FilterDropdownInput>($$$ARGS);"),
      `

  function handleNativeKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    setKeyboardModality(true);
    inputProps.onKeyDown?.(normalizeSelectKeyboardEvent(event));
  }`,
    );
    const start = input.range().start.index;
    edits.push({
      startPos: start,
      endPos: start,
      insertedText: `<NativeHardwareInput
      targetRef={inputRef}
      keys={hardwareKeys}
      comboboxActiveOption={activeItemName}
      onKeyDown={handleNativeKeyDown}
      textInput={allowEditing && (open || retainExit)
        ? getNativeHardwareTextInput(value, heldEditor, false, componentProps) : undefined}
    >`,
    });
    after(input, "</NativeHardwareInput>");
    return root.commitEdits(edits);
  },
});
