import { createPatchEdits } from "#forms";
import { definePatch } from "#patch";

export default definePatch({
  native(root, file) {
    const { after, edits, importFrom, matching, one } = createPatchEdits(root, file);
    after(
      importFrom("../../internals/useOpenChangeComplete"),
      `
import { NOOP } from '@base-ui/utils/empty';
import { useNativeAnimation, useNativePopupEnter, type NativeAnimation } from '../../internals/useNativeAnimation.native';`,
    );
    edits.push(
      matching(
        "const { render, className, style, keepMounted = false, ...elementProps } = componentProps;",
      ).replace(
        "const { render, className, style, keepMounted = false, onEnter, onExit, ...elementProps } = componentProps;",
      ),
      matching(
        "const { mounted, transitionStatus, setMounted } = useTransitionStatus(rendered);",
      ).replace(
        `const { mounted, transitionStatus: status, setMounted } = useTransitionStatus(rendered);
  const transitionStatus = rendered && status === 'ending' ? undefined : status;
  const [animateEntry, setAnimateEntry] = React.useState(false);
  if (!rendered && animateEntry) setAnimateEntry(false);
  if (onEnter && rendered && status === 'starting' && !animateEntry) setAnimateEntry(true);`,
      ),
    );
    const enabled = one(
      root
        .findAll<"pair">({ rule: { kind: "pair" } })
        .filter(
          (node) =>
            node.field("key").text() === "enabled" && node.field("value").text() === "!rendered",
        ),
      "default exit completion guard",
    );
    edits.push(enabled.replace("enabled: !rendered && onExit == null"));
    after(
      matching("const indicatorRef = $VALUE;"),
      `
  useNativePopupEnter(rendered, indicatorRef, animateEntry ? onEnter : undefined, NOOP);
  useNativeAnimation(
    transitionStatus === 'ending' ? onExit : undefined,
    () => setMounted(false),
    undefined,
    { batchCompletion: true },
  );`,
    );
    const keepMounted = one(
      root
        .findAll<"property_signature">({ rule: { kind: "property_signature" } })
        .filter((node) => node.field("name")?.text() === "keepMounted"),
      "keepMounted property",
    );
    after(
      keepMounted,
      `;
  /**
   * Runs when the indicator enters. Call complete when it finishes and return
   * a cleanup to stop the animation if the indicator leaves or unmounts.
   */
  onEnter?: NativeAnimation | undefined;
  /**
   * Runs while the indicator exits. Call complete when it finishes and return
   * a cleanup to stop the animation if the indicator reopens or unmounts.
   */
  onExit?: NativeAnimation | undefined`,
    );
    return root.commitEdits(edits);
  },
});
