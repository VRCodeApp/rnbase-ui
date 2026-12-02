import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Provide the platform implementation used by the shared host renderer.",
  `import type { NativeHostStyle } from "./rn-host";

export const canAttachRefs = true;

export function mergeHostStyles(first: NativeHostStyle, last: NativeHostStyle): NativeHostStyle {
  if (!first) {
    return last;
  }
  return last ? [first, last] : first;
}
`,
);
