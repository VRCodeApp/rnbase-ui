import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove('"use client" ;');
      module.remove("export interface ScrollAreaViewportContext");
      module.replace(
        "export const ScrollAreaViewportContext",
        "export const ScrollAreaViewportContext = React.createContext(false);",
      );
      {
        const body = module.body("export function useScrollAreaViewportContext");
        body.replace(
          "const context",
          `if (!React.useContext(ScrollAreaViewportContext)) {
    throw new Error(
      "Base UI: ScrollAreaViewportContext missing. ScrollAreaViewport parts must be placed within <ScrollArea.Viewport>.",
    );
  }`,
        );
        body.remove("if ( context ===", "return");
      }
    });
  },
});
