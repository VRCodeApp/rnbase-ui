import { definePatch } from "#patch";
import { createMenusEdits } from "#menus";

export default definePatch({
  native: (root, file) => {
    const { edits, find, importFrom, after, replace } = createMenusEdits(root, file);
    after(
      importFrom("../../internals/useRenderElement"),
      "\nimport { useNativeButtonKeyboard } from '../../internals/NativeHardwareKeyScope.native';",
    );
    const render = find("return useRenderElement($$$ARGS);");
    edits.push({
      startPos: render.range().start.index,
      endPos: render.range().start.index + "return ".length,
      insertedText: "const targetRef = React.useRef<HTMLElement>(null);\n  const element = ",
    });
    replace("[forwardedRef, buttonRef]", "[forwardedRef, buttonRef, targetRef]");
    after(
      render,
      `
  const nativeProps = (element as React.ReactElement<{ tabIndex?: number; focusable?: boolean }> | null)?.props;
  const skipTab = nativeProps?.tabIndex != null ? nativeProps.tabIndex < 0 : nativeProps?.focusable === false;
  const { registration } = useNativeButtonKeyboard(targetRef, false, skipTab);
  return registration ? <>{element}{registration}</> : element;`,
    );
    return root.commitEdits(edits);
  },
});
