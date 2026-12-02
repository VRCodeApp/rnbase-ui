import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Provide the platform implementation used by the shared host renderer.",
  `import type { CSSProperties } from "react";
import { mergeObjects } from "./@base-ui-utils/mergeObjects";
import type { WebHostStyle } from "./rn-host";

export const canAttachRefs = typeof document !== "undefined";

type HostStyle = CSSProperties | WebHostStyle;

export function mergeHostStyles(first: HostStyle, last: HostStyle) {
  if (Array.isArray(first) || Array.isArray(last)) {
    return [first, last];
  }
  return mergeObjects(first || undefined, last || undefined);
}
`,
);
