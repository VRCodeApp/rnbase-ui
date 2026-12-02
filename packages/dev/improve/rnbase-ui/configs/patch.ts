import type { Edit, SgNode } from "@codemod.com/jssg-types/main";
import type TSX from "@codemod.com/jssg-types/langs/tsx";

export type Node = SgNode<TSX>;
export type NativePatch = (root: Node, file: string) => string | null | undefined;
export interface SharedContext {
  edits: Edit[];
  declarations: string[];
  imports: string[];
  uniqueName: (name: string) => string;
  host: string;
  usesDynamicHost: boolean;
  adaptsRender: boolean;
}
export interface Patch {
  preserveHostImports?: boolean;
  native?: NativePatch;
  nativeRuntime?: NativePatch;
  nativeDeclaration?: NativePatch;
  nativeExtension?: ".ts" | ".tsx";
  shared?: (root: Node, file: string, context: SharedContext) => void;
  create?: { reason: string; source: string };
}
export function definePatch(patch: Patch): Patch {
  return patch;
}
export function createModule(reason: string, source: string): Patch {
  return { create: { reason, source } };
}

export type { Edit, NamedKinds, SgNode } from "@codemod.com/jssg-types/main";
export type { default as TSX } from "@codemod.com/jssg-types/langs/tsx";

// A structural edit that requires a missing child must stop the build at its target.
export function requireNode<T extends Node>(node: T | null | undefined, name: string): T {
  if (!node) throw new Error(`Missing syntax for ${name}`);
  return node;
}
