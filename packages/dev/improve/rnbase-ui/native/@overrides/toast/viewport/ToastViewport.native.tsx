"use client";
import * as React from "react";
import { useRenderElement } from "../../internals/useRenderElement";
import { useToastProviderContext } from "../provider/ToastProviderContext";
import type { ToastViewportProps, ToastViewportState } from "./ToastViewport.tsx";

export type { ToastViewportProps, ToastViewportState } from "./ToastViewport.tsx";

export const ToastViewport = React.forwardRef(function ToastViewport(
  componentProps: ToastViewport.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { className: _className, render: _render, style: _style, ...elementProps } = componentProps;
  const store = useToastProviderContext();
  const expanded = store.useState("expanded");
  const touch = React.useRef(false);
  const hover = React.useRef(false);
  const focusRevision = React.useRef(0);

  function updateHovering() {
    const interacting = touch.current || hover.current;
    store.set("hovering", interacting);
    if (interacting) {
      store.pauseTimers();
    } else if (!store.select("expandedOrOutOfFocus")) {
      store.resumeTimers();
    }
  }

  // Activity disconnects passive and layout effects while retaining the viewport. Its
  // mouse hover still owns the timer pause until the pointer leaves or the viewport is deleted.
  React.useInsertionEffect(
    () => () => {
      queueMicrotask(() => {
        if (store.state.viewport) {
          return;
        }
        store.update({ hovering: false, focused: false });
        if (!store.select("expandedOrOutOfFocus")) {
          store.resumeTimers();
        }
      });
    },
    [store],
  );

  return useRenderElement("div", componentProps, {
    state: { expanded },
    ref: [forwardedRef, store.setViewport],
    props: [
      {
        role: "region",
        "aria-label": "Notifications",
        onTouchStart() {
          touch.current = true;
          updateHovering();
        },
        onTouchEnd(event: React.TouchEvent) {
          touch.current = (event.nativeEvent.touches?.length ?? 0) > 0;
          updateHovering();
        },
        onTouchCancel() {
          touch.current = false;
          updateHovering();
        },
        onPointerEnter(event: React.PointerEvent) {
          if (
            event.nativeEvent.pointerType === "mouse" ||
            event.nativeEvent.pointerType === "pen"
          ) {
            hover.current = true;
            updateHovering();
          }
        },
        onPointerLeave() {
          if (hover.current) {
            hover.current = false;
            updateHovering();
          }
        },
        onFocus() {
          focusRevision.current += 1;
          store.set("focused", true);
          store.pauseTimers();
        },
        onBlur() {
          const revision = ++focusRevision.current;
          queueMicrotask(() => {
            if (focusRevision.current === revision) {
              store.set("focused", false);
              if (!touch.current && !store.select("expandedOrOutOfFocus")) {
                store.resumeTimers();
              }
            }
          });
        },
      },
      elementProps,
    ],
  });
});

export namespace ToastViewport {
  export type State = ToastViewportState;
  export type Props = ToastViewportProps;
}
