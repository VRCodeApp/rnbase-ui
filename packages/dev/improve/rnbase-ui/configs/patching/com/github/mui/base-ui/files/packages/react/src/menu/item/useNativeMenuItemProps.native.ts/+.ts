import { createModule } from "#patch";

export default createModule(
  "Adapt menu-item activation and disabled behavior to native presses and key events.",
  `import * as React from "react";
import { Linking } from "react-native";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { nativeKeyboardEvent } from "../../internals/nativeKeyboardEvent.native";
import type { HTMLProps } from "../../internals/types";
import { nativePopupItemMetadata } from "../../utils/popups/interactions/nativePopupItemMetadata.native";

interface MenuItemRegistration {
  nativeDisabled: boolean;
  opensSubmenu: boolean;
  activate(event: React.SyntheticEvent): void;
  keyDown(event: React.KeyboardEvent): boolean;
}

export const nativeMenuItems = new WeakMap<Element, MenuItemRegistration>();

export function normalizeMenuKeyEvent<T extends Element>(event: React.KeyboardEvent<T>) {
  return nativeKeyboardEvent(event, event.key ?? event.nativeEvent.key);
}

function rebaseEvent<T extends React.SyntheticEvent>(event: T, item: HTMLElement): T {
  let prevented = false;
  let stopped = false;
  return {
    ...event,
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
  const latestProps = React.useRef<HTMLProps | undefined>(undefined);
  const activate = useStableCallback((source: React.SyntheticEvent) => {
    const node = ref.current;
    const props = latestProps.current;
    if (!node || !props || disabled) {
      return;
    }
    const event = rebaseEvent(source, node) as React.MouseEvent<HTMLElement>;
    props.onPress?.(event);
    if (!isNativeEventPrevented(event)) {
      props.onClick?.(event);
    }
    if (
      typeof props.href === "string" &&
      /^[a-z][a-z\\d+.-]*:/i.test(props.href) &&
      !isNativeEventPrevented(event)
    ) {
      void Linking.openURL(props.href).catch(() => {});
    }
  });
  const onKeyDown = useStableCallback((event: React.KeyboardEvent) => {
    latestProps.current?.onKeyDown?.(normalizeMenuKeyEvent(event));
  });

  React.useLayoutEffect(() => {
    const node = ref.current;
    if (!node) {
      return undefined;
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
      return { ...props, onKeyDown };
    },
    [onKeyDown],
  );
}
`,
);
