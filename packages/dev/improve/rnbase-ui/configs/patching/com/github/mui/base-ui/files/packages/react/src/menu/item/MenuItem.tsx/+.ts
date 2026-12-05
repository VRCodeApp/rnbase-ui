import { createMenusEdits } from "#menus";
import { definePatch } from "#patch";

export default definePatch({
  native(root, file) {
    const { edits, after, find, importFrom, replace } = createMenusEdits(root, file);
    after(
      importFrom("react"),
      `
import { Platform, StyleSheet, type GestureResponderEvent, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { focusNativeHardwareMenuTarget } from '../../internals/NativeHardwareKeyScope.native';
import { isNativeEventPrevented } from '../../internals/nativeEventPrevented.native';
import { getNativeMouseModifiers, isNativeNonPrimaryMouseRelease } from '../../internals/nativeMouseModifiers.native';
import { nativePopupItemMetadata } from '../../utils/popups/interactions/nativePopupItemMetadata.native';
import { matchesNativeMenuMouseClick } from '../utils/useNativeMenuOpenMethod.native';`,
    );
    replace(
      "const { store } = useMenuRootContext();",
      `const { store, virtualFocus } = useMenuRootContext();
  const visibilityRef = React.useRef<HTMLElement | null>(null);
  const mousePress = React.useRef<PointerEvent | undefined>(undefined);
  const mouse = Platform.OS === 'android' ? getNativeMouseModifiers() : null;

  function focusItem(target: HTMLElement) {
    if (!focusNativeHardwareMenuTarget(target)) {
      target.focus();
    }
  }`,
    );
    replace(
      "[itemProps, elementProps, getItemProps]",
      `[itemProps, {
      onPointerDown(event: React.PointerEvent<HTMLElement>) {
        mousePress.current = undefined;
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
        if (closeOnClick) {
          mousePress.current = event.nativeEvent;
        } else {
          focusItem(event.currentTarget);
        }
      },
    }, elementProps, (externalProps) => {
      const props = getItemProps(externalProps) as ReturnType<typeof getItemProps> & Pick<PressableProps, 'onPress'>;
      return {
        ...props,
        onPress: props.onPress && ((event: GestureResponderEvent) => {
          if (!isNativeNonPrimaryMouseRelease(mouse, event)) props.onPress?.(event);
        }),
        onPointerCancel(event) {
          mousePress.current = undefined;
          props.onPointerCancel?.(event);
        },
        onClick(event) {
          const press = mousePress.current;
          mousePress.current = undefined;
          if (isNativeNonPrimaryMouseRelease(mouse, event)) return;
          props.onClick?.(event);
          if (!closeOnClick || !matchesNativeMenuMouseClick(event.nativeEvent, press) || !store.select('open')) {
            return;
          }
          const target = event.currentTarget;
          // Let controlled menus commit the click before focusing a row that might detach.
          requestAnimationFrame(() => {
            if (visibilityRef.current === target && store.select('open')) {
              focusItem(target);
            }
          });
        },
      };
    }]`,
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
