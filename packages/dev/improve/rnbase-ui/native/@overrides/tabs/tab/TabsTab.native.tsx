"use client";
import * as React from "react";
import type { LayoutChangeEvent, StyleProp, ViewStyle } from "react-native";
import { useBaseUiId } from "../../internals/useBaseUiId";
import { resolveRenderedId } from "../../internals/resolveRenderedId";
import { unwrapLazyRenderProp, useRenderElement } from "../../internals/useRenderElement";
import { useButton } from "../../internals/use-button";
import { useCompositeItem } from "../../internals/composite/item/useCompositeItem";
import { COMPOSITE_KEYS } from "../../internals/composite/composite";
import { useCompositeRootContext } from "../../internals/composite/root/CompositeRootContext";
import { useTabsRootContext } from "../root/TabsRootContext";
import { tabsStateAttributesMapping } from "../root/stateAttributesMapping";
import { useTabsListContext } from "../list/TabsListContext.native";
import { getTabTranslation } from "../indicator/tabsLayoutMeasurements.native";
import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { REASONS } from "../../internals/reasons";
import type { TabsTab as SharedTabsTab } from "./TabsTab.tsx";

export type {
  TabsTabActivationDirection,
  TabsTabMetadata,
  TabsTabPosition,
  TabsTabProps,
  TabsTabSize,
  TabsTabState,
  TabsTabValue,
} from "./TabsTab.tsx";

export const TabsTab = React.forwardRef(function TabsTab(
  componentProps: TabsTab.Props,
  forwardedRef: React.ForwardedRef<HTMLElement>,
) {
  const {
    className: _className,
    disabled: disabledProp = false,
    render,
    value,
    id: idProp,
    nativeButton = true,
    style: _style,
    ...elementProps
  } = componentProps;
  const {
    value: selected,
    getTabPanelIdByValue,
    onValueChange,
    orientation,
    tabActivationDirection,
  } = useTabsRootContext();
  const {
    activateOnFocus,
    focusedTab,
    dispatchListKeyDown,
    listRef,
    setTabLayout,
    setTabTranslation,
  } = useTabsListContext();
  const { onHighlightedIndexChange, relayKeyboardEvent } = useCompositeRootContext();
  const defaultId = useBaseUiId(idProp);
  const id = resolveRenderedId(componentProps, defaultId) || undefined;
  const active = value === selected;
  const renderedElement = unwrapLazyRenderProp(render);
  const renderedProps = React.isValidElement<{ disabled?: boolean; hidden?: boolean }>(
    renderedElement,
  )
    ? renderedElement.props
    : undefined;
  const disabled = disabledProp || renderedProps?.disabled === true;
  const focusableWhenDisabled = renderedProps?.disabled !== true;
  const hidden = componentProps.hidden || renderedProps?.hidden;
  const metadata = React.useMemo(
    () => ({
      active,
      disabled,
      id,
      value,
      focusableWhenDisabled,
      hidden,
    }),
    [active, disabled, id, value, focusableWhenDisabled, hidden],
  );
  const { compositeProps, compositeRef, index } = useCompositeItem({ metadata });
  const { getButtonProps, buttonRef } = useButton({
    disabled,
    native: nativeButton,
    focusableWhenDisabled,
    composite: false,
  });
  const layoutRevision = React.useRef(0);

  React.useLayoutEffect(() => {
    if (active && !disabled && index >= 0 && focusedTab.current == null) {
      onHighlightedIndexChange(index);
    }
  }, [active, disabled, focusedTab, index, onHighlightedIndexChange]);

  React.useLayoutEffect(
    () => () => {
      layoutRevision.current += 1;
      setTabLayout(value, null);
      if (focusedTab.current === value) {
        focusedTab.current = null;
      }
    },
    [focusedTab, setTabLayout, value],
  );

  function activate(event: React.SyntheticEvent) {
    if (!active && !disabled && !isNativeEventPrevented(event)) {
      onValueChange(
        value,
        createChangeEventDetails(REASONS.none, event.nativeEvent, undefined, {
          activationDirection: "none",
        }),
      );
    }
  }

  const element = useRenderElement("button", componentProps, {
    state: { active, disabled, orientation, tabActivationDirection },
    ref: [forwardedRef, buttonRef, compositeRef],
    props: [
      { ...compositeProps, tabIndex: undefined },
      {
        role: "tab",
        id,
        "aria-controls": getTabPanelIdByValue(value),
        "aria-selected": active,
        onClick: activate,
        onKeyDown(event: React.KeyboardEvent<HTMLElement>) {
          const key = event.nativeEvent?.key ?? event.key;
          if (
            COMPOSITE_KEYS.has(key) &&
            (event.target == null || event.target === event.currentTarget)
          ) {
            // Native focus targets can receive a key without bubbling. Notify
            // the public list handler before the composite consumes the key.
            dispatchListKeyDown(event);
            relayKeyboardEvent?.(event);
          }
        },
        onFocus(event: React.FocusEvent<HTMLElement>) {
          focusedTab.current = value;
          if (activateOnFocus) {
            activate(event);
          }
        },
        onBlur() {
          if (focusedTab.current === value) {
            focusedTab.current = null;
          }
        },
        onLayout(event: LayoutChangeEvent) {
          const local = event.nativeEvent.layout;
          const revision = ++layoutRevision.current;
          setTabLayout(value, local);
          const tab = buttonRef.current as unknown as {
            getBoundingClientRect?: () => unknown;
            measureLayout?: (
              parent: unknown,
              success: (x: number, y: number, width: number, height: number) => void,
            ) => void;
          } | null;
          if (tab?.measureLayout && !tab.getBoundingClientRect && listRef.current) {
            tab.measureLayout(listRef.current, (x, y, width, height) => {
              if (layoutRevision.current === revision) {
                setTabLayout(value, { x, y, width, height });
              }
            });
          }
        },
      },
      elementProps,
      getButtonProps,
    ],
    stateAttributesMapping: tabsStateAttributesMapping,
  });
  const { x, y, widthRatio, heightRatio } = getTabTranslation(
    (element.props as { style?: StyleProp<ViewStyle> }).style,
  );
  React.useLayoutEffect(() => {
    if (x || y || widthRatio || heightRatio) {
      setTabTranslation(value, { x, y, widthRatio, heightRatio });
      return () => setTabTranslation(value, null);
    }
    return undefined;
  }, [value, setTabTranslation, x, y, widthRatio, heightRatio]);
  return element;
});

export namespace TabsTab {
  export type Value = SharedTabsTab.Value;
  export type ActivationDirection = SharedTabsTab.ActivationDirection;
  export type Position = SharedTabsTab.Position;
  export type Size = SharedTabsTab.Size;
  export type Metadata = SharedTabsTab.Metadata;
  export type State = SharedTabsTab.State;
  export type Props = SharedTabsTab.Props;
}
