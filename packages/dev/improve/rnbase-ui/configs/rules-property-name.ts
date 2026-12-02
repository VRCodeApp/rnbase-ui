import type { SgNode } from "@codemod.com/jssg-types/main";
import type TSX from "@codemod.com/jssg-types/langs/tsx";

export function propertyName(node: SgNode<TSX>) {
  if (node.is("string")) return node.text().slice(1, -1);
  if (node.is("property_identifier")) return node.text();
  return undefined;
}
