"use client";

import * as React from "react";
import { registerNativeHostSelectors } from "@rnbase-ui/utils/shadowDom";
import {
  codegenNativeCommands,
  findNodeHandle,
  Image,
  Linking,
  Platform,
  Pressable,
  requireNativeComponent,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TurboModuleRegistry,
  UIManager,
  View,
  type GestureResponderEvent,
  type ImageProps,
  type ImageStyle,
  type PressableProps,
  type Role,
  type ScrollViewProps,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type TurboModule,
  type ViewProps,
  type ViewStyle,
} from "react-native";
// Both templates are copied beside each other in the public package.
// oxlint-disable-next-line flatcap/no-relative-imports
import { NativeFocusHiddenContext } from "./native-focus-visibility.native";

// React Native 0.88.1 sends no View key events on iOS. The package's bridge turns hardware presses on
// the focused View into the keyDown and keyUp events an Android View sends, so the same handlers run.
function enableNativeViewKeys() {
  if (Platform.OS !== "ios") return false;
  const bridge = TurboModuleRegistry.get<TurboModule & { enable?: () => boolean }>(
    "RnbaseViewKeys",
  );
  if (typeof bridge?.enable !== "function") return false;
  const name = "RnbaseViewKeyEvents";
  const phases = (bubbled: string) => ({
    phasedRegistrationNames: { bubbled, captured: bubbled + "Capture" },
  });
  // No View of this name is mounted. Its config declares the two event names to the renderer.
  require("react-native/Libraries/NativeComponent/NativeComponentRegistry").get(name, () => ({
    uiViewClassName: name,
    bubblingEventTypes: { topKeyDown: phases("onKeyDown"), topKeyUp: phases("onKeyUp") },
    validAttributes: {},
  }));
  require("react-native/Libraries/Renderer/shims/ReactNativeViewConfigRegistry").get(name);
  return bridge.enable();
}
export const hasNativeViewKeys = enableNativeViewKeys();

type TextTag =
  | "abbr"
  | "b"
  | "code"
  | "em"
  | "h1"
  | "h2"
  | "h3"
  | "h4"
  | "h5"
  | "h6"
  | "i"
  | "kbd"
  | "label"
  | "output"
  | "p"
  | "small"
  | "span"
  | "strong"
  | "time";

type NativeProps<Tag> = Tag extends "input" | "textarea"
  ? TextInputProps
  : Tag extends "img"
    ? ImageProps
    : Tag extends "rn-scroll-view"
      ? ScrollViewProps
      : Tag extends TextTag
        ? TextProps
        : PressableProps;

export type NativeHostStyle = StyleProp<ViewStyle | TextStyle | ImageStyle>;

export type NativeHostRef<Tag> = Tag extends "input" | "textarea"
  ? React.ComponentRef<typeof TextInput>
  : Tag extends "img"
    ? React.ComponentRef<typeof Image>
    : Tag extends "rn-scroll-view"
      ? React.ComponentRef<typeof ScrollView>
      : Tag extends TextTag
        ? React.ComponentRef<typeof Text>
        : React.ComponentRef<typeof View>;

type WebProps<Tag> = Tag extends keyof React.JSX.IntrinsicElements
  ? React.JSX.IntrinsicElements[Tag]
  : React.HTMLAttributes<HTMLElement>;

export type NativeHostProps<Tag> = Omit<NativeProps<Tag>, keyof WebProps<Tag> | "style" | "ref">;

type NativeRenderStyle<Tag> = Tag extends "input" | "textarea" | "img" | "rn-scroll-view" | TextTag
  ? NativeProps<Tag>["style"]
  : ViewProps["style"];

export type NativeHostRenderProps<Tag> = Omit<
  NativeProps<Tag>,
  "children" | "onClick" | "ref" | "style"
> & {
  children?: Tag extends "img" ? ImageProps["children"] : React.ReactNode;
  className?: string;
  key?: React.Key | null;
  ref?: React.Ref<NativeHostRef<Tag>>;
  style?: NativeRenderStyle<Tag>;
};

type NativeAdapterProps<Tag> = Omit<WebProps<Tag>, keyof NativeProps<Tag> | "style" | "ref"> &
  Omit<NativeProps<Tag>, "style" | "ref"> & {
    style?: NativeHostStyle;
    ref?: React.Ref<NativeHostRef<Tag>>;
  };

