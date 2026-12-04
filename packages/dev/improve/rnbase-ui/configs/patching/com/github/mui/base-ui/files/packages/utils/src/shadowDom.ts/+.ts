import { definePatch, editStatements, requireNode } from "#patch";

export default definePatch({
  nativeRuntime(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @floating-ui/utils/dom",
        `import { isShadowRoot } from "@floating-ui/utils/dom";
import { compileNativeSelector } from "./native/closest.native.js";
export { registerNativeHostSelectors } from "./native/closest.native.js";`,
      );
      module.replace(
        "export function closest (",
        `export function closest(node, selector) {
  let matchNative;
  for (let current = node; current; current =
    current.assignedSlot ?? current.parentNode ?? (isShadowRoot(current) ? current.host : null)) {
    if (current.nodeType !== 1) continue;
    const matches = typeof current.matches === "function"
      ? current.matches(selector)
      : (matchNative ??= compileNativeSelector(selector))(current);
    if (matches) return current;
  }
  return null;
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

type Host = NativeHostRef<'div'>;
type ClosestNode = { readonly nodeType: number; readonly parentNode: ClosestNode | null };`,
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
  node: ClosestNode | Host | null | undefined,
  selector: string,
): Element | null;

/** @internal Records the selectors' attributes for a committed RNBase host. */
export declare function registerNativeHostSelectors(
  host: object,
  tag: string,
  attributes: ReadonlyMap<string, string>,
): void;`,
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
 * Finds the nearest matching element in the Fabric node ancestry, including the starting element.
 * RNBase hosts supply their tag and selector attributes. Other Fabric elements expose their
 * native tag name and nativeID. A malformed selector throws once an element is encountered.
 */`,
    );
  },
});
