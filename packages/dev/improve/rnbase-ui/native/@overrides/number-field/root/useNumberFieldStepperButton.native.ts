"use client";
import * as React from "react";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { useTimeout } from "@base-ui/utils/useTimeout";
import type { GestureResponderEvent } from "react-native";
import type { BaseUIComponentProps, NativeButtonProps } from "../../internals/types";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { REASONS } from "../../internals/reasons";
import { useButton } from "../../internals/use-button";
import { useRenderElement } from "../../internals/useRenderElement";
import { stateAttributesMapping } from "../utils/stateAttributesMapping";
import type { NumberFieldRootState } from "./NumberFieldRoot";
import { useNumberFieldRootContext } from "./NumberFieldRootContext";
import {
  commitNativeNumberFieldStep,
  useNativeNumberFieldStep,
} from "./useNativeNumberFieldStep.native";

type StepperButtonProps = NativeButtonProps & BaseUIComponentProps<"button", NumberFieldRootState>;
const HOLD_DELAY = 400;
const REPEAT_INTERVAL = 60;
const TOUCH_DELAY = 50;
const SCROLL_DISTANCE = 8;
const MAX_SETTLE_MOVES = 3;

export function useNumberFieldStepperButton(
  componentProps: StepperButtonProps,
  forwardedRef: React.ForwardedRef<HTMLButtonElement>,
  isIncrement: boolean,
) {
  const {
    disabled: disabledProp = false,
    nativeButton = true,
    render,
    className,
    style,
    ...elementProps
  } = componentProps;
  const root = useNumberFieldRootContext();
  const { state, id, maxWithDefault, minWithDefault } = root;
  const { value, readOnly } = state;
  const disabled =
    disabledProp ||
    state.disabled ||
    (value != null && (isIncrement ? value >= maxWithDefault : value <= minWithDefault));
  const direction = isIncrement ? 1 : -1;
  const reason = isIncrement ? REASONS.incrementPress : REASONS.decrementPress;
  const step = useNativeNumberFieldStep(true);
  const timer = useTimeout();
  const press = React.useRef<{
    event: GestureResponderEvent["nativeEvent"];
    changed: boolean;
    moves: number;
  } | null>(null);
  const skipPress = React.useRef(false);

  const finish = useStableCallback((event?: Event) => {
    timer.clear();
    const hold = press.current;
    press.current = null;
    if (hold?.changed)
      commitNativeNumberFieldStep(root, reason, event ?? (hold.event as unknown as Event));
  });

  const repeat: (delay?: number) => void = useStableCallback((delay = REPEAT_INTERVAL) => {
    const hold = press.current;
    if (hold == null || disabled || readOnly) return;
    skipPress.current = true;
    const changed = step(
      hold.event as unknown as Event,
      reason,
      direction,
      1,
      hold.changed ? root.lastChangedValueRef.current : null,
    );
    hold.changed ||= changed;
    if (changed) timer.start(delay, repeat);
  });

  React.useEffect(() => {
    if (disabled || readOnly) finish();
  }, [disabled, readOnly, finish]);

  const { getButtonProps, buttonRef } = useButton({
    disabled: disabled || readOnly,
    native: nativeButton,
    focusableWhenDisabled: true,
  });
  const props = {
    disabled,
    "aria-label": isIncrement ? "Increase" : "Decrease",
    "aria-controls": id,
    tabIndex: -1,
    onPressIn(event: GestureResponderEvent) {
      if (disabled || readOnly || isNativeEventPrevented(event)) return;
      skipPress.current = false;
      const hold = { event: event.nativeEvent, changed: false, moves: 0 };
      press.current = hold;
      timer.start(TOUCH_DELAY, () => {
        if (hold.moves < MAX_SETTLE_MOVES) repeat(HOLD_DELAY + REPEAT_INTERVAL);
      });
    },
    onPressMove(event: GestureResponderEvent) {
      const hold = press.current;
      if (!hold) return;
      hold.moves += 1;
      const dx = event.nativeEvent.pageX - hold.event.pageX;
      const dy = event.nativeEvent.pageY - hold.event.pageY;
      if (
        dx ** 2 + dy ** 2 > SCROLL_DISTANCE ** 2 ||
        (event.nativeEvent.touches?.length ?? 1) > 1
      ) {
        timer.clear();
        skipPress.current = true;
      }
    },
    onPressOut(event: GestureResponderEvent) {
      finish(event.nativeEvent as unknown as Event);
    },
    onClick(event: GestureResponderEvent) {
      const nativeEvent = event.nativeEvent as unknown as Event;
      // Pressability can run onPress before the delayed onPressOut for quick taps.
      finish(nativeEvent);
      if (skipPress.current) {
        skipPress.current = false;
        return;
      }
      if (disabled || readOnly || isNativeEventPrevented(event)) return;
      if (step(nativeEvent, reason, direction))
        commitNativeNumberFieldStep(root, reason, nativeEvent);
    },
  };
  return useRenderElement("button", componentProps, {
    ref: [forwardedRef, buttonRef],
    state: { ...state, disabled },
    props: [props, elementProps, getButtonProps],
    stateAttributesMapping,
  });
}
