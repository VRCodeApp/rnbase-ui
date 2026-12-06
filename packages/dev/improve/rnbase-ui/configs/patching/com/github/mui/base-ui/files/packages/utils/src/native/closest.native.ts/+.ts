import { createModule } from "#patch";

export default createModule(
  "Compile selectors against Fabric public nodes and the committed RNBase host semantics.",
  String.raw`import { compile, type Options } from "css-select";
import { parse, SelectorType, type Selector } from "css-what";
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

// CSS identifiers include non-ASCII characters. Hex escapes also keep these
// characters intact when css-what reads them next to another escape.
function escapeNonAscii(selector: string) {
  if (!/[^\x00-\x7f]/.test(selector)) return selector;
  return selector.replace(/\\[\s\S]|[^\x00-\x7f]/gu, (part) => {
    const value = part.startsWith("\\") ? part.slice(1) : part;
    const code = value.codePointAt(0)!;
    return code < 128 ? part : "\\" + code.toString(16) + " ";
  });
}

function asciiLower(value: string) {
  return value.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
}

function nativeClassMatcher(ignoreCase: boolean) {
  return (element: SelectorElement, word?: string | null) => {
    if (!word) return false;
    const classes = getAttributeValue(element, "class");
    if (!classes) return false;
    // HTML class tokens split only at ASCII whitespace (including form feed).
    const words = classes.split(/[\t\n\f\r ]+/);
    return ignoreCase ? words.some((value) => asciiLower(value) === word) : words.includes(word);
  };
}

// css-what lowercases parsed pseudo names. Mixed-case internal names therefore
// cannot collide with a pseudo supplied by the caller.
function prepareClassSelectors(groups: Selector[][]) {
  for (const group of groups) {
    for (const [index, token] of group.entries()) {
      if (token.type === SelectorType.Pseudo && Array.isArray(token.data)) {
        prepareClassSelectors(token.data);
      }
      if (token.type === SelectorType.Attribute && token.namespace === null &&
          token.name.toLowerCase() === "class" && token.action === "element") {
        const insensitive = token.ignoreCase === true;
        group[index] = {
          type: SelectorType.Pseudo,
          name: insensitive ? "nativeClassInsensitive" : "nativeClass",
          data: insensitive ? asciiLower(token.value) : token.value,
        };
      }
    }
  }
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
  pseudos: Object.assign(Object.create(null), {
    nativeClass: nativeClassMatcher(false),
    nativeClassInsensitive: nativeClassMatcher(true),
  }),
  cacheResults: false,
  relativeSelector: false,
};

export function compileNativeSelector(selector: string) {
  if (!selector || /^[\t\n\f\r ]+$/.test(selector)) throw new SyntaxError("A selector must not be empty");
  try {
    const groups = parse(escapeNonAscii(selector));
    prepareClassSelectors(groups);
    return compile(groups, options);
  } catch (error) {
    throw new SyntaxError(error instanceof Error ? error.message : String(error));
  }
}
`,
);
