"use client";
import * as React from "react";
import { useWindowDimensions } from "react-native";
import { useOpenChangeComplete } from "../../internals/useOpenChangeComplete";
import { resolveRenderedId } from "../../internals/resolveRenderedId";
import { useRenderElement } from "../../internals/useRenderElement";
import {
  FloatingFocusManager,
  type NativeOverlayFocus,
} from "../../utils/popups/focus/FloatingFocusManager.native";
import { popupTransitionStateMapping } from "../../utils/popups/popupStateMapping";
import { useSelectFilterImpl } from "../filter-root/SelectFilterContext";
import { useSelectPositionerContext } from "../positioner/SelectPositionerContext";
import { useSelectRootContext } from "../root/SelectRootContext";
import { useNativeSelectScroll } from "../utils/useNativeSelectScroll.native";
import type { SelectPopupProps as WebPopupProps, SelectPopupState } from "./SelectPopup.tsx";

export type { SelectPopupState } from "./SelectPopup.tsx";

export interface SelectPopupProps extends Omit<WebPopupProps, "finalFocus"> {
  finalFocus?: NativeOverlayFocus | undefined;
}

interface SelectPopupPlainProps extends SelectPopupProps {
  initialFocus?: NativeOverlayFocus | undefined;
}

export const SelectPopupPlain = React.forwardRef(function SelectPopup(
  componentProps: SelectPopupPlainProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    render: _render,
    className: _className,
    style: _style,
    finalFocus,
    initialFocus,
    ...elementProps
  } = componentProps;
  const store = useSelectRootContext();
  const { side, align } = useSelectPositionerContext();
  const open = store.useState("open");
  const mounted = store.useState("mounted");
  const id = store.useState("id");
  const labelId = store.useState("labelId");
  const nativeLabel = store.useState("nativeLabel");
  const multiple = store.useState("multiple");
  const readOnly = store.useState("readOnly");
  const openMethod = store.useState("openMethod");
  const instant = store.useState("instantType");
  const popupProps = store.useState("popupProps");
  const transitionStatus = store.useState("transitionStatus");
  const listElement = store.useState("listElement");
  const setPopupElement = store.useStateSetter("popupElement");
  const setPopupId = store.useStateSetter("popupNativeId");
  const state: SelectPopupState = { open, side, align, transitionStatus, instant };
  const scroll = useNativeSelectScroll(store, listElement == null);
  const { height } = useWindowDimensions();
  const popupId = resolveRenderedId(componentProps, id ? `${id}-list` : undefined);

  const ref = React.useCallback(
    (node: HTMLDivElement | null) => {
      scroll.ref(node);
      setPopupElement(node);
      setPopupId(node ? popupId : undefined);
    },
    [popupId, scroll.ref, setPopupElement, setPopupId],
  );

  useOpenChangeComplete({
    open,
    ref: store.context.popupRef,
    onComplete() {
      if (open) store.context.onOpenChangeComplete?.(true);
    },
  });

  const element = useRenderElement("rn-scroll-view" as "div", componentProps, {
    ref: [forwardedRef, store.context.popupRef, ref],
    state,
    stateAttributesMapping: popupTransitionStateMapping,
    props: [
      popupProps,
      listElement
        ? { role: "presentation" }
        : {
            role: "listbox",
            "aria-multiselectable": multiple || undefined,
            "aria-readonly": readOnly || undefined,
            "aria-labelledby": labelId,
            "aria-label": nativeLabel,
          },
      { id: popupId, style: { maxHeight: height * 0.75 } },
      scroll.props,
      elementProps,
    ],
  });

  return (
    <FloatingFocusManager
      store={store}
      modal={false}
      disabled={!mounted}
      openInteractionType={openMethod}
      initialFocus={initialFocus}
      returnFocus={finalFocus}
      restoreFocus
    >
      {element}
    </FloatingFocusManager>
  );
});

export const SelectPopup = React.forwardRef(function SelectPopup(
  props: SelectPopup.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const Popup = useSelectFilterImpl()?.Popup ?? SelectPopupPlain;
  return <Popup {...props} ref={forwardedRef} />;
});

export namespace SelectPopup {
  export type Props = SelectPopupProps;
  export type State = SelectPopupState;
}
