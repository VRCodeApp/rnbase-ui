"use client";
import * as React from "react";
import { Platform, type PressableProps } from "react-native";
import { isNativeEventPrevented } from "../nativeEventPrevented.native";
import { makeEventPreventable, mergeProps } from "../../merge-props";
import { useCompositeRootContext } from "../composite/root/CompositeRootContext";
import type { BaseUIEvent } from "../types";
import type { UseButtonParameters, UseButtonReturnValue } from "./useButton.ts";

export type { UseButtonParameters, UseButtonReturnValue, UseButtonState } from "./useButton.ts";

export function useButton({
  disabled = false,
  focusableWhenDisabled,
  tabIndex = 0,
  native = true,
  composite: compositeProp,
}: UseButtonParameters = {}): UseButtonReturnValue {
  const compositeContext = useCompositeRootContext(true);
  const composite = compositeProp ?? compositeContext !== undefined;
  const relayKeyboardEvent = compositeContext?.relayKeyboardEvent;
  const suppressFocus = disabled && !(focusableWhenDisabled ?? (composite && !native));
  const spacePressed = React.useRef<{ target: React.KeyboardEvent["currentTarget"] } | null>(null);
  React.useLayoutEffect(() => {
    spacePressed.current = null;
  }, [composite, disabled]);
  const getButtonProps = React.useCallback(
    (externalProps = {}) => {
      const {
        accessibilityActions,
        onAccessibilityAction,
        onAccessibilityTap,
        onBlur,
        onClick,
        onKeyDown,
        onKeyUp,
        onPress,
        ...rest
      } = externalProps as typeof externalProps & PressableProps;
      const canActivate = !disabled && Boolean(onClick || onPress);
      const role = rest.role ?? rest.accessibilityRole;
      const spaceOnly = role === "checkbox" || role === "radio";
      const isTextNavigationRole =
        role?.startsWith("menuitem") || role === "option" || role === "gridcell" || role === "cell";
      const keepCompositeFocus =
        disabled &&
        composite &&
        (focusableWhenDisabled === true || rest.focusable === true) &&
        focusableWhenDisabled !== false;

      function activate(event: React.SyntheticEvent) {
        if (!canActivate || isNativeEventPrevented(event)) {
          return;
        }
        onPress?.(event as never);
        if (!isNativeEventPrevented(event)) {
          onClick?.(event as never);
        }
      }

      function activateKey(event: BaseUIEvent<React.KeyboardEvent>) {
        event.preventDefault();
        // A key's default action can be canceled independently of the activation it dispatches.
        // Retain the original native payload for consumers, with fresh cancellation for the press.
        const activationEvent: BaseUIEvent<React.KeyboardEvent> = Object.assign(
          Object.create(Object.getPrototypeOf(event)),
          event,
          {
            defaultPrevented: false,
            baseUIHandlerPrevented: false,
            preventDefault() {
              this.defaultPrevented = true;
            },
            isDefaultPrevented() {
              return this.defaultPrevented;
            },
          },
        );
        makeEventPreventable(activationEvent);
        activate(activationEvent);
        // The same host may compose several useButton handlers.
        event.preventBaseUIHandler();
      }

      return mergeProps(
        {
          role: "button",
          disabled: suppressFocus && !keepCompositeFocus,
          "aria-disabled": disabled || undefined,
          ...(composite ? {} : { tabIndex: suppressFocus ? -1 : tabIndex }),
        },
        rest,
        {
          // A composed trigger can declare its own disabled web tab index.
          // The native composite's explicit focusable flag supplies eligibility.
          ...(keepCompositeFocus
            ? { disabled: false, focusable: rest.focusable ?? true, tabIndex: undefined }
            : {}),
          accessibilityActions:
            canActivate &&
            Platform.OS === "android" &&
            !accessibilityActions?.some(({ name }) => name === "activate")
              ? [...(accessibilityActions ?? []), { name: "activate" }]
              : accessibilityActions,
          onAccessibilityAction(event: React.SyntheticEvent<unknown, { actionName: string }>) {
            onAccessibilityAction?.(event as never);
            if (event.nativeEvent.actionName === "activate") {
              activate(event);
            }
          },
          onAccessibilityTap: canActivate
            ? () => {
                onAccessibilityTap?.();
                // React Native's accessibilityTap callback carries no event.
                let defaultPrevented = false;
                activate({
                  nativeEvent: { actionName: "activate" },
                  get defaultPrevented() {
                    return defaultPrevented;
                  },
                  preventDefault() {
                    defaultPrevented = true;
                  },
                } as React.SyntheticEvent);
              }
            : onAccessibilityTap,
          onBlur(event: React.FocusEvent) {
            spacePressed.current = null;
            onBlur?.(event as never);
          },
          onKeyDown(event: BaseUIEvent<React.KeyboardEvent>) {
            if (disabled) {
              // A disabled item can still receive focus and relay navigation to its composite.
              if (composite && isOwnKeyEvent(event)) {
                relayKeyboardEvent?.(event);
              }
              return;
            }
            onKeyDown?.(event as never);
            if (event.baseUIHandlerPrevented || !isOwnKeyEvent(event)) {
              return;
            }
            const keyEvent = event.nativeEvent;
            const key = keyEvent.key ?? event.key;
            if (canActivate && key === " " && composite) {
              if (!isTextNavigationRole || !isNativeEventPrevented(event)) {
                if (keyEvent.repeat) event.preventDefault();
                else activateKey(event);
              }
              return;
            }
            if (isNativeEventPrevented(event)) {
              return;
            }
            if (canActivate && key === " ") {
              event.preventDefault();
              if (!keyEvent.repeat) {
                spacePressed.current = { target: event.currentTarget };
              }
            } else if (
              canActivate &&
              key === "Enter" &&
              !keyEvent.repeat &&
              !spaceOnly &&
              // Android's focusable view already dispatches a click for Enter.
              Platform.OS !== "android"
            ) {
              activateKey(event);
            } else if (composite) {
              relayKeyboardEvent?.(event);
            }
          },
          onKeyUp(event: BaseUIEvent<React.KeyboardEvent>) {
            if (disabled) {
              return;
            }
            onKeyUp?.(event as never);
            if ((event.nativeEvent.key ?? event.key) !== " " || !isOwnKeyEvent(event)) {
              return;
            }
            if (composite) {
              if (canActivate && native) event.preventDefault();
              return;
            }
            const pressed = spacePressed.current;
            spacePressed.current = null;
            if (
              pressed &&
              pressed.target === event.currentTarget &&
              !isNativeEventPrevented(event)
            ) {
              activateKey(event);
            }
          },
          onPress: disabled ? undefined : onPress,
          onClick(event: React.SyntheticEvent) {
            if (disabled) {
              event.preventDefault();
            } else if (!isNativeEventPrevented(event)) {
              onClick?.(event);
            }
          },
        } as typeof externalProps,
      );
    },
    [
      composite,
      disabled,
      focusableWhenDisabled,
      native,
      relayKeyboardEvent,
      suppressFocus,
      tabIndex,
    ],
  );

  const buttonRef = React.useRef<HTMLElement>(null);
  return { getButtonProps, buttonRef };
}

function isOwnKeyEvent(event: React.KeyboardEvent) {
  return (
    event.target == null || event.currentTarget == null || event.target === event.currentTarget
  );
}
