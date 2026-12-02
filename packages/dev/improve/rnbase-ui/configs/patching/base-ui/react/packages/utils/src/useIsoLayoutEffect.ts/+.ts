import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove('"use client"', "import from react", "const noop");
      module.replace(
        "export const useIsoLayoutEffect",
        'export { useLayoutEffect as useIsoLayoutEffect } from "react";',
      );
    });
  },
});
