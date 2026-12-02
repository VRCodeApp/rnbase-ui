import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Carry Select contexts into the separately mounted native portal.",
  `import * as React from "react";
import {
  FilterDropdownItemContext,
  FilterDropdownRootContext,
  FilterDropdownValueContext,
} from "../../filter-dropdown/root/FilterDropdownRootContext";
import { LabelableContext } from "../../internals/labelable-provider/LabelableContext";
import { ToolbarRootContext } from "../../toolbar/root/ToolbarRootContext";
import {
  SelectFilterImplContext,
  SelectFilterNavigationContext,
} from "../filter-root/SelectFilterContext";
import { SelectRootContext, SelectSelectionContext } from "../root/SelectRootContext";

const portalContexts = [
  SelectRootContext,
  SelectSelectionContext,
  SelectFilterImplContext,
  SelectFilterNavigationContext,
  FilterDropdownRootContext,
  FilterDropdownItemContext,
  FilterDropdownValueContext,
  LabelableContext,
  ToolbarRootContext,
] as React.Context<unknown>[];

export function useNativeSelectPortalBridge() {
  const values = portalContexts.map((context) => React.use(context));
  return (children: React.ReactNode) =>
    portalContexts.reduceRight<React.ReactNode>(
      (nested, Context, index) => (
        <Context.Provider value={values[index]}>{nested}</Context.Provider>
      ),
      children,
    );
}
`,
);
