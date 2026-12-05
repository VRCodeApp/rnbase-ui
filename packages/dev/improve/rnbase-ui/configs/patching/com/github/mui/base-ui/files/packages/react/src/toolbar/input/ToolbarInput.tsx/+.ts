import { requireNode, definePatch } from "#patch";

import { createCollectionsEdits } from "#collections";
export default definePatch({
  native: (root, file) => {
    const { edits, one, importFrom } = createCollectionsEdits(root, file);
    const anchor = importFrom("../../internals/composite/item/CompositeItem");
    edits.push(
      anchor.replace(
        `${anchor.text()}\nimport { Platform } from 'react-native';\nimport { useToolbarInputNavigation } from './useToolbarInputNavigation.native';`,
      ),
    );
    const itemMetadata = one("const itemMetadata = React.useMemo($CALLBACK, $DEPS);");
    edits.push(
      itemMetadata.replace(`const { canNavigateFromInput, inputNavigationProps } = useToolbarInputNavigation(componentProps, disabled, orientation);
  const itemMetadata = React.useMemo(
    () => ({ disabled, focusableWhenDisabled, canNavigateFromInput }),
    [disabled, focusableWhenDisabled, canNavigateFromInput],
  );`),
    );
    edits.push(
      one("[defaultProps, elementProps, focusableWhenDisabledProps]").replace(
        "[inputNavigationProps, defaultProps, elementProps, focusableWhenDisabledProps]",
      ),
    );
    const pointerProps = one("const defaultProps: HTMLProps = $PROPS;");
    edits.push(
      pointerProps.replace(
        pointerProps.text().replace(
          "const defaultProps: HTMLProps = {",
          `const defaultProps: HTMLProps = {
    // Android keeps the previous disabled accessibility state when it is omitted.
    ...(Platform.OS === 'android' && {
      'aria-disabled': disabled || elementProps.accessibilityState?.disabled === true,
    }),`,
        ),
      ),
    );
    edits.push(
      one(
        "const { props: focusableWhenDisabledProps } = useFocusableWhenDisabled($PARAMS);",
      ).replace(
        "const { props: { onKeyDown: _preventDisabledTextKey, ...focusableWhenDisabledProps } } = useFocusableWhenDisabled(" +
          requireNode(one("useFocusableWhenDisabled($PARAMS)").field("arguments"), "arguments")
            .text()
            .slice(1, -1) +
          ");",
      ),
    );
    return root.commitEdits(edits);
  },
});
