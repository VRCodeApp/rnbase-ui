"use client";

import * as React from "react";
import { useDialogRootContext } from "../../dialog/root/DialogRootContext";
import { getDrawerKeyboardScope } from "./nativeDrawerKeyboardScope.native";
import type {
  DrawerVirtualKeyboardProviderProps,
  DrawerVirtualKeyboardProviderState,
} from "./DrawerVirtualKeyboardProvider.tsx";

export type {
  DrawerVirtualKeyboardProviderProps,
  DrawerVirtualKeyboardProviderState,
} from "./DrawerVirtualKeyboardProvider.tsx";

export function DrawerVirtualKeyboardProvider({ children }: DrawerVirtualKeyboardProviderProps) {
  const dialog = useDialogRootContext();
  // Drawer.Portal carries this same dialog root to either native destination.
  React.useLayoutEffect(() => getDrawerKeyboardScope(dialog).attach(), [dialog]);
  return children;
}

export namespace DrawerVirtualKeyboardProvider {
  export type Props = DrawerVirtualKeyboardProviderProps;
  export type State = DrawerVirtualKeyboardProviderState;
}
