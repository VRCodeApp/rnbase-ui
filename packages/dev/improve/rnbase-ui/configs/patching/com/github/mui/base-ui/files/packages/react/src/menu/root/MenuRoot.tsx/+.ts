import { definePatch } from "#patch";

import { createMenusEdits } from "#menus";
export default definePatch({
  native: (root, file) => {
    const { edits, kind, find, replace, importFrom, removeImports, after, variable, prop, method } =
      createMenusEdits(root, file);
    edits.push(
      importFrom("../../utils/popups/interactions/useOpenInteractionType").replace(
        "import { hasNativeMenuHeldOpening, isNativeMenuPrimaryPress, useNativeMenuOpenMethod as useOpenInteractionType } from '../utils/useNativeMenuOpenMethod.native';\nimport { isMouseInNativeMenuSubmenu } from '../utils/useNativeMenuHoverBoundary.native';",
      ),
    );
    replace(
      "const { openMethod, triggerProps: interactionTypeProps } = useOpenInteractionType(open);",
      `const { openMethod: interactionOpenMethod, triggerProps: interactionTypeProps } = useOpenInteractionType(open);
  const openMethod =
    open && isNativeMenuPrimaryPress(store.context.openEvent) ? 'mouse' : interactionOpenMethod;`,
    );
    after(
      importFrom("../../utils/popups/interactions/useOpenInteractionType"),
      "\nimport { useSettledNativeMenuHighlight } from '../utils/useSettledNativeMenuHighlight.native';",
    );
    after(
      variable("runOnceAnimationsFinish"),
      "\n  const nativeEntryPending = store.useState('nativeEntryPending');",
    );
    replace(
      "if (transitionStatus !== undefined) { return undefined; }",
      "if (transitionStatus !== undefined || nativeEntryPending) { return undefined; }",
    );
    replace(
      "[seededInstantType, open, transitionStatus, runOnceAnimationsFinish, store]",
      "[seededInstantType, open, transitionStatus, nativeEntryPending, runOnceAnimationsFinish, store]",
    );
    after(
      importFrom("../../utils/popups/interactions/useListNavigation"),
      `
import { isCrossOrientationCloseKey, isCrossOrientationOpenKey, isMainOrientationKey, isMainOrientationToEndKey } from '../../utils/popups/interactions/useListNavigation';
import { getMaxListIndex, getMinListIndex } from '../../internals/composite/listIndex';
import { isNativeEventPrevented } from '../../internals/nativeEventPrevented.native';
import { moveHighlightFrom } from '../filter-root/moveHighlightFrom';
import { stopEvent } from '../../utils/popups/event';`,
    );
    after(
      importFrom("../../internals/reasons"),
      `
import { refreshNativeListViewport } from '../../utils/popups/viewport/nativeListViewport.native';
import { setNativeListPointerHighlight, useNativeListHighlightScroll } from '../../utils/popups/viewport/useNativeListHighlightScroll.native';
import { focusNativeHardwareMenuTarget, hasNativeHardwareMenu, nativeHardwareMenuTag } from '../../internals/NativeHardwareKeyScope.native';
import { nativePortalContains, useAcceptedNativePortalFocusOut } from '../../utils/popups/portal/NativePortalHost.native';
import { nativeOverlayOwnsStore } from '../../utils/popups/portal/NativeOverlayLayer.native';
import { isDisabledNativeMenuItem, isUnavailableNativeMenuItem, nativeMenuHardwareState, requestNativeMenuItemFocus } from '../utils/nativeMenuHardware.native';
import { allowsNativeContextMenuOutsidePress } from '../../context-menu/trigger/useNativeContextMenuTrigger.native';`,
    );
    after(
      find("const activeIndex = store.useState('activeIndex');"),
      `
  useNativeListHighlightScroll(store, open, activeIndex, () => ({
    list: store.state.listElement ?? store.context.popupRef.current,
    boundary: store.context.popupRef.current,
    input: store.context.virtualFocusRef?.current ?? null,
    item: store.context.itemDomElements.current[store.state.activeIndex ?? -1] ?? null,
  }));
  useAcceptedNativePortalFocusOut(
    store,
    !disabled && parent.type !== 'context-menu',
    (target) => [
      store.context.popupRef.current,
      store.context.virtualFocusRef?.current,
      store.select('positionerElement'),
      store.select('activeTriggerElement'),
    ].some((element) => nativePortalContains(element, target)),
    // A hover submenu can hand focus back to the parent input while its pointer session stays open.
    (owner) => parent.type === 'menu' &&
      store.select('lastOpenChangeReason') === REASONS.triggerHover &&
      nativeOverlayOwnsStore(parent.store, owner),
  );`,
    );
    after(
      variable("syncHighlightedItem"),
      "\n  const syncHighlightedItem = useSettledNativeMenuHighlight(store, virtualFocus, flushHighlightedItem);",
    );
    const highlightSync = kind(
      "variable_declarator",
      (node) => node.field("name").text() === "syncHighlightedItem",
      "highlight sync declaration",
    );
    edits.push(highlightSync.field("name").replace("flushHighlightedItem"));
    after(
      find("const direction = useDirection();"),
      `
  const pointerHighlightedItem = React.useRef<HTMLElement | undefined>(undefined);
  const focusedItemRef = React.useRef<HTMLElement | null>(null);
  const onPlainItemPointerLeave = useStableCallback((item: HTMLElement, event: React.PointerEvent) => {
    if (!highlightItemOnHover || item !== pointerHighlightedItem.current) return;
    store.setActiveIndex(null, REASONS.pointer, event.nativeEvent);
    // A mouse that already reached this row's submenu leaves focus with the submenu.
    if (focusedItemRef.current === item && !isMouseInNativeMenuSubmenu(item)) {
      const list = hasNativeHardwareMenu ? store.select('listElement') : null;
      const target = list ?? store.context.popupRef.current;
      // A plain List is a negative Tab stop with its own explicit focus command.
      // A ScrollView or Popup takes focus through the portal's registered tag.
      if (list && !('getNativeScrollRef' in list)) {
        list.focus();
      } else if (!focusNativeHardwareMenuTarget(target, nativeHardwareMenuTag(item))) {
        target?.focus();
      }
    }
  });
  const hardwareMenu = hasNativeHardwareMenu && !disabled && !virtualFocus && (parent.type === undefined || parent.type === 'menu' || parent.type === 'menubar');
  // Keep a programmatically opened menu at its popup when hovering may not select an item.
  // A keyboard opening still enters the list.
  const focusPopupOnMount = openMethod === null && store.context.openEvent == null &&
    ((defaultOpen && openProp === undefined) || (openProp === true && !highlightItemOnHover));
  const focusPopupBeforeItems = hardwareMenu && parent.type === undefined &&
    (focusPopupOnMount || (openMethod === 'mouse' && modalProp === false && openProp !== undefined));
  const hoverChildOfFilteredMenu =
    parent.type === 'menu' && parentVirtualFocus && !virtualFocus && lastOpenChangeReason === REASONS.triggerHover;
  const navigateNativeMenu = useStableCallback((nextActiveIndex: number | null, event?: React.SyntheticEvent) => {
    const reason = typeof event?.type === 'string' ? getHighlightReason(event) : REASONS.none;
    store.setActiveIndex(nextActiveIndex, reason, event?.nativeEvent);
    if (hardwareMenu) requestNativeMenuItemFocus(store, nextActiveIndex, event);
  });`,
    );
    edits.push(
      prop("disabledIndices", "EMPTY_ARRAY").replace(`disabledIndices: (index) => {
      const item = store.context.itemDomElements.current[index];
      // Enter on an enabled item. Once in the list, accessibility-disabled items stay reachable.
      return store.state.activeIndex === null
        ? isDisabledNativeMenuItem(item)
        : isUnavailableNativeMenuItem(item);
    },
    nativeInitialItem: hardwareMenu ? nativeMenuHardwareState(store) : undefined`),
    );
    after(
      prop("elementsRef", "store.context.itemDomElements"),
      ",\n    disabledIndices: (index) => isUnavailableNativeMenuItem(store.context.itemDomElements.current[index])",
    );
    edits.push(
      prop("focusItemOnOpen", "virtualFocus ? keyboardOpen : undefined").replace(
        `focusItemOnOpen: focusPopupBeforeItems ? keyboardOpen :
      !virtualFocus && hasNativeMenuHeldOpening(store)
      // An explicit Menu.List takes pointer-opening focus when its ref attaches.
      ? () => !store.select('listElement')
      : virtualFocus || hoverChildOfFilteredMenu || parent.type === 'menubar' ||
          (parent.type === undefined && openMethod === 'mouse')
        ? keyboardOpen
        : keyboardOpen || undefined`,
      ),
    );
    after(
      kind(
        "shorthand_property_identifier",
        (node) => node.text() === "resetOnPointerLeave",
        "list reset option",
      ),
      ",\n    onItemPointerLeave: virtualFocus ? undefined : onPlainItemPointerLeave",
    );
    edits.push(
      method(
        "onNavigate",
        "store.setActiveIndex(nextActiveIndex, getHighlightReason(event), event?.nativeEvent)",
      ).replace("onNavigate: navigateNativeMenu"),
    );
    after(
      find("const index = store.state.activeIndex;"),
      "\n    if (hardwareMenu) nativeMenuHardwareState(store).refresh();",
    );
    after(
      find("const { highlightReason, highlightEvent } = store.context;"),
      `
    pointerHighlightedItem.current = highlightReason === REASONS.pointer ? item : undefined;
    setNativeListPointerHighlight(store, highlightReason === REASONS.pointer ? item ?? null : null);
    refreshNativeListViewport(store);`,
    );
    edits.push(
      variable("openTriggerProps").replace(
        `const trackTriggerPointer = listNavigation.trigger?.onPointerMove;
  const triggerNavigationKeyDown = useStableCallback((event: React.KeyboardEvent<HTMLElement>) => {
    if (open && !disabled && hoverChildOfFilteredMenu &&
        !isNativeEventPrevented(event) && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
        isCrossOrientationOpenKey(event.key, parentMenuRootContext?.orientation ?? 'vertical', direction === 'rtl')) {
      const items = store.context.itemDomElements;
      const index = getMinListIndex(items, (itemIndex) => isUnavailableNativeMenuItem(items.current[itemIndex]));
      const item = items.current[index];
      if (item) {
        stopEvent(event);
        navigateNativeMenu(index, event);
        if (!hardwareMenu) item.focus();
        return;
      }
    }
    listNavigation.trigger?.onKeyDown?.(event);
  });`,
      ),
    );
    edits.push(
      kind(
        "identifier",
        (node) => node.text() === "openTriggerProps" && node.parent()?.is("arguments") === true,
        "active trigger navigation props",
      ).replace("{ onKeyDown: triggerNavigationKeyDown, onPointerMove: trackTriggerPointer }"),
    );
    replace(
      "[store, typeahead.reference, openTriggerProps, dismiss.reference, interactionTypeProps, open]",
      "[store, typeahead.reference, triggerNavigationKeyDown, trackTriggerPointer, dismiss.reference, interactionTypeProps, open]",
    );
    replace(
      "mergeProps(listNavigation.trigger, dismiss.trigger, interactionTypeProps)",
      "mergeProps({ onKeyDown: triggerNavigationKeyDown, onPointerMove: trackTriggerPointer }, dismiss.trigger, interactionTypeProps)",
    );
    replace(
      "[listNavigation.trigger, dismiss.trigger, interactionTypeProps]",
      "[triggerNavigationKeyDown, trackTriggerPointer, dismiss.trigger, interactionTypeProps]",
    );
    after(
      find("const listNavigation = useListNavigation(store, $OPTIONS);"),
      `
  const popupNavigationKeyDown = useStableCallback((event: React.KeyboardEvent<HTMLElement>) => {
    const native = event.nativeEvent;
    const key = event.key ?? native.key;
    const canNavigate = !disabled && !virtualFocus && store.select('open') && !isNativeEventPrevented(event) &&
        !event.altKey && !native.altKey && !event.ctrlKey && !native.ctrlKey &&
        !event.metaKey && !native.metaKey && !native.isComposing && native.keyCode !== 229;
    const parentMenu = parent.type === 'menu' && parentMenuRootContext?.virtualFocus
      ? parentMenuRootContext
      : null;
    if (canNavigate && parentMenu && isMainOrientationKey(key, parentMenu.orientation) &&
        isCrossOrientationCloseKey(key, orientation, direction === 'rtl', false)) {
      const trigger = store.select('activeTriggerElement');
      listNavigation.floating?.onKeyDown?.(event);
      if (!store.select('open') && trigger) {
        // A native portal does not bubble the closing key to its filtered parent.
        stopEvent(event);
        moveHighlightFrom(parentMenu.store, trigger, event, {
          orientation: parentMenu.orientation,
          rtl: direction === 'rtl',
          loopFocus: parentMenu.loopFocus,
          allowEscape: parentMenu.allowEscape && parentMenu.loopFocus,
        });
      }
      return;
    }
    if (canNavigate && isMainOrientationKey(key, orientation)) {
      const target = event.target as Node | null;
      const popup = store.context.popupRef.current;
      const items = store.context.itemDomElements;
      if (target && popup && (target === popup || popup.contains?.(target)) &&
          !items.current.some((item) => item === target || item?.contains?.(target))) {
        const boundary = isMainOrientationToEndKey(key, orientation, direction === 'rtl')
          ? getMinListIndex
          : getMaxListIndex;
        const index = boundary(items, (itemIndex) => isUnavailableNativeMenuItem(items.current[itemIndex]));
        const item = items.current[index];
        if (item) {
          // A custom popup control can have focus while a menu item stays highlighted.
          // Enter the list at its boundary even if that item is already highlighted.
          const alreadyHighlighted = index === store.select('activeIndex');
          stopEvent(event);
          navigateNativeMenu(index, event);
          if (!hardwareMenu && alreadyHighlighted) item.focus();
          return;
        }
      }
    }
    listNavigation.floating?.onKeyDown?.(event);
  });`,
    );
    edits.push(
      kind(
        "member_expression",
        (node) =>
          node.text() === "listNavigation.floating" && node.parent()?.is("arguments") === true,
        "popup list navigation props",
      ).replace("{ ...listNavigation.floating, onKeyDown: popupNavigationKeyDown }"),
    );
    replace(
      "[parent.type, store, typeahead.floating, listNavigation.floating, dismiss.floating]",
      "[parent.type, store, typeahead.floating, listNavigation.floating, popupNavigationKeyDown, dismiss.floating]",
    );
    replace(
      "const itemProps = listNavigation.item ?? EMPTY_OBJECT;",
      `const onItemFocus = listNavigation.item?.onFocus;
  const onPlainItemFocus = useStableCallback((event: React.FocusEvent<HTMLElement>) => {
    focusedItemRef.current = event.currentTarget;
    onItemFocus?.(event);
  });
  const onPlainItemBlur = useStableCallback((event: React.FocusEvent<HTMLElement>) => {
    if (focusedItemRef.current === event.currentTarget) focusedItemRef.current = null;
  });
  const itemProps = React.useMemo(
    () => ({
      ...listNavigation.item,
      onFocus: virtualFocus ? onItemFocus : onPlainItemFocus,
      onBlur: virtualFocus ? undefined : onPlainItemBlur,
    }),
    [virtualFocus, listNavigation.item, onItemFocus, onPlainItemFocus, onPlainItemBlur],
  );`,
    );
    for (const node of root.findAll<"method_definition">({
      rule: { kind: "method_definition" },
    })) {
      if (node.field("name").text() === "onMouseMove") {
        edits.push(node.field("name").replace("onPointerMove"));
      }
    }
    replace("const allowOutsidePressDismissalRef = React.useRef(parent.type !== 'context-menu');");
    replace("const allowOutsidePressDismissalTimeout = useTimeout();");
    removeImports("@base-ui/utils/useTimeout");
    replace(
      "import { EMPTY_ARRAY, EMPTY_OBJECT } from '@base-ui/utils/empty';",
      "import { EMPTY_OBJECT } from '@base-ui/utils/empty';",
    );
    const outside = method("outsidePress", "allowOutsidePressDismissalRef.current");
    edits.push(
      prop("bubbles", "{ escapeKey: closeParentOnEsc && parent.type === 'menu' }").replace(
        "bubbles: { escapeKey: closeParentOnEsc && parent.type === 'menu', outsidePress: parent.type === 'menu' }",
      ),
    );
    edits.push(
      outside.replace(
        "outsidePress() { return allowsNativeContextMenuOutsidePress(contextMenuContext); }",
      ),
    );
    replace("if (parent.type !== 'context-menu') { return; }");
    replace("if (!open) { allowOutsidePressDismissalTimeout.clear(); $$$BODY }");
    replace("allowOutsidePressDismissalTimeout.start(500, $CALLBACK);");
    replace("[allowOutsidePressDismissalTimeout, open, parent.type, store]", "[open, store]");
    edits.push(
      prop(
        "parentOrientation",
        "parent.type === 'menubar' ? parent.context.orientation : $OTHER",
      ).replace(
        "parentOrientation: parent.type === 'menubar' ? parent.context.orientation : parentMenuStore?.context.orientation",
      ),
    );
    return root.commitEdits(edits);
  },
});
