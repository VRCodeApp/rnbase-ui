import { createModule } from "#patch";

export default createModule(
  "Bind a view to the Android hardware-key manager for events a stock React Native View does not expose.",
  `"use client";

import * as React from "react";
import {
  codegenNativeCommands,
  findNodeHandle,
  Platform,
  requireNativeComponent,
  StyleSheet,
  TextInput,
  UIManager,
  type NativeSyntheticEvent,
  type TextInputProps,
  type ViewProps,
} from "react-native";
import { nativeKeyboardEvent } from "./nativeKeyboardEvent.native";

export type NativeHardwareKey =
  | "Enter"
  | " "
  | "ArrowDown"
  | "ArrowUp"
  | "ArrowLeft"
  | "ArrowRight"
  | "Home"
  | "End"
  | "Escape"
  | "Backspace"
  | "Delete"
  | "Mod+ArrowLeft"
  | "Mod+ArrowRight"
  | "Mod+Backspace";

type HardwareKeyEvent = NativeSyntheticEvent<{
  focusedTag: number;
  key: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  repeat: boolean;
}>;

interface ScopeProps extends ViewProps {
  inputTag?: number | undefined;
  buttonActivation?: boolean | undefined;
  menuTrigger?: boolean | undefined;
  menuBindings?: readonly { tag: number; keys: readonly NativeHardwareKey[] }[] | undefined;
  textInputMode?: "editable" | "readonly" | "disabled" | undefined;
  readOnlyText?: string | undefined;
  keyBindings: readonly NativeHardwareKey[];
  onHardwareKey?: ((event: HardwareKeyEvent) => void) | undefined;
}

const name = "RnbaseHardwareKeyScope";
const HardwareScope =
  Platform.OS === "android" && UIManager.hasViewManagerConfig?.(name)
    ? requireNativeComponent<ScopeProps>(name)
    : null;

export const hasNativeHardwareInput = HardwareScope !== null;
const scopeProps = hasNativeHardwareInput
  ? UIManager.getViewManagerConfig(name)?.NativeProps
  : null;
export const hasNativeHardwareMenu = scopeProps?.menuBindings != null;
export const hasNativeReadOnlyInput = scopeProps?.textInputMode != null;
const buttonCommands = scopeProps?.buttonActivation != null
  ? codegenNativeCommands<{
      activateButton: (
        ref: React.ComponentRef<NonNullable<typeof HardwareScope>>,
        tag: number,
        key: string,
        alt: boolean,
        ctrl: boolean,
        meta: boolean,
        shift: boolean,
      ) => void;
    }>({ supportedCommands: ["activateButton"] })
  : null;
const readOnlyCommands = hasNativeReadOnlyInput
  ? codegenNativeCommands<{
      focusReadOnlyInput: (ref: React.ComponentRef<NonNullable<typeof HardwareScope>>) => void;
    }>({ supportedCommands: ["focusReadOnlyInput"] })
  : null;
const menuCommands = hasNativeHardwareMenu
  ? codegenNativeCommands<{
      focusMenuTarget: (
        ref: React.ComponentRef<NonNullable<typeof HardwareScope>>,
        tag: number,
      ) => void;
    }>({ supportedCommands: ["focusMenuTarget"] })
  : null;
const scopedEvents = new WeakSet<object>();
const menuFocus = new WeakMap<object, () => boolean>();
export function hasNativeHardwareMenuTarget(target: object | null | undefined) {
  return target != null && menuFocus.has(target);
}

export function focusNativeHardwareMenuTarget(target: object | null | undefined) {
  return target != null && (menuFocus.get(target)?.() ?? false);
}

export interface NativeHardwareMenuTarget {
  element: HTMLElement;
  tag: number;
  keys: readonly NativeHardwareKey[];
}

export function nativeHardwareMenuTag(element: HTMLElement | null) {
  const host = element as unknown as React.ComponentRef<typeof TextInput> | null;
  return host && typeof host.clear !== "function" ? findNodeHandle(host) : null;
}

type MenuScopeRef = React.RefObject<React.ComponentRef<NonNullable<typeof HardwareScope>> | null>;

function useMenuFocusRegistration(
  scopeRef: MenuScopeRef,
  targets: readonly NativeHardwareMenuTarget[],
) {
  React.useLayoutEffect(() => {
    const registrations = targets.map(({ element, tag }) => {
      const focus = () => {
        if (!scopeRef.current || !menuCommands) return false;
        menuCommands.focusMenuTarget(scopeRef.current, tag);
        return true;
      };
      menuFocus.set(element, focus);
      return { element, focus };
    });
    return () => {
      for (const { element, focus } of registrations) {
        if (menuFocus.get(element) === focus) {
          menuFocus.delete(element);
        }
      }
    };
  }, [scopeRef, targets]);
}

export function isScopedNativeHardwareKey(event: object) {
  return scopedEvents.has(event);
}

export interface NativeHardwareInputProps<T extends Element> {
  children: React.ReactElement | null;
  keys: readonly NativeHardwareKey[];
  targetRef: React.RefObject<unknown>;
  onKeyDown?: React.KeyboardEventHandler<T> | undefined;
  textInput?: { disabled: boolean; readOnly: boolean; value: string } | undefined;
}

export function getNativeHardwareTextInput(
  value: string,
  readOnly: boolean,
  disabled: boolean,
  props: Pick<TextInputProps, "editable" | "aria-disabled" | "accessibilityState">,
) {
  return {
    value,
    readOnly,
    disabled:
      disabled ||
      props.editable === false ||
      (props["aria-disabled"] ?? props.accessibilityState?.disabled) === true,
  };
}

/** Registers the existing TextInput without wrapping it in a new flex item. */
export function NativeHardwareInput<T extends Element>(props: NativeHardwareInputProps<T>) {
  if (!HardwareScope) {
    return props.children;
  }
  return <LinkedInput {...props} scope={HardwareScope} />;
}

function LinkedInput<T extends Element>({
  children,
  keys,
  targetRef,
  onKeyDown,
  textInput,
  scope: Scope,
}: NativeHardwareInputProps<T> & { scope: NonNullable<typeof HardwareScope> }) {
  const [tag, setTag] = React.useState<number | null>(null);
  const scopeRef = React.useRef<React.ComponentRef<typeof Scope>>(null);
  let textInputMode: ScopeProps["textInputMode"];
  if (textInput && hasNativeReadOnlyInput) {
    textInputMode = textInput.disabled ? "disabled" : textInput.readOnly ? "readonly" : "editable";
  }

  React.useLayoutEffect(() => {
    setTag(findNodeHandle(targetRef.current as React.Component | null));
  });

  React.useLayoutEffect(() => {
    const input = targetRef.current as { focus?: () => void } | null;
    if (textInputMode !== "readonly" || tag == null || !input) {
      return undefined;
    }

    // Keep the React Native host instance and use its normal native focus event. React Native's
    // imperative focus helper rejects that host's editable=false prop before issuing the command.
    const ownFocus = Object.getOwnPropertyDescriptor(input, "focus");
    const focus = () => {
      if (scopeRef.current) {
        readOnlyCommands?.focusReadOnlyInput(scopeRef.current);
      }
    };
    Object.defineProperty(input, "focus", { configurable: true, writable: true, value: focus });
    return () => {
      if (input.focus === focus) {
        if (ownFocus) {
          Object.defineProperty(input, "focus", ownFocus);
        } else {
          delete input.focus;
        }
      }
    };
  }, [tag, targetRef, textInputMode]);

  return (
    <>
      {children}
      {tag != null && (textInputMode || (keys.length !== 0 && onKeyDown)) && (
        <Scope
          ref={scopeRef}
          inputTag={tag}
          textInputMode={textInputMode}
          readOnlyText={textInputMode === "readonly" ? textInput?.value : undefined}
          keyBindings={keys}
          style={styles.registration}
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          onHardwareKey={(event) => {
            const element = targetRef.current as T | null;
            if (element && event.nativeEvent.focusedTag === tag) {
              scopedEvents.add(event.nativeEvent);
              onKeyDown?.(
                nativeKeyboardEvent(
                  event as unknown as React.SyntheticEvent<T>,
                  event.nativeEvent.key,
                  element,
                  element,
                ),
              );
            }
          }}
        />
      )}
    </>
  );
}

const escape: readonly NativeHardwareKey[] = ["Escape"];
const none: readonly NativeHardwareKey[] = [];
const noTargets: readonly NativeHardwareMenuTarget[] = [];
const buttonActivationKeys: readonly NativeHardwareKey[] = ["Enter", " "];

/** Deliver real RN key and click events for an opted-in custom Button host. */
export function useNativeButtonKeyboard(
  targetRef: React.RefObject<HTMLElement | null>,
  enabled: boolean,
) {
  const scopeRef = React.useRef<React.ComponentRef<NonNullable<typeof HardwareScope>>>(null);
  const [tag, setTag] = React.useState<number | null>(null);
  const active = Boolean(buttonCommands && enabled);
  React.useLayoutEffect(() => {
    setTag(active ? nativeHardwareMenuTag(targetRef.current) : null);
  });
  const activate = React.useCallback((event: React.KeyboardEvent) => {
    if (!scopeRef.current || tag == null) return;
    const native = event.nativeEvent;
    buttonCommands?.activateButton(
      scopeRef.current,
      tag,
      native.key ?? event.key,
      native.altKey ?? event.altKey ?? false,
      native.ctrlKey ?? event.ctrlKey ?? false,
      native.metaKey ?? event.metaKey ?? false,
      native.shiftKey ?? event.shiftKey ?? false,
    );
  }, [tag]);
  return {
    activate: active && tag != null ? activate : undefined,
    registration: active && HardwareScope && tag != null ? (
      <HardwareScope
        ref={scopeRef}
        inputTag={tag}
        buttonActivation
        keyBindings={buttonActivationKeys}
        style={styles.registration}
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
      />
    ) : null,
  };
}

export function NativeHardwareMenuTrigger(props: NativeHardwareInputProps<HTMLElement>) {
  return <NativeHardwareViewTarget {...props} menuFocus />;
}

export function NativeHardwareViewTarget({
  children,
  keys,
  targetRef,
  onKeyDown,
  menuFocus = false,
  imperativeFocus = false,
}: NativeHardwareInputProps<HTMLElement> & { menuFocus?: boolean; imperativeFocus?: boolean }) {
  const scopeRef = React.useRef<React.ComponentRef<NonNullable<typeof HardwareScope>>>(null);
  const [targets, setTargets] = React.useState<readonly NativeHardwareMenuTarget[]>(noTargets);
  const pendingFocus = React.useRef<HTMLElement | null>(null);
  const target = targets[0];
  React.useLayoutEffect(() => {
    if (!hasNativeHardwareMenu) {
      return;
    }
    const element = targetRef.current as HTMLElement | null;
    // A filtered menu's closed trigger still owns the return-focus command.
    const tag = menuFocus || imperativeFocus || keys.length > 0 ? nativeHardwareMenuTag(element) : null;
    setTargets((previous) => {
      if (element == null || tag == null) {
        return noTargets;
      }
      return previous[0]?.element === element && previous[0].tag === tag
        ? previous
        : [{ element, tag, keys: none }];
    });
  });
  React.useLayoutEffect(() => {
    const element = targetRef.current as HTMLElement | null;
    if (!imperativeFocus || !menuCommands || pendingFocus.current !== element) {
      pendingFocus.current = null;
    }
    if (!imperativeFocus || !menuCommands || !element || nativeHardwareMenuTag(element) == null) {
      return;
    }
    // Stock Fabric can leave View.focus() disabled. Retain the actual host ref
    // and wait for the tagged native scope if focus is requested during mount.
    const ownFocus = Object.getOwnPropertyDescriptor(element, "focus");
    const focus = () => {
      const scope = scopeRef.current;
      if (!scope || target?.element !== element) {
        pendingFocus.current = element;
        return;
      }
      pendingFocus.current = null;
      menuCommands.focusMenuTarget(scope, target.tag);
    };
    Object.defineProperty(element, "focus", { configurable: true, writable: true, value: focus });
    if (pendingFocus.current === element && target?.element === element) {
      focus();
    }
    return () => {
      if (element.focus === focus) {
        if (ownFocus) {
          Object.defineProperty(element, "focus", ownFocus);
        } else {
          Reflect.deleteProperty(element, "focus");
        }
      }
    };
  });
  useMenuFocusRegistration(scopeRef, menuFocus ? targets : noTargets);
  if (!hasNativeHardwareMenu || !HardwareScope || !target) {
    return children;
  }
  return (
    <>
      {children}
      <HardwareScope
        ref={scopeRef}
        inputTag={target.tag}
        menuTrigger
        keyBindings={keys}
        style={styles.registration}
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        onHardwareKey={(event) => {
          if (event.nativeEvent.focusedTag === target.tag && targetRef.current === target.element) {
            scopedEvents.add(event.nativeEvent);
            onKeyDown?.(
              nativeKeyboardEvent(
                event as unknown as React.SyntheticEvent<HTMLElement>,
                event.nativeEvent.key,
                target.element,
                target.element,
              ),
            );
          }
        }}
      />
    </>
  );
}

/** The portal already has an absolute layout and accepts descendant keyboard focus. */
export function NativeHardwarePopup({
  open,
  children,
  onKeyDown,
  menuTargets = noTargets,
}: {
  open: boolean;
  children: React.ReactNode;
  onKeyDown: (event: React.KeyboardEvent, focusedTag: number) => void;
  menuTargets?: readonly NativeHardwareMenuTarget[] | undefined;
}) {
  const scopeRef = React.useRef<React.ComponentRef<NonNullable<typeof HardwareScope>>>(null);
  useMenuFocusRegistration(scopeRef, open ? menuTargets : noTargets);
  const menuBindings = React.useMemo(
    () =>
      hasNativeHardwareMenu && open
        ? menuTargets.map(({ tag, keys }) => ({ tag, keys }))
        : undefined,
    [menuTargets, open],
  );
  if (!HardwareScope) {
    return children;
  }
  return (
    <HardwareScope
      ref={scopeRef}
      keyBindings={open ? escape : none}
      menuBindings={menuBindings}
      style={StyleSheet.absoluteFill}
      pointerEvents="box-none"
      onHardwareKey={(event) => {
        if (open) {
          scopedEvents.add(event.nativeEvent);
          onKeyDown(
            nativeKeyboardEvent(event as unknown as React.SyntheticEvent, event.nativeEvent.key),
            event.nativeEvent.focusedTag,
          );
        }
      }}
    >
      {children}
    </HardwareScope>
  );
}

const styles = StyleSheet.create({
  registration: { position: "absolute", width: 0, height: 0 },
});
`,
);