type NativeEventHandler = (event: GestureResponderEvent) => void;
type HostProps = Record<string, any>;

const textTags = new Set<string>([
  "abbr",
  "b",
  "code",
  "em",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "i",
  "kbd",
  "label",
  "output",
  "p",
  "small",
  "span",
  "strong",
  "time",
] satisfies TextTag[]);

const implicitRoles = new Map<string, Role>([
  ["button", "button"],
  ["dialog", "dialog"],
  ["fieldset", "group"],
  ["form", "form"],
  ["img", "img"],
  ["li", "listitem"],
  ["nav", "navigation"],
  ["ol", "list"],
  ["output", "status"],
  ["ul", "list"],
]);

const nativeRoles = new Map<string, Role>([
  ["gridcell", "cell"],
  ["listbox", "list"],
  ["menuitemcheckbox", "checkbox"],
  ["menuitemradio", "radio"],
]);

const hiddenStyle = { display: "none" } as const;
const layoutControlRoles = new Set([
  "button",
  "checkbox",
  "menuitem",
  "option",
  "radio",
  "switch",
  "tab",
]);

function booleanAttribute(value: unknown): boolean | undefined {
  if (value === true || value === "true") {
    return true;
  }
  if (value === false || value === "false") {
    return false;
  }
  return undefined;
}

function checkedAttribute(value: unknown): boolean | "mixed" | undefined {
  return value === "mixed" ? value : booleanAttribute(value);
}

function nativeChildren(children: React.ReactNode): React.ReactNode {
  const nodes: React.ReactNode[] = [];
  let text: string | undefined;

  function flushText() {
    if (text !== undefined) {
      nodes.push(<Text key={`text-${nodes.length}`}>{text}</Text>);
      text = undefined;
    }
  }

  // Adjacent JSX primitives form one text label. RN otherwise inserts spaces when it
  // derives the accessible name from separate sibling Text hosts.
  for (const child of React.Children.toArray(children)) {
    if (typeof child === "string" || typeof child === "number" || typeof child === "bigint") {
      text = (text ?? "") + String(child);
      continue;
    }
    flushText();
    if (
      React.isValidElement<{ children?: React.ReactNode }>(child) &&
      child.type === React.Fragment
    ) {
      nodes.push(React.cloneElement(child, {}, nativeChildren(child.props.children)));
    } else {
      nodes.push(child);
    }
  }
  flushText();
  return nodes;
}

function activationHandler(
  onPress: NativeEventHandler | undefined,
  onClick: NativeEventHandler | undefined,
  href: string | undefined,
): NativeEventHandler | undefined {
  if (!onClick && !href) {
    return onPress;
  }
  return (event) => {
    onPress?.(event);
    if (
      !isDefaultPrevented(event) &&
      !("baseUIHandlerPrevented" in event && event.baseUIHandlerPrevented)
    ) {
      onClick?.(event);
    }
    if (href && !isDefaultPrevented(event)) {
      void Linking.openURL(href).catch(() => {});
    }
  };
}

function isDefaultPrevented(event: GestureResponderEvent) {
  return event.defaultPrevented || event.isDefaultPrevented?.();
}

function getDisabled(
  disabled: boolean | undefined,
  ariaDisabled: unknown,
  accessibilityDisabled: boolean | undefined,
) {
  return disabled === true
    ? true
    : (booleanAttribute(ariaDisabled) ?? accessibilityDisabled ?? disabled);
}

function selectorAttributes(props: HostProps) {
  const attributes = new Map<string, string>();
  const values = {
    id: props.id ?? props.nativeID,
    class: props.className,
    "data-testid": props.testID ?? props["data-testid"],
    role: props.role ?? props.accessibilityRole,
    href: props.href,
    type: props.type,
    tabindex: props.tabIndex,
    contenteditable: props.contentEditable,
  };
  for (const [name, value] of Object.entries(values)) {
    if (value != null) attributes.set(name, String(value));
  }
  for (const name of ["disabled", "hidden", "inert", "readOnly"]) {
    if (props[name]) attributes.set(name.toLowerCase(), "");
  }
  for (const [name, value] of Object.entries(props)) {
    if (
      (name.startsWith("aria-") || name.startsWith("data-")) &&
      (typeof value === "string" || typeof value === "boolean" || typeof value === "number")
    ) {
      if (name === "data-testid" && attributes.has(name)) continue;
      attributes.set(name.toLowerCase(), String(value));
    }
  }
  return attributes;
}

