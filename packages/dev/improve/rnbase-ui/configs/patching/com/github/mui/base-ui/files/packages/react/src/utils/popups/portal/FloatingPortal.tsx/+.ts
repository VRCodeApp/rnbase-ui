import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from react-dom",
        `import { Modal, StyleSheet, type GestureResponderEvent } from "react-native";

import {
  hasNativeHardwareInput,
  hasNativeToolbarDialogFocus,
  nativeHardwareMenuTag,
  NativeHardwarePopup,
  type NativeHardwareMenuTarget,
} from "../../../internals/NativeHardwareKeyScope.native";`,
      );
      module.remove(
        "import from @floating-ui/utils/dom",
        "import from @base-ui/utils/addEventListener",
        "import from @base-ui/utils/mergeCleanups",
        "import from @base-ui/utils/useId",
        "import from @base-ui/utils/useIsoLayoutEffect",
        "import from @base-ui/utils/useStableCallback",
        "import from @base-ui/utils/empty",
        "import from ../focus/FocusGuard",
        "import from ../focus/tabbable",
        "import from ../../../internals/createBaseUIEventDetails",
        "import from ../../../internals/reasons",
        "import from ../createAttribute",
      );
      module.replace(
        'import type { UseRenderElementComponentProps } from "../../../internals/useRenderElement" ;',
        `import type { PopupInteractionStore } from "../types";

import { NativeAccessibilityBoundary } from "../../../internals/NativeAccessibilityBoundary.native";
import {
  dismissNativeBack,
  dispatchNativeHardwareEscape,
  NativeOverlayContext,
  NativePopupEditorEscapeScope,
} from "./NativeOverlayLayer.native";

import {
  NativePortalAccessibilityContext,
  NativePortalDestinationContext,
  PortalHost,
  markNativePortalEvent,
  markNativePortalTouch,
  subscribeToNativePortalHosts,
  type NativePortalContainer,
  type PortalContextBridge,
} from "./NativePortalHost.native";

import { useNativePortalBridge } from "./useNativePortalBridge.native";
import { DialogStore } from "../../../dialog/store/DialogStore";
import { PopoverStore } from "../../../popover/store/PopoverStore";
import { recordNativeOverlayFocus } from "../focus/NativeOverlayFocusContext.native";

import type { FloatingPortalLiteProps } from "./FloatingPortalLite.tsx";

export interface NativeFloatingPortalProps<State> extends Omit<
  FloatingPortalLiteProps<State>,
  "container"
> {
  container?: NativePortalContainer | undefined;
  contextBridge?: PortalContextBridge | undefined;
  /** Internal adapters can restore component-specific contexts at the destination. */
  bridge?: PortalContextBridge | undefined;
  store?: PopupInteractionStore | undefined;
  modal?: boolean | undefined;
  trapFocus?: boolean | undefined;
  dialogKeyboardMode?: "trap" | "modal" | undefined;
  hideUnderlayForAccessibility?: boolean | undefined;
  hidden?: boolean | undefined;
  /** Keep the subtree on a native surface that can hide it without detaching it. */
  retainContent?: boolean | undefined;
  hardwareMenu?: NativePortalMenuHardware | undefined;
}

export interface NativePortalMenuHardware {
  targets: readonly NativeHardwareMenuTarget[];
  tabAnchor?: { tag: number; backwardOnly: boolean } | undefined;
  onKeyDown(event: React.KeyboardEvent, focusedTag: number): React.KeyboardEvent | null;
}`,
      );
      module.remove(
        "import from ../../../internals/constants",
        "import from ../../../internals/types",
        "import from ../../../internals/createFlushBeforePaint",
        "type FocusManagerState",
        "const PortalContext",
        "export const usePortalContext",
        "const attr",
        "const flushContainerUpdates",
        "export interface UseFloatingPortalNodeProps",
        "export interface UseFloatingPortalNodeResult",
        "export function useFloatingPortalNode",
      );
      module.signature(
        "export const FloatingPortal",
        `export const FloatingPortal = React.forwardRef(function FloatingPortal(
  componentProps: NativeFloatingPortalProps<any>,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) `,
      );
      {
        const body = module.body("export const FloatingPortal");
        body.replace(
          "const { render",
          `const {
    children,
    className,
    render,
    style,
    container,
    contextBridge,
    bridge,
    store,
    modal = false,
    trapFocus = false,
    dialogKeyboardMode,
    hideUnderlayForAccessibility = modal || trapFocus,
    hidden,
    retainContent = false,
    hardwareMenu,
    ...props
  } = componentProps;

const parent = React.useContext(NativeOverlayContext);

const nearest = React.useContext(NativePortalDestinationContext);

const contextProviders = useNativePortalBridge();

const key = React.useId();

const targetRef = container && "current" in container ? container : null;
const initialRefCheck = React.useRef<{
  ref: NonNullable<typeof targetRef>;
  pending: boolean;
  observedTarget: boolean;
  fallback: boolean;
} | null>(null);

const [, rerender] = React.useReducer((value: number) => value + 1, 0);

const target = targetRef ? targetRef.current : container;

if (target && !("destination" in target)) {
    throw new TypeError("Base UI: A native portal container must be a mounted PortalHost handle.");
  }

const fallbackToDefault = !target && initialRefCheck.current?.ref === targetRef &&
  initialRefCheck.current.fallback;
const destination = container === undefined || fallbackToDefault ? nearest : (target?.destination ?? null);

// An explicit null suspends the portal just like an unresolved PortalHost ref.
const waitingForContainer = container === null || (targetRef !== null && !destination && !fallbackToDefault);

const nativeModal = modal && !retainContent && !destination && !waitingForContainer && !parent.insideModal;

React.useLayoutEffect(() => () => { initialRefCheck.current = null; }, [targetRef]);

React.useLayoutEffect(() => {
    if (!targetRef) {
      return undefined;
    }
    if (initialRefCheck.current?.ref !== targetRef) {
      const initial = {
        ref: targetRef,
        pending: !target,
        observedTarget: false,
        fallback: false,
      };
      initialRefCheck.current = initial;
      if (initial.pending) {
        // Give refs and cascading layout work a chance to settle before publishing content.
        void Promise.resolve().then(() => {
          initial.pending = false;
          if (initialRefCheck.current === initial && initial.observedTarget) rerender();
        });
      }
    }
    const initial = initialRefCheck.current;
    let lastTarget = target;
    function check() {
      const nextTarget = targetRef?.current;
      if (nextTarget !== lastTarget) {
        lastTarget = nextTarget;
        if (nextTarget) {
          initial.fallback = false;
          if (initial.pending) {
            initial.observedTarget = true;
            return;
          }
        } else if (initial.observedTarget) {
          initial.observedTarget = false;
          initial.fallback = true;
        }
        rerender();
      }
    }
    const unsubscribe = subscribeToNativePortalHosts(check);
    // A sibling may have attached the ref since this portal rendered.
    check();
    return unsubscribe;
  }, [target, targetRef]);

const context = React.useMemo(
    () => ({
      store: store ?? parent.store,
      insideModal: parent.insideModal || modal,
    }),
    [modal, parent, store],
  );

const accessibilityScope = React.useMemo(
    () => destination && {
      store,
      registerInside: (get: () => Array<Element | null | undefined>) => destination.registerInside(key, get),
      refreshInside: destination.refreshInside,
    },
    [destination, key, store],
  );
const registerAccessibilityRoot = React.useCallback(
    (node: HTMLDivElement | null) => destination?.setAccessibilityRoot(key, node),
    [destination, key],
  );
// A custom render or bridge can return other native nodes beside this ref.
const ownsAccessibilityRoot = destination && !render && !contextBridge && !bridge;

const content = useRenderElement("div", componentProps, {
    ref: [forwardedRef, ownsAccessibilityRoot ? registerAccessibilityRoot : null],
    props: [
      {
        children,
        role: "presentation",
        collapsable: false,
        onAccessibilityEscape: () => {
          dismissNativeBack();
        },
        onFocus: store
          ? (event: { target: unknown; nativeEvent: object }) => recordNativeOverlayFocus(store, event, modal || trapFocus)
          : undefined,
        onPointerDown: store
          ? (event: React.PointerEvent) => markNativePortalEvent(event, store)
          : undefined,
        onPointerUp: store
          ? (event: React.PointerEvent) => markNativePortalEvent(event, store)
          : undefined,
        onClickCapture: store
          ? (event: React.MouseEvent) => markNativePortalEvent(event, store, true)
          : undefined,
        onTouchStart: store
          ? (event: GestureResponderEvent) => markNativePortalTouch(event, store)
          : undefined,
        onTouchMove: store
          ? (event: GestureResponderEvent) => markNativePortalTouch(event, store)
          : undefined,
        onTouchEnd: store
          ? (event: GestureResponderEvent) => markNativePortalTouch(event, store)
          : undefined,
        pointerEvents: hidden ? "none" : "box-none",
        accessibilityViewIsModal: hideUnderlayForAccessibility && modal && retainContent && !hidden ? true : undefined,
        style: [StyleSheet.absoluteFill, { zIndex: 1 }],
        hidden,
      },
      props,
    ],
  });

const bridged = (
  <NativePortalAccessibilityContext.Provider value={accessibilityScope}>
    <NativeAccessibilityBoundary hidden={hidden}>
      {contextBridge ? contextBridge(content) : content}
    </NativeAccessibilityBoundary>
  </NativePortalAccessibilityContext.Provider>
);

const editorScope = store ? (
  <NativePopupEditorEscapeScope store={store} enabled={!hidden}>
    {bridged}
  </NativePopupEditorEscapeScope>
) : bridged;

const scoped = (
    <NativeOverlayContext.Provider value={context}>
      {store && hasNativeHardwareInput ? (
        <HardwarePortalBoundary store={store} portaled={destination != null} hidden={hidden} hardwareMenu={hardwareMenu} dialogKeyboardMode={dialogKeyboardMode}>
          {editorScope}
        </HardwarePortalBoundary>
      ) : (
        editorScope
      )}
    </NativeOverlayContext.Provider>
  );

React.useLayoutEffect(() => {
    const initial = initialRefCheck.current;
    if (destination && (!targetRef || (targetRef.current === target && !initial?.pending))) {
      if (initial) initial.observedTarget = false;
      const node = contextProviders(bridge ? bridge(scoped) : scoped);
      destination.set({
        key,
        node,
        store,
        modal: hideUnderlayForAccessibility && !hidden,
        visible: !hidden,
      });
    }
  });

React.useLayoutEffect(() => {
    return () => destination?.remove(key);
  }, [destination, key]);

if (destination || waitingForContainer) {
    return null;
  }`,
        );
        body.remove(
          "const { node",
          "const beforeOutsideRef",
          "const afterOutsideRef",
          "const beforeInsideRef",
          "const afterInsideRef",
          "const [ focusManagerState",
          "const focusInsideDisabledRef",
          "const modal",
          "const open",
          "const shouldRenderGuards",
          "React . useEffect ( ( ) => {",
          "useIsoLayoutEffect ( ( )",
          "const portalContextValue",
        );
        body.replace(
          "return",
          `return nativeModal ? (
    <Modal
      transparent
      visible={!hidden}
      animationType="none"
      hardwareAccelerated
      onRequestClose={(event) => dismissNativeBack(event?.nativeEvent as unknown as KeyboardEvent)}
    >
      <PortalHost>{scoped}</PortalHost>
    </Modal>
  ) : (
    scoped
  );`,
        );
      }
      module.before(
        "export interface FloatingPortalState",
        `const subscribeToNoPopoverTrigger = () => () => {};

function HardwarePortalBoundary({
  store,
  portaled,
  hidden,
  hardwareMenu,
  dialogKeyboardMode,
  children,
}: {
  store: PopupInteractionStore;
  portaled: boolean;
  hidden?: boolean | undefined;
  hardwareMenu?: NativePortalMenuHardware | undefined;
  dialogKeyboardMode?: NativeFloatingPortalProps<unknown>["dialogKeyboardMode"];
  children: React.ReactNode;
}) {
  const open = store.useState("open");
  // These stores expose the trigger used to open the portal from a native Toolbar.
  const toolbarDialog = hasNativeToolbarDialogFocus && store instanceof DialogStore;
  const triggerStore = portaled && (store instanceof PopoverStore || toolbarDialog) ? store : null;
  const getActiveTrigger = React.useCallback(
    () => triggerStore?.select("activeTriggerElement") ?? null,
    [triggerStore],
  );
  const activeTrigger = React.useSyncExternalStore(
    triggerStore?.subscribe ?? subscribeToNoPopoverTrigger,
    getActiveTrigger,
    getActiveTrigger,
  );
  return (
    <NativeHardwarePopup
      open={open && !hidden}
      menuTargets={hardwareMenu?.targets}
      menuTabAnchor={hardwareMenu?.tabAnchor}
      dialogKeyboardMode={dialogKeyboardMode}
      dialogFocusStore={store}
      popoverTriggerTag={store instanceof PopoverStore ? nativeHardwareMenuTag(activeTrigger) ?? undefined : undefined}
      toolbarDialogTriggerTag={toolbarDialog ? nativeHardwareMenuTag(activeTrigger) ?? undefined : undefined}
      onKeyDown={(event, focusedTag) => {
        const popupEvent = hardwareMenu ? hardwareMenu.onKeyDown(event, focusedTag) : event;
        if (popupEvent) {
          dispatchNativeHardwareEscape(store, popupEvent);
        }
      }}
    >
      {children}
    </NativeHardwarePopup>
  );
}`,
      );
      module.replace(
        "export namespace FloatingPortal",
        `export namespace FloatingPortal {
  export type State = FloatingPortalState;
  export type Props<State> = NativeFloatingPortalProps<State>;
}`,
      );
    });
  },
});
