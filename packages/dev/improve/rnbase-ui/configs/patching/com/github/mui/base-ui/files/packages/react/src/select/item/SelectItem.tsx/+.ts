import { definePatch } from "#patch";

import { createSelectsEdits } from "#selects";
export default definePatch({
  native: (root, file) => {
    const { edits, find, replace, from, removeImports, after } = createSelectsEdits(root, file);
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
import { useNativePopupClosePressProps } from '../../utils/popups/interactions/nativePopupItemMetadata.native';
import { Platform } from 'react-native';
import { NativePopupViewFocusContext } from '../../internals/NativeHardwareKeyScope.native';
import { activateNativeSelectItem, getNativeSelectItemText, useNativeSelectItemRef, moveNativeSelectMouse, releaseNativeSelectMouseItem, resetNativeSelectMouse, suppressNativeSelectOpeningPress } from '../utils/nativeSelect.native';`,
    );
    const collection = find("const listItem = useCompositeListItem($PARAMS);");
    edits.push(collection.replace(""));
    const disabled = find("const disabled = selectDisabled || disabledProp;");
    after(
      disabled,
      `
  const closePressProps = useNativePopupClosePressProps(true);
  const focusPopupView = React.useContext(NativePopupViewFocusContext);
  const mouseRelease = React.useRef<PointerEvent | null>(null);
  const open = store.useState('open');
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
      "[itemProps, defaultProps, elementProps, getButtonProps]",
      "[itemInteraction, defaultProps, closePressProps, elementProps, open ? undefined : { focusable: false }, getItemButtonProps]",
    );
    replace(
      "if (selectDisabled || readOnly) { return; }",
      'if (disabled || readOnly || !store.select("open")) { return; }',
    );
    replace(
      "const defaultProps: HTMLProps = $OBJECT;",
      `
  const defaultProps: HTMLProps = {
    role: 'option',
    'aria-label': itemText,
    'aria-selected': selected,
    'aria-disabled': disabled || undefined,
    focusable: !store.context.filterable && !selectDisabled,
    onKeyDown(event) {
      if ((event.key ?? event.nativeEvent.key) === ' ' && store.context.typingRef.current) {
        event.preventDefault();
      }
    },
    onClick(event) {
      const native = event.nativeEvent as PointerEvent & { key?: string; actionName?: string };
      if (!highlighted && native.detail === 0 && native.pointerType === undefined && !native.key && !native.actionName) return;
      commitSelection(event.nativeEvent);
    },
    onPointerDown(event) {
      mouseRelease.current = null;
      resetNativeSelectMouse(store);
      // A browser focuses what a mouse presses. Android only drops focus as it enters touch mode.
      const pointer = event.nativeEvent;
      if (Platform.OS === 'android' && pointer.pointerType === 'mouse' && pointer.button === 0 &&
          !selectDisabled && !store.context.filterable && !event.defaultPrevented &&
          !focusPopupView?.(event.currentTarget)) {
        event.currentTarget.focus();
      }
    },
    onPointerCancel(event) {
      releaseNativeSelectMouseItem(store, event, selected, true);
    },
    onPointerEnter(event) {
      moveNativeSelectMouse(store, event, true);
    },
    onPointerMove(event) {
      moveNativeSelectMouse(store, event);
    },
    onPointerUp(event) {
      if (Platform.OS === 'android' && event.nativeEvent.pointerType === 'mouse') {
        mouseRelease.current = event.nativeEvent;
      }
      if (!releaseNativeSelectMouseItem(store, event, selected) || disabled) return;
      if (!store.context.filterable && (!multiple || !focusPopupView?.(event.currentTarget))) {
        event.currentTarget.focus();
      }
      activateNativeSelectItem(event.currentTarget, event);
    },
  };`,
    );
    after(
      find("const defaultProps: HTMLProps = $OBJECT;"),
      `
  const publicOptionFocus = forwardedRef && open && !disabled && !render && !componentProps.hidden && !store.context.filterable
    ? focusPopupView : null;
  React.useLayoutEffect(() => {
    const option = buttonRef.current;
    if (!publicOptionFocus || !option) return;
    const original = Object.getOwnPropertyDescriptor(option, 'focus');
    const previous = option.focus;
    const focus = (options?: FocusOptions) => {
      if (!publicOptionFocus(option)) previous.call(option, options);
    };
    Object.defineProperty(option, 'focus', { configurable: true, writable: true, value: focus });
    return () => {
      if (option.focus !== focus) return;
      if (original) Object.defineProperty(option, 'focus', original);
      else Reflect.deleteProperty(option, 'focus');
    };
  }, [buttonRef, publicOptionFocus]);
  const itemInteraction: HTMLProps = {
    ...itemProps,
    onPointerLeave(event) {
      const release = mouseRelease.current;
      mouseRelease.current = null;
      const pointer = event.nativeEvent;
      // RN can emit pointerleave from the same mouse-up even if the hit target did not change.
      if (release && pointer.pointerType === 'mouse' && pointer.buttons === 0 &&
          pointer.button === release.button && Number.isFinite(pointer.timeStamp) &&
          pointer.pointerId === release.pointerId && pointer.timeStamp === release.timeStamp &&
          pointer.clientX === release.clientX && pointer.clientY === release.clientY &&
          pointer.target === release.target) return;
      itemProps.onPointerLeave?.(event);
    },
  };
  const itemRef = useNativeSelectItemRef(id, disabled, (event) => {
    const handlers = getButtonProps(mergeProps(defaultProps, closePressProps, elementProps)) as HTMLProps & {
      onPress?: (event: React.SyntheticEvent) => void;
    };
    handlers.onPress?.(event);
    handlers.onClick?.(event as never);
  }, elementProps.onKeyDown);
  function getItemButtonProps(props: HTMLProps) {
    const { onClick, ...rest } = getButtonProps(props);
    return {
      ...rest,
      onClick(event: React.MouseEvent) {
        if (!suppressNativeSelectOpeningPress(store, event)) onClick?.(event as never);
      },
    };
  }`,
    );
    return root.commitEdits(edits);
  },
});
