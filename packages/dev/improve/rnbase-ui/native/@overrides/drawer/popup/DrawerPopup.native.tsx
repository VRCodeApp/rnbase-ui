"use client";

import * as React from "react";
import { StyleSheet, type LayoutChangeEvent, type ViewStyle } from "react-native";
import { error } from "@base-ui/utils/error";
import { SafeReact } from "@base-ui/utils/safeReact";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { FloatingFocusManager } from "../../utils/popups/focus/FloatingFocusManager";
import type { NativeOverlayFocus } from "../../utils/popups/focus/FloatingFocusManager.native";
import { FOCUSABLE_POPUP_PROPS } from "../../utils/popups/popupStoreUtils";
import { useDialogPortalContext } from "../../dialog/portal/DialogPortalContext";
import { useDialogRootContext } from "../../dialog/root/DialogRootContext";
import { useRenderedId } from "../../internals/resolveRenderedId";
import { useRenderElement } from "../../internals/useRenderElement";
import { useOpenChangeComplete } from "../../internals/useOpenChangeComplete";
import type { BaseUIComponentProps } from "../../internals/types";
import { popupTransitionStateMapping } from "../../utils/popups/popupStateMapping";
import { useDrawerRootContext } from "../root/DrawerRootContext";
import { useDrawerSnapPoints } from "../root/useDrawerSnapPoints";
import { useDrawerViewportContext } from "../viewport/DrawerViewportContext";
import { NativeDrawerLayoutContext } from "../viewport/DrawerViewport.native";
import { drawerTransform } from "../viewport/useNativeDrawerPan.native";
import type { DrawerPopupState as SharedDrawerPopupState } from "./DrawerPopup.tsx";
import * as attrs from "./DrawerPopupDataAttributes";

export interface DrawerPopupState extends SharedDrawerPopupState {
  /** Current dismissal progress of a nested drawer, from 0 to 1. */
  swipeProgress: number;
}

export interface DrawerPopupProps extends BaseUIComponentProps<"div", DrawerPopupState> {
  initialFocus?: NativeOverlayFocus | undefined;
  finalFocus?: NativeOverlayFocus | undefined;
}

const layouts = StyleSheet.create({
  down: { position: "absolute", left: 0, right: 0, bottom: 0, maxHeight: "100%" },
  up: { position: "absolute", left: 0, right: 0, top: 0, maxHeight: "100%" },
  left: { position: "absolute", left: 0, top: 0, bottom: 0, maxWidth: "100%" },
  right: { position: "absolute", right: 0, top: 0, bottom: 0, maxWidth: "100%" },
});

