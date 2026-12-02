import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createRangesEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits } = createRangesEdits(root, file);
    const inputRef = root
      .findAll<"property_signature">({ rule: { kind: "property_signature" } })
      .find((node) => node.field("name").text() === "inputRef");
    if (!inputRef) throw new Error(`Native range patch drift in ${file}: missing inputRef`);
    edits.push(
      inputRef.replace(
        `${inputRef.text()}; attachInput: React.RefCallback<HTMLInputElement>; validationStep: number | 'any'`,
      ),
    );
    return root.commitEdits(edits);
  },
});
