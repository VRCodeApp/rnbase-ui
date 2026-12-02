import type { Edit, NamedKinds, SgNode } from "@codemod.com/jssg-types/main";
import type TSX from "@codemod.com/jssg-types/langs/tsx";
import { propertyName } from "#rules/property-name";
type Node = SgNode<TSX>;

export function createComboboxesEdits(root: Node, file: string) {
  const edits: Edit[] = [];
  function one<N extends Node>(nodes: N[], description: string) {
    if (nodes.length !== 1) {
      throw new Error(
        `Native combobox patch drift in ${file}: expected one ${description}, found ${nodes.length}`,
      );
    }
    return nodes[0];
  }

  function kind<K extends NamedKinds<TSX>>(
    type: K,
    predicate: (node: SgNode<TSX, K>) => boolean,
    description: string,
  ) {
    const matches = root.findAll({ rule: { kind: type } }) as SgNode<TSX, K>[];
    return one(matches.filter(predicate), description);
  }

  function find(pattern: string) {
    return one(root.findAll({ rule: { pattern } }), pattern);
  }

  function replace(pattern: string, source = "") {
    edits.push(find(pattern).replace(source));
  }

  function after(node: Node, insertedText: string) {
    const index = node.range().end.index;
    edits.push({ startPos: index, endPos: index, insertedText });
  }

  function removeProperty(node: Node) {
    const comma = node.next();
    edits.push({
      startPos: node.range().start.index,
      endPos: comma?.is(",") ? comma.range().end.index : node.range().end.index,
      insertedText: "",
    });
  }

  function from(module: string) {
    return kind(
      "import_statement",
      (node) => node.field("source")?.text().slice(1, -1) === module,
      `import from ${module}`,
    );
  }

  function removeImports(...modules: string[]) {
    modules.forEach((module) => edits.push(from(module).replace("")));
  }

  function method(name: string) {
    return kind(
      "method_definition",
      (node) => node.field("name").text() === name,
      `method ${name}`,
    );
  }

  function property(name: string) {
    return kind("property_signature", (node) => node.field("name").text() === name, name);
  }

  function pair(name: string, value: string) {
    return kind(
      "pair",
      (node) =>
        propertyName(node.field("key")) === name &&
        node.field("value").matches({ rule: { pattern: value } }),
      `property ${name} with value ${value}`,
    );
  }

  function highlightReason() {
    edits.push(
      from("../../utils/getHighlightReason").replace(
        "import { nativeComboboxHighlightReason as getHighlightReason } from '../utils/nativeCombobox.native';",
      ),
    );
  }
  return {
    edits,
    one,
    kind,
    find,
    replace,
    after,
    removeProperty,
    from,
    removeImports,
    method,
    property,
    pair,
    highlightReason,
  };
}
