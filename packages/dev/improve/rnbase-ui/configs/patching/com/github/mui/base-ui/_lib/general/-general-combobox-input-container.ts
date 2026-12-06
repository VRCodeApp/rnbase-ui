import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, after, find, from, removeImports, method, property, replace } =
      createComboboxesEdits(root, file);
    if (/ComboboxChipsContext(?:\.native)?\.ts$/.test(file)) {
      after(
        property("chipsRef"),
        ";\n  plainChipPresses: WeakSet<Event>;\n  queueRemovalFocus: (request: { index: number | undefined; previousCount: number }) => void",
      );
      return root.commitEdits(edits);
    }
    const isInputGroup = file.startsWith("combobox/input-group/");
    const isChips = file.startsWith("combobox/chips/");
    if (isInputGroup) {
      removeImports("@base-ui/utils/shadowDom");
      after(
        find("const store = useComboboxRootContext();"),
        "\n  const touchScrollLockProps = useNativeComboboxTouchScrollLock(store, 'group');",
      );
    }
    after(
      from("react"),
      `\nimport { nativeComboboxBoundaryProps${isInputGroup ? ", useNativeComboboxTouchScrollLock" : ""}${isChips ? ", nativeComboboxContains" : ""} } from '../utils/nativeCombobox.native';`,
    );
    const target = method("onMouseDown");
    if (isChips) {
      after(
        from("react"),
        "\nimport { getNativeMouseModifiers, getNativePrimaryPressRoute } from '../../internals/nativeMouseModifiers.native';\nimport { isNativeEventPrevented } from '../../internals/nativeEventPrevented.native';\nimport { isInteractiveElement } from '../../utils/popups/element';\nimport { focusNativeOverlayTarget } from '../../utils/popups/focus/FloatingFocusManager.native';",
      );
      after(
        find("const hasSelectionChips = store.useState('hasSelectionChips');"),
        `
  const { onClick: trackOpenMethod, ...openMethodProps } = store.useState('triggerProps', true);
  const plainChipPresses = React.useMemo(() => new WeakSet<Event>(), []);
  const mousePointer = React.useRef<number | undefined>(undefined);`,
      );
      after(
        find("const chipsRef = React.useRef<Array<HTMLButtonElement | null>>([]);"),
        `
  const selectedValue = store.useState('selectedValue');
  const [removalFocus, queueRemovalFocus] = React.useState<Parameters<ComboboxChipsContext['queueRemovalFocus']>[0] | null>(null);

  // The child CompositeList publishes its new hosts during the commit. An ancestor
  // layout effect can also synchronize a new selection before this observer runs.
  React.useEffect(() => {
    if (!removalFocus || selectedValue !== store.state.selectedValue) {
      return;
    }
    queueRemovalFocus(null);
    if (!Array.isArray(selectedValue) || selectedValue.length >= removalFocus.previousCount) {
      return;
    }
    if (removalFocus.index === undefined) {
      store.context.inputRef.current?.focus();
    } else {
      focusNativeOverlayTarget(chipsRef.current[removalFocus.index]);
    }
  }, [removalFocus, selectedValue, store]);`,
      );
      replace(
        "React.useMemo(() => ({ chipsRef }), [])",
        "React.useMemo(() => ({ chipsRef, plainChipPresses, queueRemovalFocus }), [plainChipPresses])",
      );
      after(
        target.parent()!,
        `, {
        onTouchStart(event) {
          // A caller can veto the release click. Keep that activation deferred.
          if (render || elementProps.onClick || elementProps.onClickCapture ||
              store.state.disabled || isNativeEventPrevented(event) ||
              (event.target !== event.currentTarget && (!plainChipPresses.has(event.nativeEvent) ||
                !nativeComboboxContains(event.currentTarget, event.target as Element))) ||
              getNativePrimaryPressRoute(getNativeMouseModifiers(), event) !== 'responder') return;
          store.context.inputRef.current?.focus();
        },
      }, openMethodProps`,
      );
    }
    edits.push(
      target.replace(`...nativeComboboxBoundaryProps(store),
        ${isInputGroup ? "...touchScrollLockProps," : ""}
        ${
          isChips
            ? `onPointerDownCapture(event) {
          const { pointerType, isPrimary, button, buttons, pointerId } = event.nativeEvent;
          // Retain the contact even if the consumer prevents the bubbling down handler.
          mousePointer.current = pointerType === 'mouse' && isPrimary !== false &&
            button === 0 && buttons === 1 && Number.isFinite(pointerId) ? pointerId : undefined;
        },
        onPointerCancelCapture(event) {
          if (mousePointer.current === event.nativeEvent.pointerId) mousePointer.current = undefined;
        },
        onPointerDown(event) {
          const target = event.target as Element | null;
          if (mousePointer.current === undefined || mousePointer.current !== event.nativeEvent.pointerId ||
              isNativeEventPrevented(event) || store.state.disabled ||
              !nativeComboboxContains(event.currentTarget, target) ||
              (target !== event.currentTarget && isInteractiveElement(target))) {
            return;
          }
          trackOpenMethod?.(event);
          handleInputPress(event, store, false);
        },`
            : ""
        }
        onClick(event) {
          ${
            isChips
              ? `const native = event.nativeEvent as PointerEvent & { identifier?: number };
          // React Native can send the Pressability release before pointer up. The
          // mouse down already owned this activation, including a consumer veto.
          const pointerId = mousePointer.current;
          if (pointerId !== undefined && (native.identifier === pointerId ||
              (native.pointerType === 'mouse' && native.pointerId === pointerId))) {
            mousePointer.current = undefined;
            return;
          }
          trackOpenMethod?.(event);`
              : ""
          }
          handleInputPress(event, store, store.state.disabled);
        }`),
    );
    return root.commitEdits(edits);
  },
});
