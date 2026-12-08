import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @floating-ui/utils",
        `import { Platform, StyleSheet, TextInput, useWindowDimensions, type StyleProp, type ViewStyle } from "react-native";

import { useNativePopupEnter, type NativeAnimation } from "../../internals/useNativeAnimation.native";

import { resolveRenderedId } from "../../internals/resolveRenderedId";
import type { BaseUIEvent } from "../../internals/types";

import { useRenderElement } from "../../internals/useRenderElement";

import {
  FloatingFocusManager,
  type NativeOverlayFocus,
} from "../../utils/popups/focus/FloatingFocusManager.native";

import { popupTransitionStateMapping } from "../../utils/popups/popupStateMapping";

import { useSelectFilterImpl } from "../filter-root/SelectFilterContext";
import { useFilterDropdownRootContext } from "../../filter-dropdown/root/FilterDropdownRootContext";

import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";

import { NativePopupArrowRootsContext, NativePopupEscapeRootsContext, nativeHardwareMenuTag } from "../../internals/NativeHardwareKeyScope.native";

import { selectContains, selectItemDisabled, selectPopupContains, useNativeSelectBlurTarget, useNativeSelectTabOptions } from "../utils/nativeSelect.native";

import { COMPOSITE_KEYS } from "../../internals/composite/composite";
import { CompositeRootContext } from "../../internals/composite/root/CompositeRootContext";
import { useToolbarRootContext } from "../../toolbar/root/ToolbarRootContext";
import { NativeOverlayContext } from "../../utils/popups/portal/NativeOverlayLayer.native";
import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";
import { REASONS } from "../../internals/reasons";

import { useSelectPositionerContext } from "../positioner/SelectPositionerContext";`,
      );
      module.remove(
        "import from @base-ui/utils/addEventListener",
        "import from @base-ui/utils/platform",
        "import from @base-ui/utils/useStableCallback",
        "import from @base-ui/utils/owner",
        "import from @base-ui/utils/useIsoLayoutEffect",
        "import from @base-ui/utils/useAnimationFrame",
        "import from @base-ui/utils/useEnhancedClickHandler",
        "import from @base-ui/utils/clamp",
        'import { platform as floatingPlatform } from "@floating-ui/react-dom" ;',
        'import type { ClientRectObject } from "@floating-ui/react-dom" ;',
        'import { FloatingFocusManager } from "../../utils/popups/focus/FloatingFocusManager" ;',
        'import type { FloatingFocusManagerProps } from "../../utils/popups/focus/FloatingFocusManager" ;',
        "import from ../../internals/types",
      );
      module.replace(
        "import from ../../utils/popups/popupStateMapping",
        `import { useNativeSelectScroll } from "../utils/useNativeSelectScroll.native";

import { NativeSelectPopupOriginContext, useNativeSelectPopupHeightLimit } from "../utils/useNativeSelectAlignment.native";

import type { SelectPopupProps as WebPopupProps, SelectPopupState } from "./SelectPopup.tsx";

export type { SelectPopupState } from "./SelectPopup.tsx";

export interface SelectPopupProps extends Omit<WebPopupProps, "finalFocus"> {
  finalFocus?: NativeOverlayFocus | undefined;
  /**
   * Runs a native entry animation and calls complete when it finishes.
   * Return a cleanup to stop it if the popup closes or its entry is replaced.
   */
  onEnter?: NativeAnimation | undefined;
}`,
      );
      module.remove(
        "import from ../../internals/useAnchorPositioning",
        "import from ../../internals/useTransitionStatus",
        "import from ../positioner/SelectPositionerContext",
        "import from ../../utils/styles",
        "import from ../../internals/useOpenChangeComplete",
        "import from ../../internals/useRenderElement",
        "import from ./utils",
        "import from ../../toolbar/root/ToolbarRootContext",
        "import from ../../internals/composite/composite",
        "import from ../../internals/createBaseUIEventDetails",
        "import from ../../internals/reasons",
        "import from ../../internals/getDisabledMountTransitionStyles",
        "import from ../../utils/scrollEdges",
        "import from ../../internals/csp-context/CSPContext",
        "import from ../../internals/direction-context/DirectionContext",
        "import from ../positioner/SelectPositionerCssVars",
        "import from ../filter-root/SelectFilterContext",
      );
      module.replace(
        "interface SelectPopupPlainProps",
        `interface SelectPopupPlainProps extends SelectPopupProps {
  initialFocus?: NativeOverlayFocus | undefined;
}`,
      );
      {
        const body = module.body("export const SelectPopupPlain");
        body.replace(
          "const { render",
          `const {
    render: _render,
    className: _className,
    style: _style,
    finalFocus,
    initialFocus,
    onEnter,
    ...elementProps
  } = componentProps;`,
        );
        body.before(
          "const multiple",
          `const { side, align, alignItemWithTriggerActive } = useSelectPositionerContext();
  const popupOrigin = React.useContext(NativeSelectPopupOriginContext);

const open = store.useState("open");

const mounted = store.useState("mounted");

const id = store.useState("id");

const labelId = store.useState("labelId");

const nativeLabel = store.useState("nativeLabel");`,
        );
        body.remove(
          "const highlightItemOnHover",
          "const { side",
          "const insideToolbar",
          "const direction",
          "const { nonce",
          "const id",
          "const open",
        );
        body.replace("const instantType", 'const instant = store.useState("instantType");');
        body.remove("const mounted");
        body.remove("const triggerElement", "const positionerElement");
        body.replace(
          "const reachedMaxHeightRef",
          `const setPopupElement = store.useStateSetter("popupElement");

const setPopupId = store.useStateSetter("popupNativeId");

const state: SelectPopupState = { open, side, align, transitionStatus, instant };

const scroll = useNativeSelectScroll(store, "popup", listElement == null);

const { height } = useWindowDimensions();

const popupId = resolveRenderedId(componentProps, id ? id + (listElement ? "-popup" : "-list") : undefined);

const insideToolbar = useToolbarRootContext(true) != null;
const ownPortal = React.useContext(NativeOverlayContext).store === store;
const registerArrowRoot = React.useContext(NativePopupArrowRootsContext);
const registerEscapeRoot = React.useContext(NativePopupEscapeRootsContext);
const keyRoot = store.useState("popupElement");
React.useLayoutEffect(() => {
  // The stored element reruns this. Only the ref is sure to be a mounted popup.
  const tag = open && !store.context.filterable
    ? nativeHardwareMenuTag(store.context.popupRef.current) : null;
  if (tag == null) return undefined;
  // Arrow keys the list does not use must not carry Android focus out of it.
  const releaseArrows = registerArrowRoot?.(tag);
  // An inline list has no Portal scope to hear Escape from its focused options.
  const releaseEscape = ownPortal ? undefined : registerEscapeRoot?.(tag);
  return () => {
    releaseArrows?.();
    releaseEscape?.();
  };
}, [keyRoot, open, ownPortal, registerArrowRoot, registerEscapeRoot, store]);
const focusLeftPopup = React.useRef(false);
useNativeSelectTabOptions(store, finalFocus == null, elementProps.onKeyDown);
const resolveBlurTarget = useNativeSelectBlurTarget();
const blurCloseEvent = React.useRef<Event | null>(null);
React.useLayoutEffect(() => {
  if (open) focusLeftPopup.current = false;
}, [open]);
React.useLayoutEffect(() => {
  const events = store.context.events;
  function onChange(details: { open: boolean; reason: string; nativeEvent?: Event }) {
    focusLeftPopup.current = !details.open && details.reason === REASONS.focusOut && (details.nativeEvent === blurCloseEvent.current || !!details.nativeEvent && "menuTabTarget" in details.nativeEvent);
  }
  events.on("openChange", onChange);
  return () => { events.off("openChange", onChange); };
}, [store]);

const focusEmptyKeyboardList = (method: typeof openMethod) =>
  method === "keyboard" && !store.context.listRef.current.some(Boolean);
const focusList = () => {
  const method = store.select("openMethod");
  if (method === "touch") return true;
  const index = store.state.activeIndex;
  const androidMouse = Platform.OS === "android" && method === "mouse" && !store.context.filterable;
  if (index === null) {
    // With Select.List mounted, Android makes the outer non-scrolling host unfocusable.
    const androidViewport = androidMouse || (Platform.OS === "android" && (method === null || focusEmptyKeyboardList(method)) && !store.context.filterable);
    return (androidViewport ? store.select("listElement") : null) ?? store.context.popupRef.current;
  }
  if (androidMouse) {
    // A retained selection's regular View focus request can be ignored in touch mode.
    return store.context.listRef.current[index] ?? false;
  }
  return false;
};

const interactionRouting = {
  onBlur(event: React.FocusEvent) {
    const nativeEvent = event.nativeEvent;
    resolveBlurTarget(event, (target) => {
      if (!store.select("open") || !target || target === store.state.triggerElement || selectPopupContains(store, target)) return;
      blurCloseEvent.current = nativeEvent;
      store.setOpen(false, createChangeEventDetails(REASONS.focusOut, nativeEvent));
      blurCloseEvent.current = null;
    });
  },
  onKeyDown(event: BaseUIEvent<React.KeyboardEvent>) {
    const key = event.key ?? event.nativeEvent.key;
    if (open && insideToolbar && COMPOSITE_KEYS.has(key)) event.stopPropagation();
    const target = event.target;
    if (
      open && !store.context.filterable && target != null &&
      target === (TextInput.State.currentlyFocusedInput() as unknown) &&
      (key?.length === 1 || key === "ArrowDown" || key === "ArrowUp" || key === "Home" || key === "End")
    ) {
      // Keep the editor's default action and skip the popup's typeahead and list navigation.
      event.preventBaseUIHandler();
      return;
    }
    if (!open || isNativeEventPrevented(event) || (key !== "ArrowDown" && key !== "ArrowUp")) return;
    if (!target || typeof target !== "object" || target === event.currentTarget) return;

    const items = store.context.listRef.current;
    const active = items[store.state.activeIndex ?? -1];
    const boundary = key === "ArrowDown"
      ? items.find((item) => !selectItemDisabled(item))
      : items.findLast((item) => !selectItemDisabled(item));
    if (active && active === boundary && !items.some((item) => item && selectContains(item, target))) {
      active.focus?.();
      event.preventDefault();
      event.stopPropagation();
    }
  },
};

const ref = React.useCallback(
    (node: HTMLDivElement | null) => {
      scroll.ref(node);
      setPopupElement(node);
      setPopupId(node ? popupId : undefined);
    },
    [popupId, scroll.ref, setPopupElement, setPopupId],
  );`,
        );
        body.remove(
          "const initialPlacedRef",
          "const originalPositionerStylesRef",
          "const scrollArrowFrame",
          "const handleScroll",
          "React . useImperativeHandle",
        );
        body.replace(
          "useOpenChangeComplete ( { open",
          `useNativePopupEnter(
    open,
    store.context.popupRef,
    onEnter,
    () => store.context.onOpenChangeComplete?.(true),
  );`,
        );
        body.remove(
          "const state",
          "useIsoLayoutEffect ( ( ) => { if ( !",
          "useIsoLayoutEffect ( ( ) => { if ( open",
          "useIsoLayoutEffect ( ( ) => { const",
          "React . useEffect ( ( ) => {",
          "const defaultProps",
        );
        body.replace(
          "const element",
          `const element = useRenderElement("rn-scroll-view" as "div", componentProps, {
    ref: [forwardedRef, store.context.popupRef, ref],
    state,
    stateAttributesMapping: popupTransitionStateMapping,
    props: [
      popupProps,
      listElement
        ? { role: "presentation" }
        : {
            role: "listbox",
            "aria-multiselectable": multiple || undefined,
            "aria-readonly": readOnly || undefined,
            "aria-labelledby": labelId,
            "aria-label": nativeLabel,
          },
      { id: popupId, style: { maxHeight: height * 0.75, ...(popupOrigin && { transformOrigin: popupOrigin }) } },
      interactionRouting,
      scroll.props,
      elementProps,
    ],
  });

const nativeElement = element as React.ReactElement<{ style?: StyleProp<ViewStyle> }>;
const popupStyle = StyleSheet.flatten(nativeElement.props.style);
useNativeSelectPopupHeightLimit(store, popupStyle?.maxHeight);
const content = alignItemWithTriggerActive && popupStyle?.maxHeight === 0
  ? React.cloneElement(nativeElement, { style: { ...popupStyle, maxHeight: undefined } })
  : element;`,
        );
        body.replace(
          "return",
          `const filterEditor = useFilterDropdownRootContext(true)?.focusOwnerRef;
  const popup = (
    <FloatingFocusManager
      store={store}
      modal={false}
      disabled={!mounted}
      openInteractionType={openMethod}
      initialFocus={initialFocus ?? focusList}
      initialFocusViaScope={Platform.OS === "android" && initialFocus === undefined && (openMethod === null || focusEmptyKeyboardList(openMethod)) && !store.context.filterable}
      returnFocus={finalFocus ?? (focusLeftPopup.current ? false : undefined)}
      retainedEscapeStore={store.context.filterable && finalFocus === undefined && !focusLeftPopup.current ? store : undefined}
      retainedEscapeEditor={filterEditor}
      restoreFocus
    >
      {content}
    </FloatingFocusManager>
  );
  // Native composite buttons can relay a key directly before it bubbles to the popup.
  return insideToolbar ? (
    <CompositeRootContext.Provider value={undefined}>{popup}</CompositeRootContext.Provider>
  ) : popup;`,
        );
      }
      module.remove("export interface SelectPopupProps", "export interface SelectPopupState");
      module.remove(
        "function getMaxPopupHeight",
        "function getMaxScrollTop",
        "function getScale",
        "function normalizeSize",
        "function normalizeRect",
        "const TRANSFORM_STYLE_RESETS",
        "type TransformStyleProperty",
        "function unsetTransformStyles",
      );
    });
  },
});
