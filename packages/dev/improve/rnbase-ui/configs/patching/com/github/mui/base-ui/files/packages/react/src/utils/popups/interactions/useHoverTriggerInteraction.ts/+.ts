import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @base-ui/utils/addEventListener",
        `import {
  findNodeHandle,
  type GestureResponderEvent,
  type PointerEvent,
  type View,
} from "react-native";`,
      );
      module.remove("import from @base-ui/utils/mergeCleanups");
      module.replace(
        "import from @base-ui/utils/useValueAsRef",
        `import { useTimeout } from "@base-ui/utils/useTimeout";

import { createChangeEventDetails } from "../../../internals/createBaseUIEventDetails";

import { isNativeEventPrevented } from "../../../internals/nativeEventPrevented.native";
import { isNativeReleaseLeave } from "../portal/nativeReleaseLeave.native";`,
      );
      module.remove("import from @base-ui/utils/shadowDom", "import from @floating-ui/utils/dom");
      module.replace(
        "import from ../../../internals/types",
        'import { measureNativeRect } from "../../../internals/useNativeAnchoredLayout.native";',
      );
      module.replace(
        "import from ../types",
        'import type { PopupInteractionStore } from "../types";',
      );
      module.remove(
        'import { getHoverIntent } from "./hoverIntent" ;',
        'import type { HoverIntentTriggerOptions } from "./hoverIntent" ;',
      );
      module.replace(
        "import from ./useHoverShared",
        'import { getDelay } from "./useHoverShared";',
      );
      module.replace(
        "export interface UseHoverTriggerInteractionProps",
        `import type { UseHoverTriggerInteractionProps } from "./useHoverTriggerInteraction.ts";

export type { UseHoverTriggerInteractionProps } from "./useHoverTriggerInteraction.ts";

export const nativeHoverClose = new WeakMap<PopupInteractionStore, () => void>();

export const nativeHoverOpenEvents = new WeakSet<Event>();

export const nativeHoverCancelPendingOpen = new WeakMap<Element, () => void>();

type HoverHandoff = { resumeClose?: (afterPointerDispatch: boolean) => void };

const hoverHandoffs = new WeakMap<PopupInteractionStore, HoverHandoff>();

const hoverTransitDelay = 40;

// Upstream's safe polygon stops waiting for a pointer slower than 0.1 px/ms.
const hoverSlowestSpeed = 0.1;
const hoverLongestTransit = 500;

type NativeRect = { x: number; y: number; width: number; height: number };

// The distance between facing edges when the point lies in the gap between them.
function hoverGap(pageX: number, pageY: number, trigger: NativeRect, popup: NativeRect) {
  const right = popup.x + popup.width;
  const bottom = popup.y + popup.height;
  const triggerRight = trigger.x + trigger.width;
  const triggerBottom = trigger.y + trigger.height;
  if (pageX >= popup.x && pageX <= right) {
    if (pageY >= triggerBottom && pageY <= popup.y) return popup.y - triggerBottom;
    if (pageY >= bottom && pageY <= trigger.y) return trigger.y - bottom;
  }
  if (pageY >= popup.y && pageY <= bottom) {
    if (pageX >= triggerRight && pageX <= popup.x) return popup.x - triggerRight;
    if (pageX >= right && pageX <= trigger.x) return trigger.x - right;
  }
  return null;
}

function reachesPopup(event: PointerEvent, popup: HTMLElement) {
  const target = event.nativeEvent.relatedTarget;
  if (typeof target === "number") {
    return target === findNodeHandle(popup as unknown as React.ComponentRef<typeof View>);
  }
  for (let node = target as unknown as Element | null; node; node = node.parentElement) {
    if (node === popup) return true;
  }
  return false;
}`,
      );
      module.remove("const EMPTY_REF");
      module.signature(
        "export function useHoverTriggerInteraction",
        `export function useHoverTriggerInteraction(
  store: PopupInteractionStore,
  props: UseHoverTriggerInteractionProps & {
    cancelOpenOnDroppedClose?: boolean;
    preserveHoverOwnerOnHandoff?: boolean;
    longPress?: boolean;
    tooltip?: { closeOnClick: boolean };
    closeOnInitialLeave?: boolean;
    closeOnHoverOnly?: boolean;
    crossesGap?: boolean;
    immediateHandoff?: boolean;
    reopenWhileEnding?: boolean;
    onHoverReenter?: () => void;
  } = {},
) `,
      );
      {
        const body = module.body("export function useHoverTriggerInteraction");
        body.replace(
          "const { enabled",
          `const {
    enabled = true,
    delay = 0,
    restMs = 0,
    triggerElementRef,
    shouldOpen,
    cancelOpenOnDroppedClose,
    preserveHoverOwnerOnHandoff,
    longPress,
    tooltip,
    closeOnInitialLeave,
    closeOnHoverOnly,
    crossesGap,
    immediateHandoff,
    reopenWhileEnding,
    onHoverReenter,
    handleClose,
  } = props;`,
        );
        body.before(
          "const { events",
          `const openTimeout = useTimeout();

const closeTimeout = useTimeout();`,
        );
        body.replace(
          "const intent",
          `const isTooltip = tooltip !== undefined;
const restPoint = React.useRef<{ x: number; y: number } | null>(null);
const acceptedHoverOpen = React.useRef<Event | undefined>(undefined);
const pendingHandoff = React.useRef<HoverHandoff | null>(null);

const clearPendingOpen = useStableCallback((afterPointerDispatch = false) => {
    openTimeout.clear();
    const handoff = pendingHandoff.current;
    pendingHandoff.current = null;
    if (handoff && hoverHandoffs.get(store) === handoff) {
      hoverHandoffs.delete(store);
      handoff.resumeClose?.(afterPointerDispatch);
    }
  });

React.useEffect(() => {
    if (!enabled) return undefined;
    function onOpenChange(details: { open: boolean }) {
      if (!details.open) {
        nativeHoverClose.get(store)?.();
        clearPendingOpen();
      }
    }
    events.on("droppedClose", clearPendingOpen);
    if (isTooltip) events.on("openChange", onOpenChange);
    return () => {
      events.off("droppedClose", clearPendingOpen);
      if (isTooltip) events.off("openChange", onOpenChange);
      clearPendingOpen();
      closeTimeout.clear();
    };
  }, [clearPendingOpen, closeTimeout, enabled, events, isTooltip, store]);

const resolveDelay = useStableCallback((type: "open" | "close") =>
    getDelay(typeof delay === "function" ? delay() : delay, type),
  );

function waitForHandoff(close: () => void) {
    const handoff = hoverHandoffs.get(store);
    if (!handoff) return false;
    handoff.resumeClose = (afterPointerDispatch) => {
      // The move that leaves the candidate can also reenter the active trigger.
      if (afterPointerDispatch) closeTimeout.start(0, close);
      else close();
    };
    return true;
  }

const open = useStableCallback((event: PointerEvent | GestureResponderEvent, wait: number) => {
    if (isNativeEventPrevented(event)) {
      return;
    }
    const trigger = triggerElementRef?.current;
    const isHandoff = (isTooltip || preserveHoverOwnerOnHandoff) &&
      store.select("open") && store.select("anchorElement") !== trigger;
    if (!isHandoff) nativeHoverClose.get(store)?.();
    const details = createChangeEventDetails(
      REASONS.triggerHover,
      event.nativeEvent as unknown as MouseEvent,
      trigger ?? undefined,
    );
    const show = () => {
      const anchor = store.select("anchorElement");
      if (
        shouldOpen?.() !== false &&
        !(store.select("open") &&
          ((trigger != null && anchor === trigger) || (tooltip && anchor === null)))
      ) {
        nativeHoverOpenEvents.add(details.event);
        store.setOpen(true, details);
        if (store.context.openEvent === details.event) {
          acceptedHoverOpen.current = details.event;
          if (isHandoff) nativeHoverClose.get(store)?.();
        }
      }
      if (isHandoff) clearPendingOpen();
    };
    if (wait > 0) {
      if (isHandoff) {
        const handoff = (pendingHandoff.current ??= {});
        hoverHandoffs.set(store, handoff);
      }
      if (trigger) nativeHoverCancelPendingOpen.set(trigger, clearPendingOpen);
      openTimeout.start(wait, show);
    } else {
      show();
    }
  });

const onPointerEnter = useStableCallback((event: PointerEvent) => {
    if (event.nativeEvent.pointerType !== "touch") {
      const { pageX, pageY } = event.nativeEvent;
      restPoint.current = Number.isFinite(pageX) && Number.isFinite(pageY)
        ? { x: pageX, y: pageY }
        : null;
      if (
        closeTimeout.isStarted() &&
        store.select("open") &&
        store.select("anchorElement") === triggerElementRef?.current
      ) {
        onHoverReenter?.();
      }
      const delay = (typeof restMs === "function" ? restMs() : restMs) || resolveDelay("open");
      const reopening = reopenWhileEnding && store.select("transitionStatus") === "ending" &&
        store.select("anchorElement") === triggerElementRef?.current;
      open(event, (reopening || (immediateHandoff && store.select("open"))) ? 0 : delay);
    }
  });

const onPointerMove = useStableCallback((event: PointerEvent) => {
    const { pageX, pageY, pointerType } = event.nativeEvent;
    const wait = typeof restMs === "function" ? restMs() : restMs;
    if (
      !wait ||
      pointerType === "touch" ||
      !Number.isFinite(pageX) ||
      !Number.isFinite(pageY) ||
      (store.select("open") && store.select("anchorElement") === triggerElementRef?.current)
    ) {
      return;
    }
    const previous = restPoint.current;
    restPoint.current = { x: pageX, y: pageY };
    // Derive movement from native window coordinates. Ignore sub-two squared-pixel jitter
    // while the rest timer is already pending, matching the web hover intent threshold.
    if (previous && openTimeout.isStarted() &&
      (pageX - previous.x) ** 2 + (pageY - previous.y) ** 2 < 2) {
      return;
    }
    open(event, wait);
  });

const onPointerLeave = useStableCallback((event: PointerEvent) => {
    if (isNativeReleaseLeave(event)) return;
    restPoint.current = null;
    clearPendingOpen(true);
    if (!tooltip) closeTimeout.clear();
    const openEvent = store.context.openEvent;
    const initiallyOpen = closeOnInitialLeave && !openEvent;
    const trigger = triggerElementRef?.current;
    const open = store.select("open");
    // An accepted request can leave a controlled popup visually closed until its owner commits.
    const pendingControlledOpen =
      cancelOpenOnDroppedClose && !open && openEvent != null && openEvent === acceptedHoverOpen.current;
    if (
      event.nativeEvent.pointerType === "touch" ||
      (!pendingControlledOpen && (!open || store.select("anchorElement") !== trigger)) ||
      (!initiallyOpen &&
        (!openEvent || ((tooltip || closeOnHoverOnly) && !nativeHoverOpenEvents.has(openEvent))))
    ) {
      return;
    }
    const details = createChangeEventDetails(
      REASONS.triggerHover,
      event.nativeEvent as unknown as MouseEvent,
    );
    const closeDelay = resolveDelay("close");
    if (!tooltip) {
      function cancelClose() {
        if (nativeHoverClose.get(store) === cancelClose) nativeHoverClose.delete(store);
        closeTimeout.clear();
      }
      function close() {
        const stillOwnsRequest = store.select("anchorElement") === trigger ||
          (pendingControlledOpen && !store.select("open"));
        if (nativeHoverClose.get(store) === cancelClose &&
          store.context.openEvent === openEvent && stillOwnsRequest && !waitForHandoff(close)) {
          cancelClose();
          store.setOpen(false, details);
          if (!details.isCanceled) {
            store.select("popupTree")?.events.emit("nodeHoverClose", details.event);
          }
        }
      }
      nativeHoverClose.set(store, cancelClose);
      const leftAt = Date.now();
      closeTimeout.start(Math.max(hoverTransitDelay, closeDelay), close);
      // No move reaches a view while the pointer crosses empty space, so a leave into
      // the gap toward the popup waits as long as the slowest crossing upstream accepts.
      const popup = crossesGap && store.select("positionerElement");
      const { pageX, pageY } = event.nativeEvent;
      if (popup && trigger && Number.isFinite(pageX) && Number.isFinite(pageY)) {
        measureNativeRect(popup, (popupRect) => {
          if (!popupRect) return;
          measureNativeRect(trigger, (triggerRect) => {
            if (!triggerRect || nativeHoverClose.get(store) !== cancelClose) return;
            const gap = hoverGap(pageX, pageY, triggerRect, popupRect);
            if (gap == null) return;
            const transit = Math.min(hoverLongestTransit, gap / hoverSlowestSpeed);
            if (transit > Math.max(hoverTransitDelay, closeDelay)) {
              closeTimeout.start(Math.max(0, transit - (Date.now() - leftAt)), close);
            }
          });
        });
      }
      return;
    }

    const popup = handleClose && store.select("positionerElement");
    if (popup && reachesPopup(event, popup)) return;

    let pending = true;
    function close() {
      if (
        pending &&
        store.context.openEvent === openEvent &&
        store.select("anchorElement") === trigger
      ) {
        if (waitForHandoff(close)) return;
        pending = false;
        closeTimeout.clear();
        store.setOpen(false, details);
      }
    }
    nativeHoverClose.get(store)?.();
    nativeHoverClose.set(store, () => {
      pending = false;
      closeTimeout.clear();
    });

    const { pageX, pageY } = event.nativeEvent;
    if (!popup || closeDelay > 0 || !Number.isFinite(pageX) || !Number.isFinite(pageY)) {
      if (closeDelay > 0) closeTimeout.start(closeDelay, close);
      else close();
      return;
    }

    // Fabric may omit relatedTarget. Allow a handoff while the pointer is over the
    // popup or in the gap between its facing edge and the trigger.
    closeTimeout.start(hoverTransitDelay, close);
    measureNativeRect(popup, (popupRect) => {
      if (!pending || !popupRect) return;
      const right = popupRect.x + popupRect.width;
      const bottom = popupRect.y + popupRect.height;
      const withinX = pageX >= popupRect.x && pageX <= right;
      const withinY = pageY >= popupRect.y && pageY <= bottom;
      if (withinX && withinY) return;
      measureNativeRect(trigger, (triggerRect) => {
        if (!pending || !triggerRect) return;
        const triggerRight = triggerRect.x + triggerRect.width;
        const triggerBottom = triggerRect.y + triggerRect.height;
        const inVerticalGap =
          withinX &&
          ((pageY >= triggerBottom && pageY <= popupRect.y) ||
            (pageY >= bottom && pageY <= triggerRect.y));
        const inHorizontalGap =
          withinY &&
          ((pageX >= triggerRight && pageX <= popupRect.x) ||
            (pageX >= right && pageX <= triggerRect.x));
        if (!inVerticalGap && !inHorizontalGap) close();
      });
    });
  });

const onLongPress = useStableCallback((event: GestureResponderEvent) => open(event, 0));

const onPressIn = useStableCallback(() => {
    if (tooltip?.closeOnClick !== false) clearPendingOpen();
    if (!tooltip) closeTimeout.clear();
  });`,
        );
        body.remove(
          "const isHoverCloseActiveRef",
          "const handleCloseRef",
          "const delayRef",
          "const restMsRef",
          "const enabledRef",
          "const shouldOpenRef",
          "const checkShouldOpen",
          "if ( isActiveTrigger )",
          "React . useEffect ( ( ) => (",
          "React . useEffect ( ( ) => { if ( ! enabled ) { return undefined ; } function",
          "React . useEffect ( ( ) => { if ( ! enabled ) { return undefined ; } const",
        );
        body.replace(
          "return",
          `return React.useMemo(
    () =>
      enabled
        ? {
            onPointerEnter,
            onPointerMove,
            onPointerLeave,
            onPressIn,
            ...(longPress && { onLongPress }),
          }
        : undefined,
    [enabled, longPress, onLongPress, onPointerEnter, onPointerLeave, onPointerMove, onPressIn],
  );`,
        );
      }
    });
  },
});
