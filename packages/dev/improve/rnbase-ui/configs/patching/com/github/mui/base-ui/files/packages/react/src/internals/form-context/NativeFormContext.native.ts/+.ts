import { createModule } from "#patch";

export default createModule(
  "Register native controls and default submitters without an HTML form owner.",
  `import * as React from "react";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import type { GestureResponderEvent, TextInput, TextInputSubmitEditingEvent } from "react-native";
import { compareNativeOrder } from "../composite/list/compareNativeOrder.native";
import type { FormContext } from "./FormContext";

export type NativeSubmitterEvent = React.KeyboardEvent | TextInputSubmitEditingEvent;

export interface NativeFormContext {
  id: string | undefined;
  context: FormContext;
  submit: (event: unknown, submitter?: HTMLElement | null) => void;
  reset: (event: React.SyntheticEvent) => void;
  registerResetter: (restore: () => void) => () => void;
  registerSubmitter: (submitter: NativeSubmitter) => () => void;
  submitDefault: (event: NativeSubmitterEvent) => boolean;
  relayKeyDown: (event: React.KeyboardEvent) => void;
}

export interface NativeSubmitter {
  ref: NativeFormControlRef;
  activate: (event: NativeSubmitterEvent) => void;
}

export function createNativeSubmitterClick(source: NativeSubmitterEvent, target: object) {
  // The click keeps the native payload and has its own default and propagation state.
  let defaultPrevented = false;
  let propagationStopped = false;
  return {
    type: "click",
    target,
    currentTarget: target,
    nativeEvent: source.nativeEvent,
    bubbles: source.bubbles,
    cancelable: source.cancelable,
    eventPhase: source.eventPhase,
    isTrusted: source.isTrusted,
    timeStamp: source.timeStamp,
    get defaultPrevented() {
      return defaultPrevented;
    },
    preventDefault() {
      defaultPrevented = true;
    },
    isDefaultPrevented: () => defaultPrevented,
    stopPropagation() {
      propagationStopped = true;
    },
    isPropagationStopped: () => propagationStopped,
    // The derived event is never pooled.
    persist() {},
    isPersistent: () => true,
  } as unknown as GestureResponderEvent;
}

export const NativeFormContext = React.createContext<NativeFormContext | null>(null);
// A Button already owns the default action of its render override.
export const NativeButtonRenderContext = React.createContext(false);
// Form values may be numbers, option objects, or a whole OTP. Selection uses the
// displayed text of the single editor that actually received the invalid focus.
const displayedText = new WeakMap<object, () => string>();

export function useNativeFormInputSelection(
  getText: () => string,
  props: { multiline?: boolean; render?: unknown },
) {
  const element = React.isValidElement<{ multiline?: boolean; value?: string }>(props.render)
    ? props.render
    : undefined;
  const multiline = element?.props.multiline ?? props.multiline ?? (element?.type === "textarea");
  const readText = useStableCallback(() => element?.props.value ?? getText());
  return React.useCallback((host: object | null) => {
    if (!host || multiline) return;
    displayedText.set(host, readText);
    return () => { displayedText.delete(host); };
  }, [readText, multiline]);
}

export function selectNativeFormInput(host: HTMLElement) {
  const text = displayedText.get(host);
  if (text) (host as unknown as TextInput).setSelection?.(0, text().length);
}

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
