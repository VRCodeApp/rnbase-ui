"use client";
import * as React from "react";
import { areArraysEqual } from "@base-ui/utils/areArraysEqual";
import { clamp } from "@base-ui/utils/clamp";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import type { GestureResponderEvent, NativeTouchEvent, View } from "react-native";
import { useDirection } from "../../internals/direction-context/DirectionContext";
import { useFieldRootContext } from "../../internals/field-root-context/FieldRootContext";
import {
  createChangeEventDetails,
  createGenericEventDetails,
} from "../../internals/createBaseUIEventDetails";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { REASONS } from "../../internals/reasons";
import { useRenderElement } from "../../internals/useRenderElement";
import { valueToPercent } from "../../utils/valueToPercent";
import { getThumbPosition, useNativeSliderLayout } from "../root/NativeSliderContext.native";
import { useSliderRootContext } from "../root/SliderRootContext";
import { sliderStateAttributesMapping } from "../root/stateAttributesMapping";
import { resolveThumbCollision } from "../utils/resolveThumbCollision";
import { roundValueToStep } from "../utils/roundValueToStep";
import { validateMinimumDistance } from "../utils/validateMinimumDistance";
import type { SliderControlProps as WebProps, SliderControlState } from "./SliderControl.tsx";

export type { SliderControlState } from "./SliderControl.tsx";

export interface SliderControlProps extends Omit<WebProps, "render"> {
  render?:
    | React.ReactElement
    | ((
        props: React.ComponentPropsWithRef<typeof View>,
        state: SliderControlState,
      ) => React.ReactElement);
}

type Touch = GestureResponderEvent["nativeEvent"];
type Gesture = {
  index: number;
  centerOffset: number;
  pageOffset: number;
  touch: Touch;
  lastCoordinate: number;
  initial: readonly number[];
  previous: readonly number[];
  change: number | number[] | undefined;
  reason: typeof REASONS.trackPress | typeof REASONS.drag;
};

function getChangedContact(event: Touch, identifier: number) {
  if (event.changedTouches) {
    return event.changedTouches.find((touch) => touch.identifier === identifier);
  }
  return event.identifier === identifier ? event : undefined;
}

