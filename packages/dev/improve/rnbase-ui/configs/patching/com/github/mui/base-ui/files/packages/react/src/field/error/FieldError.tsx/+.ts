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
        "const { render, id: idProp, className, match, style, ...elementProps } = componentProps;",
      ).replace(
        "const { render, id: idProp, className, match, style, onEnter, onExit, ...elementProps } = componentProps;",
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
    after(
      matching("const errorRef = $VALUE;"),
      `
  useNativePopupEnter(rendered, errorRef, animateEntry ? onEnter : undefined, NOOP);
  useNativeAnimation(transitionStatus === 'ending' ? onExit : undefined, () => setMounted(false));`,
    );
    const ref = one(
      root
        .findAll<"pair">({ rule: { kind: "pair" } })
        .filter(
          (pair) => pair.field("key").text() === "ref" && pair.field("value").text() === "errorRef",
        ),
      "error transition completion ref",
    );
    edits.push(ref.replace("enabled: !rendered && onExit == null, ref: errorRef"));
    const match = one(
      root
        .findAll<"property_signature">({ rule: { kind: "property_signature" } })
        .filter((node) => node.field("name")?.text() === "match"),
      "Field.Error match property",
    );
    after(
      match,
      `;
  /** Starts the native entry animation when validation shows a new error. */
  onEnter?: NativeAnimation | undefined;
  /** Retains the error until complete is called. Return a cleanup to stop an interrupted exit. */
  onExit?: NativeAnimation | undefined`,
    );
    return root.commitEdits(edits);
  },
});
