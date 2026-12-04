import { createModule } from "#patch";

export default createModule(
  "Compile selectors against Fabric public nodes and the committed RNBase host semantics.",
  `import { compile, type Options } from "css-select";
type SelectorNode = {
  readonly nodeType: number;
  readonly parentNode: SelectorNode | null;
  readonly childNodes: ArrayLike<SelectorNode>;
  readonly textContent: string | null;
};
type SelectorElement = SelectorNode & {
  readonly tagName: string;
  readonly id: string;
  readonly previousElementSibling: SelectorElement | null;
};

const hostSelectors = new WeakMap<object, {
  tag: string;
  attributes: ReadonlyMap<string, string>;
}>();

export function registerNativeHostSelectors(
  host: object,
  tag: string,
  attributes: ReadonlyMap<string, string>,
) {
  hostSelectors.set(host, { tag, attributes });
}

function getChildren(node: SelectorNode): SelectorNode[] {
  return Array.from(node.childNodes ?? []);
}

function getAttributeValue(element: SelectorElement, name: string): string | undefined {
  const value = hostSelectors.get(element)?.attributes.get(name);
  return value ?? (name === "id" ? element.id || undefined : undefined);
}

const options: Options<SelectorNode, SelectorElement> = {
  adapter: {
    isTag: (node): node is SelectorElement => node.nodeType === 1,
    getAttributeValue,
    hasAttrib: (node, name) => getAttributeValue(node, name) !== undefined,
    getName: (node) => (hostSelectors.get(node)?.tag ?? node.tagName).toLowerCase(),
    getChildren,
    getParent: (node) => node.parentNode,
    getSiblings: (node) => {
      const parent = node.parentNode;
      return parent ? getChildren(parent) : [node];
    },
    prevElementSibling: (node) => (node as SelectorElement).previousElementSibling,
    getText: (node) => node.textContent ?? "",
    // closest compiles a predicate and never uses the bulk query API.
    removeSubsets: (nodes) => nodes,
  },
  cacheResults: false,
  relativeSelector: false,
};

export function compileNativeSelector(selector: string) {
  if (!selector.trim()) throw new SyntaxError("A selector must not be empty");
  try {
    return compile(selector, options);
  } catch (error) {
    throw new SyntaxError(error instanceof Error ? error.message : String(error));
  }
}
`,
);