function resolveNativeHost(
  tag: string,
  props: HostProps,
): { component: React.JSXElementConstructor<HostProps>; props: HostProps } {
  const {
    __nativeReadOnlyFocusable,
    accessibilityElementsHidden,
    accessibilityLabel,
    accessibilityLabelledBy,
    accessibilityLiveRegion,
    accessibilityRole,
    accessibilityState,
    accessibilityValue,
    accessibilityViewIsModal,
    "aria-busy": busy,
    "aria-checked": checked,
    "aria-disabled": ariaDisabled,
    "aria-expanded": expanded,
    "aria-hidden": ariaHidden,
    "aria-label": label,
    "aria-labelledby": labelledBy,
    "aria-live": live,
    "aria-modal": modal,
    "aria-pressed": pressed,
    "aria-readonly": ariaReadOnly,
    "aria-selected": selected,
    "aria-valuemax": max,
    "aria-valuemin": min,
    "aria-valuenow": now,
    "aria-valuetext": text,
    accessible,
    alt,
    children,
    defaultValue,
    disabled,
    editable,
    focusable,
    hidden,
    href,
    id,
    importantForAccessibility,
    nativeID,
    onClick,
    onPress,
    readOnly,
    role,
    secureTextEntry,
    source,
    src,
    style,
    tabIndex,
    type,
    value,
    "data-testid": dataTestID,
    testID,
    ...rest
  } = props;

  const isDisabled = getDisabled(disabled, ariaDisabled, accessibilityState?.disabled);
  const isTextInput = tag === "input" || tag === "textarea";
  const inputEditable = isDisabled || readOnly || booleanAttribute(ariaReadOnly) ? false : editable;
  const hrefToOpen =
    tag === "a" && typeof href === "string" && /^[a-z][a-z\d+.-]*:/i.test(href) ? href : undefined;
  const handlePress = activationHandler(onPress, onClick, hrefToOpen);
  const state = {
    ...accessibilityState,
    busy: booleanAttribute(busy) ?? accessibilityState?.busy,
    checked: checkedAttribute(checked) ?? checkedAttribute(pressed) ?? accessibilityState?.checked,
    // A registered read-only editor already blocks native edits. Reapplying a disabled
    // accessibility state as the popup expands would take focus from its stock View.
    disabled:
      Platform.OS === "android" &&
      isTextInput &&
      inputEditable === false &&
      !__nativeReadOnlyFocusable
        ? true
        : isDisabled,
    expanded: booleanAttribute(expanded) ?? accessibilityState?.expanded,
    selected: booleanAttribute(selected) ?? accessibilityState?.selected,
  };
  const range = {
    ...accessibilityValue,
    max: max ?? accessibilityValue?.max,
    min: min ?? accessibilityValue?.min,
    now: now ?? accessibilityValue?.now,
    text: text ?? accessibilityValue?.text,
  };
  const mappedRole = nativeRoles.get(role) ?? role;
  const defaultRole = /^h[1-6]$/.test(tag)
    ? "heading"
    : tag === "a" && href
      ? "link"
      : implicitRoles.get(tag);
  const resolvedRole = mappedRole ?? (accessibilityRole == null ? defaultRole : undefined);
  const isHidden = booleanAttribute(ariaHidden);
  const nativeFocusable = tabIndex == null ? focusable : tabIndex >= 0;
  const keepDisabledFocusable = isDisabled && disabled !== true && nativeFocusable === true;
  const resolvedLabel = label ?? accessibilityLabel ?? (tag === "img" ? alt : undefined);

  const common = {
    ...rest,
    children,
    accessible:
      accessible ??
      (resolvedRole === "separator" || Boolean(tag === "img" && resolvedLabel) || undefined),
    accessibilityElementsHidden: isHidden ?? accessibilityElementsHidden,
    accessibilityLabel: resolvedLabel,
    accessibilityLabelledBy:
      typeof labelledBy === "string" ? labelledBy.trim().split(/\s+/) : accessibilityLabelledBy,
    accessibilityLiveRegion: live === "off" ? "none" : (live ?? accessibilityLiveRegion),
    accessibilityRole,
    accessibilityState: Object.values(state).some((part) => part != null) ? state : undefined,
    accessibilityValue: Object.values(range).some((part) => part != null) ? range : undefined,
    accessibilityViewIsModal: booleanAttribute(modal) ?? accessibilityViewIsModal,
    focusable: nativeFocusable,
    importantForAccessibility: isHidden ? "no-hide-descendants" : importantForAccessibility,
    nativeID: id ?? nativeID,
    role: resolvedRole,
    style: hidden ? [style, hiddenStyle] : style,
    testID: testID ?? dataTestID,
  };

  if (isTextInput) {
    return {
      component: TextInput,
      props: {
        ...common,
        ...(type === "hidden" && { type }),
        defaultValue: defaultValue == null ? undefined : String(defaultValue),
        editable: inputEditable,
        multiline: rest.multiline ?? tag === "textarea",
        onPress: isDisabled ? undefined : handlePress,
        secureTextEntry: secureTextEntry ?? (type === "password" ? true : undefined),
        value: value == null ? undefined : String(value),
      },
    };
  }
  if (tag === "img") {
    return {
      component: Image,
      props: { ...common, source: source ?? (src == null ? undefined : { uri: src }) },
    };
  }
  if (tag === "rn-scroll-view") {
    return { component: ScrollView, props: common };
  }
  if (
    textTags.has(tag) &&
    !layoutControlRoles.has(mappedRole ?? accessibilityRole ?? defaultRole)
  ) {
    return {
      component: Text,
      props: { ...common, onPress: isDisabled ? undefined : handlePress },
    };
  }
  if (tag === "button" || handlePress || rest.onLongPress || rest.onPressIn || rest.onPressOut) {
    return {
      component: Pressable,
      props: {
        ...common,
        disabled: keepDisabledFocusable ? undefined : isDisabled,
        onLongPress: isDisabled ? undefined : rest.onLongPress,
        onPress: isDisabled ? undefined : handlePress,
        onPressIn: isDisabled ? undefined : rest.onPressIn,
        onPressMove: isDisabled ? undefined : rest.onPressMove,
        onPressOut: isDisabled ? undefined : rest.onPressOut,
      },
    };
  }
  return { component: View, props: common };
}

