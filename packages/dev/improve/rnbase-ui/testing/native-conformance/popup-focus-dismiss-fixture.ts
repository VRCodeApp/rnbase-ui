import type * as React from "react";
import type { View } from "react-native";

export type Host = React.ComponentRef<typeof View>;
export type Interaction = "touch" | "mouse" | "pen" | "keyboard";
export type FocusOption =
  | boolean
  | React.RefObject<Host | null>
  | ((type: Interaction) => Host | boolean | null | void);

export interface DismissDetails {
  reason: string;
  event: Event;
  isCanceled: boolean;
  cancel(): void;
  allowPropagation(): void;
}
export type OnChange = (open: boolean, details: DismissDetails) => void;
export interface DismissOptions {
  enabled?: boolean;
  escapeKey?: boolean;
  outsidePress?: boolean | ((event: Event) => boolean);
  outsidePressEvent?: "intentional" | "sloppy";
  dismissOnTouchDrag?: boolean;
  referencePress?: () => boolean;
  bubbles?: boolean | { escapeKey?: boolean; outsidePress?: boolean };
}
interface FloatingStore {
  update(state: { anchorElement?: Host | null; positionerElement?: Host | null }): void;
  setOpen(open: boolean, details: DismissDetails): void;
}
type KeyProps = { onKeyDown?: (event: unknown) => void };
type TriggerProps = KeyProps & { onClick?: (event: unknown) => void };

export const { useFloatingRootStore } = jest.requireActual<{
  useFloatingRootStore(options: {
    open: boolean;
    onOpenChange?: OnChange;
    nodeId?: string;
  }): FloatingStore;
}>(
  "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/floating-root/useFloatingRootStore.js",
);

export const { FloatingFocusManager } = jest.requireActual<{
  FloatingFocusManager: React.ComponentType<{
    store: FloatingStore;
    disabled?: boolean;
    modal?: boolean;
    initialFocus?: FocusOption;
    returnFocus?: FocusOption;
    getInsideElements?: () => Array<Host | null>;
    openInteractionType?: Interaction | null;
    children: React.ReactNode;
  }>;
}>(
  "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/focus/FloatingFocusManager.native.js",
);

export const { useClick } = jest.requireActual<{
  useClick(store: FloatingStore): { reference?: TriggerProps };
}>(
  "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/interactions/useClick.native.js",
);

export const { normalizeProp, useDismiss } = jest.requireActual<{
  normalizeProp(bubbles?: DismissOptions["bubbles"]): { escapeKey: boolean; outsidePress: boolean };
  useDismiss(
    store: FloatingStore,
    props?: DismissOptions,
  ): { floating?: KeyProps; reference?: TriggerProps };
}>(
  "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/interactions/useDismiss.native.js",
);

export const { getNativeDismissalStore, dismissNativeOutside, NativeOverlayContext } =
  jest.requireActual<{
    getNativeDismissalStore(): FloatingStore | undefined;
    dismissNativeOutside(store: FloatingStore, event: Event): void;
    NativeOverlayContext: React.Context<{ store?: FloatingStore; insideModal: boolean }>;
  }>(
    "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/portal/NativeOverlayLayer.native.js",
  );

export const { PopupTree, PopupTreeNode, usePopupNodeId } = jest.requireActual<{
  PopupTree: React.ComponentType<{ children: React.ReactNode }>;
  PopupTreeNode: React.ComponentType<{ id: string; children: React.ReactNode }>;
  usePopupNodeId(): string;
}>("../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/tree/PopupTree.js");
