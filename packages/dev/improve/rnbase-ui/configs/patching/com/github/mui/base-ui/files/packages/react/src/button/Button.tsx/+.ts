import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from ../internals/use-button/useButton",
        `import { useStableCallback } from "@base-ui/utils/useStableCallback";

import type { GestureResponderEvent, PressableProps } from "react-native";

import { isNativeEventPrevented } from "../internals/nativeEventPrevented.native";

import { NativeToastKeyboardContext, useNativeButtonKeyboard, useNativeHostFocusRef } from "../internals/NativeHardwareKeyScope.native";

import { ToastContext } from "../toast/provider/ToastProviderContext";

import { rememberToastMouseOrigin } from "../toast/utils/ToastNativeParts.native";

import { useCompositeRootContext } from "../internals/composite/root/CompositeRootContext";

import { useButton } from "../internals/use-button";`,
      );
      module.replace(
        "import from ../internals/types",
        `import { useFieldsetRootContext } from "../fieldset/root/FieldsetRootContext";

import { createNativeSubmitterClick, NativeButtonRenderContext, useNativeForm, type NativeSubmitterEvent } from "../internals/form-context/NativeFormContext.native";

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
          `const composite = useCompositeRootContext(true) !== undefined;
const stockButton = nativeButton && !render;
const hostFocusRef = useNativeHostFocusRef(stockButton && !disabled && !componentProps.hidden);
const toastStore = React.useContext(ToastContext);
const toastKeyboard = React.useContext(NativeToastKeyboardContext);
const compositeStockButton = stockButton && composite;
const keyboardTarget = React.useRef<HTMLElement>(null);
// A composite handles Space on keydown. Claim Android's paired stock press
// through the linked scope so View does not independently click on release.
const keyboard = useNativeButtonKeyboard(
    keyboardTarget,
    !disabled && (!nativeButton || compositeStockButton),
    elementProps.tabIndex === -1,
    compositeStockButton,
  );
const { getButtonProps, buttonRef } = useButton({
    disabled,
    focusableWhenDisabled,
    native: nativeButton,
    activateKeyboardClick: keyboard.activate,
    androidStockSpaceClick: stockButton && !keyboard.activate ? "always" : undefined,
  });`,
        );
        body.replace(
          "const state",
          `const nativeForm = useNativeForm(form, buttonRef);

const element = useRenderElement("button", componentProps, {
    state: { disabled },
    ref: [hostFocusRef, forwardedRef, buttonRef, keyboardTarget],
    props: [
      {
        ...(focusableWhenDisabled && !render ? { rnbaseRetainFocusOnDisable: true } : {}),
        onClick(event) {
          if (isNativeEventPrevented(event)) return;
          if (type === "submit") {
            nativeForm?.submit(event, buttonRef.current);
          } else if (type === "reset") {
            nativeForm?.reset(event);
          }
        },
      },
      stockButton && !disabled && type === "button" && toastStore && toastKeyboard && elementProps.onClick
        ? {
            ...elementProps,
            onClick(event: Parameters<NonNullable<ButtonProps["onClick"]>>[0]) {
              const target = buttonRef.current;
              const previous = toastStore.state.toasts;
              elementProps.onClick?.(event);
              if (target && !isNativeEventPrevented(event)) {
                rememberToastMouseOrigin(toastStore, previous, target, event);
              }
            },
          }
        : elementProps,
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
    onPress?.(createNativeSubmitterClick(sourceEvent, target));
  });

React.useLayoutEffect(() => {
    if (type === "submit") return nativeForm?.registerSubmitter({ ref: buttonRef, activate });
    return undefined;
  }, [activate, buttonRef, nativeForm, type]);`,
        );
        body.replace(
          "return",
          `return <>
    {render ? <NativeButtonRenderContext.Provider value>{element}</NativeButtonRenderContext.Provider> : element}
    {keyboard.registration}
  </>;`,
        );
      }
      module.remove("export interface ButtonState", "export interface ButtonProps");
    });
  },
});
