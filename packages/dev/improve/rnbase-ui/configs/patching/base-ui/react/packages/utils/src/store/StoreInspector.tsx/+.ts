import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  // The inspector is the standalone utils package's React DOM developer tool.
  preserveHostImports: true,
  nativeExtension: ".ts",
  native(root) {
    // Its popup, CSS and document listeners all belong to the browser. Keep the two
    // public component signatures tied to upstream without mounting any inspector on RN.
    for (const name of ["StoreInspector", "StoreInspectorPanel"]) {
      const component = root.find({
        rule: { kind: "function_declaration", has: { field: "name", pattern: name } },
      });
      if (!component) throw new Error(`Missing upstream store inspector component: ${name}`);
    }
    return `'use client';
import type {
  StoreInspector as WebStoreInspector,
  StoreInspectorPanel as WebStoreInspectorPanel,
} from './StoreInspector.js';

export type { StoreInspectorProps, StoreOwner } from './StoreInspector.js';

export const StoreInspector: typeof WebStoreInspector = () => null;
export const StoreInspectorPanel: typeof WebStoreInspectorPanel = () => null;
`;
  },
});
