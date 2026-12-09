import { definePatch } from "#patch";

import { createMenusEdits } from "#menus";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, importFrom, after, variable } = createMenusEdits(root, file);
    after(
      importFrom("../../internals/composite/list/useCompositeListItem"),
      "\nimport { nativeMenuLabel } from '../utils/nativeMenuLabel.native';",
    );
    replace(
      "useCompositeListItem({ guess: true, label })",
      "useCompositeListItem({ guess: true, label: label ?? nativeMenuLabel(componentProps) })",
    );
    if (file === "menu/item/MenuItem.native.tsx") {
      after(
        importFrom("../../internals/useBaseUiId"),
        "\nimport { resolveRenderedId } from '../../internals/resolveRenderedId';",
      );
      replace(
        "const id = useBaseUiId(idProp);",
        "const id = resolveRenderedId(componentProps, useBaseUiId(idProp));",
      );
      replace(
        "const disabled = disabledProp || rootDisabled;",
        `const renderedDisabled = nativeButton &&
    React.isValidElement<{ disabled?: boolean }>(componentProps.render) &&
    componentProps.render.props.disabled === true;
  const disabled = disabledProp || rootDisabled || renderedDisabled;`,
      );
    }
    after(
      importFrom("../../merge-props"),
      "\nimport { useNativeHostFocusRef } from '../../internals/NativeHardwareKeyScope.native';\nimport { useNativeMenuItemProps } from '../item/useNativeMenuItemProps.native';",
    );
    replace(
      "const { store } = useMenuRootContext();",
      "const { store, virtualFocus } = useMenuRootContext();\n  const hostFocusRef = useNativeHostFocusRef(virtualFocus, true);",
    );
    replace(
      "[linkRef, buttonRef, forwardedRef, listItem.ref]",
      "[linkRef, buttonRef, forwardedRef, listItem.ref, hostFocusRef]",
    );
    after(
      variable("id"),
      "\n  const registerItemProps = useNativeMenuItemProps(linkRef, id, false);",
    );
    after(
      importFrom("react"),
      `
import { Linking } from 'react-native';
import { isNativeEventPrevented } from '../../internals/nativeEventPrevented.native';`,
    );
    replace(
      "return mergeProps<'a'>(commonProps, externalProps, getButtonProps);",
      `const { href, onClick, ...linkProps } = mergeProps<'a'>(commonProps, externalProps);
      // Native hosts share one navigation callback regardless of their rendered element or
      // whether activation came from Pressability, an Android View click or the keyboard handler.
      return registerItemProps(getButtonProps({
        ...linkProps,
        onClick(event) {
          onClick?.(event);
          if (typeof href === 'string' && /^[a-z][a-z\\d+.-]*:/i.test(href) && !isNativeEventPrevented(event)) {
            void Linking.openURL(href).catch(() => {});
          }
        },
      }));`,
    );
    return root.commitEdits(edits);
  },
});
