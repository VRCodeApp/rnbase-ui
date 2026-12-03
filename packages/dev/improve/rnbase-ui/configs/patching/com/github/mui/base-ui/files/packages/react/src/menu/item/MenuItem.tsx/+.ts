import { createMenusEdits } from "#menus";
import { definePatch } from "#patch";

export default definePatch({
  native(root, file) {
    const { edits, after, find, importFrom, replace } = createMenusEdits(root, file);
    after(
      importFrom("react"),
      `
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { focusNativeHardwareMenuTarget } from '../../internals/NativeHardwareKeyScope.native';
import { isNativeEventPrevented } from '../../internals/nativeEventPrevented.native';
import { nativePopupItemMetadata } from '../../utils/popups/interactions/nativePopupItemMetadata.native';`,
    );
    replace(
      "const { store } = useMenuRootContext();",
      `const { store, virtualFocus } = useMenuRootContext();
  const visibilityRef = React.useRef<HTMLElement | null>(null);`,
    );
    replace(
      "[itemProps, elementProps, getItemProps]",
      `[itemProps, {
      onPointerDown(event: React.PointerEvent<HTMLElement>) {
        if (
          disabled ||
          virtualFocus ||
          !store.select('open') ||
          isNativeEventPrevented(event) ||
          event.nativeEvent.pointerType !== 'mouse' ||
          event.nativeEvent.button !== 0
        ) {
          return;
        }
        const target = event.currentTarget;
        if (!focusNativeHardwareMenuTarget(target)) {
          target.focus();
        }
      },
    }, elementProps, getItemProps]`,
    );
    replace(
      "[itemRef, forwardedRef, listItem.ref]",
      "[itemRef, forwardedRef, listItem.ref, visibilityRef]",
    );
    const render = find("return useRenderElement($$$ARGS);");
    edits.push({
      startPos: render.range().start.index,
      endPos: render.range().start.index + "return ".length,
      insertedText: "const element = ",
    });
    after(
      render,
      `
  const nativeElement = element as React.ReactElement<{
    style?: StyleProp<ViewStyle>;
    focusable?: boolean;
    tabIndex?: number;
  }>;
  const hidden = StyleSheet.flatten(nativeElement.props.style)?.display === 'none';

  React.useLayoutEffect(() => {
    const node = visibilityRef.current;
    const metadata = node && nativePopupItemMetadata.get(node);
    if (metadata) {
      metadata.hidden = hidden;
    }
  });

  return hidden ? React.cloneElement(nativeElement, { focusable: false, tabIndex: -1 }) : element;`,
    );
    return root.commitEdits(edits);
  },
});
