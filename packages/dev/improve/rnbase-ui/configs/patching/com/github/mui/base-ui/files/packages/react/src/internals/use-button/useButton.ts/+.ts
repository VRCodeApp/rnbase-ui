import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @floating-ui/utils/dom",
        `import { Platform, type PressableProps } from "react-native";

import { isNativeEventPrevented } from "../nativeEventPrevented.native";
import { NativeAccessibilityActivationContext, NativeOverlayContext } from "../../utils/popups/portal/NativeOverlayLayer.native";
import { applyNativeMouseModifiers, getNativeMouseModifiers, isNativeNonPrimaryMouseRelease } from "../nativeMouseModifiers.native";`,
      );
      module.remove(
        "import from @base-ui/utils/useStableCallback",
        "import from @base-ui/utils/error",
        "import from @base-ui/utils/safeReact",
        "import from @base-ui/utils/useIsoLayoutEffect",
      );
      module.replace("import from ../types", 'import type { BaseUIEvent } from "../types";');
      module.replace(
        "import from ../../utils/useFocusableWhenDisabled",
        `import type { UseButtonParameters, UseButtonReturnValue } from "./useButton.ts";

export type { UseButtonParameters, UseButtonReturnValue, UseButtonState } from "./useButton.ts";`,
      );
      module.remove("import from ../../utils/dispatchClickWithModifiers");
      module.signature(
        "export function useButton",
        `export function useButton({
  disabled = false,
  focusableWhenDisabled,
  tabIndex = 0,
  native = true,
  composite: compositeProp,
  activateKeyboardClick,
  androidChoiceKeys,
  androidStockSpaceClick,
}: UseButtonParameters & {
  androidChoiceKeys?: "checkbox" | "radio" | "switch" | undefined;
  androidStockSpaceClick?: "non-composite" | "always";
  activateKeyboardClick?: ((event: React.KeyboardEvent) => void) | undefined;
} = {}): UseButtonReturnValue `,
      );
      {
        const body = module.body("export function useButton");
        body.replace(
          "const { disabled",
          `const compositeContext = useCompositeRootContext(true);

const composite = compositeProp ?? compositeContext !== undefined;

const relayKeyboardEvent = compositeContext?.relayKeyboardEvent;

const announceActivation = React.useContext(NativeAccessibilityActivationContext);
const activationOwner = React.useContext(NativeOverlayContext).store;

const suppressFocus = disabled && !(focusableWhenDisabled ?? (composite && !native));

const spacePressed = React.useRef<{ target: React.KeyboardEvent["currentTarget"] } | null>(null);

type TouchRelease = { target: number; identifier: number; timestamp: number };
const stoppedRelease = React.useRef<TouchRelease | null>(null);

React.useLayoutEffect(() => {
    spacePressed.current = null;
    stoppedRelease.current = null;
  }, [composite, disabled]);`,
        );
        body.remove(
          "const elementRef",
          "const compositeRootContext",
          "const isCompositeItem",
          "const { props",
          "if ( process .",
          "const updateDisabled",
          "useIsoLayoutEffect ( updateDisabled ,",
        );
        body.replace(
          "const getButtonProps",
          `const getButtonProps = React.useCallback(
    (externalProps = {}) => {
      const {
        accessibilityActions,
        onAccessibilityAction,
        onAccessibilityTap,
        onBlur,
        onClick,
        onKeyDown,
        onKeyDownCapture,
        onKeyUp,
        onKeyUpCapture,
        onPointerDown,
        onPress,
        ...rest
      } = externalProps as typeof externalProps & PressableProps;
      const canActivate = !disabled && Boolean(onClick || onPress);
      const role = rest.role ?? rest.accessibilityRole;
      const androidChoice = Platform.OS === "android" &&
        (role === "checkbox" || role === "radio" || role === "switch");
      // Start listening before the native host can receive its first press, including with Metro inline requires.
      const mouseModifiers = Platform.OS === "android" && canActivate ? getNativeMouseModifiers() : null;
      const keyboardRole = androidChoiceKeys ?? role;
      const spaceOnly = keyboardRole === "checkbox" || keyboardRole === "radio";
      // Android sends its stock click on Space release after the generic key-up.
      const stockSpaceClick = Platform.OS === "android" &&
        (androidStockSpaceClick === "always" || (androidStockSpaceClick === "non-composite" && !composite));
      const activateSpaceOnKeyDown = composite && keyboardRole !== "radio" && !stockSpaceClick;
      const isTextNavigationRole =
        role?.startsWith("menuitem") || role === "option" || role === "gridcell" || role === "cell";
      const keepCompositeFocus =
        disabled &&
        composite &&
        (focusableWhenDisabled === true || rest.focusable === true) &&
        focusableWhenDisabled !== false;

      function activate(event: React.SyntheticEvent) {
        if (!canActivate || isNativeEventPrevented(event)) {
          return;
        }
        onPress?.(event as never);
        if (!isNativeEventPrevented(event)) {
          onClick?.(event as never);
        }
      }

      function activateFromAccessibility(event: React.SyntheticEvent) {
        if (!canActivate || isNativeEventPrevented(event)) {
          return;
        }
        // Read the open popup before the activation can change it.
        const finish = announceActivation?.(buttonRef.current, activationOwner);
        activate(event);
        if (!isNativeEventPrevented(event)) {
          finish?.(event.nativeEvent as object);
        }
      }

      function activateKey(event: BaseUIEvent<React.KeyboardEvent>) {
        event.preventDefault();
        if (activateKeyboardClick) {
          activateKeyboardClick(event);
          event.preventBaseUIHandler();
          return;
        }
        // A key's default action can be canceled independently of the activation it dispatches.
        // Retain the original native payload for consumers, with fresh cancellation for the press.
        const activationEvent: BaseUIEvent<React.KeyboardEvent> = Object.create(
          Object.getPrototypeOf(event),
          {
            ...Object.getOwnPropertyDescriptors(event),
            defaultPrevented: { value: false, writable: true, configurable: true },
            baseUIHandlerPrevented: { value: false, writable: true, configurable: true },
            preventDefault: { value() {
              this.defaultPrevented = true;
            }, configurable: true },
            isDefaultPrevented: { value() {
              return this.defaultPrevented;
            }, configurable: true },
          },
        );
        makeEventPreventable(activationEvent);
        activate(activationEvent);
        // The same host may compose several useButton handlers.
        event.preventBaseUIHandler();
      }

      function filterStockChoiceKey(event: React.KeyboardEvent) {
        const { key, rnbaseChoiceKey } = event.nativeEvent as React.KeyboardEvent["nativeEvent"] & {
          rnbaseChoiceKey?: boolean;
        };
        // RN may publish a generic phase before the linked View receives the same input.
        // Only the linked phase carries the repeat flag and owns choice activation.
        if (!rnbaseChoiceKey && isOwnKeyEvent(event) && (key === "Enter" || key === " ")) {
          event.stopPropagation();
          return true;
        }
        return false;
      }

      return mergeProps(
        {
          role: "button",
          disabled: suppressFocus && !keepCompositeFocus,
          "aria-disabled": disabled || undefined,
          ...(composite ? {} : { tabIndex: suppressFocus ? -1 : tabIndex }),
        },
        rest,
        {
          // A composed trigger can declare its own disabled web tab index.
          // The native composite's explicit focusable flag supplies eligibility.
          ...(keepCompositeFocus
            ? { disabled: false, focusable: rest.focusable ?? true, tabIndex: undefined }
            : {}),
          accessibilityActions:
            canActivate &&
            Platform.OS === "android" &&
            !accessibilityActions?.some(({ name }) => name === "activate")
              ? [...(accessibilityActions ?? []), { name: "activate" }]
              : accessibilityActions,
          onAccessibilityAction(event: React.SyntheticEvent<unknown, { actionName: string }>) {
            onAccessibilityAction?.(event as never);
            if (event.nativeEvent.actionName === "activate") {
              activateFromAccessibility(event);
            }
          },
          onAccessibilityTap: canActivate
            ? () => {
                onAccessibilityTap?.();
                // React Native's accessibilityTap callback carries no event.
                let defaultPrevented = false;
                activateFromAccessibility({
                  nativeEvent: { actionName: "activate" },
                  get defaultPrevented() {
                    return defaultPrevented;
                  },
                  preventDefault() {
                    defaultPrevented = true;
                  },
                } as React.SyntheticEvent);
              }
            : onAccessibilityTap,
          onBlur(event: React.FocusEvent) {
            spacePressed.current = null;
            onBlur?.(event as never);
          },
          ...(androidChoiceKeys ? {
            onKeyDownCapture(event: React.KeyboardEvent) {
              if (!filterStockChoiceKey(event)) onKeyDownCapture?.(event as never);
            },
            onKeyUpCapture(event: React.KeyboardEvent) {
              if (!filterStockChoiceKey(event)) onKeyUpCapture?.(event as never);
            },
          } : { onKeyDownCapture, onKeyUpCapture }),
          onKeyDown(event: BaseUIEvent<React.KeyboardEvent>) {
            if (disabled) {
              // A disabled item can still receive focus and relay navigation to its composite.
              if (composite && isOwnKeyEvent(event)) {
                relayKeyboardEvent?.(event);
              }
              return;
            }
            onKeyDown?.(event as never);
            if (event.baseUIHandlerPrevented || !isOwnKeyEvent(event)) {
              return;
            }
            const keyEvent = event.nativeEvent;
            const key = keyEvent.key ?? event.key;
            if (canActivate && key === " " && activateSpaceOnKeyDown) {
              if (!isTextNavigationRole || !isNativeEventPrevented(event)) {
                if (keyEvent.repeat) event.preventDefault();
                else activateKey(event);
              }
              return;
            }
            if (isNativeEventPrevented(event)) {
              return;
            }
            if (canActivate && key === " ") {
              if (stockSpaceClick) return;
              event.preventDefault();
              if (!keyEvent.repeat) {
                spacePressed.current = { target: event.currentTarget };
              }
            } else if (
              canActivate &&
              key === "Enter" &&
              !keyEvent.repeat &&
              !spaceOnly &&
              // Android's view dispatches Enter unless its linked registration handles it.
              (Platform.OS !== "android" || activateKeyboardClick !== undefined ||
                (keyEvent as { rnbaseToolbarKey?: boolean }).rnbaseToolbarKey === true)
            ) {
              activateKey(event);
            } else if (composite) {
              relayKeyboardEvent?.(event);
            }
          },
          onKeyUp(event: BaseUIEvent<React.KeyboardEvent>) {
            if (disabled) {
              return;
            }
            onKeyUp?.(event as never);
            if ((event.nativeEvent.key ?? event.key) !== " " || !isOwnKeyEvent(event)) {
              return;
            }
            if (activateSpaceOnKeyDown) {
              if (canActivate && native) event.preventDefault();
              return;
            }
            const pressed = spacePressed.current;
            spacePressed.current = null;
            if (
              pressed &&
              pressed.target === event.currentTarget &&
              !isNativeEventPrevented(event)
            ) {
              activateKey(event);
            }
          },
          onPointerDown(event: React.PointerEvent) {
            if (disabled) {
              event.preventDefault?.();
              return;
            }
            onPointerDown?.(event as never);
          },
          ...(androidChoice && {
            onClickCapture(event: React.SyntheticEvent<unknown, { target: number; pointerType?: string; pointerId?: number; timestamp?: number }>) {
              const release = stoppedRelease.current;
              const click = event.nativeEvent;
              if (release && click.pointerType != null && click.target === release.target &&
                  click.pointerId === release.identifier && click.timestamp === release.timestamp) {
                stoppedRelease.current = null;
                event.stopPropagation();
              }
            },
          }),
          onPress: disabled ? undefined : onPress,
          onClick(event: React.SyntheticEvent) {
            if (disabled) {
              event.preventDefault();
            } else if (!isNativeEventPrevented(event)) {
              // Pressability synthesizes a click from an Android touch release even for button 2.
              // ContextMenu separately activates a row from a tracked pointer-up after dragging.
              if (mouseModifiers && "changedTouches" in event.nativeEvent &&
                  isNativeNonPrimaryMouseRelease(mouseModifiers, event)) return;
              if (androidChoice && mouseModifiers) applyNativeMouseModifiers(mouseModifiers, event);
              onClick?.(event);
              if (androidChoice && event.isPropagationStopped?.()) {
                // Android sends the responder release before the compatibility click for the same MotionEvent.
                const touch = event.nativeEvent as Partial<TouchRelease> & { changedTouches?: unknown[] };
                if (touch.changedTouches?.length && typeof touch.target === "number" &&
                    typeof touch.identifier === "number" && typeof touch.timestamp === "number") {
                  stoppedRelease.current = { target: touch.target, identifier: touch.identifier, timestamp: touch.timestamp };
                }
              }
            }
          },
        } as typeof externalProps,
      );
    },
    [
      activateKeyboardClick,
      activationOwner,
      androidChoiceKeys,
      androidStockSpaceClick,
      announceActivation,
      composite,
      disabled,
      focusableWhenDisabled,
      native,
      relayKeyboardEvent,
      suppressFocus,
      tabIndex,
    ],
  );`,
        );
        body.replace("const buttonRef", "const buttonRef = React.useRef<HTMLElement>(null);");
      }
      module.replace(
        "function isButtonElement",
        `function isOwnKeyEvent(event: React.KeyboardEvent) {
  return (
    event.target == null || event.currentTarget == null || event.target === event.currentTarget
  );
}`,
      );
      module.remove(
        "function isValidLinkElement",
        "interface GenericButtonProps",
        "interface AdditionalButtonProps",
        "export interface UseButtonParameters",
        "export interface UseButtonReturnValue",
        "export interface UseButtonState",
      );
    });
  },
});
