"use client";

import * as React from "react";
import { AccessibilityInfo, TextInput } from "react-native";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import type { InteractionType } from "@base-ui/utils/useEnhancedClickHandler";
import {
  focusNativeHardwareMenuTarget,
  hasNativeHardwareInput,
  hasNativeHardwareMenuTarget,
} from "../../../internals/NativeHardwareKeyScope.native";
import { nativeKeyboardEvent } from "../../../internals/nativeKeyboardEvent.native";
import { registerNativeHardwareEscape } from "../portal/NativeOverlayLayer.native";
import type { FloatingFocusManagerProps as SharedFocusManagerProps } from "./FloatingFocusManager.tsx";
import {
  deferNativeOverlayFocus,
  getNativeFocusTarget,
  hasNativeOverlayFocusOwner,
  NativeOverlayFocusContext,
  type NativeFocusTarget,
} from "./NativeOverlayFocusContext.native";

export type NativeOverlayFocus =
  | boolean
  | React.RefObject<NativeFocusTarget | null>
  | ((type: InteractionType) => NativeFocusTarget | boolean | null | void);
export type FloatingFocusManagerProps = Omit<
  SharedFocusManagerProps,
  "initialFocus" | "returnFocus"
> & {
  initialFocus?: NativeOverlayFocus | undefined;
  returnFocus?: NativeOverlayFocus | undefined;
  restoreOnUnmount?: boolean | undefined;
};

function resolveFocus(
  option: NativeOverlayFocus | undefined,
  type: InteractionType,
  fallback: unknown,
) {
  const target = typeof option === "function" ? option(type) : option;
  const resolved =
    target && typeof target === "object" && "current" in target ? target.current : target;
  if (resolved === true || resolved === null || (resolved === undefined && option === undefined)) {
    return fallback;
  }
  return resolved;
}

export function focusNativeOverlayTarget(node: unknown, accessibilityOnly = false) {
  const target = getNativeFocusTarget(node);
  if (target) {
    if (!accessibilityOnly && !focusNativeHardwareMenuTarget(target)) {
      target.focus();
    }
    AccessibilityInfo.sendAccessibilityEvent?.(target, "focus");
  }
}

