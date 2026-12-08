import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @base-ui/utils/addEventListener",
        `import { useRenderElement } from "../../internals/useRenderElement";
import { nativeHardwareMenuTag, NativeToastKeyboardContext } from "../../internals/NativeHardwareKeyScope.native";
import { clearToastHostFocus, endingToastKeyboardTags, firstToastKeyboardTag, registerToastKeyboardRestore, setToastKeyboardFocus, toastMouseOrigin } from "../utils/ToastNativeParts.native";
import { NativePortalDestinationContext } from "../../utils/popups/portal/NativePortalHost.native";
import { isNativeReleaseLeave } from "../../utils/popups/portal/nativeReleaseLeave.native";`,
      );
      module.remove(
        "import from @base-ui/utils/mergeCleanups",
        "import from @base-ui/utils/owner",
        "import from @base-ui/utils/visuallyHidden",
        "import from @base-ui/utils/useTimeout",
        "import from @base-ui/utils/shadowDom",
        "import from ../../utils/popups/focus/FocusGuard",
        "import from ../../internals/types",
      );
      module.replace(
        "import from ../../internals/useRenderElement",
        `import type { BaseUIComponentProps } from "../../internals/types";
import type {
  ToastViewportProps as SharedToastViewportProps,
  ToastViewportState as SharedToastViewportState,
} from "./ToastViewport.tsx";`,
      );
      module.remove("import from ../utils/focusVisible", "import from ./ToastViewportCssVars");
      {
        const body = module.body("export const ToastViewport");
        body.replace(
          "const { render",
          "const { className: _className, render: _render, style: _style, ...elementProps } = componentProps;",
        );
        body.remove(
          "const windowFocusTimeout",
          "const markedReadyForMouseLeaveRef",
          "const touchActiveRef",
          "const isEmpty",
          "const focused",
        );
        body.replace(
          "const prevFocusElement",
          `const touch = React.useRef(false);

const hover = React.useRef(false);

const pendingLeave = React.useRef(false);

const focusRevision = React.useRef(0);

const insideInput = React.useRef(new WeakSet<object>());

const portal = React.useContext(NativePortalDestinationContext);

const keyboard = React.useContext(NativeToastKeyboardContext);

const [keyboardTag, setKeyboardTag] = React.useState<number | null>(null);

const registerKeyboardViewport = React.useCallback((viewport: HTMLElement | null) => {
    if (keyboard) setKeyboardTag(nativeHardwareMenuTag(viewport));
}, [keyboard]);

const onKeyboardFocus = useStableCallback((tag: number) => {
    focusRevision.current += 1;
    setToastKeyboardFocus(store, tag);
});

function updateHovering() {
    const interacting = touch.current || hover.current;
    store.set("hovering", interacting);
    if (interacting) {
      store.pauseTimers();
    } else if (!store.select("expandedOrOutOfFocus")) {
      store.resumeTimers();
    }
  }

const leaveHover = useStableCallback(() => {
    if (!hover.current) {
      return;
    }
    if (store.state.toasts.some((toast) => toast.transitionStatus === "ending")) {
      pendingLeave.current = true;
      return;
    }
    hover.current = false;
    updateHovering();
  });

const onHoverChange = useStableCallback((hovering: boolean) => {
    if (hovering) {
      pendingLeave.current = false;
      hover.current = true;
      updateHovering();
    } else {
      leaveHover();
    }
  });

React.useInsertionEffect(
    () => () => {
      queueMicrotask(() => {
        if (store.state.viewport) {
          return;
        }
        store.update({ hovering: false, focused: false });
        if (!store.select("expandedOrOutOfFocus")) {
          store.resumeTimers();
        }
      });
    },
    [store],
  );`,
        );
        body.remove(
          "const highPriorityToasts",
          "React . useEffect ( ( ) => { const viewport = store . state . viewport ; if ( ! viewport",
          "function handleFocusGuard",
          "function handleKeyDown",
          "function flushMouseLeave",
          "React . useEffect ( flushMouseLeave",
          "const handleDocumentMouseOver",
          "React . useEffect ( ( ) => { const viewport = store . state . viewport ; if ( ! expanded",
          "function handleMouseEnter",
          "function handleMouseLeave",
          "function handlePointerDown",
          "function handlePointerEnd",
          "function handleFocus",
          "function handleBlur",
          "const defaultProps",
          "const state",
          "const focusGuard",
          "const element",
        );
        body.after(
          "const hasTransitioningToasts",
          `
React.useLayoutEffect(() => {
    if (!hasTransitioningToasts && pendingLeave.current) {
      pendingLeave.current = false;
      hover.current = false;
      updateHovering();
    }
  }, [hasTransitioningToasts, store]);

const hasActiveToasts = toasts.some((toast) => toast.transitionStatus !== "ending");

React.useLayoutEffect(() => {
    if (keyboard && keyboardTag != null) {
      keyboard.update({
        tag: keyboardTag,
        active: hasActiveToasts,
        firstTag: firstToastKeyboardTag(store),
        endingTags: endingToastKeyboardTags(store),
        mouseOrigin: toastMouseOrigin(store),
        onFocusChange: onKeyboardFocus,
        onHoverChange,
      });
    }
  });

React.useLayoutEffect(() => {
    if (keyboard && keyboardTag != null) {
      const unregisterRestore = registerToastKeyboardRestore(store, keyboard.restoreBeforeClose);
      return () => {
        unregisterRestore();
        keyboard.remove(keyboardTag);
      };
    }
    return undefined;
  }, [keyboard, keyboardTag, store]);

React.useEffect(() => {
    if (!portal || !hasActiveToasts) {
      return undefined;
    }
    return portal.subscribeToInput(({ kind, event }) => {
      if (insideInput.current.has(event.nativeEvent)) {
        return;
      }
      if (kind === "pointerOver") {
        if (event.nativeEvent.pointerType !== "touch") {
          leaveHover();
        }
        return;
      }
      if (store.state.hovering || store.state.focused) {
        touch.current = false;
        hover.current = false;
        pendingLeave.current = false;
        clearToastHostFocus(store);
        focusRevision.current += 1;
        store.update({ hovering: false, focused: false });
        if (!store.select("expandedOrOutOfFocus")) {
          store.resumeTimers();
        }
      }
    });
  }, [hasActiveToasts, leaveHover, portal, store]);`,
        );
        body.replace(
          "return",
          `return useRenderElement("div", componentProps, {
    state: { expanded, frontmostHeight },
    ref: [forwardedRef, store.setViewport, registerKeyboardViewport],
    props: [
      {
        role: "region",
        "aria-label": "Notifications",
        collapsable: keyboard ? false : undefined,
        onTouchStart(event: React.TouchEvent) {
          insideInput.current.add(event.nativeEvent);
          touch.current = true;
          updateHovering();
        },
        onTouchEnd(event: React.TouchEvent) {
          touch.current = (event.nativeEvent.touches?.length ?? 0) > 0;
          updateHovering();
        },
        onTouchCancel() {
          touch.current = false;
          updateHovering();
        },
        onPointerEnter(event: React.PointerEvent) {
          if (
            event.nativeEvent.pointerType === "mouse" ||
            event.nativeEvent.pointerType === "pen"
          ) {
            onHoverChange(true);
          }
        },
        onPointerOver(event: React.PointerEvent) {
          insideInput.current.add(event.nativeEvent);
        },
        onPointerLeave(event: React.PointerEvent) {
          if (isNativeReleaseLeave(event)) return;
          // A finger release can emit pointer leave while the mouse is still hovering.
          if (event.nativeEvent.pointerType !== "touch") {
            leaveHover();
          }
        },
        onFocus(event: React.FocusEvent) {
          if (keyboardTag != null) return;
          focusRevision.current += 1;
          if (event.target === event.currentTarget) {
            clearToastHostFocus(store);
          }
          if (!store.state.toasts.some((toast) => toast.transitionStatus !== "ending")) {
            return;
          }
          store.set("focused", true);
          store.pauseTimers();
        },
        onBlur() {
          if (keyboardTag != null) return;
          const revision = ++focusRevision.current;
          queueMicrotask(() => {
            if (focusRevision.current === revision) {
              store.set("focused", false);
              if (!touch.current && !store.select("expandedOrOutOfFocus")) {
                store.resumeTimers();
              }
            }
          });
        },
      },
      elementProps,
    ],
  });`,
        );
      }
      module.replace(
        "export interface ToastViewportState",
        `export interface ToastViewportState extends SharedToastViewportState {
  /** The measured height of the first toast in the stack, in native layout points. */
  frontmostHeight: number | undefined;
}`,
      );
      module.replace(
        "export interface ToastViewportProps",
        `export interface ToastViewportProps
  extends
    Omit<SharedToastViewportProps, "className" | "render" | "style">,
    Pick<BaseUIComponentProps<"div", ToastViewportState>, "className" | "render" | "style"> {}`,
      );
    });
  },
});
