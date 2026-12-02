import type { Edit, SgNode } from "@codemod.com/jssg-types/main";
import type TSX from "@codemod.com/jssg-types/langs/tsx";
type Node = SgNode<TSX>;

export function createCollectionsEdits(root: Node, file: string) {
  const edits: Edit[] = [];
  function one(pattern: string) {
    const matches = root.findAll({ rule: { pattern } });
    if (matches.length !== 1) {
      throw new Error(
        `Native collection patch drift in ${file}: expected one ${pattern}, found ${matches.length}`,
      );
    }
    return matches[0];
  }

  function remove(pattern: string) {
    edits.push(one(pattern).replace(""));
  }

  function importFrom(module: string) {
    const nodes = root
      .findAll<"import_statement">({ rule: { kind: "import_statement" } })
      .filter((node) => node.field("source")?.text().slice(1, -1) === module);
    if (nodes.length !== 1) {
      throw new Error(
        `Native collection patch drift in ${file}: expected one import from ${module}`,
      );
    }
    return nodes[0];
  }
  return { edits, one, remove, importFrom };
}
