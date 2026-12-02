import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  nativeDeclaration(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from ../internals/nativeEventTypes.native.js",
        `import type { NativeHostRef } from './nativeHostTypes.js';

type Host = NativeHostRef<'div'>;`,
      );
      module.remove("import from ../rn-host.native.js");
      module.replace(
        "export declare function activeElement",
        "export declare function activeElement(doc: Document): Host | null;",
      );
      module.replace(
        "export declare function contains",
        "export declare function contains(parent?: Host | null, child?: Host | null): boolean;",
      );
      module.replace(
        "export declare function closest < K extends keyof HTMLElementTagNameMap",
        `export declare function closest<Element extends Host = Host>(
  node: Host | null | undefined,
  selector: string,
): Element | null;`,
      );
      module.remove(
        "export declare function closest < K extends keyof SVGElementTagNameMap",
        "export declare function closest < E",
      );
      module.replace(
        "export declare function getTarget",
        `export declare function getTarget<Target>(event: {
  target: Target | null;
  composedPath?(): (Target | null)[];
}): Target | null;`,
      );
    });
  },
});
