import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  nativeDeclaration(root) {
    return editStatements(root, (module) => {
      module.replace(
        "export { isHTMLElement }",
        `import type { NativeHostRef } from './nativeHostTypes.js';

export declare function isHTMLElement(value: unknown): value is NativeHostRef<'div'>;`,
      );
    });
  },
});
