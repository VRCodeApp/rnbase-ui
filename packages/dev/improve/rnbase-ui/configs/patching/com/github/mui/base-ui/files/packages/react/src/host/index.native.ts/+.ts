import { createModule } from "#patch";

export default createModule(
  "Expose the platform host adapter through the public host entry.",
  `"use client";

import * as React from "react";
import { useMergedRefs } from "@base-ui/utils/useMergedRefs";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import type { Button } from "../button/Button.native";
import { useFieldsetRootContext } from "../fieldset/root/FieldsetRootContext";
import { createNativeSubmitterClick, NativeButtonRenderContext, useNativeForm, type NativeSubmitterEvent } from "../internals/form-context/NativeFormContext.native";
import { isNativeEventPrevented } from "../internals/nativeEventPrevented.native";
import { makeEventPreventable } from "../merge-props/mergeProps";
import { host as nativeHost, prepareHostRenderProps, type NativeHostRef } from "../rn-host.native";
import type { PortalContextBridge } from "../utils/popups/portal/NativePortalHost.native";

export * from "../rn-host";
export { useNativePopupAvailableSize } from "../utils/popups/positioning/NativePopupAvailableSize.native";
export { PortalHost } from "../utils/popups/portal/NativePortalHost.native";
export type {
  NativePortalContainer as PortalContainer,
  PortalContextBridge,
  PortalHostHandle,
  PortalHostProps,
} from "../utils/popups/portal/NativePortalHost.native";

const NativeButton = nativeHost("button");
const NativeInput = nativeHost("input");

type HostButtonProps = Omit<React.ComponentPropsWithRef<ReturnType<typeof nativeHost<"button">>>, "onClick"> &
  Pick<Button.Props, "onClick">;

const HostButton: React.ForwardRefExoticComponent<HostButtonProps> = React.forwardRef<
  NativeHostRef<"button">,
  Omit<HostButtonProps, "ref">
>(function HostButton(
  { form, type = "submit", onClick, ...props },
  ref,
) {
  const managed = React.useContext(NativeButtonRenderContext);
  const fieldset = useFieldsetRootContext(true);
  const controlRef = React.useRef<HTMLElement>(null);
  const mergedRef = useMergedRefs(ref, controlRef);
  const owner = useNativeForm(form, controlRef);
  const action = !managed && (type === "submit" || type === "reset") ? type : undefined;
  const handleClick = useStableCallback((event: Parameters<NonNullable<HostButtonProps["onClick"]>>[0]) => {
    makeEventPreventable(event);
    onClick?.(event);
    const target = controlRef.current;
    if (!target || isNativeEventPrevented(event)) return;
    if (action === "submit") owner?.submit(event, target);
    if (action === "reset") owner?.reset(event);
  });
  const buttonProps = {
    ...props,
    disabled: fieldset?.disabled || props.disabled,
    onClick: action || onClick ? handleClick : undefined,
  };
  const activate = useStableCallback((source: NativeSubmitterEvent) => {
    const target = controlRef.current;
    if (target) {
      const { onPress } = prepareHostRenderProps("button", buttonProps);
      onPress?.(createNativeSubmitterClick(source, target));
    }
  });
  React.useLayoutEffect(() => {
    if (action === "submit") return owner?.registerSubmitter({ ref: controlRef, activate });
    return undefined;
  }, [action, activate, owner]);

  return React.createElement(NativeButton, {
    ...buttonProps,
    ref: mergedRef,
  } as React.ComponentProps<typeof NativeButton>);
});

type TextInputProps = React.ComponentPropsWithRef<ReturnType<typeof nativeHost<"input">>>;
type KnownInputType<T> = T extends string ? (string extends T ? never : T) : never;
type InputAction = "submit" | "reset";
type HostInputProps =
  | (Omit<TextInputProps, "type"> & { type?: Exclude<KnownInputType<TextInputProps["type"]>, InputAction> })
  | (Omit<HostButtonProps, "type" | "children" | "value" | "defaultValue"> & {
      type: InputAction;
      value?: string | number;
      defaultValue?: string | number;
    });

const HostInput: React.ForwardRefExoticComponent<HostInputProps> = React.forwardRef<
  NativeHostRef<"input"> | NativeHostRef<"button">,
  React.PropsWithoutRef<HostInputProps>
>(function HostInput(props, ref) {
  if (props.type === "submit" || props.type === "reset") {
    const { type, value, defaultValue, ...buttonProps } = props;
    return React.createElement(HostButton, {
      ...buttonProps,
      ref: ref as React.Ref<NativeHostRef<"button">>,
      type,
      children: String(value ?? defaultValue ?? (type === "submit" ? "Submit" : "Reset")),
    });
  }
  return React.createElement(NativeInput, { ...props, ref: ref as React.Ref<NativeHostRef<"input">> });
});

/** Adapts a bare element to a React Native host, including its Form actions. */
export function host<Tag extends string>(tag: Tag): Tag extends "button"
  ? typeof HostButton
  : Tag extends "input"
    ? typeof HostInput
    : ReturnType<typeof nativeHost<Tag>>;
export function host(tag: string) {
  if (tag === "button") return HostButton;
  if (tag === "input") return HostInput;
  return nativeHost(tag);
}

export function portalContextBridge(contextBridge: PortalContextBridge) {
  return { contextBridge };
}
`,
);
