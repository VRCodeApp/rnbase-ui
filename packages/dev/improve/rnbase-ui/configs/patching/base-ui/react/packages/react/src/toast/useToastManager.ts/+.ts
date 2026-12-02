import { requireNode, definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createCollectionsEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, importFrom } = createCollectionsEdits(root, file);
    const anchor = importFrom("./positioner/ToastPositioner");
    edits.push(
      anchor.replace(
        `${anchor.text()}\nimport type { NativeHostProps, NativeHostStyle } from '../rn-host';`,
      ),
    );
    const prop = root
      .findAll<"property_signature">({ rule: { kind: "property_signature" } })
      .find((node) => node.field("name").text() === "actionProps");
    if (!prop) {
      throw new Error(`Native collection patch drift in ${file}: toast action props missing`);
    }
    edits.push(
      requireNode(prop.field("type"), "type").replace(
        ": (Omit<React.ComponentPropsWithoutRef<'button'>, 'style'> & NativeHostProps<'button'> & { style?: NativeHostStyle }) | undefined",
      ),
    );
    return root.commitEdits(edits);
  },
});
