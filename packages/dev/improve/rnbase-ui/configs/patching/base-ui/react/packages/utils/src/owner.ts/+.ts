import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  nativeDeclaration(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from ../rn-host.native.js",
        "export declare function ownerWindow(node: object | null): typeof globalThis;",
      );
      module.remove("export { getWindow as");
      module.replace(
        "export declare function ownerDocument",
        "export declare function ownerDocument(node: object | null): Document;",
      );
    });
  },
});
