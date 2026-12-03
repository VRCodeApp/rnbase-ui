import { createMenusEdits } from "#menus";
import { definePatch } from "#patch";

export default definePatch({
  native(root, file) {
    const { after, edits, importFrom, kind, prop, replace } = createMenusEdits(root, file);
    after(
      importFrom("../../internals/useOpenChangeComplete"),
      "\nimport { useNativeAnimation, type NativeAnimation } from '../../internals/useNativeAnimation.native';",
    );
    const rest = kind(
      "rest_pattern",
      (node) => node.text() === "...elementProps",
      "indicator props",
    );
    edits.push(rest.replace("onExit, ...elementProps"));
    replace(
      "const { transitionStatus, mounted, setMounted } = useTransitionStatus(item.checked);",
      `const { transitionStatus: status, mounted, setMounted } = useTransitionStatus(item.checked);
  const transitionStatus = item.checked && status === 'ending' ? undefined : status;
  useNativeAnimation(transitionStatus === 'ending' ? onExit : undefined, () => setMounted(false));`,
    );
    edits.push(
      prop("enabled", "!item.checked").replace("enabled: !item.checked && onExit == null"),
    );
    after(
      kind(
        "property_signature",
        (node) => node.field("name")?.text() === "keepMounted",
        "keepMounted",
      ),
      `;
  /**
   * Runs while the indicator exits. Call complete to end the exit, and return
   * a cleanup to stop the animation if the item is selected again or unmounts.
   */
  onExit?: NativeAnimation | undefined`,
    );
    return root.commitEdits(edits);
  },
});