export const DrawerPopup = React.forwardRef(function DrawerPopup(
  componentProps: DrawerPopupProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { style, render, className, initialFocus, finalFocus, id, ...elementProps } =
    componentProps;
  const store = useDialogRootContext();
  const popupRef = store.context.popupRef;
  const swipe = useDrawerViewportContext();
  const layout = React.useContext(NativeDrawerLayoutContext);
  useDialogPortalContext();

  const {
    swipeDirection,
    frontmostHeight,
    nestedSwiping,
    nestedSwipeProgressStore,
    onPopupHeightChange,
    notifyParentFrontmostHeight,
    notifyParentHasNestedDrawer,
  } = useDrawerRootContext();
  const swipeProgress = React.useSyncExternalStore(
    nestedSwipeProgressStore.subscribe,
    nestedSwipeProgressStore.getSnapshot,
  );
  const { activeSnapPoint, activeSnapPointOffset } = useDrawerSnapPoints(layout?.viewportHeight);
  const open = store.useState("open");
  const mounted = store.useState("mounted");
  const modal = store.useState("modal");
  const nested = store.useState("nested");
  const nestedDrawerOpen = store.useState("nestedOpenDrawerCount") > 0;
  const transitionStatus = store.useState("transitionStatus");
  const openMethod = store.useState("openMethod");
  const role = store.useState("role");
  const titleId = store.useState("titleElementId");
  const descriptionId = store.useState("descriptionElementId");
  const defaultPopupId = store.useState("defaultPopupId");
  const rootPopupProps = store.useState("popupProps");
  const setPopupElement = store.useStateSetter("popupElement");
  const setRenderedPopupId = store.useStateSetter("renderedPopupId");
  const [popupId, registerIdRef] = useRenderedId(
    { id, render },
    defaultPopupId,
    setRenderedPopupId,
  );

  const hasViewport = swipe !== null;
  React.useEffect(() => {
    if (process.env.NODE_ENV !== "production" && !hasViewport) {
      const ownerStack = SafeReact.captureOwnerStack?.() || "";
      error(
        "<Drawer.Popup> expected to be rendered within <Drawer.Viewport>. Omitting the " +
          "viewport disables drawer swipe handling and touch scroll locking. Wrap " +
          "<Drawer.Popup> in <Drawer.Viewport>." +
          ownerStack,
      );
    }
  }, [hasViewport]);

  React.useLayoutEffect(() => {
    if (open) {
      notifyParentFrontmostHeight?.(frontmostHeight);
      return () => notifyParentFrontmostHeight?.(0);
    }
    return undefined;
  }, [frontmostHeight, notifyParentFrontmostHeight, open]);
  React.useLayoutEffect(() => {
    if (mounted) {
      notifyParentHasNestedDrawer?.(true);
      return () => notifyParentHasNestedDrawer?.(false);
    }
    return undefined;
  }, [mounted, notifyParentHasNestedDrawer]);
  // A retained native view may reopen at the same size without another layout event.
  React.useLayoutEffect(() => () => onPopupHeightChange(0), [onPopupHeightChange]);
  useOpenChangeComplete({
    open,
    ref: popupRef,
    onComplete() {
      if (open) {
        store.context.onOpenChangeComplete?.(true);
      }
    },
  });
  const onLayout = useStableCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (mounted || height > 0) {
      onPopupHeightChange(height);
      layout?.setPopupWidth(width);
    }
  });

  const state: DrawerPopupState = {
    open,
    nested,
    nestedDrawerOpen,
    transitionStatus,
    swipeDirection,
    nestedDrawerSwiping: nestedSwiping,
    swipeProgress,
    expanded: activeSnapPoint === 1,
    swiping: swipe?.swiping ?? false,
  };
  const dragStyle = swipe?.getDragStyles() as ViewStyle | undefined;
  const fallbackSnap =
    swipeDirection === "up" || swipeDirection === "down"
      ? drawerTransform(swipeDirection, activeSnapPointOffset ?? 0)
      : undefined;
  const element = useRenderElement("div", componentProps, {
    state,
    ref: [forwardedRef, popupRef, setPopupElement, registerIdRef],
    props: [
      rootPopupProps,
      {
        ...FOCUSABLE_POPUP_PROPS,
        role,
        "aria-modal": open && modal !== false,
        "aria-labelledby": titleId,
        "aria-describedby": descriptionId,
        hidden: !mounted,
        collapsable: false,
        id: popupId,
        onLayout,
        onTouchStart: layout?.markPopupTouch,
        [attrs.swipeDismiss]: layout?.dismissed ? "" : undefined,
        style: [layouts[swipeDirection], dragStyle ?? { transform: fallbackSnap }],
      },
      elementProps,
    ],
    stateAttributesMapping: {
      ...popupTransitionStateMapping,
      expanded: (value) => (value ? { [attrs.expanded]: "" } : null),
      nestedDrawerOpen: (value) => (value ? { [attrs.nestedDrawerOpen]: "" } : null),
      nestedDrawerSwiping: (value) => (value ? { [attrs.nestedDrawerSwiping]: "" } : null),
      swipeDirection: (value) => ({ [attrs.swipeDirection]: value }),
      swipeProgress: () => null,
      swiping: (value) => (value ? { [attrs.swiping]: "" } : null),
    },
  });
  return (
    <FloatingFocusManager
      store={store}
      openInteractionType={openMethod}
      disabled={!mounted}
      modal={modal !== false}
      initialFocus={initialFocus ?? popupRef}
      returnFocus={finalFocus}
    >
      {element}
    </FloatingFocusManager>
  );
});

export namespace DrawerPopup {
  export type Props = DrawerPopupProps;
  export type State = DrawerPopupState;
}
