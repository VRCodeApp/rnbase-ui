import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace("import from react", 'import * as React from "react";');
      module.before(
        "import from ../../internals/types",
        `import { useStableCallback } from "@base-ui/utils/useStableCallback";

import { useTimeout } from "@base-ui/utils/useTimeout";

import type { GestureResponderEvent } from "react-native";`,
      );
      module.before(
        "import from ../../internals/useRenderElement",
        `import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";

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

const [pressed, setPressed] = React.useState(false);

const press = React.useRef<{
    event: GestureResponderEvent["nativeEvent"];
    changed: boolean;
    moves: number;
  } | null>(null);

const skipPress = React.useRef(false);
const canceledContact = React.useRef<number | undefined>(undefined);

const finish = useStableCallback((event?: Event) => {
    timer.clear();
    const hold = press.current;
    if (!hold) return;
    press.current = null;
    setPressed(false);
    if (hold.changed)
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
    // A value at the boundary blocks further steps while the active press waits for release.
    if (disabledByProps || readOnly) {
      if (press.current) {
        canceledContact.current = press.current.event.identifier;
        skipPress.current = false;
      }
      finish();
    }
  }, [disabledByProps, readOnly, finish]);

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
    onPressIn(event: GestureResponderEvent) {
      if (disabled || readOnly || isNativeEventPrevented(event)) return;
      skipPress.current = false;
      canceledContact.current = undefined;
      const hold = { event: event.nativeEvent, changed: false, moves: 0 };
      press.current = hold;
      setPressed(true);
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
      // Pressability can deliver a release after the stepper has already been re-enabled.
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