/** Apply the host's native accessibility and event mappings before invoking a render callback. */
export function prepareHostRenderProps(tag: string | undefined, props: HostProps): HostProps {
  return resolveNativeHost(tag ?? "div", props).props;
}

const disabledFocusRegistrationName = "RnbaseDisabledFocusRegistration";
const DisabledFocusRegistration =
  Platform.OS === "android" && UIManager.hasViewManagerConfig?.(disabledFocusRegistrationName)
    ? requireNativeComponent<
        ViewProps & {
          targetTag: number;
          targetDisabled?: boolean;
          targetHoverable?: boolean;
          mouseFocusTimestamp?: number;
        }
      >(disabledFocusRegistrationName)
    : null;

const supportsDisabledFocusRetention = Boolean(
  DisabledFocusRegistration &&
  UIManager.getViewManagerConfig?.(disabledFocusRegistrationName)?.NativeProps?.targetDisabled,
);

const supportsDisabledHover = Boolean(
  DisabledFocusRegistration &&
  UIManager.getViewManagerConfig?.(disabledFocusRegistrationName)?.NativeProps?.targetHoverable,
);

const supportsMouseFocusRecovery = Boolean(
  DisabledFocusRegistration &&
  UIManager.getViewManagerConfig?.(disabledFocusRegistrationName)?.NativeProps?.mouseFocusTimestamp,
);

const radioGroupName = "RnbaseRadioGroup";
const RadioGroupView =
  Platform.OS === "android" && UIManager.hasViewManagerConfig?.(radioGroupName)
    ? requireNativeComponent<ViewProps>(radioGroupName)
    : null;
export const hasNativeRadioGroup = RadioGroupView !== null;

const toolbarFocusName = "RnbaseToolbarFocus";
const ToolbarFocusView =
  Platform.OS === "android" && UIManager.hasViewManagerConfig?.(toolbarFocusName)
    ? requireNativeComponent<ViewProps>(toolbarFocusName)
    : null;
export const hasNativeToolbarFocus = ToolbarFocusView !== null;

const hardwareKeyScopeName = "RnbaseHardwareKeyScope";
export const NativeHardwareScopeView =
  Platform.OS === "android" && UIManager.hasViewManagerConfig?.(hardwareKeyScopeName)
    ? requireNativeComponent<ViewProps>(hardwareKeyScopeName)
    : null;
