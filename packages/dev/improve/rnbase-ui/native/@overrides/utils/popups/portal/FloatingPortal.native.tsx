"use client";

import * as React from "react";
import { Modal, StyleSheet, type GestureResponderEvent } from "react-native";
import {
  hasNativeHardwareInput,
  NativeHardwarePopup,
  type NativeHardwareMenuTarget,
} from "../../../internals/NativeHardwareKeyScope.native";
import { useRenderElement } from "../../../internals/useRenderElement";
import type { PopupInteractionStore } from "../types";
import {
  dismissNativeBack,
  dispatchNativeHardwareEscape,
  NativeOverlayContext,
} from "./NativeOverlayLayer.native";
import {
  NativePortalDestinationContext,
  PortalHost,
  markNativePortalTouch,
  subscribeToNativePortalHosts,
  type NativePortalContainer,
  type PortalContextBridge,
} from "./NativePortalHost.native";
import { useNativePortalBridge } from "./useNativePortalBridge.native";
import type { FloatingPortalLiteProps } from "./FloatingPortalLite.tsx";

export interface NativeFloatingPortalProps<State> extends Omit<
  FloatingPortalLiteProps<State>,
  "container"
> {
  container?: NativePortalContainer | undefined;
  contextBridge?: PortalContextBridge | undefined;
  /** Internal adapters can restore component-specific contexts at the destination. */
  bridge?: PortalContextBridge | undefined;
  store?: PopupInteractionStore | undefined;
  modal?: boolean | undefined;
  trapFocus?: boolean | undefined;
  hidden?: boolean | undefined;
  /** Keep the subtree on a native surface that can hide it without detaching it. */
  retainContent?: boolean | undefined;
  hardwareMenu?: NativePortalMenuHardware | undefined;
}

export interface NativePortalMenuHardware {
  targets: readonly NativeHardwareMenuTarget[];
  onKeyDown(event: React.KeyboardEvent, focusedTag: number): React.KeyboardEvent | null;
}

export const FloatingPortal = React.forwardRef(function FloatingPortal(
  componentProps: NativeFloatingPortalProps<any>,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    children,
    className,
    render,
    style,
    container,
    contextBridge,
    bridge,
    store,
    modal = false,
    trapFocus = false,
    hidden,
    retainContent = false,
    hardwareMenu,
    ...props
  } = componentProps;
  const parent = React.useContext(NativeOverlayContext);
  const nearest = React.useContext(NativePortalDestinationContext);
  const contextProviders = useNativePortalBridge();
  const key = React.useId();
  const targetRef = container && "current" in container ? container : null;
  const [, rerender] = React.useReducer((value: number) => value + 1, 0);
  const target = targetRef ? targetRef.current : container;
  if (target && !("destination" in target)) {
    throw new TypeError("Base UI: A native portal container must be a mounted PortalHost handle.");
  }
  const destination = container == null ? nearest : (target?.destination ?? null);
  const nativeModal = modal && !retainContent && !destination && !targetRef && !parent.insideModal;
  React.useLayoutEffect(() => {
    if (!targetRef) {
      return undefined;
    }
    let lastTarget = target;
    function check() {
      const nextTarget = targetRef?.current;
      if (nextTarget !== lastTarget) {
        lastTarget = nextTarget;
        rerender();
      }
    }
    const unsubscribe = subscribeToNativePortalHosts(check);
    // A sibling may have attached the ref since this portal rendered.
    check();
    return unsubscribe;
  }, [target, targetRef]);
  const context = React.useMemo(
    () => ({
      store: store ?? parent.store,
      insideModal: parent.insideModal || modal,
    }),
    [modal, parent, store],
  );
  const content = useRenderElement("div", componentProps, {
    ref: forwardedRef,
    props: [
      {
        children,
        role: "presentation",
        collapsable: false,
        onAccessibilityEscape: () => {
          dismissNativeBack();
        },
        onTouchStart: store
          ? (event: GestureResponderEvent) => markNativePortalTouch(event, store)
          : undefined,
        onTouchEnd: store
          ? (event: GestureResponderEvent) => markNativePortalTouch(event, store)
          : undefined,
        pointerEvents: hidden ? "none" : "box-none",
        accessibilityViewIsModal: modal && retainContent && !hidden ? true : undefined,
        style: [StyleSheet.absoluteFill, { zIndex: 1 }],
        hidden,
      },
      props,
    ],
  });
  const bridged = contextBridge ? contextBridge(content) : content;
  const scoped = (
    <NativeOverlayContext.Provider value={context}>
      {store && hasNativeHardwareInput ? (
        <HardwarePortalBoundary store={store} hidden={hidden} hardwareMenu={hardwareMenu}>
          {bridged}
        </HardwarePortalBoundary>
      ) : (
        bridged
      )}
    </NativeOverlayContext.Provider>
  );
  React.useLayoutEffect(() => {
    if (destination) {
      const node = contextProviders(bridge ? bridge(scoped) : scoped);
      destination.set({
        key,
        node,
        store,
        modal: (modal || trapFocus) && !hidden,
        visible: !hidden,
      });
    }
  });
  React.useLayoutEffect(() => {
    return () => destination?.remove(key);
  }, [destination, key]);

  if (destination || targetRef) {
    return null;
  }
  return nativeModal ? (
    <Modal
      transparent
      visible={!hidden}
      animationType="none"
      hardwareAccelerated
      onRequestClose={(event) => dismissNativeBack(event?.nativeEvent as unknown as KeyboardEvent)}
    >
      <PortalHost>{scoped}</PortalHost>
    </Modal>
  ) : (
    scoped
  );
});

function HardwarePortalBoundary({
  store,
  hidden,
  hardwareMenu,
  children,
}: {
  store: PopupInteractionStore;
  hidden?: boolean | undefined;
  hardwareMenu?: NativePortalMenuHardware | undefined;
  children: React.ReactNode;
}) {
  const open = store.useState("open");
  return (
    <NativeHardwarePopup
      open={open && !hidden}
      menuTargets={hardwareMenu?.targets}
      onKeyDown={(event, focusedTag) => {
        const popupEvent = hardwareMenu ? hardwareMenu.onKeyDown(event, focusedTag) : event;
        if (popupEvent) {
          dispatchNativeHardwareEscape(store, popupEvent);
        }
      }}
    >
      {children}
    </NativeHardwarePopup>
  );
}

export interface FloatingPortalState {}

export namespace FloatingPortal {
  export type State = FloatingPortalState;
  export type Props<State> = NativeFloatingPortalProps<State>;
}
