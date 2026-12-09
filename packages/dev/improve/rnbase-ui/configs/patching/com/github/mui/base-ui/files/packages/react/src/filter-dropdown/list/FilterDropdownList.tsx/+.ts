import { requireNode, definePatch } from "#patch";

import { createMenusEdits } from "#menus";
export default definePatch({
  native: (root, file) => {
    const { edits, find, importFrom, removeImports, after, variable } = createMenusEdits(
      root,
      file,
    );
    removeImports("@base-ui/utils/shadowDom", "../utils/refocusOwner");
    after(
      importFrom("../../internals/useRenderElement"),
      "\nimport { useNativeHostFocusRef } from '../../internals/NativeHardwareKeyScope.native';\nimport { nativeListHost } from '../../utils/popups/viewport/nativeListViewport.native';\nimport { useNativeFilterListFocus } from './useNativeFilterListFocus.native';",
    );
    edits.push(
      variable("pointerPressRef").replace(
        "const focusProps = useNativeFilterListFocus(context);\n  const hostFocusRef = useNativeHostFocusRef(true, true);",
      ),
    );
    edits.push(variable("defaultProps").replace("const defaultProps = { ...focusProps, id };"));
    const render = find("useRenderElement('div', componentProps, $OPTIONS)");
    const tag = requireNode(render.field("arguments"), "arguments")
      .children()
      .find((node) => node.is("string"))!;
    edits.push(tag.replace("nativeListHost(style)"));
    const refs = find("[forwardedRef, registerIdRef]");
    edits.push(refs.replace("[forwardedRef, registerIdRef, hostFocusRef]"));
    return root.commitEdits(edits);
  },
});
