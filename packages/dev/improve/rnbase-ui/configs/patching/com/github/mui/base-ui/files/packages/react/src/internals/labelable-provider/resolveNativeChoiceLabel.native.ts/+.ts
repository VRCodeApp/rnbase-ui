import { createModule } from "#patch";

export default createModule(
  "Resolve explicit and associated native labels while preserving intentional blank labels.",
  `import * as React from "react";
import { Platform } from "react-native";
import { resolveRenderedAriaLabel } from "../resolveRenderedAriaLabel";

type LabelProps = { "aria-label"?: string };

export function resolveNativeChoiceLabel<Render>(
  render: Render,
  ariaLabel?: string,
  associatedLabel?: string,
) {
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
  return {
    render: normalizedRender,
    label: label?.trim() ? label : undefined,
    // Android's view manager leaves the old content description in place when the label becomes null.
    accessibilityLabel: associatedLabel ?? (Platform.OS === "android" ? "" : undefined),
  };
}
`,
);
