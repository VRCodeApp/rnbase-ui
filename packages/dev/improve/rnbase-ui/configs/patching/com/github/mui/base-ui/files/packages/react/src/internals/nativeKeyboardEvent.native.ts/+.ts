import { createModule } from "#patch";

export default createModule(
  "Expose a normalized key and independent cancellation on frozen React Native keyboard events.",
  `import type * as React from "react";
import { Platform } from "react-native";
import type { TextInputKeyPressEvent, TextInputSubmitEditingEvent } from "react-native";
import { makeEventPreventable } from "../merge-props/mergeProps";
import type { BaseUIEvent } from "./types";

type NativeTextInputKeyEvent = TextInputKeyPressEvent | TextInputSubmitEditingEvent;

const cancellationByEvent = new WeakMap<object, boolean | undefined>();

export function isAndroidDefaultViewClick(event: Event | undefined): boolean {
  const press = event as { target?: number; timeStamp?: number } | undefined;
  // Android's default View click has an empty payload. Fabric adds the
  // target and timestamp to it; pointer and responder events carry more data.
  return (
    Platform.OS === "android" &&
    typeof press?.target === "number" &&
    typeof press.timeStamp === "number" &&
    Object.keys(press).every((key) => key === "target" || key === "timeStamp")
  );
}

export function isNativeKeyboardActivation(event: Event | undefined) {
  if (!event) return false;
  const { actionName, key } = event as Event & { actionName?: string; key?: string };
  return actionName === "activate" || key === "Enter" || key === " ";
}

export function nativeKeyboardEvent(
  event: NativeTextInputKeyEvent,
  key: string | undefined,
): BaseUIEvent<React.KeyboardEvent<HTMLInputElement>>;
export function nativeKeyboardEvent<T extends Element>(
  event: React.SyntheticEvent<T>,
  key: string | undefined,
  target?: T,
  currentTarget?: T,
): BaseUIEvent<React.KeyboardEvent<T>>;
// Fabric exposes event fields as readonly getters. Forward them from the original event.
export function nativeKeyboardEvent(
  event: (NativeTextInputKeyEvent | React.SyntheticEvent) & {
    baseUIHandlerPrevented?: boolean | undefined;
  },
  key: string | undefined,
  target?: Element,
  currentTarget?: Element,
) {
  const keyboard = event as Partial<React.KeyboardEvent>;
  const native = keyboard.nativeEvent;
  const modifiers = {
    Alt: keyboard.altKey ?? native?.altKey ?? false,
    Control: keyboard.ctrlKey ?? native?.ctrlKey ?? false,
    Meta: keyboard.metaKey ?? native?.metaKey ?? false,
    Shift: keyboard.shiftKey ?? native?.shiftKey ?? false,
  };

  return makeEventPreventable({
    type: "keydown",
    key: key ?? "",
    nativeEvent: event.nativeEvent,
    target: target ?? event.target,
    currentTarget: currentTarget ?? event.currentTarget,
    bubbles: event.bubbles,
    cancelable: event.cancelable,
    eventPhase: event.eventPhase,
    isTrusted: event.isTrusted,
    timeStamp: event.timeStamp,
    detail: keyboard.detail ?? native?.detail,
    view: keyboard.view ?? native?.view,
    code: keyboard.code ?? native?.code,
    charCode: keyboard.charCode ?? native?.charCode,
    keyCode: keyboard.keyCode ?? native?.keyCode,
    locale: keyboard.locale,
    location: keyboard.location ?? native?.location,
    repeat: keyboard.repeat ?? native?.repeat,
    which: keyboard.which ?? native?.which,
    altKey: modifiers.Alt,
    ctrlKey: modifiers.Control,
    metaKey: modifiers.Meta,
    shiftKey: modifiers.Shift,
    getModifierState: (modifier: Parameters<React.KeyboardEvent["getModifierState"]>[0]) =>
      keyboard.getModifierState?.(modifier) ??
      native?.getModifierState?.(modifier) ??
      modifiers[modifier as keyof typeof modifiers] ??
      false,
    get defaultPrevented() {
      return event.defaultPrevented;
    },
    get baseUIHandlerPrevented() {
      return cancellationByEvent.has(event)
        ? cancellationByEvent.get(event)
        : event.baseUIHandlerPrevented;
    },
    set baseUIHandlerPrevented(value: boolean | undefined) {
      // Mutable events keep their existing shared flag. The fallback lets other wrappers
      // around a readonly carrier observe the same veto.
      if (Reflect.set(event, "baseUIHandlerPrevented", value)) {
        cancellationByEvent.delete(event);
      } else {
        cancellationByEvent.set(event, value);
      }
    },
    preventDefault: () => event.preventDefault?.(),
    isDefaultPrevented: () => event.isDefaultPrevented?.() ?? event.defaultPrevented,
    stopPropagation: () => event.stopPropagation?.(),
    isPropagationStopped: () => event.isPropagationStopped?.() ?? false,
    persist: () => event.persist?.(),
  } as BaseUIEvent<React.KeyboardEvent>);
}
`,
);