export const nativeHardwareScopeProps = NativeHardwareScopeView
  ? UIManager.getViewManagerConfig(hardwareKeyScopeName)?.NativeProps
  : null;
export const hasNativeCompositeEndpointKeys =
  nativeHardwareScopeProps?.compositeEndpointTags != null;
export const hasNativeCompositeTabs = nativeHardwareScopeProps?.compositeTabOrientation != null;
export const hasNativeCompositeTabOnly = nativeHardwareScopeProps?.compositeTabOnly != null;

const compositeCommands = codegenNativeCommands<{
  focusCompositeTab: (ref: React.ComponentRef<typeof View>, source: number, target: number) => void;
}>({ supportedCommands: ["focusCompositeTab"] });

export function focusNativeCompositeTab(scope: HTMLElement, source: number, target: number) {
  compositeCommands.focusCompositeTab(
    scope as unknown as React.ComponentRef<typeof View>,
    source,
    target,
  );
}

const hasNativeToolbarPointerFocus =
  ToolbarFocusView !== null &&
  UIManager.getViewManagerConfig(toolbarFocusName)?.Commands?.focusToolbarItem != null;
const hasNativeToolbarKeyboardFocus =
  ToolbarFocusView !== null &&
  UIManager.getViewManagerConfig(toolbarFocusName)?.Commands?.focusToolbarItemFromKeyboard != null;
const toolbarCommands = codegenNativeCommands<{
  focusToolbarItem: (ref: React.ComponentRef<typeof View>, target: number) => void;
  focusToolbarItemFromKeyboard: (
    ref: React.ComponentRef<typeof View>,
    source: number,
    target: number,
  ) => void;
}>({ supportedCommands: ["focusToolbarItem", "focusToolbarItemFromKeyboard"] });

export function focusNativeToolbarNavigation(source: HTMLElement, target: HTMLElement) {
  if (!hasNativeToolbarKeyboardFocus) return false;
  for (let owner = source.parentElement; owner; owner = owner.parentElement) {
    if (owner.tagName !== "RN:RnbaseToolbarFocus") continue;
    const sourceTag = findNodeHandle(source as unknown as React.Component);
    const targetTag = findNodeHandle(target as unknown as React.Component);
    if (sourceTag == null || targetTag == null) return false;
    toolbarCommands.focusToolbarItemFromKeyboard(
      owner as unknown as React.ComponentRef<typeof View>,
      sourceTag,
      targetTag,
    );
    return true;
  }
  return false;
}

export function focusNativeGroupedToggle(target: HTMLElement) {
  if (!hasNativeCompositeTabs && !hasNativeToolbarPointerFocus) return;
  const tag = findNodeHandle(target as unknown as React.Component);
  if (tag == null) return;
  // The group uses its own composite unless a Toolbar already owns roving focus.
  for (let owner = target.parentElement; owner; owner = owner.parentElement) {
    if (owner.tagName === "RN:RnbaseHardwareKeyScope" && hasNativeCompositeTabs) {
      focusNativeCompositeTab(owner, -1, tag);
      return;
    }
    if (owner.tagName === "RN:RnbaseToolbarFocus") {
      if (hasNativeToolbarPointerFocus) {
        toolbarCommands.focusToolbarItem(owner as unknown as React.ComponentRef<typeof View>, tag);
      }
      return;
    }
  }
}

const sliderControlName = "RnbaseSliderControl";
const SliderControlView =
  Platform.OS === "android" && UIManager.hasViewManagerConfig?.(sliderControlName)
    ? requireNativeComponent<ViewProps>(sliderControlName)
    : null;
export const hasNativeSliderControl = SliderControlView !== null;

const scrollAreaWheelName = "RnbaseScrollAreaWheel";
const ScrollAreaWheel =
  Platform.OS === "android" &&
  Platform.Version >= 26 &&
  UIManager.hasViewManagerConfig?.(scrollAreaWheelName)
    ? requireNativeComponent<ViewProps>(scrollAreaWheelName)
    : null;
export const hasNativeScrollAreaWheel = ScrollAreaWheel !== null;

