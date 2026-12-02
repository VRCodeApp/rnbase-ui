"use client";
import * as React from "react";
import { Store } from "@base-ui/utils/store";
import { useBaseUiId } from "../../internals/useBaseUiId";
import { resolveRenderedId } from "../../internals/resolveRenderedId";
import { CompositeRoot } from "../../internals/composite/root/CompositeRoot";
import { popupTransitionStateMapping } from "../../utils/popups/popupStateMapping";
import { useNativePortalBridge } from "../../utils/popups/portal/useNativePortalBridge.native";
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
}

export const NavigationMenuContent = React.forwardRef(function NavigationMenuContent(
  componentProps: NavigationMenuContentProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { contextBridge } = componentProps;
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

  // Only the moved content subscribes to source props and contexts. Updating them
  // does not re-register the item and re-render the root.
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
  );

  return viewport || hasMountedInViewport ? null : (
    <NativeContent
      componentProps={componentProps}
      forwardedRef={forwardedRef}
      id={id}
      active={displayedValue === item.value}
      moved={false}
    />
  );
});

function MovedContent({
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
}

export namespace NavigationMenuContent {
  export type State = NavigationMenuContentState;
  export type Props = NavigationMenuContentProps;
}
