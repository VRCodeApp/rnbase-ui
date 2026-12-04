import { createModule } from "#patch";

export default createModule(
  "Native forms resolve, focus, submit and reset registered controls through view refs.",
  `import * as React from "react";
import { registerNativeDefaultFormSubmitter } from "@base-ui/utils/getDefaultFormSubmitter";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { focusNativeHardwareMenuTarget } from "../internals/NativeHardwareKeyScope.native";
import { createGenericEventDetails } from "../internals/createBaseUIEventDetails";
import { REASONS } from "../internals/reasons";
import { nativeKeyboardEvent } from "../internals/nativeKeyboardEvent.native";
import {
  selectNativeFormInput,
  useNativeFormRegistration,
  type NativeSubmitter,
  type NativeSubmitterEvent,
} from "../internals/form-context/NativeFormContext.native";
import type { FormContext } from "../internals/form-context/FormContext";
import type { FormProps } from "./Form.tsx";
import { compareNativeOrder } from "../internals/composite/list/compareNativeOrder.native";

type Fields = FormContext["formRef"]["current"]["fields"];

function buttonSubmitEvent(
  press: React.FormEvent<HTMLFormElement>,
  form: HTMLFormElement | null,
  submitter: HTMLElement,
): React.FormEvent<HTMLFormElement> {
  return {
    ...press,
    type: "submit",
    target: form ?? press.target,
    currentTarget: form ?? press.currentTarget,
    nativeEvent: { ...press.nativeEvent, submitter } as Event,
    get defaultPrevented() {
      return press.defaultPrevented;
    },
    preventDefault: () => press.preventDefault(),
    isDefaultPrevented: () => press.isDefaultPrevented?.() ?? press.defaultPrevented,
    stopPropagation: () => press.stopPropagation?.(),
    isPropagationStopped: () => press.isPropagationStopped?.() ?? false,
    persist: () => press.persist?.(),
  };
}

export function focusFirstInvalidNative(fields: Fields) {
  let hasInvalid = false;
  let firstControl: HTMLElement | null = null;
  for (const field of fields.values()) {
    if (field.validityData.state.valid === false) {
      hasInvalid = true;
      const control = field.controlRef.current;
      if (control && (!firstControl || compareNativeOrder(control, firstControl) < 0)) {
        firstControl = control;
      }
    }
  }
  if (firstControl) {
    if (!focusNativeHardwareMenuTarget(firstControl)) firstControl.focus?.();
    selectNativeFormInput(firstControl);
  }
  return hasInvalid;
}

export function useNativeFormSubmit<Values extends Record<string, any>>({
  id,
  context,
  submittedRef,
  focusFirstInvalid,
  onSubmit,
  onFormSubmit,
  onReset,
  onKeyDown,
}: {
  id?: string;
  context: FormContext;
  submittedRef: React.RefObject<boolean>;
  focusFirstInvalid: () => boolean;
  onSubmit: FormProps<Values>["onSubmit"];
  onFormSubmit: FormProps<Values>["onFormSubmit"];
  onReset: FormProps<Values>["onReset"];
  onKeyDown: FormProps<Values>["onKeyDown"];
}) {
  const { formRef, submitCountRef } = context;
  const submit = useStableCallback((sourceEvent: unknown, submitter?: HTMLElement | null) => {
    const source = sourceEvent as React.FormEvent<HTMLFormElement>;
    const event = submitter
      ? buttonSubmitEvent(source, context.elementRef.current, submitter)
      : source;
    submitCountRef.current += 1;
    formRef.current.fields.forEach((field) => field.validate());

    if (focusFirstInvalid()) {
      event.preventDefault();
      return;
    }

    submittedRef.current = true;
    onSubmit?.(event);
    if (onFormSubmit) {
      event.preventDefault();
      const values = Object.fromEntries(
        Array.from(formRef.current.fields.values())
          .filter((field) => field.name !== undefined)
          .map((field) => [field.name, field.getValue()]),
      ) as Values;
      onFormSubmit(values, createGenericEventDetails(REASONS.none, event.nativeEvent));
    }
  });

  // Reset includes disabled controls, which are absent from the validation and submission registry.
  const [resetters] = React.useState(() => new Set<() => void>());
  const registerResetter = React.useCallback((restore: () => void) => {
    resetters.add(restore);
    return () => {
      resetters.delete(restore);
    };
  }, [resetters]);
  const reset = useStableCallback((source: React.SyntheticEvent) => {
    const form = context.elementRef.current;
    if (!form) return;

    let defaultPrevented = false;
    let propagationStopped = false;
    const event: React.FormEvent<HTMLFormElement> = {
      ...source,
      type: "reset",
      target: form,
      currentTarget: form,
      bubbles: false,
      cancelable: true,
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
      persist() {},
    };
    onReset?.(event);
    if (!defaultPrevented) {
      resetters.forEach((restore) => restore());
    }
  });

  const submitters = React.useRef(new Set<NativeSubmitter>());
  const registerSubmitter = useStableCallback((submitter: NativeSubmitter) => {
    submitters.current.add(submitter);
    return () => {
      submitters.current.delete(submitter);
    };
  });
  const resolveDefaultSubmitter = useStableCallback(() => {
    let first: NativeSubmitter | undefined;
    let firstHost: HTMLElement | null = null;
    for (const submitter of submitters.current) {
      const host = submitter.ref.current;
      if (host && (!firstHost || compareNativeOrder(host, firstHost) < 0)) {
        first = submitter;
        firstHost = host;
      }
    }
    return first;
  });
  const submitDefault = useStableCallback((event: NativeSubmitterEvent) => {
    const first = resolveDefaultSubmitter();
    if (!first) return false;
    first.activate(event);
    return true;
  });
  const { elementRef } = context;
  const attachElement = React.useCallback((element: HTMLFormElement | null) => {
    elementRef.current = element;
    if (!element) return undefined;
    const unregister = registerNativeDefaultFormSubmitter(
      element,
      () => resolveDefaultSubmitter()?.ref.current ?? null,
    );
    return () => {
      unregister();
      if (elementRef.current === element) elementRef.current = null;
    };
  }, [elementRef, resolveDefaultSubmitter]);
  const relayKeyDown = useStableCallback((event: React.KeyboardEvent) => {
    const form = context.elementRef.current;
    if (form && !event.isPropagationStopped?.()) {
      onKeyDown?.(nativeKeyboardEvent(event, event.key, undefined, form));
    }
  });
  const nativeContext = React.useMemo(
    () => ({ id, context, attachElement, submit, reset, registerResetter, registerSubmitter, submitDefault, relayKeyDown }),
    [id, context, attachElement, submit, reset, registerResetter, registerSubmitter, submitDefault, relayKeyDown],
  );
  useNativeFormRegistration(nativeContext);
  return nativeContext;
}
`,
);
