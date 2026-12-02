import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createMenusEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, prop, method } = createMenusEdits(root, file);
    edits.push(prop("autoCorrect", "'off'").replace("autoCorrect: false"));
    edits.push(prop("spellCheck", "'false'").replace("spellCheck: false"));
    replace(
      "event.key.startsWith('Arrow')",
      "(event.key ?? event.nativeEvent?.key ?? '').startsWith('Arrow')",
    );
    const change = method("onChange", "commitValue($$$ARGS)");
    edits.push(
      change.replace(`onChange(event: React.ChangeEvent<HTMLInputElement>) {
          const text = (event.nativeEvent as Event & { text?: string }).text;
          if (text !== undefined) {
            commitValue(text, event.nativeEvent);
          }
        }`),
    );
    return root.commitEdits(edits);
  },
});
