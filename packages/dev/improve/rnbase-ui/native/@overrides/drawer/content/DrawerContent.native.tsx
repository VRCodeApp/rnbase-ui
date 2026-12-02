"use client";

import * as React from "react";
import { useDialogRootContext } from "../../dialog/root/DialogRootContext";
import { useRenderElement } from "../../internals/useRenderElement";
import type { NativeHostRef, NativeHostRenderProps } from "../../rn-host.native";
import { useDrawerRootContext } from "../root/DrawerRootContext";
import { DRAWER_CONTENT_ATTRIBUTE } from "./drawerContentAttribute";
import type {
  DrawerContentProps as SharedDrawerContentProps,
  DrawerContentState,
} from "./DrawerContent.tsx";
import { adaptDrawerKeyboardScrollViews } from "./NativeDrawerKeyboardScrollView.native";

export type { DrawerContentState } from "./DrawerContent.tsx";

type DrawerContentRenderProps = Omit<NativeHostRenderProps<"div">, "ref"> & {
  // The render callback receives a merged ref callback. A ScrollView can pass its host subtype.
  ref?: React.RefCallback<NativeHostRef<"div">> | null | undefined;
};

export interface DrawerContentProps extends Omit<SharedDrawerContentProps, "render"> {
  render?:
    | React.ReactElement
    | ((props: DrawerContentRenderProps, state: DrawerContentState) => React.ReactElement)
    | undefined;
}

export const DrawerContent = React.forwardRef(function DrawerContent(
  componentProps: DrawerContentProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { render, className, style, ...elementProps } = componentProps;
  useDialogRootContext();
  useDrawerRootContext();
  const element = useRenderElement("div", componentProps, {
    ref: forwardedRef,
    props: [{ [DRAWER_CONTENT_ATTRIBUTE]: "" }, elementProps],
  });
  return adaptDrawerKeyboardScrollViews(element);
});

export namespace DrawerContent {
  export type Props = DrawerContentProps;
  export type State = DrawerContentState;
}
