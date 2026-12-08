import { createModule } from "#patch";

export default createModule(
  "Route native long presses and secondary mouse gestures into the context menu.",
  `"use client";

import * as React from "react";
import type { GestureResponderEvent, PointerEvent } from "react-native";
import { platform } from "@base-ui/utils/platform";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { REASONS } from "../../internals/reasons";
import type { MenuStore } from "../../menu/store/MenuStore";
import { isNativeBackdropEvent, NativePortalDestinationContext } from "../../utils/popups/portal/NativePortalHost.native";
import { nativeOverlayOwnsStore } from "../../utils/popups/portal/NativeOverlayLayer.native";
import { nativeMenuAnchor } from "../../menu/utils/nativeMenuAnchor.native";
import type { ContextMenuRootContext } from "../root/ContextMenuRootContext";

const outsidePressDelay = 500;
const outsidePressDeadlines = new WeakMap<ContextMenuRootContext["actionsRef"], number>();

type PointerSequence = Pick<PointerEvent["nativeEvent"], "pointerId" | "pointerType">;
type SecondaryPointer = PointerSequence &
  Pick<PointerEvent["nativeEvent"], "button" | "clientX" | "clientY">;
type ReleaseKey = ContextMenuRootContext["allowMouseUpTriggerRef"];

// MenuStore shares this ref with submenus. Its identity keeps each gesture inside its own tree.
const secondaryGestures = new WeakMap<ReleaseKey, {
  root: MenuStore<unknown>;
  owner: React.RefObject<HTMLDivElement | null>;
  opening: SecondaryPointer;
  capturedRelease?: SecondaryPointer | null;
}>();

export function cancelNativeContextMenuSecondaryGesture(
  key: ReleaseKey,
  pointer: PointerSequence,
) {
  const gesture = secondaryGestures.get(key);
  if (
    !platform.os.mac ||
    pointer.pointerType !== "mouse" ||
    !gesture ||
    gesture.opening.pointerId !== pointer.pointerId
  ) {
    return undefined;
  }
  secondaryGestures.delete(key);
  return gesture;
}

export function takeNativeContextMenuSecondaryRelease(
  key: ReleaseKey,
  pointer: SecondaryPointer,
) {
  if (pointer.button !== 2) {
    return false;
  }
  const gesture = cancelNativeContextMenuSecondaryGesture(key, pointer);
  if (
    !gesture ||
    !gesture.root.select("open") ||
    gesture.root.context.openEvent !== gesture.opening ||
    (gesture.capturedRelease !== undefined && gesture.capturedRelease !== pointer) ||
    !Number.isFinite(pointer.clientX) ||
    !Number.isFinite(pointer.clientY)
  ) {
    return false;
  }
  return Math.abs(pointer.clientX - gesture.opening.clientX) > 1 ||
    Math.abs(pointer.clientY - gesture.opening.clientY) > 1;
}

export function allowsNativeContextMenuOutsidePress(context: ContextMenuRootContext | undefined) {
  return !context || Date.now() >= (outsidePressDeadlines.get(context.actionsRef) ?? 0);
}

export function useNativeContextMenuTrigger(
  store: MenuStore<unknown>,
  context: ContextMenuRootContext,
  disabled: boolean,
) {
  const triggerRef = React.useRef<HTMLDivElement>(null);
  const releaseKey = context.allowMouseUpTriggerRef;
  const destination = React.useContext(NativePortalDestinationContext);
  const pendingRelease = React.useRef<{
    opening: SecondaryPointer;
    forget: () => void;
  } | undefined>(undefined);
  React.useEffect(() => () => {
    pendingRelease.current?.forget();
    if (secondaryGestures.get(releaseKey)?.owner === triggerRef) {
      secondaryGestures.delete(releaseKey);
    }
  }, [destination, releaseKey]);

  const canceledTouch = React.useRef(false);
  const open = store.useState("open");
  const popupId = store.useState("popupId");
  const activate = useStableCallback(
    (
      event: React.SyntheticEvent,
      x: number,
      y: number,
      longPress = false,
      secondaryOpening?: SecondaryPointer,
    ) => {
      if (disabled || isNativeEventPrevented(event)) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (longPress) {
        outsidePressDeadlines.set(context.actionsRef, Date.now() + outsidePressDelay);
      } else {
        outsidePressDeadlines.delete(context.actionsRef);
      }
      pendingRelease.current?.forget();
      pendingRelease.current = undefined;
      if (destination && secondaryOpening?.pointerType === "mouse") {
        const deadline = Date.now() + outsidePressDelay;
        const forget = destination.watchPointerRelease(secondaryOpening, (release, owner) => {
          // The modal backdrop belongs to the portal but sits outside its menu content.
          const onOwnBackdrop = owner === store && isNativeBackdropEvent(release.nativeEvent);
          if (!triggerRef.current || !store.select("open") || store.context.openEvent !== secondaryOpening ||
              Date.now() < deadline || (!onOwnBackdrop && nativeOverlayOwnsStore(store, owner))) return;
          context.actionsRef.current?.setOpen(false, createChangeEventDetails(
            REASONS.cancelOpen, release.nativeEvent as unknown as MouseEvent,
          ));
        }, (release) => {
          // A later contact can reuse the pointer ID after a release over bare content or the backdrop.
          const gesture = secondaryGestures.get(releaseKey);
          if (gesture?.opening === secondaryOpening) {
            gesture.capturedRelease = release ?? null;
          }
        });
        pendingRelease.current = { opening: secondaryOpening, forget };
      }
      secondaryGestures.delete(releaseKey);
      if (
        platform.os.mac &&
        secondaryOpening?.pointerType === "mouse" &&
        Number.isFinite(secondaryOpening.pointerId) &&
        Number.isFinite(x) &&
        Number.isFinite(y)
      ) {
        secondaryGestures.set(releaseKey, { root: store, owner: triggerRef, opening: secondaryOpening });
      }
      releaseKey.current = false;
      context.initialCursorPointRef.current = { x, y };
      context.setAnchor(nativeMenuAnchor(x, y, longPress ? 10 : 0));
      context.actionsRef.current?.setOpen(
        true,
        createChangeEventDetails(
          REASONS.triggerPress,
          event.nativeEvent as MouseEvent,
          triggerRef.current ?? undefined,
        ),
      );
    },
  );

  return {
    triggerRef,
    triggerProps: {
      "aria-haspopup": "menu",
      "aria-expanded": open,
      "aria-controls": open ? popupId : undefined,
      "aria-disabled": disabled || undefined,
      delayLongPress: 500,
      onTouchStart(event: GestureResponderEvent) {
        canceledTouch.current = event.nativeEvent.touches.length > 1;
      },
      onTouchMove(event: GestureResponderEvent) {
        if (event.nativeEvent.touches.length > 1) canceledTouch.current = true;
      },
      onLongPress(event: GestureResponderEvent) {
        if (canceledTouch.current || (event.nativeEvent.touches?.length ?? 0) > 1) return;
        // A held secondary mouse button also arrives as a long press. Its pointer-down already
        // opened this menu, and reactivating here would discard the release it is waiting for.
        const opening = pendingRelease.current?.opening;
        if (opening && destination?.hasPointerRelease(opening)) return;
        const { pageX = 0, pageY = 0 } = event.nativeEvent;
        activate(event, pageX, pageY, true);
      },
      onPointerDown(event: PointerEvent) {
        const pointer = event.nativeEvent;
        cancelNativeContextMenuSecondaryGesture(releaseKey, pointer);
        if (pointer.button === 2) {
          activate(event, pointer.clientX, pointer.clientY, false, pointer);
        }
      },
      onPointerUp(event: PointerEvent) {
        if (event.nativeEvent.button === 2) {
          cancelNativeContextMenuSecondaryGesture(releaseKey, event.nativeEvent);
        }
      },
      onPointerCancel(event: PointerEvent) {
        cancelNativeContextMenuSecondaryGesture(releaseKey, event.nativeEvent);
      },
      onContextMenu(event: React.MouseEvent) {
        const opening = pendingRelease.current?.opening;
        if (event.button === 2 && opening && store.context.openEvent === opening &&
            destination?.hasPointerRelease(opening)) {
          // The secondary pointer-down already opened this menu and owns its release deadline.
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        activate(event, event.clientX ?? event.nativeEvent.clientX ?? 0,
          event.clientY ?? event.nativeEvent.clientY ?? 0);
      },
      onKeyDown(event: React.KeyboardEvent) {
        const key = event.key ?? event.nativeEvent.key;
        if (
          key === "ContextMenu" ||
          (key === "F10" && (event.shiftKey ?? event.nativeEvent.shiftKey))
        ) {
          activate(event, 0, 0);
        }
      },
      focusable: !disabled,
    },
  };
}
`,
);
