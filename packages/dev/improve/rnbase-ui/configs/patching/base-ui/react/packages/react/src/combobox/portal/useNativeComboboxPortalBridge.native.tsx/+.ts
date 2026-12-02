import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Carry the Combobox contexts into a separately mounted native portal.",
  `import * as React from "react";
import { FieldRootContext } from "../../internals/field-root-context/FieldRootContext";
import { LabelableContext } from "../../internals/labelable-provider/LabelableContext";
import { NativeLabelContext } from "../../internals/labelable-provider/NativeLabelContext.native";
import {
  ComboboxDerivedItemsContext,
  ComboboxHasItemsContext,
  ComboboxInputValueContext,
  ComboboxRootContext,
} from "../root/ComboboxRootContext";
import { ComboboxPortalContext } from "./ComboboxPortalContext";

export function useNativeComboboxPortalBridge(keepMounted: boolean) {
  const root = React.useContext(ComboboxRootContext);
  const items = React.useContext(ComboboxDerivedItemsContext);
  const hasItems = React.useContext(ComboboxHasItemsContext);
  const inputValue = React.useContext(ComboboxInputValueContext);
  const field = React.useContext(FieldRootContext);
  const label = React.useContext(LabelableContext);
  const nativeLabel = React.useContext(NativeLabelContext);

  return (children: React.ReactNode) => (
    <ComboboxRootContext.Provider value={root}>
      <ComboboxHasItemsContext.Provider value={hasItems}>
        <ComboboxDerivedItemsContext.Provider value={items}>
          <ComboboxInputValueContext.Provider value={inputValue}>
            <ComboboxPortalContext.Provider value={keepMounted}>
              <FieldRootContext.Provider value={field}>
                <LabelableContext.Provider value={label}>
                  <NativeLabelContext.Provider value={nativeLabel}>
                    {children}
                  </NativeLabelContext.Provider>
                </LabelableContext.Provider>
              </FieldRootContext.Provider>
            </ComboboxPortalContext.Provider>
          </ComboboxInputValueContext.Provider>
        </ComboboxDerivedItemsContext.Provider>
      </ComboboxHasItemsContext.Provider>
    </ComboboxRootContext.Provider>
  );
}
`,
);
