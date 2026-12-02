import { definePatch } from "#patch";

import { createMenusEdits } from "#menus";
export default definePatch({
  native: (root, file) => {
    const { edits, kind, find, replace, importFrom, after, variable } = createMenusEdits(
      root,
      file,
    );
    after(
      importFrom("./useMenuItemCommonProps"),
      "\nimport { useNativeMenuItemProps } from './useNativeMenuItemProps.native';",
    );
    after(
      variable("itemRef"),
      "\n  const registerItemProps = useNativeMenuItemProps(itemRef, id, disabled, params.nativeDisabled === true, itemMetadata.type === 'submenu-trigger');",
    );
    after(
      kind(
        "property_signature",
        (node) => node.field("name").text() === "nativeButton",
        "nativeButton prop",
      ),
      ";\n  nativeDisabled?: boolean | undefined",
    );
    const merge = find("mergeProps<'div'>($$$ARGS)");
    edits.push(merge.replace(`registerItemProps(${merge.text()})`));
    replace(
      "[commonProps, getButtonProps, itemMetadata]",
      "[commonProps, getButtonProps, itemMetadata, registerItemProps]",
    );
    return root.commitEdits(edits);
  },
});
