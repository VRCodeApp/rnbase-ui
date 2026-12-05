import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    const source = editStatements(root, (module) => {
      module.replace(
        "import from react-dom",
        `import { findNodeHandle, Platform } from "react-native";
import type { GestureResponderEvent, PointerEvent as NativePointerEvent, View } from "react-native";`,
      );
      module.remove(
        "import from @base-ui/utils/addEventListener",
        "import from @base-ui/utils/mergeCleanups",
        "import from @base-ui/utils/owner",
        "import from @base-ui/utils/platform",
        "import from @base-ui/utils/useTimeout",
        "import from @base-ui/utils/shadowDom",
        "const SCRUB_AREA_STYLE",
      );
      module.replace(
        "import from ../../internals/types",
        `import type { BaseUIComponentProps } from "../../internals/types";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { tryPointerCapture } from "../../utils/useSwipeDismiss";`,
      );
      module.replace(
        "import from ../root/NumberFieldRoot",
        `import type { NumberFieldRootState } from "../root/NumberFieldRoot";
import {
  commitNativeNumberFieldStep,
  useNativeNumberFieldStep,
} from "../root/useNativeNumberFieldStep.native";`,
      );
      module.replace(
        "import from ../utils/getViewportRect",
        `import { getViewportRect } from "../utils/getViewportRect";

type Mouse = NativePointerEvent["nativeEvent"] & { timestamp?: number };
type Touch = GestureResponderEvent["nativeEvent"];
type MousePress = { nativeEvent: Mouse; target: NativePointerEvent["target"] };
type Contact = { nativeEvent: Touch; target: GestureResponderEvent["target"] };
type Point = { x: number; y: number };
type MouseInput = {
  type: "mouse";
  pointerId: number;
  host: View;
  sample: Point;
  center: Point;
  origin: Point;
};
type Input = { type: "responder"; contact: Contact } | MouseInput;
type Drag = {
  input: Input;
  position: number;
  delta: number;
  lastValue: number | null;
  changed: boolean;
  moved: boolean;
};

function isCompatibilityPress(mouse: MousePress, touch: Contact) {
  const { nativeEvent: pointer } = mouse;
  const { nativeEvent: contact } = touch;
  // Android supplies the common MotionEvent timestamp. iOS pointer IDs are allocated separately.
  return (
    mouse.target === touch.target &&
    pointer.pageX === contact.pageX &&
    pointer.pageY === contact.pageY &&
    (pointer.timestamp == null ||
      (pointer.pointerId === contact.identifier && pointer.timestamp === contact.timestamp))
  );
}

function wrap(coord: number, low: number, high: number) {
  if (coord < low) return high;
  if (coord > high) return low;
  return coord;
}`,
      );
      module.signature(
        "export const NumberFieldScrubArea",
        `export const NumberFieldScrubArea = React.forwardRef(function NumberFieldScrubArea(
  componentProps: NumberFieldScrubAreaProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) `,
      );
      {
        const body = module.body("export const NumberFieldScrubArea");
        body.replace(
          "const { render",
          `const {
    render,
    className,
    style,
    direction = "horizontal",
    pixelSensitivity = 2,
    teleportDistance,
    onClick,
    ...elementProps
  } = componentProps;`,
        );
        body.replace(
          "const { state",
          `const root = useNumberFieldRootContext();
const { state, setIsScrubbing, scrubAreaOwnerRef } = root;
const blocked = state.disabled || state.readOnly;
const step = useNativeNumberFieldStep();
const view = React.useRef<View>(null);
const dragRef = React.useRef<Drag | null>(null);
const rejectedPress = React.useRef<MousePress | null>(null);
const [cursor, setCursor] = React.useState<Point | null>(null);

const position = (x: number, y: number) => direction === "vertical" ? -y : x;

const finish = useStableCallback((event?: GestureResponderEvent | NativePointerEvent, click = true) => {
  const drag = dragRef.current;
  if (!drag) return;
  dragRef.current = null;
  if (scrubAreaOwnerRef.current === drag) {
    scrubAreaOwnerRef.current = null;
    setIsScrubbing(false);
  }
  if (drag.input.type === "mouse") {
    const { host, pointerId } = drag.input;
    setCursor(null);
    tryPointerCapture(() => {
      if (host.hasPointerCapture?.(pointerId)) host.releasePointerCapture?.(pointerId);
    });
  }
  if (!event) return;
  if (drag.changed) {
    commitNativeNumberFieldStep(root, REASONS.scrub, event.nativeEvent as unknown as Event);
  } else {
    root.onValueCommitted(
      root.valueRef.current,
      createGenericEventDetails(REASONS.scrub, event.nativeEvent as unknown as PointerEvent),
    );
  }
  if (click && !drag.moved && !isNativeEventPrevented(event)) {
    onClick?.(event as unknown as React.MouseEvent<HTMLDivElement>);
  }
});

React.useLayoutEffect(() => {
  if (blocked) finish();
  return () => {
    rejectedPress.current = null;
    finish();
  };
}, [blocked, finish]);

React.useLayoutEffect(() => {
  const input = dragRef.current?.input;
  if (input?.type === "mouse" && input.host !== view.current) finish();
});

function begin(input: Input, coordinate: number) {
  const drag: Drag = {
    input,
    position: coordinate,
    delta: 0,
    lastValue: null,
    changed: false,
    moved: false,
  };
  dragRef.current = drag;
  scrubAreaOwnerRef.current = drag;
  setIsScrubbing(true);
}

function move(drag: Drag, coordinate: number, event: Touch | Mouse) {
  const moved = coordinate - drag.position;
  drag.position = coordinate;
  if (!moved) return;
  drag.delta += moved;
  if (Math.abs(drag.delta) < Math.max(0, pixelSensitivity)) return;
  drag.moved = true;
  drag.delta = 0;
  if (step(event as unknown as Event, REASONS.scrub, moved < 0 ? -1 : 1, Math.abs(moved), drag.lastValue)) {
    drag.changed = true;
    drag.lastValue = root.lastChangedValueRef.current;
  }
}

function showCursor(input: MouseInput) {
  const rect = input.host.getBoundingClientRect?.();
  const x = input.center.x - (rect?.left ?? input.origin.x);
  const y = input.center.y - (rect?.top ?? input.origin.y);
  if (Number.isFinite(x) && Number.isFinite(y)) setCursor({ x, y });
}

function matchesMouse(event: Mouse, input: Input | undefined): input is MouseInput {
  return input?.type === "mouse" && event.pointerType === "mouse" && input.pointerId === event.pointerId;
}

function finishPointer(event: NativePointerEvent, commit: boolean) {
  const mouse = event.nativeEvent;
  if (
    mouse.pointerType === "mouse" &&
    rejectedPress.current?.nativeEvent.pointerId === mouse.pointerId
  ) {
    rejectedPress.current = null;
  }
  if (matchesMouse(mouse, dragRef.current?.input)) finish(commit ? event : undefined);
}

function finishContact(event: GestureResponderEvent) {
  const input = dragRef.current?.input;
  if (input?.type !== "responder") return;
  const { identifier } = input.contact.nativeEvent;
  const contact = event.nativeEvent;
  if (contact.changedTouches?.some((touch) => touch.identifier === identifier) ??
    contact.identifier === identifier) finish(event);
}

function handOffMultiTouch(event: GestureResponderEvent) {
  if (dragRef.current?.input.type !== "responder" || (event.nativeEvent.touches?.length ?? 1) < 2) {
    return false;
  }
  finish();
  if (Platform.OS === "android") {
    // Responder grant blocked native interception. React keeps the JS responder
    // until the contacts end, but Android's parent must be free to take this gesture now.
    const manager = Reflect.get(globalThis, "nativeFabricUIManager") as {
      findShadowNodeByTag_DEPRECATED?: (tag: number) => object | null;
      setIsJSResponder?: (node: object, enabled: boolean, blockNativeResponder: boolean) => void;
    } | undefined;
    const tag = findNodeHandle(view.current);
    const node = tag == null ? null : manager?.findShadowNodeByTag_DEPRECATED?.(tag);
    if (node) manager?.setIsJSResponder?.(node, false, false);
  }
  return true;
}

const props: React.ComponentProps<typeof View> = {
  role: "presentation",
  collapsable: false,
  onPointerDown(event) {
    const mouse = event.nativeEvent;
    if (mouse.pointerType !== "mouse") {
      rejectedPress.current = null;
      return;
    }
    if (blocked) return;
    const { pointerId, clientX, clientY } = mouse;
    const drag = dragRef.current;
    if (drag?.input.type === "mouse" && (!matchesMouse(mouse, drag.input) || mouse.button !== 0)) {
      return;
    }
    if (scrubAreaOwnerRef.current && scrubAreaOwnerRef.current !== drag) return;
    const press = { nativeEvent: mouse, target: event.target };
    const compatibilityDrag = drag?.input.type === "responder" &&
      isCompatibilityPress(press, drag.input.contact);
    if (mouse.button !== 0 || !(mouse.buttons & 1) || isNativeEventPrevented(event)) {
      rejectedPress.current = press;
      if (compatibilityDrag) finish();
      return;
    }

    rejectedPress.current = null;
    const host = view.current;
    if (
      !host || !Number.isFinite(pointerId) || !Number.isFinite(clientX) || !Number.isFinite(clientY) ||
      (drag?.input.type === "responder" && !compatibilityDrag)
    ) return;
    const sample = { x: clientX, y: clientY };
    const input: MouseInput = {
      type: "mouse", host, pointerId, sample, center: sample,
      origin: { x: clientX - mouse.offsetX, y: clientY - mouse.offsetY },
    };
    if (compatibilityDrag && drag) {
      // The responder may already have started this press. Preserve its value history.
      drag.input = input;
    } else {
      // A new press can follow a release that never reached React Native.
      finish();
      begin(input, position(clientX, clientY));
    }
    event.preventDefault?.();
    root.focusInput();
    showCursor(input);
    tryPointerCapture(() => host.setPointerCapture?.(pointerId));
  },
  onPointerMove(event) {
    const mouse = event.nativeEvent;
    const drag = dragRef.current;
    if (!drag || !matchesMouse(mouse, drag.input)) return;
    if (!(mouse.buttons & 1)) {
      finish(event, false);
      return;
    }
    if (blocked || isNativeEventPrevented(event)) return;
    const { clientX: x, clientY: y } = mouse;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const input = drag.input;
    const dx = x - input.sample.x;
    const dy = y - input.sample.y;
    if (dx || dy) {
      const center = { x: input.center.x + dx, y: input.center.y + dy };
      if (input.host.getBoundingClientRect) {
        const rect = getViewportRect(teleportDistance, input.host as unknown as HTMLElement);
        if (rect.right > rect.left) center.x = wrap(center.x, rect.left, rect.right);
        if (rect.bottom > rect.top) center.y = wrap(center.y, rect.top, rect.bottom);
      }
      input.sample = { x, y };
      input.center = center;
      showCursor(input);
    }
    move(drag, position(x, y), mouse);
  },
  onPointerUp(event) {
    if (!(event.nativeEvent.buttons & 1)) finishPointer(event, true);
  },
  onPointerCancel(event) {
    finishPointer(event, false);
  },
  onLostPointerCapture(event) {
    finishPointer(event, false);
  },
  onPointerLeave(event) {
    const input = dragRef.current?.input;
    if (matchesMouse(event.nativeEvent, input) && input.host.hasPointerCapture?.(input.pointerId)) {
      return;
    }
    finishPointer(event, false);
  },
  onStartShouldSetResponder(event) {
    if (!event) return !blocked;
    return !blocked && !scrubAreaOwnerRef.current &&
      (event.nativeEvent.touches?.length ?? 1) === 1 &&
      !(rejectedPress.current && isCompatibilityPress(rejectedPress.current, event));
  },
  onResponderGrant(event) {
    if (blocked || scrubAreaOwnerRef.current || isNativeEventPrevented(event) ||
      (event.nativeEvent.touches?.length ?? 1) !== 1 ||
      (rejectedPress.current && isCompatibilityPress(rejectedPress.current, event))
    ) return;
    const nativeEvent = event.nativeEvent;
    begin(
      { type: "responder", contact: { nativeEvent, target: event.target } },
      position(nativeEvent.pageX, nativeEvent.pageY),
    );
    return true;
  },
  onResponderStart: handOffMultiTouch,
  onResponderMove(event) {
    if (handOffMultiTouch(event)) return;
    const drag = dragRef.current;
    if (drag?.input.type !== "responder" || blocked || isNativeEventPrevented(event)) return;
    const { identifier, pageX, pageY } = event.nativeEvent;
    if (identifier === drag.input.contact.nativeEvent.identifier) {
      move(drag, position(pageX, pageY), event.nativeEvent);
    }
  },
  // React also emits responder end for canceled touches. Only release commits.
  onResponderRelease: finishContact,
  onResponderTerminationRequest(event) {
    return dragRef.current?.input.type !== "responder" || (event.nativeEvent.touches?.length ?? 1) > 1;
  },
  onResponderTerminate() {
    if (dragRef.current?.input.type === "responder") finish();
  },
};`,
        );
        body.remove(
          "const { disabled",
          "const scrubAreaRef",
          "const isScrubbingRef",
          "const didMoveRef",
          "const pointerDownTargetRef",
          "const nativeClickReceivedRef",
          "const scrubAreaCursorRef",
          "const virtualCursorCoords",
          "const exitPointerLockTimeout",
          "const syntheticClickTimeout",
          "const [ isTouchInput",
          "const [ isPointerLockDenied",
          "const [ isScrubbing",
          "function updateCursorTransform",
          "const onScrub",
          "const onScrubbingChange",
          "React . useEffect ( function registerGlobalScrubbingEventListeners ( )",
          "React . useEffect ( ( ) => (",
          "React . useEffect ( function registerScrubberTouchPreventListener",
          "const defaultProps",
          "const contextValue",
        );
        body.replace(
          "const element",
          `const element = useRenderElement("div", componentProps, {
  ref: [forwardedRef, view],
  state,
  props: [props, elementProps],
  stateAttributesMapping,
});`,
        );
        body.replace(
          "return",
          `return (
  <NumberFieldScrubAreaContext.Provider value={cursor}>
    {element}
  </NumberFieldScrubAreaContext.Provider>
);`,
        );
      }
      module.replace(
        "export interface NumberFieldScrubAreaProps",
        `export interface NumberFieldScrubAreaProps extends BaseUIComponentProps<
  "div",
  NumberFieldScrubAreaState
>, Pick<WebScrubAreaProps, "direction" | "pixelSensitivity" | "teleportDistance"> {}`,
      );
      module.replace(
        "import from ../../internals/useRenderElement",
        `import { useRenderElement } from "../../internals/useRenderElement";
import type { NumberFieldScrubAreaProps as WebScrubAreaProps } from "./NumberFieldScrubArea.tsx";`,
      );
    });
    return source.replace("Renders a `<span>` element.", "Renders a React Native View.");
  },
});
