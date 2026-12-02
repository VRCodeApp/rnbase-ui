"use client";
import * as React from "react";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import type { GestureResponderEvent, PressableProps } from "react-native";
import { isNativeEventPrevented } from "../internals/nativeEventPrevented.native";
import { useButton } from "../internals/use-button";
import { useRenderElement } from "../internals/useRenderElement";
import { useFieldsetRootContext } from "../fieldset/root/FieldsetRootContext";
import { useNativeForm } from "../internals/form-context/NativeFormContext.native";
import { prepareHostRenderProps } from "../rn-host.native";
import type { ButtonProps as SharedButtonProps, ButtonState } from "./Button.tsx";

export type { ButtonState } from "./Button.tsx";

interface ButtonRenderProps extends PressableProps {
  ref?: React.Ref<HTMLButtonElement>;
}

export interface ButtonProps extends Omit<SharedButtonProps, "onClick" | "render"> {
  onClick?: (
    event: GestureResponderEvent & {
      preventBaseUIHandler: () => void;
      baseUIHandlerPrevented?: boolean;
    },
  ) => void;
  render?:
    | React.ReactElement
    | ((props: ButtonRenderProps, state: ButtonState) => React.ReactElement);
}

export const Button = React.forwardRef(function Button(
  componentProps: ButtonProps,
  forwardedRef: React.ForwardedRef<HTMLElement>,
) {
  const {
    className,
    render,
    style,
    disabled: disabledProp = false,
    focusableWhenDisabled = false,
    nativeButton = true,
    type = "button",
    form,
    ...elementProps
  } = componentProps;
  const fieldset = useFieldsetRootContext(true);
  const disabled = Boolean(disabledProp || fieldset?.disabled);
  const { getButtonProps, buttonRef } = useButton({
    disabled,
    focusableWhenDisabled,
    native: nativeButton,
  });
  const nativeForm = useNativeForm(form, buttonRef);

  const element = useRenderElement("button", componentProps, {
    state: { disabled },
    ref: [forwardedRef, buttonRef],
    props: [
      {
        onClick(event) {
          if (type === "submit" && !isNativeEventPrevented(event)) {
            nativeForm?.submit(event, buttonRef.current);
          }
        },
      },
      elementProps,
      getButtonProps,
    ],
  });

  const activate = useStableCallback((keyEvent: React.KeyboardEvent) => {
    const target = buttonRef.current;
    if (!target || disabled) return;
    const { onPress } = prepareHostRenderProps(
      "button",
      element.props as Parameters<typeof prepareHostRenderProps>[1],
    ) as PressableProps;
    // The key has already bubbled. The submitter gets a separate click with
    // the original native payload and its own default and propagation state.
    let defaultPrevented = false;
    let propagationStopped = false;
    onPress?.({
      type: "click",
      target,
      currentTarget: target,
      nativeEvent: keyEvent.nativeEvent,
      bubbles: keyEvent.bubbles,
      cancelable: keyEvent.cancelable,
      eventPhase: keyEvent.eventPhase,
      isTrusted: keyEvent.isTrusted,
      timeStamp: keyEvent.timeStamp,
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
    } as unknown as GestureResponderEvent);
  });
  React.useLayoutEffect(() => {
    if (type === "submit") return nativeForm?.registerSubmitter({ ref: buttonRef, activate });
    return undefined;
  }, [activate, buttonRef, nativeForm, type]);
  return element;
});

export namespace Button {
  export type State = ButtonState;
  export type Props = ButtonProps;
}
