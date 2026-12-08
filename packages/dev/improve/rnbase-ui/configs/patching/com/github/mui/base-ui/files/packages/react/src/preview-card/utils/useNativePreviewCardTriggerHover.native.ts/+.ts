import { createModule } from "#patch";

export default createModule(
  "Dismiss a native Preview Card when pointer movement leaves its measured hover corridor.",
  `"use client";
import * as React from "react";
import type { PointerEvent } from "react-native";
import { NOOP } from "@base-ui/utils/empty";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { useTimeout } from "@base-ui/utils/useTimeout";
import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";
import { REASONS } from "../../internals/reasons";
import { isNativeReleaseLeave } from "../../utils/popups/portal/nativeReleaseLeave.native";
import { safePolygon } from "../../utils/popups/interactions/safePolygon.native";
import { getDelay } from "../../utils/popups/interactions/useHoverShared";
import {
  nativeHoverClose,
  nativeHoverOpenEvents,
  useHoverTriggerInteraction,
} from "../../utils/popups/interactions/useHoverTriggerInteraction.native";
import { NativePortalDestinationContext } from "../../utils/popups/portal/NativePortalHost.native";
import type { PopupInteractionStore } from "../../utils/popups/types";
import { PreviewCardStore } from "../store/PreviewCardStore";

const transitDelay = 40;

type NativePointer = PointerEvent["nativeEvent"];
type ViewportRect = Omit<DOMRectReadOnly, "toJSON">;
type Measure = (callback: (x: number, y: number, width: number, height: number, pageX: number, pageY: number) => void) => void;

function getPoint(event: NativePointer) {
  const { clientX: x, clientY: y } = event;
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : undefined;
}

function measureInViewport(element: Element, publish: (rect: ViewportRect) => void) {
  // RN's pointer client coordinates are relative to the React root. The final
  // two measure() values share that origin, including for embedded root views.
  (element as unknown as { measure?: Measure }).measure?.((_x, _y, width, height, x, y) => {
    if ([x, y, width, height].every(Number.isFinite) && width > 0 && height > 0) {
      publish({ x, y, width, height, left: x, right: x + width, top: y, bottom: y + height });
    }
  });
}

function geometryReference(rect: ViewportRect) {
  // The pinned corridor algorithm reads two rects and their hit identities.
  // Native hosts provide these values without any DOM or document listeners.
  const reference = {
    getBoundingClientRect: () => rect,
    contains: (target: unknown) => target === reference,
  };
  return reference as unknown as HTMLElement;
}

function containsPoint(rect: ViewportRect, x: number, y: number) {
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

export function useNativePreviewCardTriggerHover(
  store: PopupInteractionStore,
  options: NonNullable<Parameters<typeof useHoverTriggerInteraction>[1]>,
) {
  const hover = useHoverTriggerInteraction(store, options);
  const destination = React.useContext(NativePortalDestinationContext);
  const watchdog = useTimeout();
  const tracking = React.useRef<() => void>(NOOP);
  const lastTriggerSample = React.useRef<{ host: Element; sample: NativePointer } | null>(null);
  React.useLayoutEffect(() => () => tracking.current(), [destination, store]);

  function rememberTriggerSample(event: PointerEvent) {
    const host = options.triggerElementRef?.current;
    const sample = event.nativeEvent;
    if (host && (sample.pointerType === "mouse" || sample.pointerType === "pen") && getPoint(sample)) {
      lastTriggerSample.current = { host, sample };
    }
  }

  const onPointerEnter = useStableCallback((event: PointerEvent) => {
    rememberTriggerSample(event);
    hover?.onPointerEnter(event);
  });
  const onPointerMove = useStableCallback((event: PointerEvent) => {
    rememberTriggerSample(event);
    hover?.onPointerMove(event);
  });
  const onPointerLeave = useStableCallback((event: PointerEvent) => {
    if (isNativeReleaseLeave(event)) return;
    const previousSample = lastTriggerSample.current;
    lastTriggerSample.current = null;
    tracking.current();
    const previous = nativeHoverClose.get(store);
    hover?.onPointerLeave(event);
    const fallback = nativeHoverClose.get(store);
    const leave = event.nativeEvent;
    const point = getPoint(leave);
    const trigger = options.triggerElementRef?.current;
    const popup = store.select("positionerElement");
    const placement = store.context.positioning?.placement;
    const openEvent = store.context.openEvent;
    if (!(store instanceof PreviewCardStore) || !destination ||
        !fallback || fallback === previous || !point || !trigger || !popup ||
        !placement || !openEvent || !nativeHoverOpenEvents.has(openEvent) ||
        (leave.pointerType !== "mouse" && leave.pointerType !== "pen") ||
        (openEvent as unknown as NativePointer).pointerType !== leave.pointerType) {
      return;
    }

    fallback();
    const closeDelay = getDelay(typeof options.delay === "function" ? options.delay() : options.delay, "close");
    const wait = Math.max(transitDelay, closeDelay ?? 0);
    const tree = store.select("popupTree");
    const nodeId = store.select("popupNodeId");
    const previousPoint = previousSample?.host === trigger &&
      previousSample.sample.pointerId === leave.pointerId &&
      previousSample.sample.pointerType === leave.pointerType
      ? getPoint(previousSample.sample) : undefined;
    const corridor = safePolygon();
    let handleMove: ((sample: NativePointer) => void) | undefined;
    let referenceRect: ViewportRect | undefined;
    let popupRect: ViewportRect | undefined;
    let lastMove: NativePointer | undefined;
    let stopped = false;
    function sameSession() {
      return store.select("open") && store.context.openEvent === openEvent &&
        store.select("anchorElement") === trigger && store.select("positionerElement") === popup &&
        store.context.positioning?.placement === placement;
    }
    function stop() {
      if (stopped) return;
      stopped = true;
      removePointerMove();
      removeStoreListener();
      watchdog.clear();
      corridor.cancel();
      if (tracking.current === stop) tracking.current = NOOP;
      if (nativeHoverClose.get(store) === stop) nativeHoverClose.delete(store);
    }
    function close() {
      const canClose = sameSession() && !tree?.descendants(nodeId).length;
      stop();
      if (canClose) {
        store.setOpen(false, createChangeEventDetails(REASONS.triggerHover,
          (lastMove ?? leave) as unknown as MouseEvent));
      }
    }
    function trackMove(sample: NativePointer) {
      if (sample.pointerType !== leave.pointerType || sample.pointerId !== leave.pointerId ||
          !getPoint(sample)) return;
      if (!sameSession()) {
        stop();
        return;
      }
      lastMove = sample;
      handleMove?.(sample);
    }
    function startCorridor() {
      if (stopped || !referenceRect || !popupRect) return;
      const refRect = referenceRect;
      const floatRect = popupRect;
      const domReference = geometryReference(refRect);
      const floating = geometryReference(floatRect);
      // A stock Android leave can already report the new target's coordinates.
      // Seed the corridor from the last sample owned by this trigger and pointer.
      const departure = !containsPoint(refRect, point.x, point.y) && previousPoint &&
        containsPoint(refRect, previousPoint.x, previousPoint.y) ? previousPoint : point;
      const onMove = corridor({
        x: departure.x,
        y: departure.y,
        placement,
        elements: { domReference, floating },
        onClose: close,
        nodeId,
        tree,
      });
      handleMove = (sample) => {
        const x = sample.clientX;
        const y = sample.clientY;
        const target = containsPoint(floatRect, x, y) ? floating
          : containsPoint(refRect, x, y) ? domReference : null;
        onMove({ type: "mousemove", clientX: x, clientY: y, target } as MouseEvent);
        if (!stopped) watchdog.start(wait, close);
      };
      if (lastMove) handleMove(lastMove);
    }
    const removePointerMove = destination.subscribePointerMove(trackMove);
    const removeStoreListener = store.subscribe(() => { if (!sameSession()) stop(); });
    tracking.current = stop;
    nativeHoverClose.set(store, stop);
    watchdog.start(wait, close);
    measureInViewport(trigger, (rect) => { referenceRect = rect; startCorridor(); });
    measureInViewport(popup, (rect) => { popupRect = rect; startCorridor(); });
  });
  const onPressIn = useStableCallback(() => {
    tracking.current();
    hover?.onPressIn();
  });

  return React.useMemo(
    () => hover && { ...hover, onPointerEnter, onPointerMove, onPointerLeave, onPressIn },
    [hover, onPointerEnter, onPointerMove, onPointerLeave, onPressIn],
  );
}
`,
);
