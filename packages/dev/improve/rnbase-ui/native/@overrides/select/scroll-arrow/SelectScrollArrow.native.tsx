"use client";
import * as React from "react";
import { useTimeout } from "@base-ui/utils/useTimeout";
import { useRenderElement } from "../../internals/useRenderElement";
import { transitionStatusMapping } from "../../internals/stateAttributesMapping";
import { useSelectPositionerContext } from "../positioner/SelectPositionerContext";
import { useSelectRootContext } from "../root/SelectRootContext";
import { scrollNativeSelect } from "../utils/useNativeSelectScroll.native";
import type { SelectScrollArrowProps, SelectScrollArrowState } from "./SelectScrollArrow.tsx";

export type { SelectScrollArrowProps, SelectScrollArrowState } from "./SelectScrollArrow.tsx";

export const SelectScrollArrow = React.forwardRef(function SelectScrollArrow(
  componentProps: SelectScrollArrowProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    render: _render,
    className: _className,
    style: _style,
    direction,
    keepMounted,
    ...elementProps
  } = componentProps;
  const store = useSelectRootContext();
  const { side } = useSelectPositionerContext();
  const isUp = direction === "up";
  const key = isUp ? "scrollUpArrowVisible" : "scrollDownArrowVisible";
  const atScrollableEdge = store.useState(key);
  const open = store.useState("open");
  const method = store.useState("openMethod");
  const visible = open && atScrollableEdge && method !== "touch";
  const timeout = useTimeout();

  function advance() {
    if (store.state.open && store.state[key]) {
      store.set("activeIndex", null);
      scrollNativeSelect(store, direction);
    }
  }

  function repeat() {
    advance();
    if (store.state.open && store.state[key]) timeout.start(40, repeat);
  }

  React.useEffect(() => {
    if (!visible) timeout.clear();
  }, [timeout, visible]);

  const state: SelectScrollArrowState = { direction, visible, side, transitionStatus: undefined };
  return useRenderElement("div", componentProps, {
    enabled: visible || keepMounted === true,
    ref: forwardedRef,
    state,
    stateAttributesMapping: transitionStatusMapping,
    props: [
      {
        "aria-hidden": true,
        hidden: !visible,
        focusable: false,
        style: { position: "absolute", [isUp ? "top" : "bottom"]: 0, zIndex: 1 },
        children: isUp ? "▲" : "▼",
        onClick: advance,
        onPointerMove(event: React.PointerEvent) {
          if (event.nativeEvent.pointerType === "mouse" && !timeout.isStarted()) {
            timeout.start(40, repeat);
          }
        },
        onPointerLeave() {
          timeout.clear();
        },
      },
      elementProps,
    ],
  });
});

export namespace SelectScrollArrow {
  export type Props = SelectScrollArrowProps;
  export type State = SelectScrollArrowState;
}
