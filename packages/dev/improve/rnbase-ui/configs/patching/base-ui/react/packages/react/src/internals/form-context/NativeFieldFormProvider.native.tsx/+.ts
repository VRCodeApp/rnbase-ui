import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Share the nearest native Field registration with descendants.",
  `import * as React from "react";
import { FormContext } from "./FormContext";
import { useNativeForm, type NativeFormControlRef } from "./NativeFormContext.native";

interface Association {
  id: string;
  controlRef: NativeFormControlRef;
}

const FieldAssociationContext = React.createContext<
  ((association: Association) => () => void) | null
>(null);

export function NativeFieldFormProvider({ children }: { children: React.ReactNode }) {
  const [association, setAssociation] = React.useState<Association>();
  const owner = useNativeForm(association?.id, association?.controlRef);
  const [localContext] = React.useState<FormContext>(() => ({
    elementRef: { current: null },
    formRef: { current: { fields: new Map() } },
    submitCountRef: { current: 0 },
    errors: {},
    clearErrors() {},
    validationMode: "onSubmit",
  }));
  const registerAssociation = React.useCallback((next: Association) => {
    setAssociation(next);
    return () => setAssociation((current) => (current === next ? undefined : current));
  }, []);

  return (
    <FieldAssociationContext.Provider value={registerAssociation}>
      <FormContext.Provider value={owner?.context ?? localContext}>{children}</FormContext.Provider>
    </FieldAssociationContext.Provider>
  );
}

export function useNativeFieldForm(id: string | undefined, controlRef: NativeFormControlRef) {
  const register = React.useContext(FieldAssociationContext);
  React.useLayoutEffect(() => {
    if (id !== undefined) {
      return register?.({ id, controlRef });
    }
    return undefined;
  }, [register, id, controlRef]);
}
`,
);
