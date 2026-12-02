"use client";
import * as React from "react";
import type { GestureResponderEvent, View } from "react-native";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { createGenericEventDetails } from "../../internals/createBaseUIEventDetails";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { REASONS } from "../../internals/reasons";
import { useRenderElement } from "../../internals/useRenderElement";
import { useNumberFieldRootContext } from "../root/NumberFieldRootContext";
import {
  commitNativeNumberFieldStep,
  useNativeNumberFieldStep,
} from "../root/useNativeNumberFieldStep.native";
import { stateAttributesMapping } from "../utils/stateAttributesMapping";
import { NumberFieldScrubAreaContext } from "./NumberFieldScrubAreaContext";
import type {
  NumberFieldScrubAreaProps,
  NumberFieldScrubAreaState,
} from "./NumberFieldScrubArea.tsx";

export type {
  NumberFieldScrubAreaProps,
  NumberFieldScrubAreaState,
} from "./NumberFieldScrubArea.tsx";

type Drag = {
  identifier: number;
  position: number;
  delta: number;
  lastValue: number | null;
  changed: boolean;
  moved: boolean;
};

export const NumberFieldScrubArea = React.forwardRef(function NumberFieldScrubArea(
  componentProps: NumberFieldScrubAreaProps,
  forwardedRef: React.ForwardedRef<HTMLSpanElement>,
) {
  const {
    render,
    className,
    style,
    direction = "horizontal",
    pixelSensitivity = 2,
    teleportDistance,
    onClick,
    ...elementProps
  } = componentProps;
  const root = useNumberFieldRootContext();
  const { state, setIsScrubbing } = root;
  const step = useNativeNumberFieldStep();
  const dragRef = React.useRef<Drag | null>(null);
  const scrubAreaCursorRef = React.useRef<HTMLSpanElement>(null);
  const position = (event: GestureResponderEvent) =>
    direction === "vertical" ? -event.nativeEvent.pageY : event.nativeEvent.pageX;
  const blocked = state.disabled || state.readOnly;

  const finish = useStableCallback((event?: GestureResponderEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    setIsScrubbing(false);
    if (!event) return;
    if (drag.changed) {
      commitNativeNumberFieldStep(root, REASONS.scrub, event.nativeEvent as unknown as Event);
    } else {
      root.onValueCommitted(
        root.valueRef.current,
        createGenericEventDetails(REASONS.scrub, event.nativeEvent as unknown as PointerEvent),
      );
    }
    if (!drag.moved && !isNativeEventPrevented(event)) {
      onClick?.(event as unknown as React.MouseEvent<HTMLSpanElement>);
    }
  });

  React.useEffect(() => {
    if (blocked) finish();
    return () => finish();
  }, [blocked, finish]);

  const props: React.ComponentProps<typeof View> = {
    role: "presentation",
    onStartShouldSetResponder(event) {
      return !blocked && (event?.nativeEvent.touches?.length ?? 1) === 1;
    },
    onResponderGrant(event) {
      if (blocked || isNativeEventPrevented(event)) return;
      dragRef.current = {
        identifier: event.nativeEvent.identifier,
        position: position(event),
        delta: 0,
        lastValue: null,
        changed: false,
        moved: false,
      };
      setIsScrubbing(true);
      return true;
    },
    onResponderMove(event) {
      const drag = dragRef.current;
      if (!drag || isNativeEventPrevented(event)) return;
      if ((event.nativeEvent.touches?.length ?? 1) > 1) {
        finish();
        return;
      }
      if (event.nativeEvent.identifier !== drag.identifier) return;
      const nextPosition = position(event);
      const moved = nextPosition - drag.position;
      drag.position = nextPosition;
      if (moved === 0) return;
      drag.delta += moved;
      if (Math.abs(drag.delta) < Math.max(0, pixelSensitivity)) return;
      drag.moved = true;
      drag.delta = 0;
      const nativeEvent = event.nativeEvent as unknown as Event;
      if (step(nativeEvent, REASONS.scrub, moved < 0 ? -1 : 1, Math.abs(moved), drag.lastValue)) {
        drag.changed = true;
        drag.lastValue = root.lastChangedValueRef.current;
      }
    },
    onResponderRelease: finish,
    onResponderTerminationRequest(event) {
      return !dragRef.current || (event.nativeEvent.touches?.length ?? 1) > 1;
    },
    onResponderTerminate() {
      finish();
    },
  };
  const element = useRenderElement("div", componentProps, {
    ref: forwardedRef,
    state,
    props: [props, elementProps],
    stateAttributesMapping,
  });
  return (
    <NumberFieldScrubAreaContext.Provider
      value={{
        isScrubbing: state.scrubbing,
        isTouchInput: true,
        isPointerLockDenied: true,
        scrubAreaCursorRef,
      }}
    >
      {element}
    </NumberFieldScrubAreaContext.Provider>
  );
});

export namespace NumberFieldScrubArea {
  export type State = NumberFieldScrubAreaState;
  export type Props = NumberFieldScrubAreaProps;
}
