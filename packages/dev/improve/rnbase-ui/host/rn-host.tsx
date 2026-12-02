"use client";

import * as React from "react";
import { unstable_createElement } from "react-native-web";

type WebProps<Tag> = Tag extends keyof React.JSX.IntrinsicElements
  ? React.JSX.IntrinsicElements[Tag]
  : React.HTMLAttributes<HTMLElement> & React.RefAttributes<HTMLElement>;

type WebHostElement<Tag> = Tag extends keyof React.JSX.IntrinsicElements
  ? React.ComponentRef<Tag> extends Element
    ? React.ComponentRef<Tag>
    : HTMLElement
  : HTMLElement;

export type WebHostProps<Tag> = {
  accessible?: boolean | undefined;
  accessibilityHint?: string | undefined;
  accessibilityLabel?: string | undefined;
  accessibilityLabelledBy?: string | readonly string[] | undefined;
  accessibilityLiveRegion?: "none" | "polite" | "assertive" | undefined;
  accessibilityRole?: string | undefined;
  accessibilityState?:
    | {
        busy?: boolean | undefined;
        checked?: boolean | "mixed" | undefined;
        disabled?: boolean | undefined;
        expanded?: boolean | undefined;
        selected?: boolean | undefined;
      }
    | undefined;
  accessibilityValue?:
    | {
        min?: number | undefined;
        max?: number | undefined;
        now?: number | undefined;
        text?: string | undefined;
      }
    | undefined;
  dataSet?: Readonly<Record<string, string | number | boolean | null | undefined>> | undefined;
  focusable?: boolean | undefined;
  nativeID?: string | undefined;
  onHoverIn?: React.MouseEventHandler<WebHostElement<Tag>> | undefined;
  onHoverOut?: React.MouseEventHandler<WebHostElement<Tag>> | undefined;
  onPress?: React.MouseEventHandler<WebHostElement<Tag>> | undefined;
  onPressIn?: React.PointerEventHandler<WebHostElement<Tag>> | undefined;
  onPressOut?: React.PointerEventHandler<WebHostElement<Tag>> | undefined;
  pointerEvents?: "auto" | "box-none" | "box-only" | "none" | undefined;
  testID?: string | undefined;
} & (Tag extends "input" | "textarea"
  ? { onChangeText?: ((text: string) => void) | undefined }
  : {});

type WebStyleObject = Omit<React.CSSProperties, "transform"> & {
  [variable: `--${string}`]: string | number | undefined;
  borderBottomEndRadius?: React.CSSProperties["borderBottomRightRadius"];
  borderBottomStartRadius?: React.CSSProperties["borderBottomLeftRadius"];
  borderTopEndRadius?: React.CSSProperties["borderTopRightRadius"];
  borderTopStartRadius?: React.CSSProperties["borderTopLeftRadius"];
  end?: React.CSSProperties["right"];
  marginEnd?: React.CSSProperties["marginRight"];
  marginHorizontal?: React.CSSProperties["marginLeft"];
  marginStart?: React.CSSProperties["marginLeft"];
  marginVertical?: React.CSSProperties["marginTop"];
  paddingEnd?: React.CSSProperties["paddingRight"];
  paddingHorizontal?: React.CSSProperties["paddingLeft"];
  paddingStart?: React.CSSProperties["paddingLeft"];
  paddingVertical?: React.CSSProperties["paddingTop"];
  shadowColor?: React.CSSProperties["color"];
  shadowOffset?: { width: number; height: number } | undefined;
  shadowOpacity?: number | undefined;
  shadowRadius?: number | undefined;
  start?: React.CSSProperties["left"];
  textShadowColor?: React.CSSProperties["color"];
  textShadowOffset?: { width: number; height: number } | undefined;
  textShadowRadius?: number | undefined;
  transform?:
    | React.CSSProperties["transform"]
    | readonly Readonly<Record<string, string | number | readonly number[] | undefined>>[];
  writingDirection?: React.CSSProperties["direction"];
};

export type WebHostStyle = WebStyleObject | false | null | undefined | readonly WebHostStyle[];

type WebAdapterProps<Tag> = Omit<WebProps<Tag>, "style"> &
  WebHostProps<Tag> & {
    style?: WebHostStyle;
  };

type HostProps = Record<string, any>;

type SemanticElementProps = HostProps & {
  hostTag: string;
  originalClassName?: string;
  originalDOMProps: HostProps;
  useNativeFocus: boolean;
};

const nativeStyleKeys = [
  "borderBottomEndRadius",
  "borderBottomStartRadius",
  "borderTopEndRadius",
  "borderTopStartRadius",
  "end",
  "marginEnd",
  "marginHorizontal",
  "marginStart",
  "marginVertical",
  "paddingEnd",
  "paddingHorizontal",
  "paddingStart",
  "paddingVertical",
  "shadowColor",
  "shadowOffset",
  "shadowOpacity",
  "shadowRadius",
  "start",
  "textShadowColor",
  "textShadowOffset",
  "textShadowRadius",
  "writingDirection",
] satisfies Array<keyof WebStyleObject>;

function isNativeStyle(style: HostProps | undefined) {
  return (
    style != null &&
    typeof style === "object" &&
    (Array.isArray(style) ||
      Array.isArray(style.transform) ||
      style.fontFamily === "System" ||
      nativeStyleKeys.some((key) => key in style))
  );
}

