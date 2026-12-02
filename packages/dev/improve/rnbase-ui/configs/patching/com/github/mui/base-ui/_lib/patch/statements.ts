import type { Edit } from "@codemod.com/jssg-types/main";
import type { Node } from "#patch";

// Token anchors identify direct statements in a lexical scope. Ignore formatting and comments,
// and fail closed if an upstream edit removes an anchor or makes it ambiguous.
function tokens(node: Node): string[] {
  if (node.is("comment")) return [];
  if (node.is("string")) {
    const raw = node.text();
    return [JSON.stringify(raw.slice(1, -1))];
  }
  if (node.isLeaf()) return [node.text()];
  return node.children().flatMap(tokens);
}

function bodyOf(statement: Node) {
  // A function declaration or the callback given to forwardRef/memo. Do not descend
  // through its body and accidentally select a nested effect or event handler.
  const queue = [statement];
  for (const node of queue) {
    if (node.is("statement_block")) return node;
    queue.push(...node.children().filter((child) => child.isNamed()));
  }
  throw new Error(`Expected a function body in ${statement.text().slice(0, 100)}`);
}

export function editStatements(root: Node, edit: (scope: StatementScope) => void) {
  const edits: Edit[] = [];
  edit(new StatementScope(root, edits));
  return root.commitEdits(edits);
}

class StatementScope {
  private readonly statements: { node: Node; label: string }[];
  private scope: Node;
  private edits: Edit[];
  constructor(scope: Node, edits: Edit[]) {
    this.scope = scope;
    this.edits = edits;
    this.statements = scope
      .children()
      .filter((node) => node.isNamed() && !node.is("comment"))
      .map((node) => {
        const specifier = node.is("import_statement") && node.field("source");
        const label = specifier
          ? "import from " + specifier.text().slice(1, -1)
          : tokens(node).join(" ");
        return { node, label };
      });
  }
  private find(anchor: string) {
    const matches = this.statements.filter(
      ({ node, label }) =>
        (anchor.startsWith("import ") &&
          !anchor.startsWith("import from ") &&
          tokens(node).join(" ") === anchor) ||
        label === anchor ||
        label.startsWith(anchor + " "),
    );
    if (matches.length !== 1) {
      throw new Error(
        `${this.scope.getRoot().filename()}: expected one statement matching ${JSON.stringify(anchor)}, found ${matches.length}`,
      );
    }
    return matches[0].node;
  }
  remove(...anchors: string[]) {
    for (const anchor of anchors) this.edits.push(this.find(anchor).replace(""));
  }
  replace(anchor: string, code: string) {
    this.edits.push(this.find(anchor).replace(code));
  }
  before(anchor: string, code: string) {
    const index = this.find(anchor).range().start.index;
    this.edits.push({ startPos: index, endPos: index, insertedText: code + "\n" });
  }
  after(anchor: string, code: string) {
    const index = this.find(anchor).range().end.index;
    this.edits.push({ startPos: index, endPos: index, insertedText: "\n" + code });
  }
  append(code: string) {
    const index = this.scope.is("program")
      ? this.scope.range().end.index
      : this.scope.children().at(-1)!.range().start.index;
    this.edits.push({ startPos: index, endPos: index, insertedText: "\n" + code + "\n" });
  }
  body(anchor: string) {
    return new StatementScope(bodyOf(this.find(anchor)), this.edits);
  }
  signature(anchor: string, code: string) {
    const statement = this.find(anchor);
    this.edits.push({
      startPos: statement.range().start.index,
      endPos: bodyOf(statement).range().start.index,
      insertedText: code,
    });
  }
  ending(anchor: string, code: string) {
    const statement = this.find(anchor);
    this.edits.push({
      startPos: bodyOf(statement).range().end.index,
      endPos: statement.range().end.index,
      insertedText: code,
    });
  }
}
