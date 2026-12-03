import { definePatch } from "#patch";
import { createOverlaysEdits } from "#overlays";

export default definePatch({
  native(root, file) {
    const { edits, replace, addAfter, importFrom } = createOverlaysEdits(root, file);
    addAfter(importFrom("react"), '\nimport { StyleSheet, type ViewStyle } from "react-native";');
    replace(
      "usePopupPositioner(store, componentProps, { forwardedRef, keepMounted })",
      `usePopupPositioner(store, componentProps, {
    forwardedRef,
    keepMounted,
    allowUnanchored: true,
    positioning: { transformOrigin: { direction: getPositionerDirection(componentProps) } },
  })`,
    );
    addAfter(
      importFrom("../../utils/popups/useAnchoredPopupScrollLock"),
      `

function getPositionerDirection({ dir, style, render }: PopoverPositioner.Props) {
  const renderStyle = React.isValidElement<{ style?: ViewStyle }>(render)
    ? render.props.style
    : undefined;
  const direction = StyleSheet.flatten([
    typeof style === "function" ? undefined : style,
    renderStyle,
  ])?.direction ?? dir;
  return direction === "ltr" || direction === "rtl" ? direction : undefined;
}
`,
    );
    return root.commitEdits(edits);
  },
});
