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
      "\nimport { useNativeHostFocusRef } from '../../internals/NativeHardwareKeyScope.native';\nimport { useMenuRootContext } from '../root/MenuRootContext';\nimport { useNativeMenuItemProps } from './useNativeMenuItemProps.native';",
    );
    after(
      variable("itemRef"),
      "\n  const { virtualFocus } = useMenuRootContext();\n  const hostFocusRef = useNativeHostFocusRef(virtualFocus, true);\n  const registerItemProps = useNativeMenuItemProps(itemRef, id, disabled, params.nativeDisabled === true, itemMetadata.type === 'submenu-trigger');",
    );
    after(
      kind(
        "property_signature",
        (node) => node.field("name").text() === "nativeButton",
        "nativeButton prop",
      ),
      ";\n  nativeDisabled?: boolean | undefined",
    );
    const enter = kind(
      "method_definition",
      (node) => node.field("name").text() === "onMouseEnter",
      "submenu trigger pointer enter handler",
    );
    edits.push(enter.field("name").replace("onPointerEnter"));
    replace(
      "itemMetadata.type !== 'submenu-trigger'",
      "itemMetadata.type !== 'submenu-trigger' || event.nativeEvent.pointerType === 'touch'",
    );
    const merge = find("mergeProps<'div'>($$$ARGS)");
    const { start, end } = merge.range();
    edits.push(
      { startPos: start.index, endPos: start.index, insertedText: "registerItemProps(" },
      { startPos: end.index, endPos: end.index, insertedText: ")" },
    );
    replace(
      "[commonProps, getButtonProps, itemMetadata]",
      "[commonProps, getButtonProps, itemMetadata, registerItemProps]",
    );
    replace(
      "const mergedRef = useMergedRefs(itemRef, buttonRef);",
      "const mergedRef = useMergedRefs(itemRef, buttonRef, hostFocusRef);",
    );
    return root.commitEdits(edits);
  },
});
