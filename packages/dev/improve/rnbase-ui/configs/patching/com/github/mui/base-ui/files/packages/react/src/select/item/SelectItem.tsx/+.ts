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
import { getNativeSelectItemText, useNativeSelectItemRef } from '../utils/nativeSelect.native';`,
    );
    const collection = find("const listItem = useCompositeListItem($PARAMS);");
    edits.push(collection.replace(""));
    const disabled = find("const disabled = selectDisabled || disabledProp;");
    after(
      disabled,
      `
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
      "[itemProps, defaultProps, elementProps, open ? undefined : { focusable: false }, getButtonProps]",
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
      commitSelection(event.nativeEvent);
    },
  };`,
    );
    after(
      find("const defaultProps: HTMLProps = $OBJECT;"),
      `
  const itemRef = useNativeSelectItemRef(id, disabled, (event) => {
    const handlers = getButtonProps(mergeProps(defaultProps, elementProps)) as HTMLProps & {
      onPress?: (event: React.SyntheticEvent) => void;
    };
    handlers.onPress?.(event);
    handlers.onClick?.(event as never);
  });`,
    );
    return root.commitEdits(edits);
  },
});
