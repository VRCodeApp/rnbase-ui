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
import { nativePopupItemMetadata } from '../../utils/popups/interactions/nativePopupItemMetadata.native';
import { getNativeLabelText } from '../../internals/labelable-provider/NativeLabelContext.native';
import { activateNativeComboboxItem, hoverNativeComboboxDrag, nativeComboboxItemActivation, recordNativeComboboxItemPointer, releaseNativeComboboxDragItem, suppressNativeComboboxDragPress, useNativeComboboxItemOrder } from '../utils/nativeCombobox.native';`,
    );
    after(
      find("const itemRef = React.useRef<HTMLDivElement | null>(null);"),
      "\n  const setNativeOrder = useNativeComboboxItemOrder();",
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
    replace(
      "function commitSelection(nativeEvent: MouseEvent) { $$$BODY }",
      `function commitSelection(event: React.MouseEvent) {
    store.context.handleSelection(event.nativeEvent, itemValue);
    if (store.state.submitOnItemClick) {
      store.context.requestSubmit(event);
    }
  }`,
    );
    const click = method("onClick");
    const clickCommit = one(
      click.findAll({ rule: { pattern: "commitSelection(event.nativeEvent);" } }),
      "item click selection",
    );
    edits.push(clickCommit.replace("commitSelection(event);"));
    edits.push(
      method("onPointerDownCapture").replace(`onPointerDownCapture(event) {
      recordNativeComboboxItemPointer(store, event);
    }`),
    );
    removeProperty(method("onMouseDown"));
    edits.push(
      method("onMouseUp").replace(`onPointerMove(event) {
      hoverNativeComboboxDrag(store, event);
    },
    onPointerUp(event) {
      if (!releaseNativeComboboxDragItem(store, event, highlighted) || disabled || readOnly) return;
      activateNativeComboboxItem(event.currentTarget, event);
    }`),
    );
    replace(
      "[itemProps, defaultProps, elementProps, getButtonProps]",
      `[itemProps, defaultProps, elementProps, (props: HTMLProps) => {
      const { onClick, ...rest } = getButtonProps(props);
      return { ...rest, onClick(event: React.MouseEvent) {
        if (!suppressNativeComboboxDragPress(store, event)) onClick?.(event as never);
      } };
    }]`,
    );
    after(
      find("const element = useRenderElement('div', componentProps, $PARAMS);"),
      `
  const { onClick, onPress } = element.props;
  useIsoLayoutEffect(() => {
    const node = itemRef.current;
    if (!node) {
      return undefined;
    }
    nativePopupItemMetadata.set(node, { id, disabled, row: isRow ?? undefined });
    nativeComboboxItemActivation.set(node, { onClick, onPress });
    return () => {
      nativePopupItemMetadata.delete(node);
      nativeComboboxItemActivation.delete(node);
    };
  }, [disabled, id, isRow, onClick, onPress]);
  useIsoLayoutEffect(() => {
    if (!highlighted || !id) {
      return undefined;
    }
    store.set('activeItemId', id);
    return () => {
      if (store.state.activeItemId === id) {
        store.set('activeItemId', undefined);
      }
    };
  }, [highlighted, id, store]);`,
    );
    return root.commitEdits(edits);
  },
});
