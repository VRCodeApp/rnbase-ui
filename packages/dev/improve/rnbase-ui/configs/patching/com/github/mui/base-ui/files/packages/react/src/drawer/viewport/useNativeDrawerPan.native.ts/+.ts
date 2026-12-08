import { createModule } from "#patch";

export default createModule(
  "Translate responder displacement into drawer transforms and snap decisions.",
  `"use client";

import * as React from "react";
import { findNodeHandle, Platform, TurboModuleRegistry, type GestureResponderEvent, type TurboModule } from "react-native";
import { responderIdentity } from "../../internals/nativeMouseModifiers.native";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import type { DrawerSwipeDirection } from "../root/DrawerRootContext";

export const oppositeDrawerDirection = {
  up: "down",
  down: "up",
  left: "right",
  right: "left",
} as const;

export function isHorizontalDrawer(direction: DrawerSwipeDirection) {
  return direction === "left" || direction === "right";
}

export function drawerTransform(direction: DrawerSwipeDirection, distance: number) {
  const sign = direction === "left" || direction === "up" ? -1 : 1;
  return isHorizontalDrawer(direction)
    ? [{ translateX: distance * sign }]
    : [{ translateY: distance * sign }];
}

const MIN_SAMPLE_DISTANCE = 1;
const MIN_SAMPLE_DURATION = 4;
const MIN_GESTURE_DURATION = 50;
const MAX_SAMPLE_AGE = 80;
const DRAG_SLOP = 8;

type Gesture = { primary: number; cross: number; time: number };
type CheckEntry = (event: GestureResponderEvent) => boolean;
type Release = {
  distance: number;
  velocity: number;
  releaseVelocity: number;
  attributed: boolean;
  event: GestureResponderEvent;
};
type Drag = {
  origin: Gesture;
  velocityOrigin?: Gesture;
  sample: Gesture;
  velocity: number;
  stationary: boolean;
  attributed: boolean;
  checkEntry: CheckEntry | undefined;
  scrollContacts: NativeScrollContact[] | undefined;
  scroll: ScrollGesture | undefined;
};
type ScrollGesture = {
  canStart(distance: number): boolean;
  onClaim(): void;
  onEnd(): void;
};
export type NativeScrollContact = { scrolling: boolean; lockOnCrossAxis?: boolean };

// Drawer.Content supplies the current scroll bounds from its native render target.
export const scrollGesture = new WeakMap<GestureResponderEvent["nativeEvent"], ScrollGesture>();
export const scrollTargets = new WeakMap<
  GestureResponderEvent["nativeEvent"],
  NativeScrollContact[]
>();

const swipeIgnoreAxes = new WeakMap<
  GestureResponderEvent["nativeEvent"],
  { x?: true; y?: true }
>();

export function markDrawerSwipeIgnore(event: GestureResponderEvent, axis: string | true) {
  const axes = swipeIgnoreAxes.get(event.nativeEvent) ?? {};
  if (axis !== "y") axes.x = true;
  if (axis !== "x") axes.y = true;
  swipeIgnoreAxes.set(event.nativeEvent, axes);
}

type MarkedNode = {
  parentElement?: MarkedNode | null;
  __internalInstanceHandle?: { stateNode?: { canonical?: { currentProps?: Record<string, unknown> } } };
};

// Any host between the touch target and the viewport can carry upstream's marker, which a plain
// View keeps in its props without reading it.
export function markDrawerSwipeIgnoreAncestors(event: GestureResponderEvent) {
  const viewport = event.currentTarget as unknown;
  for (let node = event.target as unknown as MarkedNode | null | undefined; node; node = node.parentElement) {
    const value = node.__internalInstanceHandle?.stateNode?.canonical?.currentProps?.[
      "data-base-ui-swipe-ignore"
    ];
    if (value != null && value !== false) markDrawerSwipeIgnore(event, value as string | true);
    if (node === viewport) break;
  }
}

export function canSwipeFromDrawerTarget(event: GestureResponderEvent, horizontal: boolean) {
  const nativeEvent = event.nativeEvent;
  const axes = swipeIgnoreAxes.get(nativeEvent);
  if (!axes) return true;
  if (horizontal ? axes.x : axes.y) {
    // A marked ancestor can veto after an inner ScrollView reserved the contact.
    scrollGesture.get(nativeEvent)?.onEnd();
    return false;
  }
  const contact = { scrolling: false, lockOnCrossAxis: true };
  const targets = scrollTargets.get(nativeEvent);
  if (targets) targets.push(contact);
  else scrollTargets.set(nativeEvent, [contact]);
  return true;
}

function hasNativeScrollOwner(gesture: Drag) {
  return !gesture.attributed && gesture.scrollContacts?.some((contact) => contact.scrolling);
}

interface DrawerTextSelection extends TurboModule {
  watchPopup(tag: number, watch: boolean): boolean;
  ownsTouch(tag: number, surface: number, target: number, pointer: number, time: number): boolean;
}

function useDrawerTextSelection(popup: Element | null | undefined) {
  const watch = React.useRef<{ module: DrawerTextSelection; tag: number } | null>(null);
  React.useLayoutEffect(() => {
    if (!popup || Platform.OS !== "android") return undefined;
    const module = TurboModuleRegistry.get<DrawerTextSelection>("RnbaseDrawerTextSelection");
    if (!module) return undefined;
    const tag = findNodeHandle(popup as unknown as React.Component);
    if (tag == null || !module.watchPopup(tag, true)) return undefined;
    watch.current = { module, tag };
    return () => {
      watch.current = null;
      module.watchPopup(tag, false);
    };
  }, [popup]);

  return useStableCallback((event: GestureResponderEvent) => {
    if (!watch.current) return false;
    const identity = responderIdentity(event.nativeEvent);
    return !!identity && watch.current.module.ownsTouch(watch.current.tag, ...identity);
  });
}

export function useNativeDrawerPan({
  selectionPopup,
  direction,
  enabled,
  allowReverse = false,
  canStart,
  onMove,
  onRelease,
  onFinish,
}: {
  selectionPopup?: Element | null;
  direction: DrawerSwipeDirection;
  enabled: boolean;
  allowReverse?: boolean | undefined;
  canStart?: ((event: GestureResponderEvent) => boolean | CheckEntry) | undefined;
  onMove: (distance: number) => void;
  onRelease: (release: Release) => void;
  onFinish: () => void;
}) {
  const drag = React.useRef<Drag | null>(null);
  const sign = direction === "left" || direction === "up" ? -1 : 1;
  const textOwnsTouch = useDrawerTextSelection(selectionPopup);
  const horizontal = isHorizontalDrawer(direction);

  function point(event: GestureResponderEvent): Gesture {
    const { pageX, pageY, timestamp } = event.nativeEvent;
    return {
      primary: (horizontal ? pageX : pageY) * sign,
      cross: horizontal ? pageY : pageX,
      time: timestamp ?? Date.now(),
    };
  }

  function recordSample(gesture: Drag, next: Gesture) {
    if (!gesture.velocityOrigin) {
      const { origin } = gesture;
      gesture.velocityOrigin = origin;
      // A pre-slop move starts the velocity clock after a held press. Keep the
      // down position for translation and for flicks whose first move claims.
      if (Math.abs(next.primary - origin.primary) < DRAG_SLOP &&
          Math.abs(next.cross - origin.cross) < DRAG_SLOP) {
        gesture.velocityOrigin = next;
        gesture.sample = next;
        return;
      }
    }
    const sample = gesture.sample;
    if (next.time <= sample.time) {
      return;
    }
    const distance = next.primary - sample.primary;
    // Sample the Drawer transform, which stays still when only the cross axis moves.
    const stationary = Math.abs(distance) < MIN_SAMPLE_DISTANCE;
    // Ignore one stationary sample immediately before release, as emitted by Android.
    const skip = stationary && !gesture.stationary;
    gesture.stationary = stationary;
    if (!skip) {
      gesture.velocity = distance / Math.max(next.time - sample.time, MIN_SAMPLE_DURATION);
      gesture.sample = next;
    }
  }

  const finish = useStableCallback(() => {
    if (drag.current) {
      drag.current.scroll?.onEnd();
      drag.current = null;
      onFinish();
    }
  });
  React.useLayoutEffect(() => {
    if (!enabled) {
      finish();
    }
  }, [enabled, finish]);
  const onTouchStart = useStableCallback((event: GestureResponderEvent) => {
    finish();
    if (!enabled || textOwnsTouch(event) || isNativeEventPrevented(event) || (event.nativeEvent.touches?.length ?? 1) !== 1) {
      return;
    }
    const start = canStart?.(event);
    if (start === false) return;
    const checkEntry = typeof start === "function" ? start : undefined;
    const scrollContacts = scrollTargets.get(event.nativeEvent);
    const scroll = scrollGesture.get(event.nativeEvent);
    if (checkEntry && (scrollContacts || scroll)) return;
    const origin = point(event);
    drag.current = {
      origin,
      sample: origin,
      velocity: 0,
      stationary: false,
      attributed: false,
      checkEntry,
      scrollContacts,
      scroll,
    };
  });
  const onMoveShouldSetResponder = useStableCallback((event: GestureResponderEvent) => {
    const gesture = drag.current;
    if (gesture && textOwnsTouch(event)) {
      finish();
      return false;
    }
    if (!gesture || !enabled || (event.nativeEvent.touches?.length ?? 1) > 1 ||
        hasNativeScrollOwner(gesture)) {
      return false;
    }
    const next = point(event);
    const { origin } = gesture;
    const distance = next.primary - origin.primary;
    const cross = Math.abs(next.cross - origin.cross);
    const attributed = Math.abs(distance) > cross;
    if (gesture.checkEntry) {
      return distance >= DRAG_SLOP && attributed && gesture.checkEntry(event);
    }
    if (cross >= DRAG_SLOP && cross > Math.abs(distance)) {
      for (const contact of gesture.scrollContacts ?? []) {
        if (contact.lockOnCrossAxis) contact.scrolling = true;
      }
    }
    recordSample(gesture, next);
    return (
      (allowReverse ? Math.abs(distance) : distance) >= DRAG_SLOP &&
      // A diagonal gesture on a plain snapping surface can settle on a snap
      // point. Leave cross-axis gestures from ScrollViews to their own responder.
      (attributed || (allowReverse && !gesture.scrollContacts)) &&
      gesture.scroll?.canStart(distance) !== false
    );
  });
  const onResponderMove = useStableCallback((event: GestureResponderEvent) => {
    const gesture = drag.current;
    if ((event.nativeEvent.touches?.length ?? 1) > 1) {
      finish();
    } else if (gesture && enabled && !gesture.checkEntry && !hasNativeScrollOwner(gesture)) {
      const next = point(event);
      recordSample(gesture, next);
      const distance = next.primary - gesture.origin.primary;
      gesture.attributed ||= Math.abs(distance) >= DRAG_SLOP &&
        Math.abs(distance) > Math.abs(next.cross - gesture.origin.cross);
      onMove(distance);
    }
  });
  const onResponderRelease = useStableCallback((event: GestureResponderEvent) => {
    const gesture = drag.current;
    if (gesture && enabled && !gesture.checkEntry) {
      const next = point(event);
      const distance = next.primary - gesture.origin.primary;
      // The release can carry the first sample past slop. Honor the same directional
      // and scroll-edge restrictions as responder negotiation for a new attribution.
      const releaseAttributed =
        (allowReverse ? Math.abs(distance) : distance) >= DRAG_SLOP &&
        Math.abs(distance) > Math.abs(next.cross - gesture.origin.cross);
      if (
        !gesture.attributed &&
        (hasNativeScrollOwner(gesture) || gesture.scroll?.canStart(distance) === false ||
          (!releaseAttributed && (!allowReverse || gesture.scrollContacts)))
      ) {
        finish();
        return;
      }
      const velocityOrigin = gesture.velocityOrigin ?? gesture.origin;
      const duration = next.time - velocityOrigin.time;
      const sampleDistance = next.primary - gesture.sample.primary;
      const sampleAge = next.time - gesture.sample.time;
      let releaseVelocity = gesture.velocity;
      if (sampleAge > MAX_SAMPLE_AGE) {
        releaseVelocity = 0;
      } else if (Math.abs(sampleDistance) >= MIN_SAMPLE_DISTANCE) {
        releaseVelocity = sampleDistance / Math.max(sampleAge, MIN_SAMPLE_DURATION);
      }
      onRelease({
        distance,
        velocity: duration > 0
          ? (next.primary - velocityOrigin.primary) / Math.max(duration, MIN_GESTURE_DURATION)
          : 0,
        releaseVelocity,
        attributed: gesture.attributed || releaseAttributed,
        event,
      });
    }
    finish();
  });

  return {
    onTouchStart,
    onTouchEnd() {
      if (drag.current?.checkEntry) finish();
    },
    onTouchCancel: finish,
    onMoveShouldSetResponder,
    onResponderGrant(event: GestureResponderEvent) {
      const gesture = drag.current;
      if (gesture && !hasNativeScrollOwner(gesture)) {
        if (gesture.checkEntry) {
          if (!gesture.checkEntry(event)) {
            finish();
            return;
          }
          // The distance traveled outside never moves the popup or contributes to release velocity.
          gesture.origin = point(event);
          gesture.sample = gesture.origin;
          gesture.attributed = true;
          gesture.checkEntry = undefined;
        }
        gesture.scroll?.onClaim();
        onResponderMove(event);
      }
    },
    onResponderMove,
    onResponderRelease,
    onResponderTerminate: finish,
  };
}
`,
);
