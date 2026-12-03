import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from react-dom",
        'import type { GestureResponderEvent, PointerEvent as NativePointerEvent, View } from "react-native";',
      );
      module.remove(
        "import from @base-ui/utils/addEventListener",
        "import from @base-ui/utils/mergeCleanups",
        "import from @base-ui/utils/owner",
        "import from @base-ui/utils/platform",
      );
      module.replace(
        "import from @base-ui/utils/useTimeout",
        `import { createGenericEventDetails } from "../../internals/createBaseUIEventDetails";

import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";

import { REASONS } from "../../internals/reasons";

import { useRenderElement } from "../../internals/useRenderElement";`,
      );
      module.remove("import from @base-ui/utils/shadowDom", "import from ../../internals/types");
      module.replace(
        "import from ../root/NumberFieldRoot",
        `import {
  commitNativeNumberFieldStep,
  useNativeNumberFieldStep,
} from "../root/useNativeNumberFieldStep.native";`,
      );
      module.replace(
        "import from ../../internals/useRenderElement",
        `import type {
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
};`,
      );
      module.remove(
        "import from ../utils/getViewportRect",
        "import from ../../internals/createBaseUIEventDetails",
        "import from ../../internals/reasons",
        "const SCRUB_AREA_STYLE",
      );
      module.signature(
        "export const NumberFieldScrubArea",
        `export const NumberFieldScrubArea = React.forwardRef(function NumberFieldScrubArea(
  componentProps: NumberFieldScrubAreaProps,
  forwardedRef: React.ForwardedRef<HTMLSpanElement>,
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
        body.before("const { state", "const root = useNumberFieldRootContext();");
        body.replace("const { state", "const { state, setIsScrubbing } = root;");
        body.replace(
          "const { disabled",
          `const step = useNativeNumberFieldStep();

const dragRef = React.useRef<Drag | null>(null);
const ignoredPointer = React.useRef<number | undefined>(undefined);`,
        );
        body.remove(
          "const scrubAreaRef",
          "const isScrubbingRef",
          "const didMoveRef",
          "const pointerDownTargetRef",
          "const nativeClickReceivedRef",
        );
        body.replace(
          "const virtualCursorCoords",
          `const position = (event: GestureResponderEvent) =>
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
    return () => {
      ignoredPointer.current = undefined;
      finish();
    };
  }, [blocked, finish]);

function finishPointer(event: NativePointerEvent) {
    if (ignoredPointer.current === event.nativeEvent.pointerId) {
      ignoredPointer.current = undefined;
    }
  }

const props: React.ComponentProps<typeof View> = {
    role: "presentation",
    onPointerDown(event) {
      const { pointerId, pointerType, button } = event.nativeEvent;
      if (pointerType !== "mouse") return;
      if (button !== 0 || isNativeEventPrevented(event)) {
        // The matching responder grant can arrive before or after pointerdown.
        ignoredPointer.current = pointerId;
        finish();
      } else if (!blocked) {
        ignoredPointer.current = undefined;
        root.focusInput();
      }
    },
    onPointerUp: finishPointer,
    onPointerCancel: finishPointer,
    onPointerLeave: finishPointer,
    onStartShouldSetResponder(event) {
      return !blocked && ignoredPointer.current === undefined && (event?.nativeEvent.touches?.length ?? 1) === 1;
    },
    onResponderGrant(event) {
      if (blocked || ignoredPointer.current !== undefined || isNativeEventPrevented(event)) return;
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
    onResponderRelease(event) {
      ignoredPointer.current = undefined;
      finish(event);
    },
    onResponderTerminationRequest(event) {
      return !dragRef.current || (event.nativeEvent.touches?.length ?? 1) > 1;
    },
    onResponderTerminate() {
      ignoredPointer.current = undefined;
      finish();
    },
  };`,
        );
        body.remove(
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
        );
        body.replace(
          "const element",
          `const element = useRenderElement("div", componentProps, {
    ref: forwardedRef,
    state,
    props: [props, elementProps],
    stateAttributesMapping,
  });`,
        );
        body.remove("const contextValue");
        body.replace(
          "return",
          `return (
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
  );`,
        );
      }
      module.remove(
        "export interface NumberFieldScrubAreaState",
        "export interface NumberFieldScrubAreaProps",
      );
    });
  },
});
