import { createModule } from "#patch";

export default createModule(
  "Derive swipe dismissal from native responder and pointer displacement.",
  `import * as React from "react";
import { Dimensions, PanResponder, Platform } from "react-native";
import type { GestureResponderEvent, PanResponderInstance, PointerEvent } from "react-native";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import {
  applyDirectionalDamping,
  getDismissDirection,
  getDisplacement,
  shouldCancelReverseSwipe,
  tryPointerCapture,
  updateSwipeCancelBaseline,
} from "../../utils/useSwipeDismiss";
import type { ToastRootState } from "./ToastRoot.tsx";

type Direction = NonNullable<ToastRootState["swipeDirection"]>;
type Point = { x: number; y: number };
type PointerInput = PointerEvent["nativeEvent"];
type PointerContact = Pick<PointerInput, "pointerId" | "pointerType"> & {
  origin: Point | null;
  clickOrigin: Point | null;
  target?: number;
};
type Contact = {
  grantedAt: Point | undefined;
  skip: boolean;
  axis: "x" | "y" | undefined;
  direction: Direction | undefined;
  baseline: Point;
  point: Point;
  offset: Point;
  armedAt: number;
  canceled: boolean;
};

const axisLockDistance = 2;
const slop = 8;
const dismissDistance = 40;

interface ToastSwipe {
  offset: Point | null;
  direction: Direction | undefined;
  handlers: PanResponderInstance["panHandlers"];
  startTouch(skip: boolean): void;
  outsideTouch(event: GestureResponderEvent, phase: "move" | "end" | "cancel"): void;
  startPointer(event: PointerEvent, skip: boolean, focusOnClick: boolean): void;
  movePointer(event: PointerEvent): void;
  releasePointer(event: PointerEvent): boolean;
  cancelPointer(event: PointerEvent): void;
}

function withinClickSlop(origin: Point, event: PointerInput) {
  return Math.hypot(event.clientX - origin.x, event.clientY - origin.y) <= slop;
}

function createContact(skip: boolean): Contact {
  return {
    grantedAt: undefined,
    skip,
    axis: undefined,
    direction: undefined,
    baseline: { x: 0, y: 0 },
    point: { x: 0, y: 0 },
    offset: { x: 0, y: 0 },
    armedAt: 0,
    canceled: false,
  };
}

export function useToastSwipe(
  id: string,
  starting: boolean,
  enabled: boolean,
  directions: readonly Direction[],
  onDismiss: () => void,
): ToastSwipe {
  const [offset, setOffset] = React.useState<Point | null>(null);
  const [direction, setDirection] = React.useState<Direction>();
  const contact = React.useRef<Contact | null>(null);
  const pointer = React.useRef<PointerContact | null>(null);
  const horizontal = directions.includes("left") || directions.includes("right");
  const vertical = directions.includes("up") || directions.includes("down");

  function startTouch(skip: boolean) {
    if (pointer.current) {
      return;
    }
    if (contact.current?.grantedAt) {
      contact.current.skip ||= skip;
      return;
    }
    contact.current = createContact(skip);
  }

  const reset = React.useCallback(() => {
    contact.current = null;
    setOffset(null);
    setDirection(undefined);
  }, []);
  const lastId = React.useRef(id);
  React.useLayoutEffect(() => {
    if (lastId.current !== id || starting) {
      pointer.current = null;
      reset();
    }
    lastId.current = id;
  }, [id, reset, starting]);

  const shouldClaim = useStableCallback((dx: number, dy: number, touches: number) => {
    const drag = contact.current;
    if (!enabled || !drag || drag.skip || touches !== 1 || !(horizontal || vertical)) {
      return false;
    }
    // Ignore contact jitter when choosing an axis, but keep the entire native
    // displacement. A quick swipe can arrive as a single coalesced move.
    if (!drag.axis && Math.hypot(dx, dy) >= axisLockDistance) {
      drag.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    }
    const distance = drag.axis === "x" && horizontal ? dx : drag.axis === "y" && vertical ? dy : 0;
    if (Math.abs(distance) <= slop) {
      return false;
    }
    drag.grantedAt = { x: dx, y: dy };
    return true;
  });

  const track = useStableCallback((point: Point, touches: number) => {
    const drag = contact.current;
    if (!enabled || !drag?.grantedAt) {
      return;
    }
    drag.skip ||= touches > 1;
    if (drag.skip) {
      setOffset(null);
      setDirection(undefined);
      return;
    }

    drag.baseline = updateSwipeCancelBaseline(drag.baseline, point, {
      x: point.x - drag.point.x,
      y: point.y - drag.point.y,
    });
    drag.point = point;
    if (!drag.direction) {
      const candidate = directions.find(
        (side) =>
          getDisplacement(side, drag.axis === "x" ? point.x : 0, drag.axis === "y" ? point.y : 0) >
          0,
      );
      if (candidate) {
        drag.direction = candidate;
        drag.armedAt = getDisplacement(candidate, point.x, point.y);
      }
    } else {
      const progress = getDisplacement(
        drag.direction,
        point.x - drag.baseline.x,
        point.y - drag.baseline.y,
      );
      if (progress > dismissDistance) {
        drag.canceled = false;
      } else if (shouldCancelReverseSwipe(directions, drag.armedAt, progress)) {
        drag.canceled = true;
      }
    }
    const damped = applyDirectionalDamping(point.x, point.y, directions);
    drag.offset = { x: drag.axis === "x" ? damped.x : 0, y: drag.axis === "y" ? damped.y : 0 };
    setOffset(drag.offset);
    setDirection(drag.direction);
  });

  const release = useStableCallback(() => {
    const drag = contact.current;
    const dismissal =
      enabled && drag?.grantedAt && !drag.skip && !drag.canceled
        ? getDismissDirection(directions, drag.offset.x, drag.offset.y, dismissDistance)
        : undefined;
    if (!dismissal) {
      reset();
      return;
    }
    contact.current = null;
    setDirection(dismissal);
    onDismiss();
  });

  const trackTouch = useStableCallback((dx: number, dy: number, touches: number) => {
    const grant = contact.current?.grantedAt;
    if (!pointer.current && grant) {
      // PanResponder resets dx and dy when the host becomes the responder.
      track({ x: dx + grant.x, y: dy + grant.y }, touches);
    }
  });

  const resetTouch = useStableCallback(() => {
    if (!pointer.current) {
      reset();
    }
  });

  const responder = React.useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, { dx, dy, numberActiveTouches }) =>
          !pointer.current && shouldClaim(dx, dy, numberActiveTouches),
        onPanResponderGrant: (_event, { numberActiveTouches }) =>
          trackTouch(0, 0, numberActiveTouches),
        onPanResponderStart: (_event, { numberActiveTouches }) => {
          if (!pointer.current && contact.current && numberActiveTouches > 1) {
            contact.current.skip = true;
          }
        },
        onPanResponderMove: (_event, { dx, dy, numberActiveTouches }) =>
          trackTouch(dx, dy, numberActiveTouches),
        onPanResponderRelease: () => {
          if (!pointer.current) {
            release();
          }
        },
        onPanResponderTerminate: resetTouch,
        // React Native can issue a provisional grant before asking the
        // existing responder whether it will give up the touch.
        onPanResponderReject: resetTouch,
      }),
    [release, resetTouch, shouldClaim, trackTouch],
  );

  function startPointer(event: PointerEvent, skip: boolean, focusOnClick: boolean) {
    const { button, buttons, clientX, clientY, pointerId, pointerType } = event.nativeEvent;
    const canSwipe = enabled && (horizontal || vertical);
    if (
      (!canSwipe && !focusOnClick) ||
      (pointerType !== "mouse" && pointerType !== "pen") ||
      pointer.current ||
      contact.current?.grantedAt
    ) {
      return;
    }
    // After a release with no hit path, Android can retain its previous button
    // mask. The next DOWN then has button -1 and the current primary-only mask.
    const primary = button === 0 || (Platform.OS === "android" && button === -1 && buttons === 1);
    const point = primary && !skip ? { x: clientX, y: clientY } : null;
    const origin = canSwipe ? point : null;
    const clickOrigin = focusOnClick && pointerType === "mouse" && buttons === 1 ? point : null;
    const target = (event.nativeEvent as PointerInput & { target?: number }).target;
    pointer.current = { pointerId, pointerType, origin, clickOrigin, target };
    // A native mouse or pen contact may also start a touch before its pointerdown.
    // Discard that unclaimed touch even when the pointer button cannot swipe.
    contact.current = origin ? createContact(false) : null;
    if (origin) {
      const target = event.currentTarget;
      tryPointerCapture(() => target.setPointerCapture?.(pointerId));
    }
  }

  function matchPointer({ pointerId, pointerType }: PointerInput) {
    const active = pointer.current;
    return active?.pointerId === pointerId && active.pointerType === pointerType ? active : null;
  }

  function trackPointerPoint(origin: Point, currentX: number, currentY: number) {
    const x = currentX - origin.x;
    const y = currentY - origin.y;
    if (contact.current?.grantedAt || shouldClaim(x, y, 1)) {
      track({ x, y }, 1);
    }
  }

  function movePointer({ nativeEvent }: PointerEvent) {
    const active = matchPointer(nativeEvent);
    if (!active) return;
    if (active.clickOrigin && !withinClickSlop(active.clickOrigin, nativeEvent)) active.clickOrigin = null;
    if (active.origin) trackPointerPoint(active.origin, nativeEvent.clientX, nativeEvent.clientY);
  }

  // The Android pointer dispatcher needs a hit inside the root. The touch
  // dispatcher continues delivering the held contact to its original target.
  function outsideTouch(event: GestureResponderEvent, phase: "move" | "end" | "cancel") {
    const active = pointer.current;
    if (Platform.OS !== "android" || !active || typeof active.target !== "number") return;
    const sample = event.nativeEvent.changedTouches?.find((touch) =>
      Number(touch.identifier) === active.pointerId && Number(touch.target) === active.target);
    if (!sample) return;
    const { pageX, pageY } = sample;
    const window = Dimensions.get("window");
    const outside = pageX < 0 || pageY < 0 ||
      (window.width > 0 && pageX >= window.width) || (window.height > 0 && pageY >= window.height);
    if (!outside) return;
    active.clickOrigin = null;
    if (phase === "move") {
      if (active.origin) trackPointerPoint(active.origin, pageX, pageY);
    } else {
      pointer.current = null;
      if (phase === "cancel") reset();
      else release();
    }
  }

  function releasePointer({ nativeEvent }: PointerEvent) {
    const active = matchPointer(nativeEvent);
    if (!active) return false;
    const target = (nativeEvent as PointerInput & { target?: number }).target;
    const clicked = active.clickOrigin !== null && typeof target === "number" && active.target === target &&
      nativeEvent.button === 0 && nativeEvent.buttons === 0 && withinClickSlop(active.clickOrigin, nativeEvent);
    pointer.current = null;
    release();
    return clicked;
  }

  function cancelPointer({ nativeEvent }: PointerEvent) {
    if (matchPointer(nativeEvent)) {
      pointer.current = null;
      reset();
    }
  }

  return {
    offset,
    direction,
    handlers: responder.panHandlers,
    startTouch,
    outsideTouch,
    startPointer,
    movePointer,
    releasePointer,
    cancelPointer,
  };
}
`,
);
