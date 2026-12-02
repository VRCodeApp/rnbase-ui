import type { Edit, NamedKinds, SgNode } from "@codemod.com/jssg-types/main";
import type TSX from "@codemod.com/jssg-types/langs/tsx";
type Node = SgNode<TSX>;
type NodeKind = NamedKinds<TSX>;

export function createMenusEdits(root: Node, file: string) {
  const edits: Edit[] = [];
  function one<N extends Node>(matches: N[], description: string): N {
    if (matches.length !== 1) {
      throw new Error(
        `Native menu patch drift in ${file}: expected one ${description}, found ${matches.length}`,
      );
    }
    return matches[0];
  }

  function kind<K extends NodeKind>(
    kindName: K,
    predicate: (node: SgNode<TSX, K>) => boolean,
    description: string,
  ) {
    const matches = root.findAll({ rule: { kind: kindName } }) as SgNode<TSX, K>[];
    return one(matches.filter(predicate), description);
  }

  function find(pattern: string) {
    return one(root.findAll({ rule: { pattern } }), pattern);
  }

  function replace(pattern: string, source = "") {
    edits.push(find(pattern).replace(source));
  }

  function importFrom(source: string) {
    return kind(
      "import_statement",
      (node) => node.field("source")?.text().slice(1, -1) === source,
      `import from ${source}`,
    );
  }

  function removeImports(...sources: string[]) {
    sources.forEach((source) => edits.push(importFrom(source).replace("")));
  }

  function after(node: Node, insertedText: string) {
    const index = node.range().end.index;
    edits.push({ startPos: index, endPos: index, insertedText });
  }

  function effect(callee: string, bodyPattern: string) {
    return kind(
      "expression_statement",
      (node) => {
        const call = node.children().find((child) => child.is("call_expression"));
        if (!call?.field("function").matches({ rule: { pattern: callee } })) {
          return false;
        }
        const callback = call
          .field("arguments")
          .children()
          .find((child) => child.isNamed() && !child.is("comment"));
        return !!callback?.find({ rule: { pattern: bodyPattern } });
      },
      `${callee} effect containing ${bodyPattern}`,
    );
  }

  function variable(name: string) {
    return kind(
      "variable_declarator",
      (node) => node.field("name").text() === name,
      `declaration of ${name}`,
    ).parent()!;
  }

  function prop(name: string, value: string) {
    return kind(
      "pair",
      (node) =>
        node.field("key").text() === name &&
        node.field("value").matches({ rule: { pattern: value } }),
      `property ${name} with value ${value}`,
    );
  }

  function removeProperty(node: Node) {
    const comma = node.next();
    edits.push({
      startPos: node.range().start.index,
      endPos: comma?.is(",") ? comma.range().end.index : node.range().end.index,
      insertedText: "",
    });
  }

  function method(name: string, bodyPattern: string) {
    return kind(
      "method_definition",
      (node) =>
        node.field("name").text() === name &&
        node.field("body").find({ rule: { pattern: bodyPattern } }) !== null,
      `method ${name}`,
    );
  }
  return {
    edits,
    one,
    kind,
    find,
    replace,
    importFrom,
    removeImports,
    after,
    effect,
    variable,
    prop,
    removeProperty,
    method,
  };
}
