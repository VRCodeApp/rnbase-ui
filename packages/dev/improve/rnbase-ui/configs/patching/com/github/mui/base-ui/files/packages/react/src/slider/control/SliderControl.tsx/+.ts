import { patchPointerCapture } from "#pointer-capture";
import { definePatch, editStatements } from "#patch";

export default definePatch({
  shared(root, file, context) {
    const declaration = patchPointerCapture(
      root,
      file,
      context.edits,
      [
        "control.setPointerCapture(event.nativeEvent.pointerId)",
        "controlRef.current?.releasePointerCapture(nativeEvent.pointerId)",
      ],
      context.uniqueName,
    );
    if (declaration) context.declarations.push(declaration);
  },
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @floating-ui/utils/dom",
        `import { areArraysEqual } from "@base-ui/utils/areArraysEqual";

import { clamp } from "@base-ui/utils/clamp";`,
      );
      module.remove(
        "import from @base-ui/utils/addEventListener",
        "import from @base-ui/utils/owner",
        "import from @base-ui/utils/useAnimationFrame",
      );
      module.replace(
        "import from @base-ui/utils/useValueAsRef",
        `import type { GestureResponderEvent, PointerEvent as NativePointerEvent, View } from "react-native";

import { useDirection } from "../../internals/direction-context/DirectionContext";

import { useFieldRootContext } from "../../internals/field-root-context/FieldRootContext";`,
      );
      module.remove(
        "import from @base-ui/utils/clamp",
        "import from @base-ui/utils/shadowDom",
        "import from @floating-ui/react-dom",
        "import from ../../internals/types",
      );
      module.before(
        "import from ../../internals/reasons",
        `import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";

import { tryPointerCapture } from "../../utils/useSwipeDismiss";`,
      );
      module.replace(
        "import from ../../internals/direction-context/DirectionContext",
        `import { valueToPercent } from "../../utils/valueToPercent";

import { getThumbPosition, useNativeSliderLayout } from "../root/NativeSliderContext.native";`,
      );
      module.replace(
        "import from ../root/SliderRoot",
        'import { resolveThumbCollision } from "../utils/resolveThumbCollision";',
      );
      module.remove(
        "import from ../../internals/usePressAndHold",
        "import from ../utils/getMidpoint",
      );
      module.replace(
        "import from ../utils/resolveThumbCollision",
        `import type { SliderControlProps as WebProps, SliderControlState } from "./SliderControl.tsx";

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
type Mouse = NativePointerEvent["nativeEvent"] & { timestamp?: number };

type ResponderInput = {
  type: "responder";
  event: Touch;
  target: GestureResponderEvent["target"];
};

type MouseInput = { type: "mouse"; event: Mouse; host: View };

type Input = ResponderInput | MouseInput;

type Gesture = {
  index: number;
  centerOffset: number;
  pageOffset: number;
  input: Input;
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

function isCompatibilityPress(responder: ResponderInput, pointer: NativePointerEvent) {
  const touch = responder.event;
  const mouse: Mouse = pointer.nativeEvent;
  // Android's streams share a MotionEvent ID and timestamp. iOS allocates
  // the IDs separately and omits the timestamp from the pointer payload.
  return (
    responder.target === pointer.target &&
    touch.pageX === mouse.pageX &&
    touch.pageY === mouse.pageY &&
    (mouse.timestamp == null ||
      (touch.identifier === mouse.pointerId && touch.timestamp === mouse.timestamp))
  );
}`,
      );
      module.remove(
        "const INTENTIONAL_DRAG_COUNT_THRESHOLD",
        "function getControlOffset",
        "function getFingerCoords",
      );
      module.signature(
        "export const SliderControl",
        `export const SliderControl = React.forwardRef(function SliderControl(
  componentProps: SliderControlProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) `,
      );
      {
        const body = module.body("export const SliderControl");
        body.replace(
          "const { render",
          "const { render, className, style, ...elementProps } = componentProps;",
        );
        body.replace(
          "const { disabled",
          `const root = useSliderRootContext();

const { layout, setLayout, thumbs, focus } = useNativeSliderLayout();

const { setTouched } = useFieldRootContext();`,
        );
        body.remove("const range");
        body.replace("const vertical", 'const vertical = root.orientation === "vertical";');
        body.replace(
          "const controlRef",
          `const size = (vertical ? layout?.height : layout?.width) ?? 0;

const reversed = vertical || direction === "rtl";

const view = React.useRef<View>(null);

const gestureRef = React.useRef<Gesture | null>(null);

const page = (event: Touch | Mouse) => (vertical ? event.pageY : event.pageX);

const position = (coordinate: number) => (reversed ? size - coordinate : coordinate);

const finish = useStableCallback((event?: Touch | Mouse) => {
    const gesture = gestureRef.current;
    if (!gesture) return;
    gestureRef.current = null;
    root.setActive(-1);
    root.setDragging(false);
    if (gesture.input.type === "mouse") {
      const { host, event: { pointerId } } = gesture.input;
      tryPointerCapture(() => {
        if (host.hasPointerCapture?.(pointerId)) host.releasePointerCapture?.(pointerId);
      });
    }
    if (
      event &&
      !root.disabled &&
      gesture.change != null &&
      gesture.previous.length === root.values.length
    ) {
      root.onValueCommitted(
        gesture.change,
        createGenericEventDetails(gesture.reason, event as unknown as TouchEvent | PointerEvent),
      );
    }
  });

React.useEffect(() => {
    if (root.disabled) finish();
    return () => finish();
  }, [root.disabled, finish]);

const updateValue = useStableCallback(
    (gesture: Gesture, pageCoordinate: number, event: Touch | Mouse, reason: Gesture["reason"]) => {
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
      const unchangedMove = reason !== REASONS.trackPress && areArraysEqual(nextValues, gesture.previous);
      if (
        (unchangedMove && !result.didSwap) ||
        (result.didSwap && thumbs.get(result.thumbIndex)?.disabled) ||
        !validateMinimumDistance(nextValues, root.step, root.minStepsBetweenValues) ||
        nextValues.some(
          (value, index) => thumbs.get(index)?.disabled && value !== gesture.previous[index],
        )
      ) {
        return;
      }
      // At the swap threshold the active role can change even though both values stay put.
      if (!unchangedMove) {
        const value = root.isArrayValue ? nextValues : nextValues[0];
        if (!root.setValue(
          value,
          createChangeEventDetails(reason, event as unknown as TouchEvent | PointerEvent, undefined, {
            activeThumbIndex: result.thumbIndex,
          }),
        )) return;
        gesture.previous = nextValues;
        gesture.change = value;
        gesture.reason = reason;
        setTouched(true);
      }
      gesture.index = result.thumbIndex;
      if (result.didSwap) {
        if (!thumbs.has(result.thumbIndex)) gesture.centerOffset = 0;
        focus.requestThumbFocus(result.thumbIndex);
      }
      root.setActive(gesture.index);
    },
  );

const start = useStableCallback((gesture: Gesture, offset: number) => {
    gesture.pageOffset = offset;
    const pageCoordinate = page(gesture.input.event);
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
      // Overlapping thumbs follow the native stacking order: last used, then later sibling.
      const preferred = hitsThumb
        ? !pressedThumb || gesture.index !== root.lastUsedThumbIndex
        : !pressedThumb && distance <= closest;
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
      focus.requestThumbFocus(gesture.index);
      if (!pressedThumb) updateValue(gesture, pageCoordinate, gesture.input.event, REASONS.trackPress);
    }
  });

const begin = (input: Input, localCoordinate: number) => {
    const initialCoordinate = page(input.event);
    const gesture: Gesture = {
      index: -1,
      centerOffset: 0,
      pageOffset: 0,
      input,
      lastCoordinate: initialCoordinate,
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
        : initialCoordinate - localCoordinate;
    start(gesture, origin);
    return gesture;
  };

const move = (gesture: Gesture, coordinate: number, event: Touch | Mouse) => {
    if (coordinate === gesture.lastCoordinate) return;
    gesture.lastCoordinate = coordinate;
    if (gesture.index >= 0) {
      // A tap can include one point of movement before release.
      if (Math.abs(coordinate - page(gesture.input.event)) > 1) root.setDragging(true);
      updateValue(gesture, coordinate, event, REASONS.drag);
    }
  };

const mouseGesture = (event: Mouse) => {
    const gesture = gestureRef.current;
    if (
      gesture?.input.type === "mouse" &&
      event.pointerType === "mouse" &&
      event.pointerId === gesture.input.event.pointerId
    ) return gesture;
    return null;
  };

const finishMouse = (event: NativePointerEvent) => {
    if (mouseGesture(event.nativeEvent)) finish(event.nativeEvent);
  };

const finishContact = useStableCallback((event: GestureResponderEvent) => {
    const gesture = gestureRef.current;
    if (
      gesture?.input.type === "responder" &&
      getChangedContact(event.nativeEvent, gesture.input.event.identifier)
    ) {
      finish(event.nativeEvent);
    }
  });

const props: React.ComponentProps<typeof View> = {
    style: { position: "relative", direction },
    onLayout(event) {
      setLayout(event.nativeEvent.layout);
    },
    onPointerDown(event) {
      const mouse: Mouse = event.nativeEvent;
      const host = view.current;
      if (
        !host || root.disabled || size <= 0 || isNativeEventPrevented(event) ||
        mouse.pointerType !== "mouse" || mouse.button !== 0 || !(mouse.buttons & 1) ||
        !Number.isFinite(mouse.pointerId) || !Number.isFinite(page(mouse))
      ) return;

      let gesture = gestureRef.current;
      if (gesture?.input.type === "mouse") {
        if (!mouseGesture(mouse)) return;
        // A fresh press from the same mouse can follow an undelivered release.
        finish();
        gesture = null;
      }
      const input: MouseInput = { type: "mouse", event: mouse, host };
      if (gesture?.input.type === "responder") {
        if (!isCompatibilityPress(gesture.input, event)) return;
        // The responder already applied this press. Preserve its geometry and value history.
        gesture.input = input;
      } else {
        gesture = begin(input, vertical ? mouse.offsetY : mouse.offsetX);
      }
      if (gesture.index < 0 || thumbs.get(gesture.index)?.disabled) {
        finish();
        return;
      }
      tryPointerCapture(() => host.setPointerCapture?.(mouse.pointerId));
    },
    onPointerMove(event) {
      const mouse: Mouse = event.nativeEvent;
      const gesture = mouseGesture(mouse);
      if (!gesture) return;
      if (!(mouse.buttons & 1)) {
        finish(mouse);
        return;
      }
      const coordinate = page(mouse);
      if (!root.disabled && !isNativeEventPrevented(event) && Number.isFinite(coordinate)) {
        move(gesture, coordinate, mouse);
      }
    },
    onPointerUp(event) {
      if (!(event.nativeEvent.buttons & 1)) finishMouse(event);
    },
    onPointerCancel: finishMouse,
    onLostPointerCapture: finishMouse,
    onStartShouldSetResponder(event) {
      return (
        !root.disabled && (!event || (size > 0 && (event.nativeEvent.touches?.length ?? 1) === 1))
      );
    },
    onResponderGrant(event) {
      if (isNativeEventPrevented(event) || root.disabled || size <= 0) return;
      // Compatibility responder callbacks can precede their mouse counterparts.
      // Once the mouse owns the slider, only its pointer stream supplies samples and ends it.
      if (gestureRef.current?.input.type === "mouse") return true;
      const touch = event.nativeEvent;
      const gesture = begin(
        { type: "responder", event: touch, target: event.target },
        vertical ? touch.locationY : touch.locationX,
      );
      return gesture.index >= 0 && !thumbs.get(gesture.index)?.disabled;
    },
    onResponderMove(event) {
      const gesture = gestureRef.current;
      if (gesture?.input.type !== "responder" || root.disabled || isNativeEventPrevented(event)) return;
      const touch = getChangedContact(event.nativeEvent, gesture.input.event.identifier);
      if (!touch) return;
      move(gesture, page(touch), event.nativeEvent);
    },
    // A contact can end while another touch keeps the native responder active.
    onResponderEnd: finishContact,
    onResponderRelease: finishContact,
    onResponderTerminationRequest(event) {
      return !gestureRef.current || (event.nativeEvent.touches?.length ?? 1) > 1;
    },
    onResponderTerminate(event) {
      // Native cancellation or transfer ends the responder regardless of the changed contacts.
      if (gestureRef.current?.input.type === "responder") finish(event.nativeEvent);
    },
  };`,
        );
        body.remove(
          "const stylesRef",
          "const setStylesRef",
          "const touchIdRef",
          "const moveCountRef",
          "const insetThumbOffsetRef",
          "const currentInteractionValueRef",
          "const pointerGestureRef",
          "const latestValuesRef",
          "function getThumbInput",
          "function updatePressedThumb",
          "function resetPressedThumb",
          "function isTargetDisabledThumb",
          "function getFingerState",
          "function startPressing",
          "function focusThumb",
          "function setValueFromPointer",
          "const handleTouchMove",
          "const handleTouchEnd",
          "const handlePointerCancel",
          "const handleTouchStart",
          "const stopListening",
          "const focusFrame",
          "React . useEffect ( ( ) => { const",
          "React . useEffect ( ( ) => { if",
          "const element",
        );
        body.replace(
          "return",
          `return useRenderElement("div", componentProps, {
    ref: [forwardedRef, view, root.registerFieldControlRef],
    state: root.state,
    props: [props, elementProps],
    stateAttributesMapping: sliderStateAttributesMapping,
  });`,
        );
      }
      module.remove(
        "interface FingerState",
        "export interface SliderControlState",
        "export interface SliderControlProps",
      );
    });
  },
});
