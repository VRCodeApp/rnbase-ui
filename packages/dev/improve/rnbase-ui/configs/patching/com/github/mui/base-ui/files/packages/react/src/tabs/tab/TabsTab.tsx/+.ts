import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @base-ui/utils/owner",
        'import { findNodeHandle, type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";',
      );
      module.remove(
        "import from @base-ui/utils/useIsoLayoutEffect",
        "import from @base-ui/utils/useStableCallback",
        "import from @base-ui/utils/shadowDom",
      );
      module.replace(
        "import from ../../internals/useRenderElement",
        'import { unwrapLazyRenderProp, useRenderElement } from "../../internals/useRenderElement";',
      );
      module.remove("import from ../../internals/types");
      module.remove("import from ../../internals/composite/constants");
      module.before(
        "import from ../../internals/composite/root/CompositeRootContext",
        'import { COMPOSITE_KEYS } from "../../internals/composite/composite";',
      );
      module.remove("import from ../root/TabsRoot");
      module.replace(
        "import from ../list/TabsListContext",
        `import { useTabsListContext } from "../list/TabsListContext.native";

import { getTabTranslation } from "../indicator/tabsLayoutMeasurements.native";`,
      );
      module.before(
        "import from ../../internals/reasons",
        `import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import { getNativeMouseModifiers, isNativeNonPrimaryMousePress, isNativeNonPrimaryMouseRelease } from "../../internals/nativeMouseModifiers.native";
import { focusNativeCompositeTab, hasNativeCompositeTabs } from "../../rn-host.native";`,
      );
      module.before(
        "export const TabsTab",
        `import type { TabsTab as SharedTabsTab } from "./TabsTab.tsx";

export type {
  TabsTabActivationDirection,
  TabsTabMetadata,
  TabsTabPosition,
  TabsTabProps,
  TabsTabSize,
  TabsTabState,
  TabsTabValue,
} from "./TabsTab.tsx";`,
      );
      {
        const body = module.body("export const TabsTab");
        body.replace(
          "const { className",
          `const {
    className: _className,
    disabled: disabledProp = false,
    render,
    value,
    id: idProp,
    nativeButton = true,
    style: _style,
    ...elementProps
  } = componentProps;`,
        );
        body.replace(
          "const { value",
          `const {
    value: selected,
    getTabPanelIdByValue,
    onValueChange,
    orientation,
    tabActivationDirection,
  } = useTabsRootContext();`,
        );
        body.replace(
          "const { activateOnFocus",
          `const {
    activateOnFocus,
    focusedTab,
    dispatchListKeyDown,
    listRef,
    setTabLayout,
    setTabTranslation,
  } = useTabsListContext();`,
        );
        body.replace(
          "const { highlightedIndex",
          "const { onHighlightedIndexChange, relayKeyboardEvent } = useCompositeRootContext();",
        );
        body.replace(
          "const tabMetadata",
          `const active = value === selected;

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
  );`,
        );
        body.replace(
          "const { compositeProps",
          "const { compositeProps, compositeRef, index } = useCompositeItem({ metadata });",
        );
        body.remove(
          "const active",
          "const isNavigatingRef",
          "const unobserveTabElementRef",
          "const observeTabElement",
          "useIsoLayoutEffect ( ( )",
        );
        body.replace(
          "const { getButtonProps",
          `const { getButtonProps, buttonRef } = useButton({
    disabled,
    native: nativeButton,
    androidStockSpaceClick: nativeButton && !render ? "always" : undefined,
    focusableWhenDisabled,
    composite: false,
  });`,
        );
        body.replace(
          "const tabPanelId",
          `const layoutRevision = React.useRef(0);

const pointer = React.useRef<{ id: number; button: number; activated: boolean } | null>(null);
const heldNonPrimaryTouch = React.useRef<number | undefined>(undefined);
const mouse = getNativeMouseModifiers();

// The composite already owns a focus command for its registered stock tabs.
React.useLayoutEffect(() => {
    const tab = buttonRef.current;
    if (!tab || !hasNativeCompositeTabs || index < 0 || render || !nativeButton || hidden || disabled) return;
    const tag = findNodeHandle(tab as unknown as React.Component);
    if (tag == null) return;
    const original = Object.getOwnPropertyDescriptor(tab, "focus");
    const previous = tab.focus;
    const focus = (options?: FocusOptions) => {
      const list = listRef.current;
      if (list?.tagName === "RN:RnbaseHardwareKeyScope") {
        focusNativeCompositeTab(list, -1, tag);
      } else {
        previous.call(tab, options);
      }
    };
    Object.defineProperty(tab, "focus", { configurable: true, writable: true, value: focus });
    return () => {
      if (tab.focus !== focus) return;
      if (original) Object.defineProperty(tab, "focus", original);
      else Reflect.deleteProperty(tab, "focus");
    };
  }, [buttonRef, disabled, hidden, index, listRef, nativeButton, render]);

React.useLayoutEffect(() => {
    if (active && !disabled && !hidden && index >= 0 && focusedTab.current == null) {
      onHighlightedIndexChange(index);
    }
  }, [active, disabled, hidden, focusedTab, index, onHighlightedIndexChange]);

React.useLayoutEffect(
    () => () => {
      layoutRevision.current += 1;
      setTabLayout(value, null);
      if (focusedTab.current === value) {
        focusedTab.current = null;
      }
    },
    [focusedTab, setTabLayout, value],
  );`,
        );
        body.remove("const isPressingRef", "const isMainButtonRef");
        body.replace(
          "function activate",
          `function activate(event: React.SyntheticEvent) {
    if (!active && !disabled && !isNativeEventPrevented(event)) {
      onValueChange(
        value,
        createChangeEventDetails(REASONS.none, event.nativeEvent, undefined, {
          activationDirection: "none",
        }),
      );
      return true;
    }
    return false;
  }

function releaseResponder(event: React.TouchEvent<HTMLElement>) {
    const id = (event.nativeEvent as { identifier?: number }).identifier;
    if (heldNonPrimaryTouch.current === id) heldNonPrimaryTouch.current = undefined;
  }

function releasePointer(event: React.PointerEvent<HTMLElement>) {
    if (pointer.current?.id === event.nativeEvent.pointerId) {
      pointer.current = null;
    }
  }`,
        );
        body.remove(
          "function onClick",
          "function onFocus",
          "function onPointerDown",
          "const state",
        );
        body.replace(
          "const element",
          `const element = useRenderElement("button", componentProps, {
    state: { active, disabled, orientation, tabActivationDirection },
    ref: [forwardedRef, buttonRef, compositeRef],
    props: [
      { ...compositeProps, tabIndex: undefined },
      {
        role: "tab",
        id,
        "aria-controls": getTabPanelIdByValue(value),
        "aria-selected": active,
        onClick(event: React.SyntheticEvent) {
          const button = (event.nativeEvent as Partial<React.MouseEvent>).button;
          const gesture = pointer.current;
          pointer.current = null;
          if ((button == null || button === 0) && !gesture?.activated && !gesture?.button && !isNativeNonPrimaryMouseRelease(mouse, event)) {
            activate(event);
          }
        },
        ...(mouse?.isNonPrimaryPress && {
          onTouchStart(event: React.TouchEvent<HTMLElement>) {
            if (isNativeNonPrimaryMousePress(mouse, event)) {
              heldNonPrimaryTouch.current = (event.nativeEvent as { identifier?: number }).identifier;
            }
          },
          onTouchEnd: releaseResponder,
          onTouchCancel: releaseResponder,
        }),
        onPointerDown(event: React.PointerEvent<HTMLElement>) {
          const { button, pointerId, pointerType } = event.nativeEvent;
          if (pointerType !== "mouse") return;
          pointer.current = {
            id: pointerId,
            button,
            activated: button === 0 && activateOnFocus && activate(event),
          };
          const scope = listRef.current;
          if (button === 0 && !disabled && !isNativeEventPrevented(event)
              && hasNativeCompositeTabs && scope?.tagName === "RN:RnbaseHardwareKeyScope") {
            const tag = findNodeHandle(buttonRef.current as unknown as React.Component);
            // Pointer focus starts without an Android keyboard source tag.
            if (tag != null) focusNativeCompositeTab(scope, -1, tag);
          }
        },
        onPointerCancel: releasePointer,
        onPointerLeave(event: React.PointerEvent<HTMLElement>) {
          // A mouse released elsewhere won't emit pointerup here.
          releasePointer(event);
        },
        onPointerUp(event: React.PointerEvent<HTMLElement>) {
          if (!pointer.current?.activated) releasePointer(event);
        },
        onKeyDown(event: React.KeyboardEvent<HTMLElement>) {
          pointer.current = null;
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
          if (activateOnFocus && !pointer.current && heldNonPrimaryTouch.current === undefined) {
            activate(event);
          }
        },
        onBlur() {
          pointer.current = null;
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
  });`,
        );
        body.before(
          "return",
          `const { x, y, widthRatio, heightRatio } = getTabTranslation(
    (element.props as { style?: StyleProp<ViewStyle> }).style,
  );

React.useLayoutEffect(() => {
    if (x || y || widthRatio || heightRatio) {
      setTabTranslation(value, { x, y, widthRatio, heightRatio });
      return () => setTabTranslation(value, null);
    }
    return undefined;
  }, [value, setTabTranslation, x, y, widthRatio, heightRatio]);`,
        );
      }
      module.remove(
        "export type TabsTabValue",
        "export type TabsTabActivationDirection",
        "export interface TabsTabPosition",
        "export interface TabsTabSize",
        "export interface TabsTabMetadata",
        "export interface TabsTabState",
        "export interface TabsTabProps",
      );
      module.replace(
        "export namespace TabsTab",
        `export namespace TabsTab {
  export type Value = SharedTabsTab.Value;
  export type ActivationDirection = SharedTabsTab.ActivationDirection;
  export type Position = SharedTabsTab.Position;
  export type Size = SharedTabsTab.Size;
  export type Metadata = SharedTabsTab.Metadata;
  export type State = SharedTabsTab.State;
  export type Props = SharedTabsTab.Props;
}`,
      );
    });
  },
});