// RNW infers a tag from the role of string elements. A component receiver keeps
// the original tag and still uses RNW's accessibility, ID and style conversion.
const SemanticElement = React.forwardRef<HTMLElement, SemanticElementProps>(
  function SemanticElement(
    { hostTag, originalClassName, originalDOMProps, useNativeFocus, ...convertedProps },
    ref,
  ) {
    if (!useNativeFocus) {
      delete convertedProps.tabIndex;
    }
    const className = [originalClassName, convertedProps.className].filter(Boolean).join(" ");
    return React.createElement(hostTag, {
      ...convertedProps,
      ...originalDOMProps,
      className: className || (originalClassName === "" ? "" : undefined),
      ref,
    });
  },
);

function renderWebHost(tag: string, props: HostProps, ref: React.ForwardedRef<HTMLElement>) {
  const {
    accessible,
    accessibilityHint,
    accessibilityRole,
    accessibilityState,
    accessibilityValue,
    className,
    focusable,
    onChange,
    onChangeText,
    onClick,
    onHoverIn,
    onHoverOut,
    onMouseEnter,
    onMouseLeave,
    onPress,
    onPressIn,
    onPressOut,
    onPointerDown,
    onPointerUp,
    role,
    style,
    tabIndex,
    ...rest
  } = props;

  const originalDOMProps: HostProps = {};
  // Pass explicitly set HTML/ARIA values through. RNW fills in corresponding
  // native props and defaults, but may normalize browser values such as false.
  for (const key in rest) {
    if (key.startsWith("aria-") && rest[key] != null) {
      originalDOMProps[key] = rest[key];
    }
  }
  if (role != null) {
    originalDOMProps.role = role;
  }
  if (tabIndex != null) {
    originalDOMProps.tabIndex = tabIndex;
  }
  const useNativeStyle = isNativeStyle(style);
  if (style && !useNativeStyle) {
    originalDOMProps.style = style;
  }

  return unstable_createElement(SemanticElement, {
    ...rest,
    accessibilityRole,
    "aria-busy": rest["aria-busy"] ?? accessibilityState?.busy,
    "aria-checked": rest["aria-checked"] ?? accessibilityState?.checked,
    "aria-disabled": rest["aria-disabled"] ?? accessibilityState?.disabled,
    "aria-description": rest["aria-description"] ?? accessibilityHint,
    "aria-expanded": rest["aria-expanded"] ?? accessibilityState?.expanded,
    "aria-selected": rest["aria-selected"] ?? accessibilityState?.selected,
    "aria-valuemax": rest["aria-valuemax"] ?? accessibilityValue?.max,
    "aria-valuemin": rest["aria-valuemin"] ?? accessibilityValue?.min,
    "aria-valuenow": rest["aria-valuenow"] ?? accessibilityValue?.now,
    "aria-valuetext": rest["aria-valuetext"] ?? accessibilityValue?.text,
    focusable: focusable ?? (accessible === true ? true : undefined),
    hostTag: tag === "rn-scroll-view" ? "div" : tag,
    onChange: onChangeText
      ? (event: React.ChangeEvent<HTMLInputElement>) => {
          const value = event.currentTarget.value;
          onChange?.(event);
          if (!event.defaultPrevented) {
            onChangeText(value);
          }
        }
      : onChange,
    onClick: onPress
      ? (event: React.MouseEvent) => {
          const ariaDisabled = rest["aria-disabled"] ?? accessibilityState?.disabled;
          const disabled = props.disabled || ariaDisabled === true || ariaDisabled === "true";
          if (!disabled) {
            onPress(event);
          }
          if (
            !event.defaultPrevented &&
            !("baseUIHandlerPrevented" in event && event.baseUIHandlerPrevented)
          ) {
            onClick?.(event);
          }
        }
      : onClick,
    onMouseEnter: onHoverIn
      ? (event: React.MouseEvent) => {
          onHoverIn(event);
          onMouseEnter?.(event);
        }
      : onMouseEnter,
    onMouseLeave: onHoverOut
      ? (event: React.MouseEvent) => {
          onHoverOut(event);
          onMouseLeave?.(event);
        }
      : onMouseLeave,
    onPointerDown: onPressIn
      ? (event: React.PointerEvent) => {
          onPressIn(event);
          onPointerDown?.(event);
        }
      : onPointerDown,
    onPointerUp: onPressOut
      ? (event: React.PointerEvent) => {
          onPressOut(event);
          onPointerUp?.(event);
        }
      : onPointerUp,
    originalClassName: className,
    originalDOMProps,
    ref,
    role,
    style: useNativeStyle ? style : undefined,
    tabIndex,
    useNativeFocus: focusable != null || accessible === true || accessibilityRole != null,
  });
}

const hosts = new Map<string, React.ForwardRefExoticComponent<any>>();

export function host<Tag extends string>(
  tag: Tag,
): React.ForwardRefExoticComponent<WebAdapterProps<Tag>> {
  let component = hosts.get(tag);
  if (!component) {
    component = React.forwardRef((props: HostProps, ref: React.ForwardedRef<HTMLElement>) =>
      renderWebHost(tag, props, ref),
    );
    component.displayName = `BaseUIHost(${tag})`;
    hosts.set(tag, component);
  }
  return component;
}

export function adaptHostRender(element: React.ReactElement): React.ReactElement {
  return element;
}
