import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Supply Field state when a native input renders outside an explicit Field root.",
  `import * as React from "react";
import {
  DEFAULT_FIELD_ROOT_CONTEXT,
  useFieldRootContext,
} from "../../internals/field-root-context/FieldRootContext";
import { FieldRoot } from "./FieldRoot";

export function NativeStandaloneField({
  children,
  enabled,
}: {
  children: React.ReactElement;
  enabled: boolean;
}) {
  const field = useFieldRootContext();
  if (!enabled || field !== DEFAULT_FIELD_ROOT_CONTEXT) {
    return children;
  }
  return <FieldRoot render={() => children} />;
}
`,
);
