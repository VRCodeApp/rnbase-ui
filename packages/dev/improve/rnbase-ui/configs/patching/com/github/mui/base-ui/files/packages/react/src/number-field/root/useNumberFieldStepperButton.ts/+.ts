import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace("import from react", 'import * as React from "react";');
      module.before(
        "import from ../../internals/types",
        `import { useStableCallback } from "@base-ui/utils/useStableCallback";

import { useTimeout } from "@base-ui/utils/useTimeout";

import { Platform } from "react-native";
import type { GestureResponderEvent, PointerEvent as NativePointerEvent } from "react-native";`,
      );
      module.before(
        "import from ../../internals/useRenderElement",
        `import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";

import { getNativeMouseModifiers, getNativePrimaryPressRoute } from "../../internals/nativeMouseModifiers.native";

import { REASONS } from "../../internals/reasons";

import { useButton } from "../../internals/use-button";`,
      );
      module.replace(
        "import from ../../internals/use-button",
        'import { stateAttributesMapping } from "../utils/stateAttributesMapping";',
      );
      module.remove(
        "import from ../../internals/usePressAndHold",
        "import from ../utils/parse",
        "import from ../../internals/createBaseUIEventDetails",
        "import from ../utils/types",
      );
      module.replace(
        "import from ./NumberFieldRoot",
        'import type { NumberFieldRootState } from "./NumberFieldRoot";',
      );
      module.remove("import from ../../internals/reasons");
      module.replace(
        "import from ../utils/stateAttributesMapping",
        `import {
  commitNativeNumberFieldStep,
  useNativeNumberFieldStep,
} from "./useNativeNumberFieldStep.native";`,
      );
      module.remove("const SELECT_NONE_STYLE");
      module.before(
        "export function useNumberFieldStepperButton",
        `const HOLD_DELAY = 400;

const REPEAT_INTERVAL = 60;

const TOUCH_DELAY = 50;

const SCROLL_DISTANCE = 8;

const MAX_SETTLE_MOVES = 3;`,
      );
      {
        const body = module.body("export function useNumberFieldStepperButton");
        body.remove("const { render", "const { allowInputSyncRef");
        body.replace(
          "const { disabled",
          `const {
    disabled: disabledProp = false,
    nativeButton = true,
    render,
    className,
    style,
    ...elementProps
  } = componentProps;`,
        );
        body.replace(
          "const isAtBoundary",
          `const root = useNumberFieldRootContext();

const { state, id, maxWithDefault, minWithDefault } = root;

const { value, readOnly } = state;`,
        );
        body.replace(
          "const disabled",
          `const disabledByProps = disabledProp || state.disabled;
const disabled =
    disabledByProps ||
    (value != null && (isIncrement ? value >= maxWithDefault : value <= minWithDefault));`,
        );
        body.replace(
          "const pressReason",
          `const direction = isIncrement ? 1 : -1;

const reason = isIncrement ? REASONS.incrementPress : REASONS.decrementPress;

const step = useNativeNumberFieldStep(true);

const timer = useTimeout();
const mouse = Platform.OS === "android" ? getNativeMouseModifiers() : null;

const [pressed, setPressed] = React.useState(false);

const press = React.useRef<{
    event: GestureResponderEvent["nativeEvent"] | NativePointerEvent["nativeEvent"];
    pointerId?: number;
    responderMouse?: boolean;
    changed: boolean;
    moves: number;
    paused?: boolean;
  } | null>(null);

const skipPress = React.useRef(false);
const canceledContact = React.useRef<number | undefined>(undefined);
const ignoredPointer = React.useRef<number | undefined>(undefined);

const finish = useStableCallback((event?: Event, mouseReleased = false) => {
    timer.clear();
    const hold = press.current;
    if (!hold) return;
    press.current = null;
    setPressed(false);
    if (hold.changed || mouseReleased) {
      // A vetoed first tick leaves the last change from an earlier interaction.
      const value = hold.changed ? root.lastChangedValueRef.current : root.valueRef.current;
      commitNativeNumberFieldStep(root, reason, event ?? (hold.event as unknown as Event), value);
    }
  });

const repeat: (delay?: number) => void = useStableCallback((delay = REPEAT_INTERVAL) => {
    const hold = press.current;
    if (hold == null || hold.paused || disabled || readOnly) return;
    if (hold.pointerId === undefined && !hold.responderMouse) skipPress.current = true;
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
    // A value at the boundary blocks further steps while the active press waits for release.
    if (disabledByProps || readOnly) {
      if (press.current && "identifier" in press.current.event) {
        canceledContact.current = press.current.event.identifier;
        skipPress.current = false;
      }
      finish();
    }
  }, [disabledByProps, readOnly, finish]);

React.useEffect(() => () => {
    press.current = null;
    ignoredPointer.current = undefined;
    canceledContact.current = undefined;
    skipPress.current = false;
    timer.clear();
  }, [timer]);

function finishPointer(event: NativePointerEvent, released = true) {
    const { pointerId } = event.nativeEvent;
    if (ignoredPointer.current === pointerId) ignoredPointer.current = undefined;
    if (press.current?.pointerId === pointerId) finish(event.nativeEvent as unknown as Event, released);
  }

function finishPointerFromResponder(event: GestureResponderEvent, released = false) {
    const hold = press.current;
    if (hold?.responderMouse && "identifier" in hold.event &&
        hold.event.identifier === event.nativeEvent.identifier) {
      canceledContact.current = hold.event.identifier;
      finish(event.nativeEvent as unknown as Event, released);
      return;
    }
    if (canceledContact.current !== undefined && event.nativeEvent.identifier === canceledContact.current) {
      ignoredPointer.current = undefined;
      if (press.current?.pointerId !== undefined) finish(event.nativeEvent as unknown as Event, released);
    }
  }

// An active Pressable must retain onPressOut until the responder releases.
const hostDisabled = disabledByProps || readOnly || (disabled && !pressed);

const { getButtonProps, buttonRef } = useButton({
    disabled: hostDisabled,
    native: nativeButton,
    focusableWhenDisabled: true,
  });`,
        );
        body.remove("function commitValue", "const { pointerHandlers");
        body.replace(
          "const props",
          `const props = {
    disabled: hostDisabled,
    "aria-label": isIncrement ? "Increase" : "Decrease",
    "aria-controls": id,
    tabIndex: -1,
    onPointerDown(event: NativePointerEvent) {
      const pointer = event.nativeEvent;
      const hold = press.current;
      if (pointer.pointerType !== "mouse" || hold?.pointerId !== undefined || hold?.responderMouse || hold?.changed) return;

      // A mouse can emit a responder grant before pointerdown for the same contact.
      // Transfer that pending press to the pointer path before the touch timer runs.
      if (hold && "identifier" in hold.event) {
        canceledContact.current = hold.event.identifier;
        finish();
      }
      if (disabled || readOnly || pointer.button !== 0 || isNativeEventPrevented(event)) {
        ignoredPointer.current = pointer.pointerId;
        return;
      }

      ignoredPointer.current = undefined;
      press.current = { event: pointer, pointerId: pointer.pointerId, changed: false, moves: 0 };
      setPressed(true);
      root.focusInput();
      repeat(HOLD_DELAY + REPEAT_INTERVAL);
    },
    onPointerLeave(event: NativePointerEvent) {
      const hold = press.current;
      if (!hold || hold.pointerId !== event.nativeEvent.pointerId) return;
      hold.paused = true;
      timer.clear();
      if ((event.nativeEvent.buttons & 1) === 0) finishPointer(event);
    },
    onPointerEnter(event: NativePointerEvent) {
      const hold = press.current;
      if (ignoredPointer.current === event.nativeEvent.pointerId && event.nativeEvent.buttons === 0) {
        ignoredPointer.current = undefined;
      }
      if (!hold || hold.pointerId !== event.nativeEvent.pointerId || !hold.paused) return;
      if ((event.nativeEvent.buttons & 1) === 0) {
        finishPointer(event);
      } else {
        hold.paused = false;
        timer.start(REPEAT_INTERVAL, repeat);
      }
    },
    onPointerUp(event: NativePointerEvent) {
      if (event.nativeEvent.button === 0 || ignoredPointer.current === event.nativeEvent.pointerId) {
        finishPointer(event);
      }
    },
    onPointerCancel(event: NativePointerEvent) {
      finishPointer(event, false);
    },
    onTouchEnd(event: GestureResponderEvent) {
      finishPointerFromResponder(event, true);
    },
    onTouchCancel: finishPointerFromResponder,
    onPressIn(event: GestureResponderEvent) {
      if (press.current?.pointerId !== undefined || ignoredPointer.current !== undefined) {
        canceledContact.current = event.nativeEvent.identifier;
        return;
      }
      if (press.current) return;
      if (disabled || readOnly || isNativeEventPrevented(event)) return;
      skipPress.current = false;
      const mouseRoute = getNativePrimaryPressRoute(mouse, event);
      if (mouseRoute === "pointer") {
        // The following pointer down owns this gesture, including a consumer veto.
        canceledContact.current = event.nativeEvent.identifier;
        return;
      }
      canceledContact.current = undefined;
      const responderMouse = mouseRoute === "responder";
      const hold = { event: event.nativeEvent, changed: false, moves: 0, responderMouse };
      press.current = hold;
      setPressed(true);
      if (responderMouse) {
        root.focusInput();
        repeat(HOLD_DELAY + REPEAT_INTERVAL);
        return;
      }
      timer.start(TOUCH_DELAY, () => {
        if (hold.moves < MAX_SETTLE_MOVES) repeat(HOLD_DELAY + REPEAT_INTERVAL);
      });
    },
    onPressMove(event: GestureResponderEvent) {
      const hold = press.current;
      if (!hold || hold.responderMouse || !("identifier" in hold.event)) return;
      if ((event.nativeEvent.touches?.length ?? 1) > 1) {
        timer.clear();
        skipPress.current = true;
        return;
      }
      if (hold.event.identifier !== event.nativeEvent.identifier) return;
      hold.moves += 1;
      const dx = event.nativeEvent.pageX - hold.event.pageX;
      const dy = event.nativeEvent.pageY - hold.event.pageY;
      if (dx ** 2 + dy ** 2 > SCROLL_DISTANCE ** 2) {
        timer.clear();
        skipPress.current = true;
      }
    },
    onPressOut(event: GestureResponderEvent) {
      const hold = press.current;
      if (hold?.responderMouse) {
        // Pressability can notify before the raw touch end or cancel. Let that phase
        // distinguish release from cancellation, including when the first step was vetoed.
        if (event.nativeEvent.touches?.length) finishPointerFromResponder(event);
        return;
      }
      if (hold?.pointerId !== undefined || ignoredPointer.current !== undefined) {
        if (hold?.changed && event.nativeEvent.touches?.length === 0) finishPointerFromResponder(event);
        return;
      }
      if (hold && "identifier" in hold.event && hold.event.identifier === event.nativeEvent.identifier) {
        finish(event.nativeEvent as unknown as Event);
      }
    },
    onClick(event: GestureResponderEvent) {
      // A mouse pointer or canceled gesture can also end with a Pressability activation.
      if (press.current?.pointerId !== undefined || press.current?.responderMouse || ignoredPointer.current !== undefined) return;
      if (
        canceledContact.current !== undefined &&
        canceledContact.current === event.nativeEvent.identifier
      ) {
        canceledContact.current = undefined;
        return;
      }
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
  };`,
        );
        body.remove("const { getButtonProps", "const buttonState");
        body.replace(
          "return",
          `return useRenderElement("button", componentProps, {
    ref: [forwardedRef, buttonRef],
    state: { ...state, disabled },
    props: [props, elementProps, getButtonProps],
    stateAttributesMapping,
  });`,
        );
      }
    });
  },
});
