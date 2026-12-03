import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from react-dom",
        `import { useWindowDimensions } from "react-native";

import { useRenderElement } from "../../internals/useRenderElement";

import { measureNativeRect, useNativeAnchoredLayout } from "../../internals/useNativeAnchoredLayout.native";

import type { NativePositionerAnchor } from "../../internals/useNativeAnchoredLayout.native";

import { popupTransitionStateMapping } from "../../utils/popups/popupStateMapping";`,
      );
      module.remove(
        "import from @base-ui/utils/addEventListener",
        "import from @base-ui/utils/mergeCleanups",
        "import from @base-ui/utils/owner",
        "import from ../../utils/popups/focus/tabbable",
        "import from ../../internals/types",
      );
      module.replace(
        "import from ../root/NavigationMenuRootContext",
        'import { useNavigationMenuRootContext } from "../root/NavigationMenuRootContext";',
      );
      module.remove(
        "import from ../portal/NavigationMenuPortalContext",
        'import type { Align , Side , UseAnchorPositioningSharedParameters , } from "../../internals/useAnchorPositioning" ;',
        'import { useAnchorPositioning } from "../../internals/useAnchorPositioning" ;',
        "import from ../../utils/popups/floating-root/useFloatingRootStore",
      );
      module.replace(
        "import from ../../internals/constants",
        `import type {
  NavigationMenuPositionerProps as SharedNavigationMenuPositionerProps,
  NavigationMenuPositionerState,
} from "./NavigationMenuPositioner.tsx";

export type { NavigationMenuPositionerState } from "./NavigationMenuPositioner.tsx";

export interface NavigationMenuPositionerProps extends Omit<
  SharedNavigationMenuPositionerProps,
  "anchor"
> {
  anchor?: NativePositionerAnchor | undefined;
}`,
      );
      module.remove(
        "import from ../../utils/popups/positioning/adaptiveOriginMiddleware",
        "import from ../../utils/popups/positioning/usePositioner",
      );
      {
        const body = module.body("export const NavigationMenuPositioner");
        body.before(
          "const { open",
          `const {
    className: _className,
    render: _render,
    style: _style,
    anchor,
    side = "bottom",
    align = "center",
    positionMethod,
    sideOffset,
    alignOffset,
    collisionBoundary,
    collisionPadding,
    collisionAvoidance,
    arrowPadding,
    sticky,
    disableAnchorTracking,
    ...elementProps
  } = componentProps;`,
        );
        body.replace(
          "const { open",
          "const { open, displayedValue, activeTrigger, mounted, setPositionerElement, store } = useNavigationMenuRootContext();",
        );
        body.replace(
          "const { className",
          `const layout = useNativeAnchoredLayout({
    anchor: anchor ?? activeTrigger,
    side,
    align,
    sideOffset,
    alignOffset,
    positionMethod,
    collisionBoundary,
    collisionPadding,
    collisionAvoidance,
    arrowPadding,
    sticky,
    disableAnchorTracking,
    shift: { rootBoundary: "layoutViewport" },
    active: mounted,
  });`,
        );
        body.remove(
          "const keepMounted",
          "const nodeId",
          "const initialInstantTimeout",
          "const resizeTimeout",
          "const [ instant",
          "const needsInitialInstantResetRef",
          "React . useEffect ( ( ) => { if ( ! positionerElement",
          "const fallbackRootStore",
          "const interactionStore",
          "const domReference",
          "const positioning",
        );
        body.before(
          "const state",
          `const sizeOwner = React.useMemo(() => ({ displayedValue, open }), [displayedValue, open]);
  const currentSizeOwner = React.useRef<typeof sizeOwner | null>(null);
  const pendingSize = React.useRef<symbol | null>(null);
  React.useLayoutEffect(() => {
    currentSizeOwner.current = sizeOwner;
    return () => { currentSizeOwner.current = null; };
  }, [sizeOwner]);

  const { ref, setSize } = layout;
  const measureSize = React.useCallback(() => {
    const node = ref.current;
    if (!node || currentSizeOwner.current !== sizeOwner || !sizeOwner.open) {
      return undefined;
    }

    const request = Symbol();
    pendingSize.current = request;
    measureNativeRect(node, (rect) => {
      if (
        pendingSize.current === request &&
        currentSizeOwner.current === sizeOwner &&
        ref.current === node &&
        rect && (rect.width > 0 || rect.height > 0)
      ) {
        setSize(rect.width, rect.height);
      }
    });
    return () => {
      if (pendingSize.current === request) {
        pendingSize.current = null;
      }
    };
  }, [ref, setSize, sizeOwner]);

  const { width, height } = useWindowDimensions();
  const previousWindow = React.useRef({ width, height });
  const [instant, setInstant] = React.useState(open);
  const instantTimeout = useTimeout();

  React.useLayoutEffect(() => {
    const resized = previousWindow.current.width !== width || previousWindow.current.height !== height;
    if (resized) {
      previousWindow.current = { width, height };
    }
    if (!open) {
      instantTimeout.clear();
      setInstant(false);
    } else if (resized) {
      setInstant(true);
      instantTimeout.start(100, () => setInstant(false));
    } else if (instant && !instantTimeout.isStarted()) {
      instantTimeout.start(0, () => setInstant(false));
    }
  }, [height, instant, instantTimeout, open, width]);`,
        );
        body.replace(
          "const state",
          `const state: NavigationMenuPositionerState = {
    open,
    side: layout.side,
    align: layout.align,
    anchorHidden: layout.anchorHidden,
    instant,
  };`,
        );
        body.remove("React . useEffect ( ( ) => { if ( ! open");
        body.replace(
          "const element",
          `const element = useRenderElement("div", componentProps, {
    state,
    ref: [forwardedRef, layout.ref, setPositionerElement],
    props: [
      {
        style: layout.style,
        collapsable: false,
        onLayout(event: Parameters<typeof layout.onLayout>[0]) {
          const { width, height } = event.nativeEvent.layout;
          // Ignore queued layout for the previous panel and preserve the measured
          // size through a transient empty layout or an explicitly retained exit.
          if (currentSizeOwner.current === sizeOwner && sizeOwner.open && (width > 0 || height > 0)) {
            pendingSize.current = null;
            setSize(width, height);
          }
        },
        hidden: !mounted,
        "aria-hidden": !mounted || undefined,
      },
      elementProps,
    ],
    stateAttributesMapping: popupTransitionStateMapping,
  });`,
        );
        body.before(
          "return",
          `const context = {
    store,
    measureSize,
    side: layout.side,
    align: layout.align,
    anchorHidden: layout.anchorHidden,
    arrowRef: layout.arrowRef,
    arrowUncentered: layout.arrowUncentered,
    arrowStyles: layout.arrowStyle,
  };`,
        );
        body.replace(
          "return",
          `return (
    <NavigationMenuPositionerContext.Provider value={context}>
      {element}
    </NavigationMenuPositionerContext.Provider>
  );`,
        );
      }
      module.remove(
        "export interface NavigationMenuPositionerState",
        "export interface NavigationMenuPositionerProps",
      );
    });
  },
});
