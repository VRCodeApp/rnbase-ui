import { requireNode, definePatch } from "#patch";

import { createMenusEdits } from "#menus";
export default definePatch({
  native: (root, file) => {
    const { edits, kind, find, replace, importFrom, removeImports, after, method } =
      createMenusEdits(root, file);
    after(
      importFrom("../../internals/useRenderElement"),
      "\nimport { getContextMenuMouseTime, useNativeMenuDefaultInitialFocus } from '../utils/nativeMenuHardware.native';\nimport { hasNativeHardwareMenu, NativePopupTabContext, NativePopupViewFocusContext, nativeHardwareMenuTag } from '../../internals/NativeHardwareKeyScope.native';\nimport { landInNativeMenuSubmenu, leaveNativeMenuSubmenu, useNativeMenuHoverBoundary } from '../utils/useNativeMenuHoverBoundary.native';\nimport { getNativeDismissalStore } from '../../utils/popups/portal/NativeOverlayLayer.native';\nimport { NativePortalDestinationContext } from '../../utils/popups/portal/NativePortalHost.native';\nimport { isNativeMenuPrimaryPress } from '../utils/useNativeMenuOpenMethod.native';",
    );
    edits.push(
      importFrom("../../internals/useOpenChangeComplete").replace(
        "import { useNativePopupEnter, type NativeAnimation } from '../../internals/useNativeAnimation.native';",
      ),
    );
    const rest = kind("rest_pattern", (node) => node.text() === "...elementProps", "popup props");
    edits.push(rest.replace("onEnter, accessible, ...elementProps"));
    replace(
      "useOpenChangeComplete($OPTIONS);",
      `// A closed or removed popup no longer holds the mouse.
  React.useEffect(() => () => leaveNativeMenuSubmenu(store), [open, store]);

  // Latch the starting phase for this opening so the registered animation
  // can outlive the one-frame style hook.
  const [animateEntry, setAnimateEntry] = React.useState(false);
  if (!open && animateEntry) setAnimateEntry(false);
  if (open && transitionStatus === 'starting' && !animateEntry) setAnimateEntry(true);
  useNativePopupEnter(
    open,
    store.context.popupRef,
    onEnter,
    () => store.context.onOpenChangeComplete?.(true),
    animateEntry,
    store.useStateSetter('nativeEntryPending'),
  );`,
    );
    after(
      kind(
        "property_signature",
        (node) => node.field("name")?.text() === "finalFocus",
        "finalFocus",
      ),
      `;
  /**
   * Runs an entry animation when this popup opens. Call complete when it finishes,
   * and return a cleanup to stop it if the popup closes or the callback changes.
   */
  onEnter?: NativeAnimation | undefined`,
    );
    const manager = kind(
      "jsx_opening_element",
      (node) => node.field("name")?.text() === "FloatingFocusManager",
      "Menu FocusManager",
    );
    after(
      requireNode(manager.field("name"), "name"),
      `
      contextMenuPointerTime={isContextMenu ? getContextMenuMouseTime(store.context.openEvent) : undefined}
      contextMenuPopupRef={isContextMenu ? store.context.popupRef : undefined}
      retainedEscapeStore={parent.type === undefined && finalFocus === undefined && (virtualFocus || !modal) ? store : undefined}
      retainedEscapeEditor={virtualFocus ? store.context.virtualFocusRef : undefined}
      preserveFocusOnFocusOut={
        virtualFocus ? finalFocus === undefined : Platform.OS === 'android' && parent.type !== 'context-menu'
      }
      restoreFocusOnTabClose={Platform.OS === 'android' && !virtualFocus && parent.type !== 'context-menu'}
      restoreOnUnmount={
        (parent.type === undefined && (Platform.OS === 'android' || activeTriggerElement == null)) ||
        (hasNativeHardwareMenu && Boolean(store.context.virtualFocusRef))
      }`,
    );
    replace(
      "finalFocus ?? dynamicReturnFocus ?? returnFocus",
      "finalFocus ?? (lastOpenChangeReason === REASONS.siblingOpen ? false : nativeReturnFocus ?? returnFocus)",
    );
    after(
      find(
        "const dynamicReturnFocus = submenuRootContext?.getReturnElement ?? parentVirtualFocusRef;",
      ),
      `
  const nativeReturnFocus = parent.type === 'menu' && dynamicReturnFocus
    ? () => {
        // A tree close can retain the parent's popup while its input is already leaving.
        if (!parent.store.select('open')) {
          return false;
        }
        const target = typeof dynamicReturnFocus === 'function'
          ? dynamicReturnFocus()
          : dynamicReturnFocus.current;
        if (!virtualFocus) {
          return target;
        }
        const focused = currentNativeFocus();
        const popup = store.context.popupRef.current;
        if (focused && focused !== target && focused !== popup && !popup?.contains?.(focused)) {
          return false;
        }
        return target;
      }
    : dynamicReturnFocus;`,
    );
    after(
      find("const isContextMenu = parent.type === 'context-menu';"),
      `
  const secondaryContextPress = isContextMenu && (store.context.openEvent as MouseEvent | undefined)?.button === 2;
  const focusPopupOnPointerOpen = secondaryContextPress ||
    ((parent.type === undefined || parent.type === 'menubar') && openMethod === 'mouse');
  const focusMenuOnInitialOpen = !virtualFocus && parent.type === undefined &&
    openMethod === null && initialFocusProp === undefined;
  const destination = React.useContext(NativePortalDestinationContext);
  const focusPopupView = React.useContext(NativePopupViewFocusContext);
  React.useLayoutEffect(() => {
    const opening = store.context.openEvent;
    if (Platform.OS !== 'android' || !open || parent.type !== undefined || virtualFocus ||
        initialFocusProp !== undefined || listElement || !activeTriggerElement ||
        !destination || !focusPopupView || !opening || !isNativeMenuPrimaryPress(opening)) return;
    // A held press can focus an item for drag selection. If the same press ends on
    // its trigger, the ordinary click leaves focus on the popup instead.
    return destination.watchPointerRelease(opening, (event) => {
      const popup = store.context.popupRef.current;
      const target = event.target as unknown as Node;
      const owner = getNativeDismissalStore();
      if (!popup || !store.select('open') || store.context.openEvent !== opening ||
          store.select('activeTriggerElement') !== activeTriggerElement || store.select('listElement') ||
          store.select('activeIndex') === null || (owner && owner !== store) ||
          (target !== activeTriggerElement && !activeTriggerElement.contains?.(target))) return;
      const focused = getNativeFocusTarget(focusScope?.current.focused) ?? TextInput.State.currentlyFocusedInput();
      if (focused && focused !== activeTriggerElement && focused !== popup && !popup.contains?.(focused)) return;
      if (focusPopupView(popup)) {
        // The pending initial-item command also checks activeIndex before it runs.
        store.setActiveIndex(null, REASONS.none);
      }
    });
  }, [activeTriggerElement, destination, focusPopupView, focusScope, initialFocusProp,
      listElement, open, parent.type, store, virtualFocus]);`,
    );
    replace(
      "initialFocusProp === undefined && listElement && parent.type !== 'menu'",
      "initialFocusProp === undefined && (listElement || focusPopupOnPointerOpen || focusMenuOnInitialOpen) && parent.type !== 'menu'",
    );
    replace(
      "return listElement;",
      "return store.select('listElement') ?? store.context.popupRef.current;",
    );
    const popupKeys = method("onKeyDown", "submenuRootContext?.onPopupKeyDown?.(event)");
    const startPos = popupKeys.range().start.index;
    edits.push({
      startPos,
      endPos: startPos,
      insertedText:
        "focusable: (focusPopupOnPointerOpen || focusMenuOnInitialOpen) && !listElement ? true : undefined,\n        ",
    });
    after(
      find("const listElement = store.useState('listElement');"),
      `
  const tabBoundary = React.useContext(NativePopupTabContext);
  const popupElement = store.useState('popupElement');
  const modal = store.useState('modal');
  const controlled = store.state.openProp !== undefined &&
    lastOpenChangeReason !== REASONS.triggerHover;
  React.useLayoutEffect(() => {
    if (!tabBoundary || !open || modal || disabled || virtualFocus || parent.type !== undefined) return;
    const popupTag = nativeHardwareMenuTag(popupElement);
    const triggerTag = nativeHardwareMenuTag(activeTriggerElement);
    if (popupTag == null || triggerTag == null) return;
    return tabBoundary.register({
      popupTag,
      triggerTag,
      backwardOnly: true,
      resolveCommittedOrder: controlled,
      onTab(event, moveFocus, controlledExit) {
        const owner = getNativeDismissalStore();
        if (!store.select('open') || (owner && owner !== store)) return;
        const details = createChangeEventDetails(REASONS.focusOut, event as KeyboardEvent);
        store.setOpen(false, details);
        if (controlledExit && !details.isCanceled) {
          requestAnimationFrame(() => {
            if (!store.select('open') && store.select('lastOpenChangeReason') === REASONS.focusOut) moveFocus();
          });
        }
      },
    });
  }, [activeTriggerElement, controlled, disabled, modal, open, parent.type, popupElement, store, tabBoundary, virtualFocus]);

  useNativeMenuDefaultInitialFocus(
    store,
    // A hover opening leaves focus on the popup, with no row highlighted.
    initialFocusProp === true ||
      (initialFocusProp === undefined && lastOpenChangeReason !== REASONS.triggerHover),
    parent.type === undefined && openMethod === null && initialFocusProp === undefined,
  );`,
    );
    after(
      importFrom("../../internals/useRenderElement"),
      "\nimport { nativeListHost, useNativeListViewport } from '../../utils/popups/viewport/nativeListViewport.native';",
    );
    after(
      importFrom("react"),
      `
import { Platform, TextInput } from 'react-native';
import { isNativeReleaseLeave } from '../../utils/popups/portal/nativeReleaseLeave.native';
import { refocusOwner } from '../../filter-dropdown/utils/refocusOwner';
import { nativeMenuHoverParents } from '../input/nativeMenuInput.native';
import { getNativeFocusTarget, NativeOverlayFocusContext } from '../../utils/popups/focus/NativeOverlayFocusContext.native';`,
    );
    after(
      find("const listElement = store.useState('listElement');"),
      `
  const viewport = useNativeListViewport(store, true);
  const focusScope = React.useContext(NativeOverlayFocusContext);
  const hoverBoundary = useNativeMenuHoverBoundary(store);
  const pointerEvents = (elementProps as { pointerEvents?: string }).pointerEvents;
  // RN box-none excludes this surface while still admitting the originating row.
  const scopedPointerEvents = hoverBoundary == null ? undefined
    : pointerEvents === 'box-only' ? 'none'
    : pointerEvents == null || pointerEvents === 'auto' ? 'box-none'
    : pointerEvents;`,
    );
    after(
      find("const isContextMenu = parent.type === 'context-menu';"),
      `
  function currentNativeFocus() {
    return (getNativeFocusTarget(focusScope?.current.focused) ??
      TextInput.State.currentlyFocusedInput()) as unknown as HTMLElement | null;
  }

  function focusHoveredFilterInput(event: React.PointerEvent<HTMLDivElement>) {
    if (!open || !virtualFocus || event.nativeEvent.pointerType !== 'mouse') {
      return;
    }
    const input = store.context.virtualFocusRef?.current;
    const popup = store.context.popupRef.current;
    const target = event.target as Node | null;
    if (!input || !popup ||
        (target !== popup && (typeof target !== 'object' || !popup.contains?.(target)))) {
      return;
    }
    const focused = currentNativeFocus();
    if (focused === input || popup.contains?.(focused)) {
      return;
    }
    if (focused && nativeMenuHoverParents.get(focused) === store) {
      refocusOwner(input);
    } else if (parent.type === 'menu' && lastOpenChangeReason === REASONS.triggerHover) {
      nativeMenuHoverParents.set(input, parent.store);
      refocusOwner(input);
    }
  }`,
    );
    const render = find("useRenderElement('div', componentProps, $OPTIONS)");
    const tag = requireNode(render.field("arguments"), "arguments")
      .children()
      .find((node) => node.is("string"))!;
    edits.push(tag.replace("nativeListHost(style)"));
    replace(
      "[forwardedRef, store.context.popupRef, setPopupElement, registerIdRef]",
      "[forwardedRef, store.context.popupRef, setPopupElement, registerIdRef, viewport.ref]",
    );
    const hover = find("useHoverPopupInteraction(store, $$$ARGS);");
    edits.push(hover.replace(`const nativeHoverProps = ${hover.text()}`));
    const props = kind(
      "identifier",
      (node) => node.text() === "popupProps" && node.parent()?.is("array") === true,
      "popup render props",
    );
    edits.push(
      props.replace(
        `viewport.props, popupProps, nativeHoverProps, {
          // The popup uses Pressable for pointer handling. On iOS, let its rows
          // expose their own labels and checked values by default.
          accessible: accessible ?? (Platform.OS === 'ios' ? false : undefined),
          onPointerMove: focusHoveredFilterInput,
          onPointerEnter(event: React.PointerEvent) {
            const { pointerType } = event.nativeEvent;
            if (pointerType === 'mouse' || pointerType === 'pen') landInNativeMenuSubmenu(store);
          },
          onPointerLeave(event) {
            if (isNativeReleaseLeave(event)) return;
            leaveNativeMenuSubmenu(store);
          },
        }`,
      ),
    );
    const elementProps = kind(
      "identifier",
      (node) => node.text() === "elementProps" && node.parent()?.is("array") === true,
      "popup consumer host props",
    );
    after(
      elementProps,
      ", scopedPointerEvents === undefined ? undefined : { pointerEvents: scopedPointerEvents }",
    );
    replace(
      "const activeTriggerId = store.useState('activeTriggerId');",
      "const activeTriggerId = store.useState('activeTriggerLabelId');",
    );
    replace(
      "resolvePopupLabel(componentProps, activeTriggerElement, activeTriggerId)",
      "resolvePopupLabel(componentProps, null, activeTriggerId)",
    );
    replace("getDisabledMountTransitionStyles(transitionStatus)", "undefined");
    removeImports("../../internals/getDisabledMountTransitionStyles");
    return root.commitEdits(edits);
  },
});
