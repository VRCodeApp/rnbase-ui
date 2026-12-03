import { createModule } from "#patch";

export default createModule(
  "Register native controls and default submitters without an HTML form owner.",
  `import * as React from "react";
import { compareNativeOrder } from "../composite/list/compareNativeOrder.native";
import type { FormContext } from "./FormContext";

export interface NativeFormContext {
  id: string | undefined;
  context: FormContext;
  submit: (event: unknown, submitter?: HTMLElement | null) => void;
  registerSubmitter: (submitter: NativeSubmitter) => () => void;
  submitDefault: (event: React.KeyboardEvent) => void;
  relayKeyDown: (event: React.KeyboardEvent) => void;
}

export interface NativeSubmitter {
  ref: NativeFormControlRef;
  activate: (event: React.KeyboardEvent) => void;
}

export const NativeFormContext = React.createContext<NativeFormContext | null>(null);
const formsById = new Map<string, Map<symbol, NativeFormContext>>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function subscribeToEnclosingForm() {
  return () => {};
}

export function useNativeFormRegistration(form: NativeFormContext) {
  const [key] = React.useState(() => Symbol());
  React.useLayoutEffect(() => {
    if (!form.id) {
      return undefined;
    }

    const id = form.id;
    const forms = formsById.get(id) ?? new Map();
    formsById.set(id, forms);
    forms.set(key, form);
    listeners.forEach((listener) => listener());
    return () => {
      forms.delete(key);
      if (forms.size === 0) {
        formsById.delete(id);
      }
      listeners.forEach((listener) => listener());
    };
  }, [key, form]);
}

export type NativeFormControlRef = React.RefObject<HTMLElement | null>;

export function useNativeForm(id?: string, controlRef?: NativeFormControlRef) {
  const enclosing = React.useContext(NativeFormContext);
  const useEnclosing = id === undefined || (id !== "" && id === enclosing?.id);
  // Native refs and registrations are unavailable during a server render.
  const getServerSnapshot = () => (useEnclosing ? enclosing : null);

  // Only in-tree providers exist before native refs and external registrations mount.
  const getServerSnapshot = () => (useEnclosing ? enclosing : null);

  return React.useSyncExternalStore(useEnclosing ? subscribeToEnclosingForm : subscribe, () => {
    if (useEnclosing) {
      return enclosing;
    }
    const candidates = formsById.get(id);
    const control = controlRef?.current;
    if (!control || !candidates?.size) {
      return null;
    }

    // Fabric's public host refs expose the native surface. Renderers without
    // traversal can resolve an unambiguous ID, but cannot disambiguate surfaces.
    if (!control.getRootNode) {
      return candidates.size === 1 ? candidates.values().next().value! : null;
    }
    const surface = control.getRootNode();
    let owner: NativeFormContext | null = null;
    for (const candidate of candidates.values()) {
      const form = candidate.context.elementRef.current;
      if (
        form?.getRootNode?.() === surface &&
        (!owner?.context.elementRef.current ||
          compareNativeOrder(form, owner.context.elementRef.current) < 0)
      ) {
        owner = candidate;
      }
    }
    return owner;
  }, getServerSnapshot);
}
`,
);
