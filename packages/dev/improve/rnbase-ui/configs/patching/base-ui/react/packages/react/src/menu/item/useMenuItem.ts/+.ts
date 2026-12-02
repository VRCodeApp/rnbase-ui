import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createMenusEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, find, replace, importFrom, after, variable } = createMenusEdits(root, file);
    after(
      importFrom("./useMenuItemCommonProps"),
      "\nimport { useNativeMenuItemProps } from './useNativeMenuItemProps.native';",
    );
    after(
      variable("itemRef"),
      "\n  const registerItemProps = useNativeMenuItemProps(itemRef, id, disabled, itemMetadata.type === 'submenu-trigger');",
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
