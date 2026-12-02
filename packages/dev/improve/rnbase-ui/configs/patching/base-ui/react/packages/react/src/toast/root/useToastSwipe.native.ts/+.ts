import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Derive swipe dismissal from native responder displacement.",
  `import * as React from "react";
import { PanResponder } from "react-native";
import type { PanResponderInstance } from "react-native";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import {
  applyDirectionalDamping,
  getDismissDirection,
  getDisplacement,
  shouldCancelReverseSwipe,
  updateSwipeCancelBaseline,
} from "../../utils/useSwipeDismiss";
import type { ToastRootState } from "./ToastRoot.tsx";

type Direction = NonNullable<ToastRootState["swipeDirection"]>;
type Point = { x: number; y: number };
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
  start(skip: boolean): void;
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
  const horizontal = directions.includes("left") || directions.includes("right");
  const vertical = directions.includes("up") || directions.includes("down");

  function start(skip: boolean) {
    if (contact.current?.grantedAt) {
      contact.current.skip ||= skip;
      return;
    }
    contact.current = {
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

  const reset = React.useCallback(() => {
    contact.current = null;
    setOffset(null);
    setDirection(undefined);
  }, []);
  const lastId = React.useRef(id);
  React.useLayoutEffect(() => {
    if (lastId.current !== id || starting) {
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
      if (horizontal && vertical) {
        drag.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      } else {
        drag.axis = horizontal ? "x" : "y";
      }
    }
    const distance = drag.axis === "x" && horizontal ? dx : drag.axis === "y" && vertical ? dy : 0;
    if (Math.abs(distance) <= slop) {
      return false;
    }
    // PanResponder resets dx and dy when the host becomes the responder.
    drag.grantedAt = { x: dx, y: dy };
    return true;
  });

  const track = useStableCallback((x: number, y: number, touches: number) => {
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

    const point = {
      x: x + drag.grantedAt.x,
      y: y + drag.grantedAt.y,
    };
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

  const responder = React.useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, { dx, dy, numberActiveTouches }) =>
          shouldClaim(dx, dy, numberActiveTouches),
        onPanResponderGrant: (_event, { numberActiveTouches }) => track(0, 0, numberActiveTouches),
        onPanResponderStart: (_event, { numberActiveTouches }) => {
          if (contact.current && numberActiveTouches > 1) {
            contact.current.skip = true;
          }
        },
        onPanResponderMove: (_event, { dx, dy, numberActiveTouches }) =>
          track(dx, dy, numberActiveTouches),
        onPanResponderRelease: release,
        onPanResponderTerminate: reset,
        // React Native can issue a provisional grant before asking the
        // existing responder whether it will give up the touch.
        onPanResponderReject: reset,
      }),
    [release, reset, shouldClaim, track],
  );

  return { offset, direction, handlers: responder.panHandlers, start };
}
`,
);
