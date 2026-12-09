import { definePatch } from "#patch";

import { createMenusEdits } from "#menus";
export default definePatch({
  native: (root, file) => {
    const {
      edits,
      replace,
      importFrom,
      removeImports,
      after,
      effect,
      prop,
      removeProperty,
      method,
    } = createMenusEdits(root, file);
    after(
      importFrom("../../internals/composite/list/useCompositeListItem"),
      "\nimport { nativeMenuLabel } from '../utils/nativeMenuLabel.native';",
    );
    replace(
      "useCompositeListItem({ guess: true, label })",
      "useCompositeListItem({ guess: true, label: label ?? nativeMenuLabel(componentProps) })",
    );
    after(
      importFrom("../../internals/useRenderElement"),
      "\nimport { TextInput } from 'react-native';\nimport { hasNativeHardwareMenu } from '../../internals/NativeHardwareKeyScope.native';\nimport { isNativeEventPrevented } from '../../internals/nativeEventPrevented.native';\nimport { isNativeMenuKeyboardPress } from '../utils/useNativeMenuOpenMethod.native';",
    );
    replace(
      "const itemProps = parentMenuStore.useState('itemProps');",
      `const parentItemProps = parentMenuStore.useState('itemProps');
  const parentMenuOpen = parentMenuStore.useState('open');
  const itemProps = React.useMemo(() => ({
    ...parentItemProps,
    onPointerMove(event: React.PointerEvent<HTMLElement>) {
      const input = store.context.virtualFocusRef?.current;
      if (!store.select('open') || !input || TextInput.State.currentlyFocusedInput() as unknown !== input) {
        parentItemProps.onPointerMove?.(event);
      }
    },
  }), [parentItemProps, store]);`,
    );
    edits.push(
      prop("tabIndex", "parentVirtualFocus || !(open || highlighted) ? -1 : 0").replace(
        "tabIndex: !parentMenuOpen || parentVirtualFocus ? -1 : hasNativeHardwareMenu ? (disabled ? -1 : 0) : open || highlighted ? 0 : -1",
      ),
    );
    removeImports(
      "@base-ui/utils/shadowDom",
      "@base-ui/utils/isElementDisabled",
      "../../utils/popups/interactions/safePolygon",
    );
    replace("const focusReturnedThroughGuardRef = React.useRef(false);");
    replace("const positionerElement = store.useState('positionerElement');");
    edits.push(
      effect(
        "useIsoLayoutEffect",
        "positionerElement.addEventListener('focusout', $$$ARGS)",
      ).replace(""),
    );
    replace("const element = triggerElementRef.current;");
    replace(
      "element && isElementDisabled(element) && !disabled",
      "nativeButton && !disabled && React.isValidElement<{ disabled?: boolean }>(render) && render.props.disabled === true",
    );
    const focus = method("onFocus", "focusReturnedThroughGuardRef.current = false;");
    removeProperty(focus);
    after(
      method("onBlur", "parentMenuStore.setActiveIndex(null, REASONS.none)"),
      `,
        onClick(event: React.MouseEvent<HTMLElement>) {
          if (context.virtualFocus && store.select('open') &&
              store.select('lastOpenChangeReason') === REASONS.triggerHover &&
              !isNativeEventPrevented(event) && isNativeMenuKeyboardPress(event.nativeEvent)) {
            store.context.virtualFocusRef?.current?.focus();
          }
        }`,
    );
    removeProperty(prop("handleClose", "safePolygon($$$ARGS)"));
    after(prop("stickIfOpen", "openOnHover"), ", triggerElementRef");
    after(prop("mouseOnly", "true"), ", crossesGap: true");
    return root.commitEdits(edits);
  },
});
