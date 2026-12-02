import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Resolve explicit and associated native labels while preserving intentional blank labels.",
  `import * as React from "react";
import { resolveRenderedAriaLabel } from "../resolveRenderedAriaLabel";

type LabelProps = { "aria-label"?: string };

export function resolveNativeChoiceLabel<Render>(render: Render, ariaLabel?: string) {
  const label = resolveRenderedAriaLabel({ render, "aria-label": ariaLabel });
  // A blank label supplied by a render element must also let the native label text through.
  const renderedLabel = React.isValidElement<LabelProps>(render)
    ? render.props["aria-label"]
    : undefined;
  const normalizedRender =
    React.isValidElement<LabelProps>(render) &&
    typeof renderedLabel === "string" &&
    !renderedLabel.trim()
      ? (React.cloneElement(render, { "aria-label": undefined }) as Render)
      : render;
  return { render: normalizedRender, label: label?.trim() ? label : undefined };
}
`,
);
