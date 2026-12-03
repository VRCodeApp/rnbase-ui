import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @base-ui/utils/addEventListener",
        `import { clamp } from "@base-ui/utils/clamp";

import { useStableCallback } from "@base-ui/utils/useStableCallback";

import { findNodeHandle, type GestureResponderEvent, type View, type ViewProps } from "react-native";

import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";

import { useRenderElement } from "../../internals/useRenderElement";`,
      );
      module.remove("import from @base-ui/utils/shadowDom", "import from ../../internals/types");
      module.replace(
        "import from ../root/ScrollAreaRootContext",
        `import {
  getAxisInsets,
  getScrollExtent,
  getThumbMetrics,
  useScrollAreaRootContext,
  type Axis,
} from "../root/ScrollAreaRootContext";`,
      );
      module.before(
        "import from ./ScrollAreaScrollbarContext",
        'import { scrollAreaStateAttributesMapping } from "../root/stateAttributes";',
      );
      module.replace(
        "import from ../../internals/useRenderElement",
        `import type { ScrollAreaScrollbarProps, ScrollAreaScrollbarState } from "./ScrollAreaScrollbar.tsx";

export type { ScrollAreaScrollbarProps, ScrollAreaScrollbarState } from "./ScrollAreaScrollbar.tsx";

type Touch = GestureResponderEvent["nativeEvent"];

type Drag = {
  axis: Axis;
  start: Touch;
  latest: Touch;
  offset: number;
  target?: number;
};`,
      );
      module.remove(
        "import from ../utils/getOffset",
        "import from ../../internals/direction-context/DirectionContext",
        "import from ../root/stateAttributes",
        "import from ../root/ScrollAreaRoot",
        "import from ../root/ScrollAreaRootCssVars",
        "import from ./ScrollAreaScrollbarCssVars",
      );
      module.signature(
        "export const ScrollAreaScrollbar",
        `export const ScrollAreaScrollbar = React.forwardRef(function ScrollAreaScrollbar(
  componentProps: ScrollAreaScrollbarProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) `,
      );
      {
        const body = module.body("export const ScrollAreaScrollbar");
        body.replace("const { hovering", "const root = useScrollAreaRootContext();");
        body.before(
          "const state",
          `const axis = vertical ? "y" : "x";

const metrics = root.metrics[axis];

const max = getScrollExtent(metrics);

const reversed = !vertical && root.direction === "rtl";

const page = (touch: Touch) => (vertical ? touch.pageY : touch.pageX);

const local = (touch: Touch) => (vertical ? touch.locationY : touch.locationX);

const bar = React.useRef<View>(null);

const registerWheelPart = root.registerWheelPart;
const wheelTrackRef = React.useCallback((node: View | null) => {
    if (node) return registerWheelPart?.(vertical ? "wheelTrackY" : "wheelTrackX", findNodeHandle(node));
  }, [registerWheelPart, vertical]);

const mountedThumbs = React.useRef(new Set<HTMLDivElement>());

const [thumbInsets, setInsets] = React.useState({ start: 0, end: 0 });

const dragRef = React.useRef<Drag | null>(null);`,
        );
        body.replace(
          "const state",
          `const state: ScrollAreaScrollbarState = {
    ...root.state,
    orientation,
    hovering: root.hovering,
    scrolling: root.scrolling[axis],
  };`,
        );
        body.replace(
          "const direction",
          `const finish = useStableCallback(() => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    root.changeScrollbarGesture(drag.axis, -1);
    root.endScroll(drag.axis);
  });

const setThumbInsets = useStableCallback((start: number, end: number) => {
    setInsets((before) => before.start === start && before.end === end ? before : { start, end });
  });

const registerThumb = useStableCallback((node: HTMLDivElement | null) => {
    if (!node) return undefined;
    const thumbs = mountedThumbs.current;
    thumbs.add(node);
    return () => {
      thumbs.delete(node);
      if (!thumbs.size) finish();
    };
  });

const canDrag = () =>
    mountedThumbs.current.size > 0 &&
    Boolean(root.commands.current[axis]) &&
    max > 0 &&
    thumb.travel > 0;

const updateDrag = useStableCallback((drag: Drag) => {
    if (!canDrag()) {
      finish();
      return;
    }
    const delta = (page(drag.latest) - page(drag.start)) * (reversed ? -1 : 1);
    drag.target = drag.offset + (delta * max) / thumb.travel;
    root.scrollTo(axis, drag.target);
  });

function start(touch: Touch, position: number) {
    const coord = (reversed ? trackLength - position : position) - padding.start - thumbInsets.start;
    const hitThumb = coord >= thumb.position && coord <= thumb.position + thumb.length;
    const offset = hitThumb
      ? metrics.offset
      : clamp(((coord - thumb.length / 2) * max) / thumb.travel, 0, max);
    const drag = { axis, start: touch, latest: touch, offset };
    dragRef.current = drag;
    root.changeScrollbarGesture(axis, 1);
    if (!hitThumb) updateDrag(drag);
  }`,
        );
        body.remove(
          "const hideTrackUntilMeasured",
          "const isHidden",
          "const shouldRender",
          "React . useEffect ( ( ) => {",
        );
        body.replace(
          "const props",
          `const props = {
    "aria-hidden": true,
    ...(registerWheelPart && { collapsable: false }),
    style: {
      position: "absolute",
      ...(vertical
        ? { width: 8, end: 0, top: 0, bottom: root.cornerSize.height }
        : { height: 8, start: 0, end: root.cornerSize.width, bottom: 0 }),
    },
    onLayout(event: Parameters<NonNullable<React.ComponentProps<typeof View>["onLayout"]>>[0]) {
      const { width, height } = event.nativeEvent.layout;
      root.update(axis, { track: vertical ? height : width, thickness: vertical ? width : height });
    },
    onStartShouldSetResponder(event: GestureResponderEvent) {
      return !event || (canDrag() && (event.nativeEvent.touches?.length ?? 1) === 1);
    },
    onResponderGrant(event: GestureResponderEvent) {
      if (
        dragRef.current ||
        !canDrag() ||
        (event.nativeEvent.touches?.length ?? 1) !== 1 ||
        isNativeEventPrevented(event)
      ) {
        return;
      }
      const touch = event.nativeEvent;
      const rect = bar.current?.getBoundingClientRect?.();
      const position =
        rect && (vertical ? rect.height : rect.width) > 0
          ? page(touch) - (vertical ? rect.y : rect.x)
          : local(touch);
      start(touch, position);
      return true;
    },
    onResponderMove(event: GestureResponderEvent) {
      const drag = dragRef.current;
      const touch = event.nativeEvent;
      if (!drag || touch.identifier !== drag.start.identifier || isNativeEventPrevented(event))
        return;
      if ((touch.touches?.length ?? 1) > 1) {
        finish();
        return;
      }
      drag.latest = touch;
      updateDrag(drag);
    },
    onResponderRelease(event: GestureResponderEvent) {
      const drag = dragRef.current;
      if (!drag || event.nativeEvent.identifier !== drag.start.identifier) return;
      if (drag.target !== undefined && root.scrollbarGestures.current[drag.axis] === 1) {
        root.scrollTo(drag.axis, drag.target, true);
      }
      finish();
    },
    onResponderTerminate: finish,
    onResponderTerminationRequest(event: GestureResponderEvent) {
      return !dragRef.current || (event.nativeEvent.touches?.length ?? 1) > 1;
    },
  };`,
        );
        body.replace(
          "const element",
          `const element = useRenderElement("div", componentProps, {
    ref: [forwardedRef, bar, registerWheelPart ? wheelTrackRef : null],
    state,
    props: [props, elementProps],
    stateAttributesMapping: scrollAreaStateAttributesMapping,
    enabled: keepMounted || max > 0,
  });

const trackLength = metrics.track ?? metrics.viewport;

const padding = getAxisInsets((element?.props as ViewProps | undefined)?.style, "padding", axis, root.direction, root.width);

// Layout already accounts for margins on the scrollbar itself.
const usableLength = Math.max(0, trackLength - padding.start - padding.end - thumbInsets.start - thumbInsets.end);

const thumb = getThumbMetrics(metrics, usableLength);

const { length, position, travel } = thumb;

// The absolute thumb's own leading margin is applied by Yoga.
const thumbPosition = position + padding.start;

const context = React.useMemo(
    () => ({ orientation, registerThumb, setThumbInsets, length, position: thumbPosition, trackLength, direction: root.direction }),
    [orientation, registerThumb, setThumbInsets, length, thumbPosition, trackLength, root.direction],
  );

React.useLayoutEffect(() => finish, [axis, reversed, finish]);

React.useLayoutEffect(() => {
    if (dragRef.current && (max <= 0 || travel <= 0)) finish();
  }, [finish, max, travel]);`,
        );
        body.remove("if ( ! shouldRender");
        body.replace(
          "return",
          `return (
    <ScrollAreaScrollbarContext.Provider value={context}>
      {element}
    </ScrollAreaScrollbarContext.Provider>
  );`,
        );
      }
      module.remove(
        "export interface ScrollAreaScrollbarState",
        "export interface ScrollAreaScrollbarProps",
      );
    });
  },
});