export const SliderControl = React.forwardRef(function SliderControl(
  componentProps: SliderControlProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { render, className, style, ...elementProps } = componentProps;
  const root = useSliderRootContext();
  const { layout, setLayout, thumbs } = useNativeSliderLayout();
  const { setTouched } = useFieldRootContext();
  const direction = useDirection();
  const vertical = root.orientation === "vertical";
  const size = (vertical ? layout?.height : layout?.width) ?? 0;
  const reversed = vertical || direction === "rtl";
  const view = React.useRef<View>(null);
  const gestureRef = React.useRef<Gesture | null>(null);
  const page = (event: NativeTouchEvent) => (vertical ? event.pageY : event.pageX);
  const local = (event: NativeTouchEvent) => (vertical ? event.locationY : event.locationX);
  const position = (coordinate: number) => (reversed ? size - coordinate : coordinate);

  const finish = useStableCallback((touch?: Touch) => {
    const gesture = gestureRef.current;
    if (!gesture) return;
    gestureRef.current = null;
    root.setActive(-1);
    root.setDragging(false);
    if (
      touch &&
      !root.disabled &&
      gesture.change != null &&
      gesture.previous.length === root.values.length
    ) {
      root.onValueCommitted(
        gesture.change,
        createGenericEventDetails(gesture.reason, touch as unknown as TouchEvent),
      );
    }
  });

  React.useEffect(() => {
    if (root.disabled) finish();
    return () => finish();
  }, [root.disabled, finish]);

  const updateValue = useStableCallback(
    (gesture: Gesture, pageCoordinate: number, event: Touch, reason: Gesture["reason"]) => {
      if (root.disabled || gesture.index < 0 || gesture.previous.length !== root.values.length) {
        return;
      }
      const thumb = thumbs.get(gesture.index);
      const radius = root.inset ? (vertical ? (thumb?.height ?? 0) : (thumb?.width ?? 0)) / 2 : 0;
      const travel = size - radius * 2;
      if (travel <= 0 || thumb?.disabled) return;
      const coordinate = position(pageCoordinate - gesture.pageOffset) - gesture.centerOffset;
      const fraction = clamp((coordinate - radius) / travel, 0, 1);
      const next = clamp(
        roundValueToStep(root.min + (root.max - root.min) * fraction, root.step, root.min),
        root.min,
        root.max,
      );
      const result = resolveThumbCollision(
        root.thumbCollisionBehavior,
        root.values,
        gesture.previous,
        gesture.initial,
        gesture.index,
        next,
        root.min,
        root.max,
        root.step,
        root.minStepsBetweenValues,
      );
      const nextValues = Array.isArray(result.value) ? result.value : [result.value];
      if (
        areArraysEqual(nextValues, gesture.previous) ||
        !validateMinimumDistance(nextValues, root.step, root.minStepsBetweenValues) ||
        nextValues.some(
          (value, index) => thumbs.get(index)?.disabled && value !== gesture.previous[index],
        )
      ) {
        return;
      }
      const value = root.isArrayValue ? nextValues : nextValues[0];
      const applied = root.setValue(
        value,
        createChangeEventDetails(reason, event as unknown as TouchEvent, undefined, {
          activeThumbIndex: result.thumbIndex,
        }),
      );
      if (applied) {
        gesture.previous = nextValues;
        gesture.change = value;
        gesture.reason = reason;
        gesture.index = result.thumbIndex;
        if (result.didSwap && !thumbs.has(result.thumbIndex)) {
          gesture.centerOffset = 0;
        }
        root.setActive(gesture.index);
        setTouched(true);
      }
    },
  );

  const start = useStableCallback((gesture: Gesture, offset: number) => {
    gesture.pageOffset = offset;
    const pageCoordinate = page(gesture.touch);
    const coordinate = position(pageCoordinate - offset);
    let closest = Infinity;
    let pressedThumb = false;
    root.values.forEach((value, index) => {
      const thumb = thumbs.get(index);
      if (!thumb) return;
      const thumbSize = vertical ? thumb.height : thumb.width;
      const center = getThumbPosition(
        valueToPercent(value, root.min, root.max),
        size,
        thumbSize,
        root.inset,
      );
      const distance = Math.abs(coordinate - center);
      const hitsThumb = thumbSize > 0 && distance <= thumbSize / 2;
      const preferred = hitsThumb !== pressedThumb ? hitsThumb : distance <= closest;
      if ((!thumb.disabled || hitsThumb) && preferred) {
        closest = distance;
        pressedThumb = hitsThumb;
        gesture.index = index;
        gesture.centerOffset = hitsThumb ? coordinate - center : 0;
      }
    });
    if (gesture.index >= 0 && !thumbs.get(gesture.index)?.disabled) {
      if (pressedThumb && root.values[gesture.index] === root.max) {
        // The first thumb in a maximum stack can move down without pushing the other thumbs.
        while (gesture.index > 0 && root.values[gesture.index - 1] === root.max) {
          const previous = thumbs.get(gesture.index - 1);
          if (!previous || previous.disabled) break;
          gesture.index -= 1;
        }
      }
      root.setActive(gesture.index);
      if (!pressedThumb) updateValue(gesture, pageCoordinate, gesture.touch, REASONS.trackPress);
    }
  });

  const finishContact = useStableCallback((event: GestureResponderEvent) => {
    const gesture = gestureRef.current;
    if (gesture && getChangedContact(event.nativeEvent, gesture.touch.identifier)) {
      finish(event.nativeEvent);
    }
  });

  const props: React.ComponentProps<typeof View> = {
    style: { position: "relative", direction },
    onLayout(event) {
      setLayout(event.nativeEvent.layout);
    },
    onStartShouldSetResponder(event) {
      return (
        !root.disabled && (!event || (size > 0 && (event.nativeEvent.touches?.length ?? 1) === 1))
      );
    },
    onResponderGrant(event) {
      if (isNativeEventPrevented(event) || root.disabled || size <= 0) return;
      const touch = event.nativeEvent;
      const gesture: Gesture = {
        index: -1,
        centerOffset: 0,
        pageOffset: 0,
        touch,
        lastCoordinate: page(touch),
        initial: root.values,
        previous: root.values,
        change: undefined,
        reason: REASONS.trackPress,
      };
      gestureRef.current = gesture;
      const rect = view.current?.getBoundingClientRect?.();
      const origin =
        rect && (vertical ? rect.height : rect.width) > 0
          ? vertical
            ? rect.y
            : rect.x
          : page(touch) - local(touch);
      start(gesture, origin);
      return gesture.index >= 0 && !thumbs.get(gesture.index)?.disabled;
    },
    onResponderMove(event) {
      const gesture = gestureRef.current;
      if (!gesture || root.disabled || isNativeEventPrevented(event)) return;
      const touch = getChangedContact(event.nativeEvent, gesture.touch.identifier);
      if (!touch) return;
      const coordinate = page(touch);
      if (coordinate === gesture.lastCoordinate) return;
      gesture.lastCoordinate = coordinate;
      if (gesture.index >= 0) {
        root.setDragging(true);
        updateValue(gesture, coordinate, event.nativeEvent, REASONS.drag);
      }
    },
    // A contact can end while another touch keeps the native responder active.
    onResponderEnd: finishContact,
    onResponderRelease: finishContact,
    onResponderTerminationRequest(event) {
      return !gestureRef.current || (event.nativeEvent.touches?.length ?? 1) > 1;
    },
    onResponderTerminate(event) {
      // Native cancellation or transfer ends the responder regardless of the changed contacts.
      finish(event.nativeEvent);
    },
  };

  return useRenderElement("div", componentProps, {
    ref: [forwardedRef, view, root.registerFieldControlRef],
    state: root.state,
    props: [props, elementProps],
    stateAttributesMapping: sliderStateAttributesMapping,
  });
});

export namespace SliderControl {
  export type State = SliderControlState;
  export type Props = SliderControlProps;
}
