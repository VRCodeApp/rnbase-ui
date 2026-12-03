/* eslint-disable flatcap/no-workspace-import-bypass, flatcap/no-relative-imports -- Observe the packed context used by the public Form. */
import * as React from "react";
import type * as NativeForm from "../../../../../../npm/@rnbase-ui/react/dist/types/native/internals/form-context/NativeFormContext.native.js";
import type * as FieldForm from "../../../../../../npm/@rnbase-ui/react/dist/types/native/internals/form-context/FormContext.js";

const { useNativeForm } = jest.requireActual<typeof NativeForm>(
  "../../../../../../npm/@rnbase-ui/react/dist/native/internals/form-context/NativeFormContext.native.js",
);
const { FormContext } = jest.requireActual<typeof FieldForm>(
  "../../../../../../npm/@rnbase-ui/react/dist/native/internals/form-context/FormContext.js",
);

export type ObserveForm = (snapshot: {
  owner: ReturnType<typeof useNativeForm>;
  field: React.ContextType<typeof FormContext>;
}) => void;

export function FormSnapshot({ observe, ownerId }: { observe: ObserveForm; ownerId?: string }) {
  const owner = useNativeForm(ownerId);
  const field = React.useContext(FormContext);
  observe({ owner, field });
  return null;
}

export function getRegistrations(observe: jest.MockedFunction<ObserveForm>) {
  const [{ owner, field }] = observe.mock.lastCall!;
  expect(owner).toBeTruthy();
  expect(owner?.context).toBe(field);
  return Array.from(field.formRef.current.fields.values());
}

export function renderChildren({ children }: { children?: React.ReactNode }) {
  return <>{children}</>;
}
