import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, find, replace, after, removeProperty, from, removeImports, method, pair } =
      createComboboxesEdits(root, file);
    removeImports(
      "@base-ui/utils/owner",
      "@base-ui/utils/shadowDom",
      "../../utils/getPseudoElementBounds",
    );
    after(
      from("react"),
      `
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useAnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { NativeHardwareViewTarget, useNativeViewButtonKeyboard, type NativeHardwareKey } from '../../internals/NativeHardwareKeyScope.native';
import { useNativeLabelAction } from '../../internals/labelable-provider/NativeLabelContext.native';
import { dismissNativeKeyboardEscape, getNativeDismissalStore } from '../../utils/popups/portal/NativeOverlayLayer.native';
import { NativePortalDestinationContext } from '../../utils/popups/portal/NativePortalHost.native';
import { focusNativeOverlayTarget } from '../../utils/popups/focus/FloatingFocusManager.native';
import { getNativeFocusTarget, NativeOverlayFocusContext } from '../../utils/popups/focus/NativeOverlayFocusContext.native';
import { beginNativeComboboxResponderDrag, updateNativeComboboxResponderDrag, cancelNativeComboboxResponderDrag, beginNativeComboboxOpeningDrag, clearNativeComboboxOpeningDrag, nativeComboboxBoundaryProps, nativeComboboxContains, nativeComboboxKeyEvent, releaseNativeComboboxDragTrigger, suppressNativeComboboxDragPress, useNativeComboboxTouchScrollLock } from '../utils/nativeCombobox.native';`,
    );
    replace(
      "const listElement = store.useState('listElement');",
      "const listId = store.useState('listId');",
    );
    replace("ariaControls = listElement?.id;", "ariaControls = listId;");
    after(
      find("const id = inputInsidePopup ? (idProp ?? rootId) : idProp;"),
      `
  const nativeDestination = React.useContext(NativePortalDestinationContext);
  const focusScope = React.useContext(NativeOverlayFocusContext);
  const blurFrame = useAnimationFrame();
  const triggerLabel = store.useState('nativeLabel');
  const inputElement = store.useState('inputElement');
  const inline = store.useState('inline');
  const boundaryProps = nativeComboboxBoundaryProps(store);
  const touchScrollLockProps = useNativeComboboxTouchScrollLock(store, 'trigger');
  function openFromMouseDown(event: React.PointerEvent<HTMLElement> | React.TouchEvent<HTMLElement>) {
    store.context.forceMount();
    if (!inputInsidePopup) store.context.inputRef.current?.focus();
    const details = createChangeEventDetails(REASONS.triggerPress, event.nativeEvent, event.currentTarget);
    store.setOpen(true, details);
    if (details.isCanceled) clearNativeComboboxOpeningDrag(store);
  }
  const focusTrigger = useStableCallback(() => focusNativeOverlayTarget(triggerRef.current));
  const fieldLabel = useNativeLabelAction(id, inputInsidePopup && !disabled, focusTrigger);`,
    );
    after(
      pair("aria-labelledby", "ariaLabelledBy"),
      `,
        ...boundaryProps,
        ...touchScrollLockProps,
        onTouchStart(event) {
          boundaryProps.onTouchStart(event);
          if (!beginNativeComboboxResponderDrag(store, event, disabled)) return;
          openFromMouseDown(event);
        },
        onTouchMove(event) {
          updateNativeComboboxResponderDrag(store, event, false);
        },
        onTouchEnd(event) {
          boundaryProps.onTouchEnd(event);
          updateNativeComboboxResponderDrag(store, event, true);
        },
        onTouchCancel(event) {
          cancelNativeComboboxResponderDrag(store, event);
        },
        'aria-label': inputInsidePopup ? fieldLabel ?? triggerLabel : undefined,
        'aria-hidden': open && inputElement != null && !inputInsidePopup ? true : undefined`,
    );
    replace("const currentPointerTypeRef = React.useRef<PointerEvent['pointerType']>('');");
    replace("function trackPointerType(event: React.PointerEvent) { $$$BODY }");
    for (const key of ["onPointerDown", "onPointerEnter"]) {
      removeProperty(pair(key, "trackPointerType"));
    }
    after(method("onFocus").field("body").children()[0], "\n          blurFrame.cancel();");
    edits.push(
      method("onBlur").replace(`onBlur(event) {
          const related = event.relatedTarget ?? event.nativeEvent.relatedTarget;
          const commitBlur = (target: unknown) => {
            if (target === triggerRef.current ||
                nativeComboboxContains(store.state.positionerElement, target)) return;
            setTouched(true);
            setFocused(false);
            if (validationMode === 'onBlur') {
              const valueToValidate = selectionMode === 'none' ? inputValue : selectedValue;
              validation.commit(valueToValidate);
            }
          };
          if (related || !focusScope) {
            commitBlur(related);
          } else {
            // Fabric sends blur before the next focus event and omits the destination.
            blurFrame.request(() => {
              const target = getNativeFocusTarget(focusScope.current.focused);
              // A mouse press drops the trigger's Android focus before the popup takes it.
              // The popup's own focus-out or outside press marks the field when it closes.
              if (!target && inputInsidePopup && store.select("open")) return;
              commitBlur(target);
            });
          }
        }`),
    );
    edits.push(
      method("onMouseDown").replace(`onPointerDown(event) {
          if (disabled || !beginNativeComboboxOpeningDrag(store, event, inputInsidePopup ? nativeDestination : null)) return;
          openFromMouseDown(event);
        },
        onPointerUp(event) {
          releaseNativeComboboxDragTrigger(store, event);
        },
        onPointerCancel(event) {
          releaseNativeComboboxDragTrigger(store, event, true);
        },
        onClick(event) {
          if (suppressNativeComboboxDragPress(store, event)) {
            event.preventBaseUIHandler();
            return;
          }
          if (!disabled) {
            store.context.forceMount();
            if (!inputInsidePopup) {
              store.context.inputRef.current?.focus();
            }
          }
        }`),
    );
    edits.push(pair("enabled", "!comboboxDisabled").field("value").replace("!disabled"));
    // The trigger owns its opening drag and consumes the matching activation.
    edits.push(pair("event", "'mousedown'").field("value").replace("'click'"));
    after(
      pair("stickIfOpen", "false"),
      ",\n    singleAnchor: true,\n    triggerElementRef: triggerRef",
    );
    after(
      method("onKeyDown").field("body").children()[0],
      `
          event = nativeComboboxKeyEvent(event, event.key ?? event.nativeEvent.key);
          if (open && !disabled && event.key === 'Escape' && getNativeDismissalStore() === store.interactions) {
            dismissNativeKeyboardEscape(event, store.interactions);
          }`,
    );
    replace(
      "const { buttonRef, getButtonProps } = useButton({ native: nativeButton, disabled });",
      `// A trigger beside an editor is outside the tab order. Android's stock View
  // does not provide keyboard clicks once that focused host is non-focusable.
  const keyboard = useNativeViewButtonKeyboard(triggerRef, !inputInsidePopup && !disabled);
  const { buttonRef, getButtonProps } = useButton({
    native: nativeButton,
    disabled,
    activateKeyboardClick: keyboard.activate,
  });`,
    );
    replace(
      "return element;",
      `const keys: NativeHardwareKey[] = [];
  // Keyboard opening leaves focus on the trigger until the popup's first frame.
  if (!disabled && open && !inline) keys.push('Escape');
  if (!disabled && !open) {
    if (inputInsidePopup || inputElement != null) keys.push('ArrowUp', 'ArrowDown');
    if (!readOnly && selectionMode === 'single') keys.push('Typeahead');
  }

  // The linked editor consumes Escape before Android can leave touch mode.
  // Returning to the trigger in that mode needs the linked native focus command.
  return (
    <NativeHardwareViewTarget
      targetRef={triggerRef}
      menuFocus={inputInsidePopup && !disabled}
      buttonScopeRef={keyboard.buttonScopeRef}
      keys={keys}
      onKeyDown={(element?.props as React.ComponentPropsWithoutRef<'button'> | undefined)?.onKeyDown}
    >
      {element}
    </NativeHardwareViewTarget>
  );`,
    );
    return root.commitEdits(edits);
  },
});
