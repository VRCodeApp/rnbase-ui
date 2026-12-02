import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createMenusEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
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
      "\nimport { useNativeMenuItemProps } from '../item/useNativeMenuItemProps.native';",
    );
    after(
      variable("id"),
      "\n  const registerItemProps = useNativeMenuItemProps(linkRef, id, false);",
    );
    replace(
      "mergeProps<'a'>(commonProps, externalProps, getButtonProps)",
      "registerItemProps(mergeProps<'a'>(commonProps, externalProps, getButtonProps))",
    );
    return root.commitEdits(edits);
  },
});
