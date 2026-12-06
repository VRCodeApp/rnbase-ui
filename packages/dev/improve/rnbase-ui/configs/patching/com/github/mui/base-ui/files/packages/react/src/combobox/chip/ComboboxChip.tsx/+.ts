import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, after, find, from, method, pair, removeImports } =
      createComboboxesEdits(root, file);
    removeImports("react-dom");
    after(
      from("react"),
      `
import { Platform } from 'react-native';
import { focusNativeOverlayTarget } from '../../utils/popups/focus/FloatingFocusManager.native';
import { markNativePortalEvent } from '../../utils/popups/portal/NativePortalHost.native';
import { NativeHardwareViewTarget } from '../../internals/NativeHardwareKeyScope.native';
import { nativeComboboxKeyEvent, propagatedChipReleases } from '../utils/nativeCombobox.native';`,
    );
    replace(
      "chipsRef.current[nextIndex]?.focus();",
      "focusNativeOverlayTarget(chipsRef.current[nextIndex]);",
    );
    replace(
      "const { chipsRef } = useComboboxChipsContext()!;",
      "const { chipsRef, queueRemovalFocus, plainChipPresses } = useComboboxChipsContext()!;",
    );
    replace(
      "ReactDOM.flushSync(() => { store.context.setIndices($INDICES); store.context.setSelectedValue($VALUE, $DETAILS); });",
      `const details = createChangeEventDetails(REASONS.none, event.nativeEvent);
      store.context.setIndices({
        activeIndex: null,
        selectedIndex: null,
        type: REASONS.keyboard,
        event: event.nativeEvent,
      });
      store.context.setSelectedValue(
        selectedValue.filter((_: any, i: number) => i !== index),
        details,
      );
      if (!details.isCanceled) {
        queueRemovalFocus({ index: nextIndex, previousCount: selectedValue.length });
      }
      return null;`,
    );
    after(
      find("const nextIndex = handleKeyDown(event);"),
      "\n          if (nextIndex === null) return;",
    );
    after(
      find("const selectedValue = store.useState('selectedValue');"),
      `
  const chipRef = React.useRef<HTMLDivElement>(null);
  const inputElement = store.useState('inputElement');
  const focusInputOnMount = React.useRef(false);

  React.useLayoutEffect(() => {
    if (disabled || readOnly) {
      focusInputOnMount.current = false;
    } else if (inputElement && focusInputOnMount.current) {
      focusInputOnMount.current = false;
      inputElement.focus();
    }
  }, [disabled, inputElement, readOnly]);`,
    );
    replace(
      "ReactDOM.flushSync(() => { store.setOpen(true, createChangeEventDetails(REASONS.listNavigation, event.nativeEvent)); });",
      `const details = createChangeEventDetails(REASONS.listNavigation, event.nativeEvent);
      store.setOpen(true, details);
      focusInputOnMount.current = !details.isCanceled && store.context.inputRef.current == null;`,
    );
    edits.push(
      pair("ref", "[forwardedRef, ref]").field("value").replace("[forwardedRef, ref, chipRef]"),
      pair("aria-disabled", "disabled || undefined")
        .field("value")
        .replace(
          "disabled || (Platform.OS === 'android' && !render ? elementProps.accessibilityState?.disabled === true : undefined)",
        ),
    );
    replace(
      "<ComboboxChipContext.Provider value={contextValue}>{element}</ComboboxChipContext.Provider>",
      `<ComboboxChipContext.Provider value={contextValue}>
        {render ? element : (
          <NativeHardwareViewTarget
            targetRef={chipRef}
            keys={disabled || readOnly ? [] : ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Backspace', 'Delete', 'ChipEditorTransfer']}
            focusNonTabStop
            focusDisabledTarget={disabled}
          >
            {element}
          </NativeHardwareViewTarget>
        )}
      </ComboboxChipContext.Provider>`,
    );
    const keyDown = method("onKeyDown");
    edits.push({
      startPos: keyDown.range().start.index,
      endPos: keyDown.range().start.index,
      insertedText: `onTouchStart(event) {
          if (!render && !elementProps.onClick && !elementProps.onClickCapture && event.target === event.currentTarget) {
            plainChipPresses.add(event.nativeEvent);
          }
        },
        onTouchEnd(event) {
          if (propagatedChipReleases.delete(event.nativeEvent)) {
            elementProps.onClick?.(event as unknown as React.MouseEvent<HTMLDivElement>);
          }
        },
        onPointerDown(event) {
          markNativePortalEvent(event, store.interactions);
        },
        onFocus(event) {
          if (event.target === event.currentTarget && store.select('open') && !store.state.inline) {
            store.setOpen(false, createChangeEventDetails(REASONS.focusOut, event.nativeEvent));
          }
        },
        onBlur() {
          focusInputOnMount.current = false;
        },
        `,
    });
    after(
      keyDown.field("body").children()[0],
      `\n          event = nativeComboboxKeyEvent(event, event.key ?? event.nativeEvent.key);
          // Let Android finish Tab traversal without re-focusing the current chip.
          if (event.key === 'Tab') return;`,
    );
    return root.commitEdits(edits);
  },
});