export function FloatingFocusManager({
  store,
  children,
  disabled = false,
  modal = true,
  initialFocus,
  returnFocus,
  restoreOnUnmount = false,
  openInteractionType,
  previousFocusableElement,
}: FloatingFocusManagerProps) {
  const open = store.useState("open");
  const anchor = store.useState("anchorElement");
  const element = store.useState("positionerElement");
  const focusScope = React.useContext(NativeOverlayFocusContext);
  const wasOpen = React.useRef(false);
  const previousFocus = React.useRef<NativeFocusTarget | null>(null);
  const returnTarget = React.useRef<Element | null>(null);
  const preferPreviousFocus = React.useRef(false);
  const wasModal = React.useRef(false);
  const focusCycle = React.useRef(0);
  const closeType = React.useRef<InteractionType>("touch");

  React.useLayoutEffect(() => {
    const events = store.context.events;
    function onChange(details: { open: boolean; reason: string }) {
      if (!details.open) {
        closeType.current = details.reason === "escape-key" ? "keyboard" : "touch";
      }
    }
    events.on("openChange", onChange);
    return () => events.off("openChange", onChange);
  }, [store]);

  const runInitialFocus = useStableCallback(() => {
    const target = resolveFocus(initialFocus, openInteractionType ?? "touch", element);
    if (target) {
      focusNativeOverlayTarget(target, target === element);
    }
  });
  const restore = useStableCallback(
    (
      cycle: number,
      inputAtClose: NativeFocusTarget | null,
      interactions: number | undefined,
      hardwareReturnFocus?: { value: NativeOverlayFocus | undefined },
    ) => {
      const currentInput = TextInput.State.currentlyFocusedInput();
      if (
        store.select("open") ||
        focusCycle.current !== cycle ||
        focusScope?.current.interactions !== interactions ||
        (currentInput && currentInput !== inputAtClose)
      ) {
        return;
      }
      const reference =
        getNativeFocusTarget(
          previousFocusableElement && "current" in previousFocusableElement
            ? previousFocusableElement.current
            : previousFocusableElement,
        ) ?? getNativeFocusTarget(returnTarget.current);
      const previous = getNativeFocusTarget(previousFocus.current);
      const fallback = preferPreviousFocus.current
        ? (previous ?? reference)
        : (reference ?? previous);
      const option = hardwareReturnFocus ? hardwareReturnFocus.value : returnFocus;
      const target = resolveFocus(option, closeType.current, fallback);
      if (target) {
        focusNativeOverlayTarget(
          target,
          target === currentInput || target === focusScope?.current.focused,
        );
      } else if (option === true || option === undefined) {
        if (currentInput && element?.contains?.(currentInput)) {
          currentInput.blur();
        }
      }
    },
  );
  const restoreAfterClose = useStableCallback(
    (unmounting = false, hardwareReturnFocus?: { value: NativeOverlayFocus | undefined }) => {
      if (
        !wasOpen.current ||
        store.select("open") ||
        (unmounting && !hasNativeOverlayFocusOwner(store))
      ) {
        return;
      }
      wasOpen.current = false;
      const cycle = focusCycle.current;
      const inputAtClose = TextInput.State.currentlyFocusedInput();
      const interactions = focusScope?.current.interactions;
      const run = () => restore(cycle, inputAtClose, interactions, hardwareReturnFocus);
      if ((wasModal.current || restoreOnUnmount) && deferNativeOverlayFocus(store, run)) {
        return;
      }
      if (!unmounting) {
        queueMicrotask(run);
      }
    },
  );

  const popupKeyDown = React.isValidElement<{ onKeyDown?: React.KeyboardEventHandler }>(children)
    ? children.props.onKeyDown
    : undefined;
  const onHardwareEscape = useStableCallback((event: React.KeyboardEvent) => {
    const focusedInput = TextInput.State.currentlyFocusedInput() as unknown as Element | null;
    popupKeyDown?.(
      nativeKeyboardEvent(event, event.key, focusedInput ?? undefined, element ?? undefined),
    );
    // A hosted nonmodal menu may unmount in the close commit, before the
    // focus manager can observe its closed state. Its trigger can also be
    // cleared in that commit, so retain the return option from the open menu.
    if (event.key === "Escape" && hasNativeHardwareMenuTarget(returnTarget.current)) {
      restoreAfterClose(false, { value: returnFocus });
    }
  });
  React.useLayoutEffect(() => {
    if (hasNativeHardwareInput && open && !disabled && popupKeyDown) {
      return registerNativeHardwareEscape(store, onHardwareEscape);
    }
    return undefined;
  }, [disabled, onHardwareEscape, open, popupKeyDown, store]);

  React.useLayoutEffect(() => {
    // Some native modal closes remove the popup in the same commit that closes
    // its store. Its persistent Root can still restore focus after dismissal.
    return () => {
      if (wasModal.current || restoreOnUnmount) {
        queueMicrotask(() => restoreAfterClose(true));
      }
    };
  }, [restoreAfterClose, restoreOnUnmount]);

  React.useLayoutEffect(() => {
    if (!open || disabled) {
      return;
    }
    const programmatic = openInteractionType === null;
    const changedAnchor = returnTarget.current !== anchor;
    if (!wasOpen.current || (programmatic && changedAnchor)) {
      const active = getNativeFocusTarget(
        focusScope?.current.focused ?? TextInput.State.currentlyFocusedInput(),
      );
      if (active && active !== element && !element?.contains?.(active)) {
        previousFocus.current = active;
      } else if (!wasOpen.current) {
        previousFocus.current = null;
      }
    }
    returnTarget.current = anchor;
    preferPreviousFocus.current = programmatic;
    wasModal.current = modal;
  }, [anchor, disabled, element, focusScope, modal, open, openInteractionType]);

  React.useLayoutEffect(() => {
    if (open && !disabled && !wasOpen.current) {
      wasOpen.current = true;
      focusCycle.current += 1;
      closeType.current = "touch";
      const frame = requestAnimationFrame(runInitialFocus);
      return () => cancelAnimationFrame(frame);
    }
    if (!open) {
      restoreAfterClose();
    }
    return undefined;
  }, [disabled, open, restoreAfterClose, runInitialFocus]);

  return <>{children}</>;
}
