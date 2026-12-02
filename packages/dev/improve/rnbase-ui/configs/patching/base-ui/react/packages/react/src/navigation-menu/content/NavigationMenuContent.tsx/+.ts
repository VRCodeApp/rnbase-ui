import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from react-dom",
        `import { Store } from "@base-ui/utils/store";

import { useBaseUiId } from "../../internals/useBaseUiId";

import { resolveRenderedId } from "../../internals/resolveRenderedId";`,
      );
      module.remove(
        "import from @base-ui/utils/useIsoLayoutEffect",
        "import from @base-ui/utils/useStableCallback",
        "import from @base-ui/utils/inertValue",
        "import from @base-ui/utils/empty",
        "import from @base-ui/utils/shadowDom",
        "import from ../../utils/popups/tree/PopupTree",
        "import from ../../internals/types",
        "import from ../root/NavigationMenuRootContext",
        "import from ../item/NavigationMenuItemContext",
        'import type { TransitionStatus } from "../../internals/useTransitionStatus" ;',
        'import { useTransitionStatus } from "../../internals/useTransitionStatus" ;',
        "import from ../../internals/useOpenChangeComplete",
        "import from ../../internals/getStateAttributesProps",
      );
      module.replace(
        "import from ./NavigationMenuContentDataAttributes",
        `import { useNativePortalBridge } from "../../utils/popups/portal/useNativePortalBridge.native";

import type { PortalContextBridge } from "../../utils/popups/portal/NativePortalHost.native";

import {
  NavigationMenuItemContext,
  useNavigationMenuItemContext,
} from "../item/NavigationMenuItemContext";

import { useNavigationMenuRootContext } from "../root/NavigationMenuRootContext";

import type {
  NavigationMenuContentProps as SharedNavigationMenuContentProps,
  NavigationMenuContentState,
} from "./NavigationMenuContent.tsx";

export type { NavigationMenuContentState } from "./NavigationMenuContent.tsx";

export interface NavigationMenuContentProps extends SharedNavigationMenuContentProps {
  contextBridge?: PortalContextBridge | undefined;
}`,
      );
      module.remove("const stateAttributesMapping");
      module.signature(
        "export const NavigationMenuContent",
        `export const NavigationMenuContent = React.forwardRef(function NavigationMenuContent(
  componentProps: NavigationMenuContentProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) `,
      );
      {
        const body = module.body("export const NavigationMenuContent");
        body.replace(
          "const { render",
          `const { contextBridge } = componentProps;

const item = useNavigationMenuItemContext();

const { viewport, registerContent, displayedValue } = useNavigationMenuRootContext();

const [hasMountedInViewport, setHasMountedInViewport] = React.useState(false);

if (viewport && !hasMountedInViewport) {
    setHasMountedInViewport(true);
  }

const baseBridge = useNativePortalBridge();

const key = React.useId();

const id = resolveRenderedId(componentProps, useBaseUiId()) || undefined;

const [source] = React.useState(
    () => new Store({ componentProps, forwardedRef, baseBridge, contextBridge, id, item }),
  );

React.useLayoutEffect(() => {
    source.update({ componentProps, forwardedRef, baseBridge, contextBridge, id, item });
  }, [baseBridge, componentProps, contextBridge, forwardedRef, id, item, source]);

React.useLayoutEffect(
    () =>
      registerContent(key, {
        value: item.value,
        id,
        render(active) {
          return <MovedContent key={key} source={source} active={active} />;
        },
      }),
    [id, item.value, key, registerContent, source],
  );`,
        );
        body.remove(
          "const { mounted :",
          "const { value",
          "const nodeId",
          "const open",
          "const ref",
          "const [ hasMountedInPortal",
          "const [ focusInside",
          "const { mounted ,",
          "if ( mounted &&",
          "useOpenChangeComplete ( { ref",
          "useIsoLayoutEffect ( ( )",
          "const state",
          "const handleCurrentContentRef",
          "const commonProps",
          "const defaultProps",
          "const portalContainer",
          "const hidden",
          "const shouldRenderInline",
          "if ( keepMounted &&",
          "if ( shouldRenderInline )",
          "if ( ! portalContainer",
        );
        body.replace(
          "return",
          `return viewport || hasMountedInViewport ? null : (
    <NativeContent
      componentProps={componentProps}
      forwardedRef={forwardedRef}
      id={id}
      active={displayedValue === item.value}
      moved={false}
    />
  );`,
        );
      }
      module.replace(
        "export interface NavigationMenuContentState",
        `function MovedContent({
  source,
  active,
}: {
  source: Store<{
    componentProps: NavigationMenuContentProps;
    forwardedRef: React.ForwardedRef<HTMLDivElement>;
    baseBridge: PortalContextBridge;
    contextBridge: PortalContextBridge | undefined;
    id: string | undefined;
    item: ReturnType<typeof useNavigationMenuItemContext>;
  }>;
  active: boolean;
}) {
  const { componentProps, forwardedRef, baseBridge, contextBridge, id, item } =
    React.useSyncExternalStore(source.subscribe, source.getSnapshot);
  const content = <NativeContent {...{ active, componentProps, forwardedRef, id }} moved />;
  return baseBridge(
    <NavigationMenuItemContext.Provider value={item}>
      {contextBridge ? contextBridge(content) : content}
    </NavigationMenuItemContext.Provider>,
  );
}

function NativeContent({
  active,
  componentProps,
  forwardedRef,
  id,
  moved,
}: {
  active: boolean;
  componentProps: NavigationMenuContentProps;
  forwardedRef: React.ForwardedRef<HTMLDivElement>;
  id: string | undefined;
  moved: boolean;
}) {
  const {
    className,
    render,
    style,
    keepMounted = false,
    contextBridge: _contextBridge,
    ...elementProps
  } = componentProps;
  const { open, activationDirection, transitionStatus, hoverProps, popupFocusProps } =
    useNavigationMenuRootContext();
  if (!active && !keepMounted) {
    return null;
  }
  return (
    <CompositeRoot
      render={render}
      className={className}
      style={style}
      refs={[forwardedRef]}
      orientation="both"
      enableHomeAndEndKeys
      state={{ open: open && active, activationDirection, transitionStatus }}
      stateAttributesMapping={popupTransitionStateMapping}
      props={[
        {
          id,
          "aria-hidden": !active || undefined,
          hidden: !active,
          pointerEvents: active && open ? undefined : "none",
          ...(!moved && { ...hoverProps, onFocus: popupFocusProps.onFocus }),
        },
        elementProps,
      ]}
    />
  );
}`,
      );
      module.remove("export interface NavigationMenuContentProps");
    });
  },
});
