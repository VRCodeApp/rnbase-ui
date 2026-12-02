import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        '"use client" ;',
        `export { FloatingPortal as FloatingPortalLite } from "./FloatingPortal.native";

export type { FloatingPortalLiteProps, FloatingPortalLiteState } from "./FloatingPortalLite.tsx";`,
      );
      module.remove(
        "import from react",
        "import from react-dom",
        "import from ../../../internals/types",
        "import from ./FloatingPortal",
        "type PortalContainer",
        "export const FloatingPortalLite",
        "export interface FloatingPortalLiteState",
        "export interface FloatingPortalLiteProps",
        "export namespace FloatingPortalLite",
      );
    });
  },
});
