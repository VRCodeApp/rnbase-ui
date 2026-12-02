import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createPatchEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, one, matching } = createPatchEdits(root, file);
    // Metro can require this module inside a fastComponent render, after its setup has run.
    // Use the upstream per-selector subscription to keep hook order independent of load order.
    const fastHookImports = root
      .findAll({ rule: { kind: "import_statement" } })
      .filter((node) => node.field("source")?.text().slice(1, -1) === "../fastHooks");
    if (fastHookImports.length !== 2) {
      throw new Error(`Native store patch drift in ${file}: expected both fastHooks imports`);
    }
    edits.push(
      matching("canUseRawUseSyncExternalStore ? useStoreFast : useStoreLegacy").replace(
        "canUseRawUseSyncExternalStore ? useStoreR19 : useStoreLegacy",
      ),
      ...fastHookImports.map((node) => node.replace("")),
      matching("register($HOOKS);").replace(""),
      one(
        root.findAll({
          rule: {
            kind: "export_statement",
            has: {
              kind: "type_alias_declaration",
              has: { field: "name", regex: "^StoreInstance$" },
            },
          },
        }),
        "StoreInstance export",
      ).replace(""),
      one(
        root.findAll({
          rule: {
            kind: "function_declaration",
            has: { field: "name", regex: "^useStoreFast$" },
          },
        }),
        "useStoreFast declaration",
      ).replace(""),
    );
    return root.commitEdits(edits);
  },
});
