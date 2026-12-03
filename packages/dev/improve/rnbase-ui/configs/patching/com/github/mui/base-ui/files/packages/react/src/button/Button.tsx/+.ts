import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from ../internals/use-button/useButton",
        `import { useStableCallback } from "@base-ui/utils/useStableCallback";

import type { GestureResponderEvent, PressableProps } from "react-native";

import { isNativeEventPrevented } from "../internals/nativeEventPrevented.native";

import { useNativeButtonKeyboard } from "../internals/NativeHardwareKeyScope.native";

import { useButton } from "../internals/use-button";`,
      );
      module.replace(
        "import from ../internals/types",
        `import { useFieldsetRootContext } from "../fieldset/root/FieldsetRootContext";

import { useNativeForm, type NativeSubmitterEvent } from "../internals/form-context/NativeFormContext.native";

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
}`,
      );
      module.signature(
        "export const Button",
        `export const Button = React.forwardRef(function Button(
  componentProps: ButtonProps,
  forwardedRef: React.ForwardedRef<HTMLElement>,
) `,
      );
      {
        const body = module.body("export const Button");
        body.replace(
          "const { render",
          `const {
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

const disabled = Boolean(disabledProp || fieldset?.disabled);`,
        );
        body.replace(
          "const { getButtonProps",
          `const keyboardTarget = React.useRef<HTMLElement>(null);
const keyboard = useNativeButtonKeyboard(keyboardTarget, !nativeButton && !disabled, elementProps.tabIndex === -1);
const { getButtonProps, buttonRef } = useButton({
    disabled,
    focusableWhenDisabled,
    native: nativeButton,
    activateKeyboardClick: keyboard.activate,
  });`,
        );
        body.replace(
          "const state",
          `const nativeForm = useNativeForm(form, buttonRef);

const element = useRenderElement("button", componentProps, {
    state: { disabled },
    ref: [forwardedRef, buttonRef, keyboardTarget],
    props: [
      {
        onClick(event) {
          if (isNativeEventPrevented(event)) return;
          if (type === "submit") {
            nativeForm?.submit(event, buttonRef.current);
          } else if (type === "reset") {
            nativeForm?.reset(event);
          }
        },
      },
      elementProps,
      getButtonProps,
    ],
  });

const activate = useStableCallback((sourceEvent: NativeSubmitterEvent) => {
    const target = buttonRef.current;
    if (!target || disabled) return;
    const { onPress } = prepareHostRenderProps(
      "button",
      element.props as Parameters<typeof prepareHostRenderProps>[1],
    ) as PressableProps;
    // The click keeps the native payload and has its own default and propagation state.
    let defaultPrevented = false;
    let propagationStopped = false;
    onPress?.({
      type: "click",
      target,
      currentTarget: target,
      nativeEvent: sourceEvent.nativeEvent,
      bubbles: sourceEvent.bubbles,
      cancelable: sourceEvent.cancelable,
      eventPhase: sourceEvent.eventPhase,
      isTrusted: sourceEvent.isTrusted,
      timeStamp: sourceEvent.timeStamp,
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
  }, [activate, buttonRef, nativeForm, type]);`,
        );
        body.replace("return", "return <>{element}{keyboard.registration}</>;");
      }
      module.remove("export interface ButtonState", "export interface ButtonProps");
    });
  },
});
