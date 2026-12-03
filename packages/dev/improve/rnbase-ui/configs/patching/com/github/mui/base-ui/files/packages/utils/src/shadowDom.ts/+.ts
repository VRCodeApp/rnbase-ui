import { definePatch, editStatements, requireNode } from "#patch";

export default definePatch({
  nativeRuntime(root) {
    return editStatements(root, (module) => {
      module
        .body("export function closest (")
        .body("while ( current )")
        .replace(
          "if ( isElement ( current ) && current . matches",
          `if (typeof current.matches === "function" && isElement(current) && current.matches(selector)) {
      return current;
    }`,
        );
    });
  },

  nativeDeclaration(root) {
    const comment = requireNode(
      root
        .children()
        .find(
          (node) =>
            node.is("comment") && node.text().includes("Finds the closest matching element"),
        ),
      "closest documentation",
    );
    const declaration = editStatements(root, (module) => {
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
    return declaration.replace(
      comment.text(),
      `/**
 * Delegates selectors to an available Element.matches method while walking the ancestry.
 * Stock Fabric nodes have no selector matcher, so their ancestry yields null.
 */`,
    );
  },
});