type RegistrationRef = React.ComponentRef<NonNullable<typeof DisabledFocusRegistration>>;
const disabledFocusCommands = DisabledFocusRegistration
  ? codegenNativeCommands<{ focusTarget: (ref: RegistrationRef) => void }>({
      supportedCommands: ["focusTarget"],
    })
  : null;
const disabledFocusStyle = StyleSheet.create({
  registration: { position: "absolute", width: 0, height: 0 },
});

function RegisterDisabledFocus({
  element,
  forwardedRef,
  focusableDisabled,
  hoverableDisabled,
  retainFocusOnDisable,
  registration: Registration,
}: {
  element: React.ReactElement<{
    accessibilityActions?: ViewProps["accessibilityActions"];
    disabled?: boolean;
    onPointerDown?: ViewProps["onPointerDown"];
    onAccessibilityAction?: ViewProps["onAccessibilityAction"];
    ref?: React.Ref<React.ComponentRef<typeof View>>;
  }>;
  forwardedRef: React.ForwardedRef<React.ComponentRef<typeof View>>;
  focusableDisabled: boolean;
  hoverableDisabled: boolean;
  retainFocusOnDisable: boolean;
  registration: NonNullable<typeof DisabledFocusRegistration>;
}) {
  const hostRef = React.useRef<React.ComponentRef<typeof View>>(null);
  const registrationRef = React.useRef<RegistrationRef>(null);
  const pendingFocus = React.useRef(false);
  const [mouseFocusTimestamp, setMouseFocusTimestamp] = React.useState<number>();
  const [tag, setTag] = React.useState<number | null>(null);

  React.useLayoutEffect(() => {
    const host = hostRef.current;
    if ((!focusableDisabled && !hoverableDisabled && !retainFocusOnDisable) || !host) {
      return;
    }
    setTag(findNodeHandle(host) ?? null);
    if (!focusableDisabled) return;
    const ownFocus = Object.getOwnPropertyDescriptor(host, "focus");
    const focus = () => {
      if (registrationRef.current) {
        disabledFocusCommands?.focusTarget(registrationRef.current);
      } else {
        pendingFocus.current = true;
      }
    };
    Object.defineProperty(host, "focus", { configurable: true, writable: true, value: focus });
    return () => {
      pendingFocus.current = false;
      if (host.focus === focus) {
        if (ownFocus) {
          Object.defineProperty(host, "focus", ownFocus);
        } else {
          Reflect.deleteProperty(host, "focus");
        }
      }
    };
  }, [element.type, focusableDisabled, hoverableDisabled, retainFocusOnDisable]);

  // The public ref still points to the actual RN host.
  React.useImperativeHandle(forwardedRef, () => hostRef.current!, [element.type]);

  const setRegistrationRef = React.useCallback((registration: RegistrationRef | null) => {
    registrationRef.current = registration;
    if (registration && pendingFocus.current) {
      pendingFocus.current = false;
      disabledFocusCommands?.focusTarget(registration);
    }
  }, []);

  const { accessibilityActions, onAccessibilityAction } = element.props;
  return (
    <>
      {React.cloneElement(element, {
        ref: hostRef,
        ...(retainFocusOnDisable &&
          supportsMouseFocusRecovery && {
            onPointerDown(event: Parameters<NonNullable<ViewProps["onPointerDown"]>>[0]) {
              const preventedOnEntry = event.isDefaultPrevented();
              element.props.onPointerDown?.(event);
              const pointer = event.nativeEvent as typeof event.nativeEvent & {
                timestamp?: number;
              };
              if (
                pointer.pointerType === "mouse" &&
                typeof pointer.timestamp === "number" &&
                pointer.button === 0 &&
                pointer.isPrimary !== false &&
                !preventedOnEntry &&
                (focusableDisabled || !event.isDefaultPrevented())
              ) {
                // A disabled Button cancels pointer activation internally but can still keep focus.
                setMouseFocusTimestamp(pointer.timestamp);
              }
            },
          }),
        ...((focusableDisabled || hoverableDisabled) && {
          ...(element.type === Pressable && { disabled: true }),
          accessibilityActions:
            accessibilityActions?.filter(({ name }) => name !== "activate") ?? [],
          onAccessibilityAction: onAccessibilityAction
            ? (event: Parameters<NonNullable<ViewProps["onAccessibilityAction"]>>[0]) => {
                // RN's delegate can retain an activation ID from the enabled host.
                if (event.nativeEvent.actionName !== "activate") {
                  onAccessibilityAction(event);
                }
              }
            : undefined,
        }),
      })}
      {(focusableDisabled || hoverableDisabled || retainFocusOnDisable) && tag != null && (
        <Registration
          ref={setRegistrationRef}
          targetTag={tag}
          {...(hoverableDisabled && { targetHoverable: true })}
          {...(retainFocusOnDisable && { targetDisabled: focusableDisabled })}
          {...(retainFocusOnDisable &&
            supportsMouseFocusRecovery &&
            mouseFocusTimestamp !== undefined && { mouseFocusTimestamp })}
          style={disabledFocusStyle.registration}
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
        />
      )}
    </>
  );
}

