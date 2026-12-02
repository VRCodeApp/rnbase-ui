import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Derive menu typeahead text from native children and accessibility labels.",
  `import * as React from "react";
import { unwrapLazyRenderProp } from "../../internals/useRenderElement";

function childrenText(children: unknown): string {
  if (typeof children === "string" || typeof children === "number") {
    return String(children);
  }
  if (Array.isArray(children)) {
    return children.map(childrenText).join("");
  }
  if (React.isValidElement<{ children?: React.ReactNode }>(children)) {
    return childrenText(children.props.children);
  }
  return "";
}

export function nativeMenuLabel(props: { children?: React.ReactNode; render?: unknown }) {
  return childrenText(props.children ?? unwrapLazyRenderProp(props.render)) || undefined;
}
`,
);
