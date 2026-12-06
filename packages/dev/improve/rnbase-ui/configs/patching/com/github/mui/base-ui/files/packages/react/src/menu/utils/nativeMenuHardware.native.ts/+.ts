import { createModule } from "#patch";

export default createModule(
  "Move real Android focus between registered menu rows and restore it on dismissal.",
  `import * as React from "react";
import {
  focusNativeHardwareMenuTarget,
  focusNativeMenuTabTarget,
  hasNativeContextMenuTab,
  hasNativeHardwareMenu,
  hasNativeMenuTab,
  nativeHardwareMenuTag,
  type NativeHardwareKey,
  type NativeHardwareMenuTarget,
} from "../../internals/NativeHardwareKeyScope.native";
import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { nativeKeyboardEvent } from "../../internals/nativeKeyboardEvent.native";
import { REASONS } from "../../internals/reasons";
import {
  isCrossOrientationCloseKey,
  isCrossOrientationOpenKey,
  isMainOrientationKey,
  type UseListNavigationProps,
} from "../../utils/popups/interactions/useListNavigation";
import { isElementVisible } from "../../internals/composite/listIndex";
import { nativePopupItemMetadata } from "../../utils/popups/interactions/nativePopupItemMetadata.native";
import type { NativePortalMenuHardware } from "../../utils/popups/portal/FloatingPortal.native";
import type { MenuStore } from "../store/MenuStore";

interface MenuItemRegistration {
  nativeDisabled: boolean;
  opensSubmenu: boolean;
  activate(event: React.SyntheticEvent, pressType?: "mouse" | "keyboard"): void;
  keyDown(event: React.KeyboardEvent): boolean;
}

export const nativeMenuItems = new WeakMap<Element, MenuItemRegistration>();

const directions = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"] as const;
type Orientation = UseListNavigationProps["orientation"];

function createMenuHardwareState() {
  const listeners = new Set<() => void>();
  return {
    revision: 0,
    initial: true,
    requested: null as number | null,
    listKeyDown: undefined as React.KeyboardEventHandler<HTMLElement> | undefined,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    snapshot() {
      return this.revision;
    },
    refresh() {
      this.revision += 1;
      listeners.forEach((listener) => listener());
    },
  };
}

const states = new WeakMap<object, ReturnType<typeof createMenuHardwareState>>();

export function nativeMenuHardwareState(store: object) {
  let state = states.get(store);
  if (!state) {
    state = createMenuHardwareState();
    states.set(store, state);
  }
  return state;
}

export function useNativeMenuDefaultInitialFocus(
  store: MenuStore<unknown>,
  enabled: boolean,
  preferList: boolean,
) {
  React.useLayoutEffect(() => {
    const state = nativeMenuHardwareState(store);
    // The list ref attaches before this effect, even on the initial open commit.
    state.initial = enabled && !(preferList && store.select("listElement"));
    return () => {
      state.initial = true;
    };
  }, [enabled, preferList, store]);
}

export function menuOpeningKeys(orientation: Orientation) {
  return directions.filter((key) => isMainOrientationKey(key, orientation));
}

export function isDisabledNativeMenuItem(item: HTMLElement | null | undefined) {
  if (!item) {
    return true;
  }
  const metadata = nativePopupItemMetadata.get(item);
  return metadata?.disabled === true || !isElementVisible(item);
}

export function isUnavailableNativeMenuItem(item: HTMLElement | null | undefined) {
  return !item || nativeMenuItems.get(item)?.nativeDisabled === true ||
    !isElementVisible(item);
}

export function requestNativeMenuItemFocus(
  store: MenuStore<unknown>,
  index: number | null,
  event?: React.SyntheticEvent,
) {
  const state = nativeMenuHardwareState(store);
  if (index == null || (!event && !state.initial) || (event && event.type !== "keydown")) {
    return;
  }
  // Dispatch while handling the key if the target is already bound. A delayed command can
  // overwrite a later focus move to another control inside the popup.
  if (event && focusNativeHardwareMenuTarget(store.context.itemDomElements.current[index])) {
    state.requested = null;
    return;
  }
  state.requested = index;
  state.refresh();
}

export function useNativeMenuListKeyDown(
  store: MenuStore<unknown>,
  handler: React.KeyboardEventHandler<HTMLElement> | undefined,
) {
  React.useLayoutEffect(() => {
    if (!hasNativeHardwareMenu || !handler) {
      return undefined;
    }
    const state = nativeMenuHardwareState(store);
    state.listKeyDown = handler;
    return () => {
      if (state.listKeyDown === handler) state.listKeyDown = undefined;
    };
  }, [handler, store]);
}

export function getContextMenuMouseTime(event: unknown) {
  const mouse = event as { button?: number; pointerType?: string; timestamp?: number } | undefined;
  return mouse?.button === 2 && mouse.pointerType === "mouse" && typeof mouse.timestamp === "number"
    ? mouse.timestamp
    : undefined;
}

export function useNativeMenuPortalHardware(
  store: MenuStore<unknown>,
  enabled: boolean,
  orientation: Orientation,
  rtl: boolean,
  virtualFocus: boolean,
): NativePortalMenuHardware | undefined {
  const state = nativeMenuHardwareState(store);
  const revision = React.useSyncExternalStore(state.subscribe, () => state.snapshot(), () => 0);
  const parent = store.useState("parent");
  const open = store.useState("open");
  const popup = store.useState("popupElement");
  const list = store.useState("listElement");
  const anchor = store.useState("activeTriggerElement");
  let ancestor = parent;
  let rootStore = store;
  while (ancestor.type === "menu") {
    rootStore = ancestor.store;
    ancestor = rootStore.select("parent");
  }
  const rootAnchor = rootStore.useState("activeTriggerElement");
  const menubarOrientation = ancestor.type === "menubar" ? ancestor.context.orientation : undefined;
  const contextMenu = parent.type === "context-menu" && hasNativeContextMenuTab &&
    getContextMenuMouseTime(store.context.openEvent) !== undefined;
  const hardware = hasNativeHardwareMenu && !virtualFocus && enabled && open && (parent.type !== "context-menu" || contextMenu);
  const tabTag = hasNativeMenuTab && (parent.type === undefined || parent.type === "menu")
    ? nativeHardwareMenuTag(anchor)
    : contextMenu ? nativeHardwareMenuTag(popup) : null;
  const targets = React.useMemo(() => {
    if (!hardware) return [];
    const keys: readonly NativeHardwareKey[] = contextMenu ? ["Tab"] : [
      ...menuOpeningKeys(orientation),
      "Home",
      "End",
      "Typeahead",
      ...(tabTag == null ? [] : ["Tab" as const]),
      ...(menubarOrientation ? menuOpeningKeys(menubarOrientation) : []),
      ...directions.filter(
        (key) => parent.type === "menu" && isCrossOrientationCloseKey(key, orientation, rtl, false),
      ),
    ];
    const itemKeys: readonly NativeHardwareKey[] = contextMenu ? keys : [...keys, "MenuItem+Space"];
    const rows = store.context.itemDomElements.current.flatMap((element): NativeHardwareMenuTarget[] => {
      const item = element && nativeMenuItems.get(element);
      if (!element || !item || isUnavailableNativeMenuItem(element)) return [];
      const tag = nativeHardwareMenuTag(element);
      if (tag == null) return [];
      return [
        {
          element,
          tag,
          keys: item.opensSubmenu && !contextMenu
            ? [
                ...itemKeys,
                ...directions.filter((key) => isCrossOrientationOpenKey(key, orientation, rtl)),
              ]
            : itemKeys,
        },
      ];
    });
    const contentKeys: NativeHardwareKey[] = [];
    if (!contextMenu && rows.length > 0) {
      if (isMainOrientationKey("ArrowUp", orientation)) contentKeys.push("MenuContentVertical");
      if (isMainOrientationKey("ArrowRight", orientation)) contentKeys.push("MenuContentHorizontal");
    }
    const boundary = list ?? popup;
    for (const element of new Set([boundary, popup])) {
      const tag = nativeHardwareMenuTag(element);
      const boundaryKeys = element === boundary && parent.type !== "menu" ? [...keys, ...contentKeys] : contentKeys;
      if (element && tag != null && boundaryKeys.length) rows.push({ element, tag, keys: boundaryKeys });
    }
    return rows;
    // The registry updates in batches independently of the root's active index.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contextMenu, hardware, list, menubarOrientation, orientation, parent.type, popup, revision, rtl, store, tabTag]);

  React.useLayoutEffect(() => {
    if (!hardware) {
      state.requested = null;
      return undefined;
    }
    const index = state.requested;
    const target = index == null ? null : store.context.itemDomElements.current[index];
    if (!target || !targets.some((entry) => entry.element === target)) return undefined;
    let frame: number;
    let remainingFrames = 3;
    function focusWhenRegistered() {
      if (state.requested !== index || target?.isConnected === false || !store.select("open")) {
        return;
      }
      // The highlight can clear when focus moves into a submenu before this frame.
      if (store.select("activeIndex") !== index) {
        state.requested = null;
        return;
      }
      if (focusNativeHardwareMenuTarget(target)) {
        state.requested = null;
      } else if (remainingFrames > 0) {
        remainingFrames -= 1;
        frame = requestAnimationFrame(focusWhenRegistered);
      }
    }
    frame = requestAnimationFrame(focusWhenRegistered);
    return () => cancelAnimationFrame(frame);
  }, [hardware, state, store, targets]);

  if (virtualFocus && enabled && open && hasNativeMenuTab && ancestor.type === undefined) {
    const tag = nativeHardwareMenuTag(rootAnchor);
    if (tag != null && popup) {
      // The editor owns the virtual rows. Other controls in this popup retain their Tab stops.
      const filterExcludedTags = [popup, list, ...store.context.itemDomElements.current]
        .flatMap((element) => nativeHardwareMenuTag(element) ?? []);
      return { targets: [], tabAnchor: { tag, backwardOnly: true, filterExcludedTags }, onKeyDown: (event) => event };
    }
  }
  if (!hardware) return undefined;
  return {
    targets,
    tabAnchor: tabTag == null ? undefined : { tag: tabTag, backwardOnly: parent.type === "menu", contextMenu },
    onKeyDown(event, tag) {
      const target = targets.find((entry) => entry.tag === tag)?.element;
      if (!target) return event;
      const itemEvent = nativeKeyboardEvent(event, event.key, target, target);
      if (nativeMenuItems.get(target)?.keyDown(itemEvent)) return null;
      const destination = (event.nativeEvent as KeyboardEvent & { menuTabTarget?: number }).menuTabTarget;
      if (event.key === "Tab" && tabTag != null && anchor && destination != null) {
        const details = createChangeEventDetails(REASONS.focusOut, event.nativeEvent);
        store.setOpen(false, details);
        if (!details.isCanceled) {
          const move = () => focusNativeMenuTabTarget(anchor, tag, destination);
          if (event.shiftKey || !store.select("open")) {
            move();
          } else {
            // A controlled owner can commit during the same key's React update.
            requestAnimationFrame(() => {
              if (!store.select("open") && store.select("lastOpenChangeReason") === REASONS.focusOut) {
                move();
              }
            });
          }
        }
        return null;
      }
      const list = store.state.listElement;
      const listEvent = nativeKeyboardEvent(itemEvent, event.key, target, list ?? target);
      state.listKeyDown?.(listEvent);
      return isNativeEventPrevented(listEvent) || listEvent.isPropagationStopped()
        ? null
        : itemEvent;
    },
  };
}
`,
);