function renderNativeHost(
  tag: string,
  props: HostProps,
  ref: React.ForwardedRef<any>,
  layoutHidden: boolean,
) {
  if (tag === "style" || tag === "script" || (tag === "input" && props.type === "hidden")) {
    return null;
  }
  const { component, props: nativeProps } = resolveNativeHost(tag, props);
  const retainFocusOnDisable =
    supportsDisabledFocusRetention && props.rnbaseRetainFocusOnDisable === true;
  if (props.rnbaseRetainFocusOnDisable !== undefined) delete nativeProps.rnbaseRetainFocusOnDisable;
  delete nativeProps.rnbaseHoverableWhenDisabled;
  const focusableDisabled =
    nativeProps.disabled !== true &&
    nativeProps.focusable === true &&
    nativeProps.accessibilityState?.disabled === true;
  const hoverableDisabled =
    supportsDisabledHover &&
    props.rnbaseHoverableWhenDisabled === true &&
    tag === "button" &&
    nativeProps.accessibilityState?.disabled === true &&
    !focusableDisabled;
  const { children } = nativeProps;
  const wrapped = component === View || component === Pressable || component === ScrollView;
  let viewComponent = component;
  if (nativeProps.toolbarFocus != null) {
    if (component === View && ToolbarFocusView) {
      viewComponent = ToolbarFocusView;
      nativeProps.collapsable = false;
    } else {
      delete nativeProps.toolbarFocus;
    }
  }
  if (tag === "rn-radio-group" && component === View && RadioGroupView) {
    viewComponent = RadioGroupView;
  }
  if (tag === "rn-slider-control" && component === View && SliderControlView) {
    viewComponent = SliderControlView;
    // The control participates in focus search even with layout-only props.
    nativeProps.collapsable = false;
  }
  if (tag === "rn-scroll-area-wheel") {
    if (component === View && ScrollAreaWheel) {
      viewComponent = ScrollAreaWheel;
    } else {
      delete nativeProps.wheelTrackX;
      delete nativeProps.wheelTrackY;
      delete nativeProps.wheelViewportX;
      delete nativeProps.wheelViewportY;
      delete nativeProps.onScrollAreaWheel;
    }
  }
  if (nativeProps.compositeEndpointTags != null) {
    if (component === View && NativeHardwareScopeView && hasNativeCompositeEndpointKeys) {
      viewComponent = NativeHardwareScopeView;
    } else {
      delete nativeProps.compositeEndpointTags;
      delete nativeProps.compositeTabOrientation;
      delete nativeProps.compositeCaptureAllArrows;
      delete nativeProps.compositeTabOnly;
      delete nativeProps.compositeTabStop;
    }
  }
  const element =
    component === Pressable && typeof children === "function" ? (
      <Pressable {...nativeProps} ref={ref}>
        {(pressState) => nativeChildren(children(pressState))}
      </Pressable>
    ) : (
      React.createElement(viewComponent, {
        ...nativeProps,
        ref,
        children: wrapped ? nativeChildren(children) : children,
      })
    );
  const rendered =
    DisabledFocusRegistration && (component === Pressable || component === View) ? (
      <RegisterDisabledFocus
        element={element}
        retainFocusOnDisable={retainFocusOnDisable}
        forwardedRef={ref}
        focusableDisabled={focusableDisabled}
        hoverableDisabled={hoverableDisabled}
        registration={DisabledFocusRegistration}
      />
    ) : (
      element
    );
  return (
    <NativeFocusHiddenContext.Provider value={layoutHidden}>
      {rendered}
    </NativeFocusHiddenContext.Provider>
  );
}

