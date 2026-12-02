import type { Edit, NamedKinds, SgNode } from "@codemod.com/jssg-types/main";
import type TSX from "@codemod.com/jssg-types/langs/tsx";
import { propertyName } from "#rules/property-name";
type Node = SgNode<TSX>;

export function createSelectsEdits(root: Node, file: string) {
  const edits: Edit[] = [];
  function one<N extends Node>(matches: N[], description: string) {
    if (matches.length !== 1) {
      throw new Error(
        `Native select patch drift in ${file}: expected one ${description}, found ${matches.length}`,
      );
    }
    return matches[0];
  }

  function kind<K extends NamedKinds<TSX>>(
    type: K,
    predicate: (node: SgNode<TSX, K>) => boolean,
    description: string,
  ) {
    const nodes = root.findAll({ rule: { kind: type } }) as SgNode<TSX, K>[];
    return one(nodes.filter(predicate), description);
  }

  function find(pattern: string) {
    return one(root.findAll({ rule: { pattern } }), pattern);
  }

  function replace(pattern: string, replacement = "") {
    edits.push(find(pattern).replace(replacement));
  }

  function from(module: string, binding?: string) {
    return kind(
      "import_statement",
      (node) =>
        node.field("source")?.text().slice(1, -1) === module &&
        (!binding ||
          node
            .findAll<"import_specifier">({ rule: { kind: "import_specifier" } })
            .some((specifier) => specifier.field("name").text() === binding)),
      `import from ${module}`,
    );
  }

  function removeImports(...modules: string[]) {
    modules.forEach((module) => edits.push(from(module).replace("")));
  }

  function after(node: Node, insertedText: string) {
    const index = node.range().end.index;
    edits.push({ startPos: index, endPos: index, insertedText });
  }

  function property(name: string) {
    return kind("property_signature", (node) => node.field("name").text() === name, name);
  }

  function method(name: string) {
    return kind(
      "method_definition",
      (node) => node.field("name").text() === name,
      `method ${name}`,
    );
  }

  function pair(key: string, value: string) {
    return kind(
      "pair",
      (node) =>
        propertyName(node.field("key")) === key &&
        node.field("value").matches({ rule: { pattern: value } }),
      `property ${key} with value ${value}`,
    );
  }

  function removeBinding(name: string, initializer: string) {
    const declaration = kind(
      "variable_declarator",
      (node) =>
        node.field("name").is("object_pattern") &&
        node.field("value")?.matches({ rule: { pattern: initializer } }) === true,
      `destructuring from ${initializer}`,
    );
    const binding = one(
      declaration
        .field("name")
        .children()
        .filter((node) => node.is("shorthand_property_identifier_pattern") && node.text() === name),
      `${name} binding`,
    );
    edits.push(binding.replace(""));
    const nextToken = binding.nextAll().find((node) => !node.is("comment"));
    if (nextToken?.is(",")) {
      edits.push(nextToken.replace(""));
    }
  }
  return {
    edits,
    one,
    kind,
    find,
    replace,
    from,
    removeImports,
    after,
    property,
    method,
    pair,
    removeBinding,
  };
}
