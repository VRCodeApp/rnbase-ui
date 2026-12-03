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
      importFrom("../../internals/useRenderElement"),
      "\nimport { hasNativeHardwareMenu } from '../../internals/NativeHardwareKeyScope.native';\nimport { isNativeEventPrevented } from '../../internals/nativeEventPrevented.native';\nimport { isNativeMenuKeyboardPress } from '../utils/useNativeMenuOpenMethod.native';",
    );
    edits.push(
      prop("tabIndex", "parentVirtualFocus || !(open || highlighted) ? -1 : 0").replace(
        "tabIndex: hasNativeHardwareMenu && !parentVirtualFocus ? (disabled ? -1 : 0) : parentVirtualFocus || !(open || highlighted) ? -1 : 0",
      ),
    );
    removeImports(
      "@base-ui/utils/shadowDom",
      "@base-ui/utils/isElementDisabled",
      "@base-ui/utils/warn",
      "@base-ui/utils/safeReact",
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
    replace("if (process.env.NODE_ENV !== 'production') { $$$BODY }");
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
    return root.commitEdits(edits);
  },
});