const hosts = new Map<string, React.ForwardRefExoticComponent<any>>();
interface NativeHostState {
  hasLayoutBox: boolean;
  popupTrigger: boolean;
  disabled: "native" | "accessibility" | undefined;
}
const hostStates = new WeakMap<object, NativeHostState>();

export function isNativeHostLayoutHidden(host: object) {
  return hostStates.get(host)?.hasLayoutBox === false;
}

export function getNativeHostDisabledState(host: object) {
  return hostStates.get(host)?.disabled;
}

export function isNativePopupTriggerHost(target: unknown): boolean {
  for (
    let node = target as { parentElement?: object | null } | null;
    node && typeof node === "object";
    node = node.parentElement ?? null
  ) {
    if (hostStates.get(node)?.popupTrigger) return true;
  }
  return false;
}

export function host<Tag extends string>(
  tag: Tag,
): React.ForwardRefExoticComponent<NativeAdapterProps<Tag>> {
  let component = hosts.get(tag);
  if (!component) {
    component = React.forwardRef(function NativeHost(props: HostProps, ref) {
      const ancestorHidden = React.useContext(NativeFocusHiddenContext);
      const display = StyleSheet.flatten(props.style)?.display;
      const layoutHidden = ancestorHidden || Boolean(props.hidden) || display === "none";
      // A contents host has no box of its own, but its descendants still participate in layout.
      const hasLayoutBox = !layoutHidden && display !== "contents";
      const hasPopup = props["aria-haspopup"];
      const popupTrigger = Boolean(hasPopup && hasPopup !== "false");
      // Fabric exposes both forms through accessibilityState, so keep the
      // distinction from the adapter's inputs on the actual committed ref.
      const isDisabled = getDisabled(
        props.disabled,
        props["aria-disabled"],
        props.accessibilityState?.disabled,
      );
      const disabledState =
        props.disabled === true ? "native" : isDisabled ? "accessibility" : undefined;
      // A prop change must not detach the public ref. Slider uses that detach
      // to forget a removed thumb, and still needs the focused host to blur it.
      const state = React.useRef<NativeHostState>({
        disabled: disabledState,
        popupTrigger,
        hasLayoutBox,
      });
      const selectorHost = React.useRef<object | null>(null);
      const attributes = React.useRef<ReadonlyMap<string, string>>(new Map());
      React.useInsertionEffect(() => {
        state.current.disabled = disabledState;
        state.current.popupTrigger = popupTrigger;
        state.current.hasLayoutBox = hasLayoutBox;
      }, [disabledState, popupTrigger, hasLayoutBox]);
      React.useInsertionEffect(() => {
        attributes.current = selectorAttributes(props);
        if (selectorHost.current) {
          registerNativeHostSelectors(selectorHost.current, tag, attributes.current);
        }
      }, [props]);
      const trackHost = React.useCallback(
        (node: React.ComponentRef<typeof View> | null) => {
          if (!node) return;
          hostStates.set(node, state.current);
          selectorHost.current = node;
          registerNativeHostSelectors(node, tag, attributes.current);
          const cleanup = typeof ref === "function" ? ref(node) : undefined;
          if (ref && typeof ref !== "function") ref.current = node;
          return () => {
            hostStates.delete(node);
            selectorHost.current = null;
            if (typeof cleanup === "function") cleanup();
            else if (typeof ref === "function") ref(null);
            else if (ref) ref.current = null;
          };
        },
        [ref],
      );
      return renderNativeHost(tag, props, trackHost, layoutHidden);
    });
    component.displayName = `BaseUIHost(${tag})`;
    hosts.set(tag, component);
  }
  return component;
}

/** Route direct React Native render overrides through the same prop and event mapping. */
export function adaptHostRender(element: React.ReactElement): React.ReactElement {
  if (!React.isValidElement(element)) {
    return element;
  }
  let tag: string;
  switch (element.type) {
    case Pressable:
      tag = "button";
      break;
    case View:
      tag = "div";
      break;
    case Text:
      tag = "span";
      break;
    case TextInput:
      tag = "input";
      break;
    case Image:
      tag = "img";
      break;
    case ScrollView:
      tag = "rn-scroll-view";
      break;
    default:
      if (typeof element.type !== "string" || !/^[a-z]/.test(element.type)) {
        return element;
      }
      tag = element.type;
  }
  return React.createElement(host(tag), {
    ...(element.props as HostProps),
    key: element.key ?? undefined,
  });
}
