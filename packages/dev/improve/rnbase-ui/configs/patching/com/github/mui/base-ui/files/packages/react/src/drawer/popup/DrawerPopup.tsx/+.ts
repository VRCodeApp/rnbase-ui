import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.before(
        "import from @base-ui/utils/error",
        'import { StyleSheet, TextInput, type GestureResponderEvent, type LayoutChangeEvent, type ViewStyle } from "react-native";',
      );
      module.remove(
        "import from @base-ui/utils/useEnhancedClickHandler",
        "import from @base-ui/utils/useIsoLayoutEffect",
      );
      module.remove("import from @base-ui/utils/empty");
      module.before(
        "import from ../../dialog/root/DialogRootContext",
        `import type { NativeOverlayFocus } from "../../utils/popups/focus/FloatingFocusManager.native";

import { FOCUSABLE_POPUP_PROPS } from "../../utils/popups/popupStoreUtils";

import { useDialogPortalContext } from "../../dialog/portal/DialogPortalContext";`,
      );
      module.before(
        "import from ../../internals/useRenderElement",
        `import { useRenderedId } from "../../internals/resolveRenderedId";
import { useNativeScriptedPopupFocus } from "../../internals/NativeHardwareKeyScope.native";`,
      );
      module.before(
        "import from ../../internals/types",
        'import { useOpenChangeComplete } from "../../internals/useOpenChangeComplete";',
      );
      module.remove(
        "import from ../../internals/useTransitionStatus",
        "import from ../../internals/getStateAttributesProps",
      );
      module.remove(
        "import from ../backdrop/DrawerBackdropCssVars",
        "import from ./DrawerPopupCssVars",
        "import from ./DrawerPopupDataAttributes",
        "import from ../../dialog/portal/DialogPortalContext",
        "import from ../../internals/useOpenChangeComplete",
      );
      module.remove('import type { DrawerSwipeDirection } from "../root/DrawerRootContext" ;');
      module.replace(
        "import from ../root/useDrawerSnapPoints",
        'import { useDrawerSnapPoints } from "../root/useDrawerSnapPoints";',
      );
      module.replace(
        "import from ../../utils/popups/popupStoreUtils",
        `import { NativeDrawerLayoutContext } from "../viewport/DrawerViewport.native";

import { drawerTransform, isHorizontalDrawer, markDrawerSwipeIgnore, oppositeDrawerDirection } from "../viewport/useNativeDrawerPan.native";

import { getNativeDrawerOpeningState, useNativeDrawerOpening } from "../viewport/nativeDrawerBackdropState.native";

import type { DrawerPopupState as SharedDrawerPopupState } from "./DrawerPopup.tsx";

import * as attrs from "./DrawerPopupDataAttributes";

export interface DrawerPopupState extends SharedDrawerPopupState {
  /** Current dismissal progress of a nested drawer, from 0 to 1. */
  swipeProgress: number;
}

export interface DrawerPopupProps extends BaseUIComponentProps<"div", DrawerPopupState> {
  initialFocus?: NativeOverlayFocus | undefined;
  finalFocus?: NativeOverlayFocus | undefined;
}

type TextInputElement = React.ReactElement<React.ComponentPropsWithRef<typeof TextInput>>;

function DrawerSelectionInput({
  element,
  selections,
}: {
  element: TextInputElement;
  selections: Set<object>;
}) {
  const owner = React.useRef<object>({}).current;
  const focused = React.useRef(false);
  const selection = React.useRef<{ start: number; end: number } | null>(null);
  const props = element.props;
  const publish = useStableCallback(() => {
    const range = props.selection ?? selection.current;
    if (focused.current && range && range.start < (range.end ?? range.start)) {
      selections.add(owner);
    } else {
      selections.delete(owner);
    }
  });
  React.useLayoutEffect(() => {
    publish();
  }, [props.selection, publish]);
  React.useLayoutEffect(() => () => {
    selections.delete(owner);
  }, [selections, owner]);

  return React.cloneElement(element, {
    onFocus(event) {
      focused.current = true;
      publish();
      props.onFocus?.(event);
    },
    onBlur(event) {
      focused.current = false;
      selection.current = null;
      publish();
      props.onBlur?.(event);
    },
    onSelectionChange(event) {
      selection.current = event.nativeEvent.selection;
      publish();
      props.onSelectionChange?.(event);
    },
  });
}

function adaptSelectionInputs(children: React.ReactNode, selections: Set<object>): React.ReactNode {
  let changed = false;
  const next = React.Children.map(children, (child) => {
    if (!React.isValidElement<{ children?: React.ReactNode }>(child) || child.type === DrawerPopup) {
      return child;
    }
    if (child.type === TextInput && React.isValidElement<TextInputElement["props"]>(child)) {
      changed = true;
      return <DrawerSelectionInput element={child} selections={selections} />;
    }
    const nested = adaptSelectionInputs(child.props.children, selections);
    if (nested === child.props.children) return child;
    changed = true;
    return React.cloneElement(child, { children: nested });
  });
  return changed ? next : children;
}

const layouts = StyleSheet.create({
  down: { position: "absolute", left: 0, right: 0, bottom: 0, maxHeight: "100%" },
  up: { position: "absolute", left: 0, right: 0, top: 0, maxHeight: "100%" },
  left: { position: "absolute", left: 0, top: 0, bottom: 0, maxWidth: "100%" },
  right: { position: "absolute", right: 0, top: 0, bottom: 0, maxWidth: "100%" },
});`,
      );
      module.remove(
        "let drawerSwipeVarsRegistered",
        "function removeCSSVariableInheritance",
        "const stateAttributesMapping",
      );
      module.signature(
        "export const DrawerPopup",
        `export const DrawerPopup = React.forwardRef(function DrawerPopup(
  componentProps: DrawerPopupProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) `,
      );
      {
        const body = module.body("export const DrawerPopup");
        body.replace(
          "const { render",
          `const { style, render, className, initialFocus, finalFocus, id, children, ...elementProps } =
    componentProps;`,
        );
        body.before(
          "const { swipeDirection",
          `const swipe = useDrawerViewportContext();

const layout = React.useContext(NativeDrawerLayoutContext);

const setPopupWidth = layout?.setPopupWidth;

const selections = React.useRef(new Set<object>()).current;

const setPopupSelections = layout?.setPopupSelections;

React.useLayoutEffect(() => setPopupSelections?.(selections), [selections, setPopupSelections]);

useDialogPortalContext();`,
        );
        body.replace(
          "const { swipeDirection",
          `const {
    swipeDirection,
    frontmostHeight,
    popupHeight,
    hasNestedDrawer,
    nestedSwiping,
    nestedSwipeProgressStore,
    onPopupHeightChange,
    notifyParentFrontmostHeight,
    notifyParentHasNestedDrawer,
  } = useDrawerRootContext();`,
        );
        body.replace(
          "const descriptionElementId",
          `const swipeProgress = React.useSyncExternalStore(
    nestedSwipeProgressStore.subscribe,
    nestedSwipeProgressStore.getSnapshot,
  );

const { activeSnapPoint, activeSnapPointOffset } = useDrawerSnapPoints(layout?.viewportHeight);

const open = store.useState("open");

const mounted = store.useState("mounted");

const preview = useNativeDrawerOpening(store);
const opening = open ? null : preview;
const openingState = getNativeDrawerOpeningState(store);

const modal = store.useState("modal");

const nested = store.useState("nested");

const nestedDrawerOpen = store.useState("nestedOpenDrawerCount") > 0;

const transitionStatus = store.useState("transitionStatus");

const openMethod = store.useState("openMethod");

const role = store.useState("role");

const titleId = store.useState("titleElementId");

const descriptionId = store.useState("descriptionElementId");

const defaultPopupId = store.useState("defaultPopupId");`,
        );
        body.remove("const disablePointerDismissal");
        body.replace(
          "const modal",
          `const setPopupElement = store.useStateSetter("popupElement");

const setRenderedPopupId = store.useStateSetter("renderedPopupId");

const [popupId, registerIdRef] = useRenderedId(
    { id, render },
    defaultPopupId,
    setRenderedPopupId,
  );

const hasViewport = swipe !== null;

React.useEffect(() => {
    if (process.env.NODE_ENV !== "production" && !hasViewport) {
      const ownerStack = SafeReact.captureOwnerStack?.() || "";
      error(
        "<Drawer.Popup> expected to be rendered within <Drawer.Viewport>. Omitting the " +
          "viewport disables drawer swipe handling and touch scroll locking. Wrap " +
          "<Drawer.Popup> in <Drawer.Viewport>." +
          ownerStack,
      );
    }
  }, [hasViewport]);

React.useLayoutEffect(() => {
    if (open) {
      notifyParentFrontmostHeight?.(frontmostHeight);
      return () => notifyParentFrontmostHeight?.(0);
    }
    return undefined;
  }, [frontmostHeight, notifyParentFrontmostHeight, open]);

React.useLayoutEffect(() => {
    if (mounted) {
      notifyParentHasNestedDrawer?.(true);
      return () => notifyParentHasNestedDrawer?.(false);
    }
    return undefined;
  }, [mounted, notifyParentHasNestedDrawer]);

React.useLayoutEffect(() => () => {
    onPopupHeightChange(0);
    setPopupWidth?.(0);
  }, [onPopupHeightChange, setPopupWidth]);`,
        );
        body.remove(
          "const mounted",
          "const nested",
          "const nestedOpenDrawerCount",
          "const transitionStatus",
          "const open",
          "const openMethod",
          "const titleElementId",
          "const role",
          "const defaultPopupId",
          "const popupId",
          "const swipe",
          "useDialogPortalContext ( ) ;",
          "const { snapPoints",
          "const nestedDrawerOpen",
          "const swiping",
          "const swipeStrength",
          "const [ popupHeight",
          "const popupHeightRef",
          "if ( process .",
          "const measureHeight",
          "useIsoLayoutEffect ( ( ) => { if ( ! mounted",
          "useIsoLayoutEffect ( ( ) => { const",
          "useIsoLayoutEffect ( ( ) => { if ( ! open",
          "useIsoLayoutEffect ( ( ) => { if ( ! notifyParentHasNestedDrawer",
        );
        body.replace(
          "const resolvedInitialFocus",
          `const onLayout = useStableCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (mounted || height > 0) {
      // A nested drawer can stretch the rendered surface. Keep the popup's
      // independent height for its snap offsets until its own size changes.
      const stretched = frontmostHeight > popupHeight && height > popupHeight;
      if (popupHeight === 0 || (!hasNestedDrawer && !stretched)) {
        onPopupHeightChange(height);
      }
    }
    if (mounted || width > 0) setPopupWidth?.(width);
  });`,
        );
        body.remove("const setPopupElement");
        body.replace(
          "const state",
          `const state: DrawerPopupState = {
    open,
    nested,
    nestedDrawerOpen,
    transitionStatus: open && transitionStatus === "ending" ? "starting" : transitionStatus,
    swipeDirection,
    nestedDrawerSwiping: nestedSwiping,
    swipeProgress,
    expanded: activeSnapPoint === 1,
    swiping: Boolean(opening) || (swipe?.swiping ?? false),
  };`,
        );
        body.replace(
          "let popupHeightCssVarValue",
          `const dragStyle = swipe?.getDragStyles() as ViewStyle | undefined;

const fallbackSnap =
    swipeDirection === "up" || swipeDirection === "down"
      ? drawerTransform(swipeDirection, activeSnapPointOffset ?? 0)
      : undefined;

// A vertical opening has no preview motion. Its popup stays invisible while it is measured.
const openingSize = opening && !isHorizontalDrawer(opening.direction) ? 0 : (layout?.popupWidth ?? 0);
const openingStyle = opening
    ? StyleSheet.flatten((typeof style === "function" ? style(state) : style) as ViewStyle)
    : undefined;
const transforms = Array.isArray(openingStyle?.transform) ? openingStyle.transform : [];
const initialTranslation = transforms.reduce((distance, transform) => {
    const value = "translateX" in transform ? transform.translateX : undefined;
    return typeof value === "number" ? distance + value : distance;
  }, 0);
const closedOffset = Math.abs(initialTranslation) > 0.5
    ? Math.min(openingSize, Math.abs(initialTranslation))
    : openingSize;
const openingOwner = opening?.owner;
React.useLayoutEffect(() => {
    if (openingOwner) openingState.setClosedOffset(openingOwner, closedOffset || null);
  }, [openingOwner, openingState, closedOffset]);

let previewStyle = openingStyle;
if (opening) {
    const displacement = opening.distance;
    const movement = displacement > closedOffset
      ? -Math.sqrt(displacement - closedOffset)
      : closedOffset - displacement;
    previewStyle = openingSize > 0
      ? {
          ...openingStyle,
          transform: [
            ...transforms.filter((transform) => !("translateX" in transform)),
            ...drawerTransform(oppositeDrawerDirection[opening.direction], movement),
          ] as ViewStyle["transform"],
        }
      : { ...openingStyle, opacity: 0 };
  }`,
        );
        body.remove(
          "const shouldUseAutoHeight",
          "if ( popupHeight &&",
          "const shouldApplySnapPoints",
          "let snapPointOffsetValue",
          "if ( shouldApplySnapPoints && activeSnapPointOffset",
          "let dragStyles",
          "if ( shouldApplySnapPoints && swipeDirection",
        );
        body.replace(
          "const element",
          `const element = useRenderElement("div", opening ? { ...componentProps, style: previewStyle } : componentProps, {
    state,
    ref: [forwardedRef, popupRef, setPopupElement, registerIdRef],
    props: [
      rootPopupProps,
      {
        ...FOCUSABLE_POPUP_PROPS,
        role,
        "aria-modal": open && modal !== false,
        "aria-labelledby": titleId,
        "aria-describedby": descriptionId,
        onKeyDown(event: React.KeyboardEvent) {
          if (COMPOSITE_KEYS.has(event.key ?? event.nativeEvent.key)) {
            event.stopPropagation();
          }
        },
        hidden: !mounted && !opening,
        pointerEvents: opening ? "none" : undefined,
        accessibilityElementsHidden: opening ? true : undefined,
        importantForAccessibility: opening ? "no-hide-descendants" : undefined,
        collapsable: false,
        id: popupId,
        onLayout,
        onTouchStart(event: GestureResponderEvent) {
          // UIKit can hit the popup beneath a native selection handle rather
          // than the TextInput that owns the range.
          if (selections.size > 0) markDrawerSwipeIgnore(event, true);
          layout?.markPopupTouch(event);
        },
        [attrs.swipeDismiss]: layout?.dismissed ? "" : undefined,
        style: [layouts[swipeDirection], dragStyle ?? { transform: fallbackSnap }],
      },
      elementProps,
      children === undefined ? undefined : { children: adaptSelectionInputs(children, selections) },
    ],
    stateAttributesMapping: {
      ...popupTransitionStateMapping,
      expanded: (value) => (value ? { [attrs.expanded]: "" } : null),
      nestedDrawerOpen: (value) => (value ? { [attrs.nestedDrawerOpen]: "" } : null),
      nestedDrawerSwiping: (value) => (value ? { [attrs.nestedDrawerSwiping]: "" } : null),
      swipeDirection: (value) => ({ [attrs.swipeDirection]: value }),
      swipeProgress: () => null,
      swiping: (value) => (value ? { [attrs.swiping]: "" } : null),
    },
  });`,
        );
        body.replace(
          "return",
          `const scriptedPopupFocus = useNativeScriptedPopupFocus(
    open && modal === false && initialFocus === undefined && openMethod === "keyboard",
  );

return (
    <FloatingFocusManager
      store={store}
      openInteractionType={openMethod}
      disabled={!mounted}
      modal={modal !== false}
      initialFocus={initialFocus ?? popupRef}
      focusScriptedPopup={scriptedPopupFocus?.focus}
      focusPopupWithoutTabStop={modal === false && initialFocus === undefined}
      returnFocus={finalFocus}
    >
      <>
        {element}
        {scriptedPopupFocus?.registration}
      </>
    </FloatingFocusManager>
  );`,
        );
      }
      module.remove("export interface DrawerPopupProps", "export interface DrawerPopupState");
    });
  },
});
