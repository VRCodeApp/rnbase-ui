import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @base-ui/utils/addEventListener",
        'import { useRenderElement } from "../../internals/useRenderElement";',
      );
      module.remove(
        "import from @base-ui/utils/mergeCleanups",
        "import from @base-ui/utils/owner",
        "import from @base-ui/utils/visuallyHidden",
        "import from @base-ui/utils/useTimeout",
        "import from @base-ui/utils/useStableCallback",
        "import from @base-ui/utils/shadowDom",
        "import from ../../utils/popups/focus/FocusGuard",
        "import from ../../internals/types",
      );
      module.replace(
        "import from ../../internals/useRenderElement",
        `import type { ToastViewportProps, ToastViewportState } from "./ToastViewport.tsx";

export type { ToastViewportProps, ToastViewportState } from "./ToastViewport.tsx";`,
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
          "const toasts",
          "const focused",
        );
        body.replace(
          "const prevFocusElement",
          `const touch = React.useRef(false);

const hover = React.useRef(false);

const focusRevision = React.useRef(0);

function updateHovering() {
    const interacting = touch.current || hover.current;
    store.set("hovering", interacting);
    if (interacting) {
      store.pauseTimers();
    } else if (!store.select("expandedOrOutOfFocus")) {
      store.resumeTimers();
    }
  }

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
          "const frontmostHeight",
          "const hasTransitioningToasts",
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
        body.replace(
          "return",
          `return useRenderElement("div", componentProps, {
    state: { expanded },
    ref: [forwardedRef, store.setViewport],
    props: [
      {
        role: "region",
        "aria-label": "Notifications",
        onTouchStart() {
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
            hover.current = true;
            updateHovering();
          }
        },
        onPointerLeave() {
          if (hover.current) {
            hover.current = false;
            updateHovering();
          }
        },
        onFocus() {
          focusRevision.current += 1;
          store.set("focused", true);
          store.pauseTimers();
        },
        onBlur() {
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
      module.remove("export interface ToastViewportState", "export interface ToastViewportProps");
    });
  },
});
