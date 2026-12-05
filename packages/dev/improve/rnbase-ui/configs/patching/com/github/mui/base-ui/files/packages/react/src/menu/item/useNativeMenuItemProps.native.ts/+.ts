import { createModule } from "#patch";

export default createModule(
  "Adapt menu-item activation and disabled behavior to native presses and key events.",
  `import * as React from "react";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import {
  cancelNativeContextMenuSecondaryGesture,
  takeNativeContextMenuSecondaryRelease,
} from "../../context-menu/trigger/useNativeContextMenuTrigger.native";
import { isNativeHostLayoutHidden } from "../../rn-host.native";
import { nativeMenuItems, nativeMenuHardwareState } from "../utils/nativeMenuHardware.native";
import { focusNativeHardwareMenuTarget, hasNativeHardwareMenu } from "../../internals/NativeHardwareKeyScope.native";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { nativeKeyboardEvent } from "../../internals/nativeKeyboardEvent.native";
import type { HTMLProps } from "../../internals/types";
import { nativePopupItemMetadata, nativePopupItemPressType } from "../../utils/popups/interactions/nativePopupItemMetadata.native";
import { useMenuRootContext } from "../root/MenuRootContext";
import { useNativeMenuHoverBoundary } from "../utils/useNativeMenuHoverBoundary.native";
import {
  canActivateNativeMenuHeldRelease,
  cancelNativeMenuHeldMouse,
  getNativeMenuPressType,
  matchesNativeMenuMouseClick,
  takeNativeMenuHeldRelease,
} from "../utils/useNativeMenuOpenMethod.native";

export { nativeMenuItems } from "../utils/nativeMenuHardware.native";

export function normalizeMenuKeyEvent<T extends Element>(event: React.KeyboardEvent<T>) {
  return nativeKeyboardEvent(event, event.key ?? event.nativeEvent.key);
}

function rebaseEvent<T extends React.SyntheticEvent>(event: T, item: HTMLElement): T {
  let prevented = false;
  let stopped = false;
  return {
    ...event,
    // Fabric's PointerEvent exposes nativeEvent on its prototype.
    nativeEvent: event.nativeEvent,
    currentTarget: item,
    target: item,
    defaultPrevented: false,
    baseUIHandlerPrevented: false,
    preventDefault() {
      prevented = true;
    },
    isDefaultPrevented: () => prevented,
    stopPropagation() {
      stopped = true;
    },
    isPropagationStopped: () => stopped,
  };
}

export function useNativeMenuItemProps(
  ref: React.RefObject<HTMLElement | null>,
  id: string | undefined,
  disabled: boolean,
  nativeDisabled = false,
  opensSubmenu = false,
) {
  const { store, parent, virtualFocus } = useMenuRootContext();
  const previousLayoutHidden = React.useRef(false);
  const scope = useNativeMenuHoverBoundary(opensSubmenu && parent.type === "menu" ? parent.store : store);
  const pointerExcluded = scope != null && scope.trigger !== ref.current;
  const releaseKey = store.context.allowMouseUpTriggerRef;
  const latestProps = React.useRef<HTMLProps | undefined>(undefined);
  const pointerType = React.useRef<string | undefined>(undefined);
  const heldRelease = React.useRef<PointerEvent | undefined>(undefined);
  const onPointerDown = useStableCallback((event: React.PointerEvent<HTMLElement>) => {
    cancelNativeContextMenuSecondaryGesture(releaseKey, event.nativeEvent);
    cancelNativeMenuHeldMouse(store, event.nativeEvent);
    heldRelease.current = undefined;
    pointerType.current = event.nativeEvent.pointerType;
    latestProps.current?.onPointerDown?.(event);
  });
  const onPointerCancel = useStableCallback((event: React.PointerEvent<HTMLElement>) => {
    cancelNativeContextMenuSecondaryGesture(releaseKey, event.nativeEvent);
    cancelNativeMenuHeldMouse(store, event.nativeEvent);
    heldRelease.current = undefined;
    pointerType.current = undefined;
    latestProps.current?.onPointerCancel?.(event);
  });
  const onClick = useStableCallback((event: React.MouseEvent<HTMLElement>) => {
    const native = event.nativeEvent;
    const origin = pointerType.current;
    pointerType.current = undefined;
    const release = heldRelease.current;
    heldRelease.current = undefined;
    if (matchesNativeMenuMouseClick(native, release)) return;
    nativePopupItemPressType.set(native, getNativeMenuPressType(native, origin));
    latestProps.current?.onClick?.(event);
  });
  const activate = useStableCallback((source: React.SyntheticEvent, pressType: "keyboard" | "mouse" = "keyboard") => {
    const node = ref.current;
    const props = latestProps.current;
    if (!node || !props || disabled) {
      return;
    }
    const event = rebaseEvent<React.SyntheticEvent>(source, node) as React.MouseEvent<HTMLElement>;
    // TextInput submitEditing carries text but no key on the original native payload.
    nativePopupItemPressType.set(event.nativeEvent, pressType);
    props.onPress?.(event);
    if (!isNativeEventPrevented(event)) {
      props.onClick?.(event);
    }
  });
  const onPointerUp = useStableCallback((event: React.PointerEvent<HTMLElement>) => {
    latestProps.current?.onPointerUp?.(event);
    const held = takeNativeMenuHeldRelease(store, event.nativeEvent);
    if (held) {
      heldRelease.current = event.nativeEvent;
      if (
        !store.select("open") ||
        !canActivateNativeMenuHeldRelease(held) ||
        opensSubmenu ||
        nativeDisabled ||
        isNativeEventPrevented(event)
      ) {
        return;
      }
      const item = ref.current;
      if (!virtualFocus && item && !focusNativeHardwareMenuTarget(item)) {
        item.focus?.({ preventScroll: true });
      }
      activate(event, "mouse");
      return;
    }
    if (
      !takeNativeContextMenuSecondaryRelease(releaseKey, event.nativeEvent) ||
      opensSubmenu ||
      disabled ||
      !store.select("open") ||
      isNativeEventPrevented(event)
    ) {
      return;
    }
    if (!virtualFocus) {
      ref.current?.focus?.({ preventScroll: true });
    }
    activate(event, "mouse");
  });
  const onKeyDown = useStableCallback((event: React.KeyboardEvent) => {
    latestProps.current?.onKeyDown?.(normalizeMenuKeyEvent(event));
  });

  React.useLayoutEffect(() => {
    const node = ref.current;
    if (!node) {
      return undefined;
    }
    const layoutHidden = isNativeHostLayoutHidden(node);
    if (hasNativeHardwareMenu && previousLayoutHidden.current !== layoutHidden) {
      previousLayoutHidden.current = layoutHidden;
      nativeMenuHardwareState(store).refresh();
    }
    nativePopupItemMetadata.set(node, { id, disabled });
    nativeMenuItems.set(node, {
      nativeDisabled,
      opensSubmenu,
      activate,
      keyDown(event) {
        const itemEvent = rebaseEvent(event, node);
        onKeyDown(itemEvent);
        return isNativeEventPrevented(itemEvent) || itemEvent.isPropagationStopped();
      },
    });
    return () => {
      nativePopupItemMetadata.delete(node);
      nativeMenuItems.delete(node);
    };
  });

  return React.useCallback(
    (props: HTMLProps): HTMLProps => {
      latestProps.current = props;
      return {
        ...props,
        ...(pointerExcluded ? { pointerEvents: "none" } : {}),
        onPointerDown,
        onPointerUp,
        onPointerCancel,
        onClick,
        onKeyDown,
      };
    },
    [onPointerDown, onPointerUp, onPointerCancel, onClick, onKeyDown, pointerExcluded],
  );
}
`,
);
