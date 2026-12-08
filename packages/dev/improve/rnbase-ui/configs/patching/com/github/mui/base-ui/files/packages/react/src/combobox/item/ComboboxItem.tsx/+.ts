import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, one, find, replace, after, removeProperty, from, removeImports, method, pair } =
      createComboboxesEdits(root, file);
    removeImports("react-dom");
    after(
      from("react"),
      `
import { Platform, type GestureResponderEvent } from 'react-native';
import { getNativeMouseModifiers, isNativePrimaryResponderClick } from '../../internals/nativeMouseModifiers.native';
import { nativePopupItemMetadata, nativePopupItemPressType } from '../../utils/popups/interactions/nativePopupItemMetadata.native';
import { isNativeKeyboardActivation } from '../../internals/nativeKeyboardEvent.native';
import { getNativeLabelText } from '../../internals/labelable-provider/NativeLabelContext.native';
import { makeEventPreventable } from '../../merge-props/mergeProps';
import { host, prepareHostRenderProps } from '../../rn-host';
import { activateNativeComboboxItem, hoverNativeComboboxDrag, registerComboboxResponderItem, nativeComboboxItemActivation, recordNativeComboboxItemPointer, releaseNativeComboboxDragItem, suppressNativeComboboxDragPress, useNativeComboboxItemOrder } from '../utils/nativeCombobox.native';`,
    );
    after(
      find("const itemRef = React.useRef<HTMLDivElement | null>(null);"),
      "\n  const setNativeOrder = useNativeComboboxItemOrder();\n  const pressedPointer = React.useRef<string>();\n  const pressedWhileOpen = React.useRef(false);\n  const mouse = Platform.OS === 'android' ? getNativeMouseModifiers() : null;",
    );
    replace(
      "[buttonRef, forwardedRef, listItem.ref, itemRef]",
      "[buttonRef, forwardedRef, setNativeOrder, listItem.ref, itemRef]",
    );
    after(
      pair("guess", "true"),
      `,
    label: getNativeLabelText(
      React.isValidElement<{ children?: React.ReactNode }>(render)
        ? (render.props.children ?? elementProps.children)
        : elementProps.children,
    )`,
    );
    // The editor owns focus while the active option changes.
    after(pair("tabIndex", "undefined"), ",\n    focusable: false");
    replace(
      "function commitSelection(nativeEvent: MouseEvent) { $$$BODY }",
      `function commitSelection(event: React.MouseEvent) {
    // A popup that closed under a held press hides the item, so the release selects nothing.
    const closedUnderPress = pressedWhileOpen.current && !store.state.open && !store.state.inline;
    pressedWhileOpen.current = false;
    if (closedUnderPress) {
      return;
    }
    const native = event.nativeEvent;
    const responderMouse = isNativePrimaryResponderClick(mouse, event);
    const pointer = responderMouse ? 'mouse' : (native as PointerEvent).pointerType || pressedPointer.current;
    pressedPointer.current = undefined;
    if (isNativeKeyboardActivation(native)) {
      nativePopupItemPressType.set(native, 'keyboard');
    } else if (!nativePopupItemPressType.has(native) &&
      (pointer === 'mouse' || pointer === 'pen' || pointer === 'touch')) {
      nativePopupItemPressType.set(native, pointer);
    }
    // Stock Android can deliver the primary mouse release through Pressability without a hover event.
    if (responderMouse && selectionMode === 'multiple' && store.state.inline &&
        itemProps.onPointerMove && hasRegistered && !highlighted) {
      store.context.setIndices({ activeIndex: index, type: 'pointer', event: native });
    }
    store.context.handleSelection(native, itemValue);
    if (store.state.submitOnItemClick) {
      store.context.requestSubmit(event);
    }
  }`,
    );
    const click = method("onClick");
    const clickGuard = one(
      click.findAll({ rule: { pattern: "disabled || readOnly" } }),
      "item click guard",
    );
    edits.push(clickGuard.replace("disabled || readOnly || navigable"));
    const clickCommit = one(
      click.findAll({ rule: { pattern: "commitSelection(event.nativeEvent);" } }),
      "item click selection",
    );
    edits.push(clickCommit.replace("commitSelection(event);"));
    edits.push(
      method("onPointerDownCapture").replace(`onPointerDownCapture(event) {
      if (event.nativeEvent.isPrimary !== false && event.nativeEvent.button === 0) {
        pressedPointer.current = event.nativeEvent.pointerType;
      }
      recordNativeComboboxItemPointer(store, event);
    },
    onPointerCancel() {
      pressedPointer.current = undefined;
    },
    onPressIn() {
      pressedWhileOpen.current = store.state.open;
    }`),
    );
    removeProperty(method("onMouseDown"));
    edits.push(
      method("onMouseUp").replace(`onPointerMove(event) {
      hoverNativeComboboxDrag(store, event);
    },
    onPointerUp(event) {
      if (!releaseNativeComboboxDragItem(store, event, highlighted) || disabled || readOnly || navigable) return;
      activateNativeComboboxItem(event.currentTarget, event);
    }`),
    );
    replace(
      "[itemProps, defaultProps, elementProps, getButtonProps]",
      `[itemProps, defaultProps, elementProps, (props: HTMLProps) => {
      const { onClick, ...rest } = getButtonProps({
        ...props,
        onPress(event: GestureResponderEvent) {
          if (navigable) {
            activationPress?.(event);
            makeEventPreventable(event).preventBaseUIHandler();
          } else {
            props.onPress?.(event as never);
          }
        },
      });
      return {
        ...rest,
        // The button's synthesized activations delegate to the anchor. The host's own
        // responder already supplies that default, so forward the original press there.
        onPress: disabled ? undefined : props.onPress,
        onClick(event: React.MouseEvent) {
          if (!suppressNativeComboboxDragPress(store, event)) onClick?.(event as never);
        },
      };
    }]`,
    );
    after(
      find("const element = useRenderElement('div', componentProps, $PARAMS);"),
      `
  // Inspect the evaluated render prop so a render callback can also return the stock anchor.
  // The host decides which destinations have an actual native default action.
  const navigable = element.type === host('a') &&
    Boolean(prepareHostRenderProps('a', { href: element.props.href }).onPress);
  const renderedItem = navigable ? React.cloneElement(element, {
    onPress(event: GestureResponderEvent) {
      pressedPointer.current = undefined;
      if (suppressNativeComboboxDragPress(store, event as unknown as React.MouseEvent)) {
        event.preventDefault();
        return;
      }
      element.props.onPress?.(event);
    },
  }) : element;
  // Editor activation dispatches the same press and default action as the rendered host.
  const { onClick, onPress: activationPress } = navigable
    ? prepareHostRenderProps('a', renderedItem.props)
    : renderedItem.props;
  useIsoLayoutEffect(() => {
    const node = itemRef.current;
    if (!node) {
      return undefined;
    }
    const removeResponderItem = registerComboboxResponderItem(store, node);
    nativePopupItemMetadata.set(node, { id, disabled, row: isRow ?? undefined });
    nativeComboboxItemActivation.set(node, { onClick, onPress: activationPress,
      dragSelectable: !navigable && !readOnly && !disabled,
      hover: itemProps.onPointerMove && hasRegistered ? (event) => {
        store.context.setIndices({ activeIndex: index, type: 'pointer', event: event.nativeEvent });
      } : undefined,
    });
    return () => {
      removeResponderItem?.();
      nativePopupItemMetadata.delete(node);
      nativeComboboxItemActivation.delete(node);
    };
  }, [disabled, id, isRow, onClick, activationPress, itemProps.onPointerMove, hasRegistered, index, store, navigable, readOnly]);
  const activeItemLabel = highlighted
    ? (renderedItem.props['aria-label'] ?? renderedItem.props.accessibilityLabel ??
        getNativeLabelText(renderedItem.props.children))
    : undefined;
  useIsoLayoutEffect(() => {
    if (!highlighted || !id) {
      return undefined;
    }
    store.update({ activeItemId: id, activeItemLabel });
    return () => {
      if (store.state.activeItemId === id) {
        store.update({ activeItemId: undefined, activeItemLabel: undefined });
      }
    };
  }, [activeItemLabel, highlighted, id, store]);`,
    );
    replace(
      "<ComboboxItemContext.Provider value={contextValue}>{element}</ComboboxItemContext.Provider>",
      "<ComboboxItemContext.Provider value={contextValue}>{renderedItem}</ComboboxItemContext.Provider>",
    );
    return root.commitEdits(edits);
  },
});
