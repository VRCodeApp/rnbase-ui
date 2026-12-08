import { createModule } from "#patch";

export default createModule(
  "Bind a view to the Android hardware-key manager for events a stock React Native View does not expose.",
  `"use client";

import * as React from "react";
import {
  codegenNativeCommands,
  findNodeHandle,
  Platform,
  StyleSheet,
  TextInput,
  UIManager,
  View,
  type HostComponent,
  type KeyDownEvent,
  type NativeSyntheticEvent,
  type TextInputProps,
  type ViewProps,
} from "react-native";
import { NativeHardwareScopeView, nativeHardwareScopeProps as scopeProps } from "../rn-host";
import { isNativeEventPrevented } from "./nativeEventPrevented.native";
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
  | "FilterListNavigation"
  | "ToastDescendantEscape"
  | "Tab"
  | "Shift+Tab"
  | "Backspace"
  | "Delete"
  | "Shift+ArrowDown"
  | "Shift+ArrowUp"
  | "Shift+ArrowLeft"
  | "Shift+ArrowRight"
  | "ChipEditorTransfer"
  | "EmptyEditor+Backspace"
  | "ComboboxEditorEscape"
  | "EmptyEditor+Space"
  | "ImeCandidate"
  | "ComboboxIme"
  | "MenuInput+Enter"
  | "MenuContentVertical"
  | "MenuContentHorizontal"
  | "MenuItem+Space"
  | "Typeahead"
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
  popoverTabBinding?: number | undefined;
  popupTabBinding?: number | undefined;
  menuTabTarget?: number;
}>;

export type NativeOtpCompositionEvent = NativeSyntheticEvent<{
  focusedTag: number;
  phase: "start" | "finish" | "cancel";
  text: string;
}>;

export type NativeOtpBatchBackspaceEvent = NativeSyntheticEvent<{
  focusedTag: number;
  timeStamp: number;
  marked: boolean;
}>;

export type NativeOtpPasteEvent = NativeSyntheticEvent<{ focusedTag: number; text: string }>;

type ToastScopeFocusEvent = NativeSyntheticEvent<{
  previousViewport: number;
  viewport: number;
  focusedTag: number;
}>;

export interface NativeToastMouseOrigin {
  buttonTag: number;
  target: number;
  pointer: number;
  time: number;
}

interface ToastViewportBinding {
  tag: number;
  active: boolean;
  firstTag: number;
  endingTags?: readonly number[] | undefined;
  mouseOrigin?: NativeToastMouseOrigin | undefined;
}

interface ToastViewportRegistration extends ToastViewportBinding {
  endingTags: readonly number[];
  onFocusChange: (focusedTag: number) => void;
  onHoverChange: (hovering: boolean) => void;
}

interface PopoverTabBinding {
  id: number;
  popupTag: number;
  triggerTag: number;
}

interface PopupTabBinding extends PopoverTabBinding {
  backwardOnly: boolean;
  focusEmptyPopup?: boolean;
}

interface PopupTabRegistration extends PopupTabBinding {
  resolveCommittedOrder?: boolean;
  onTab: (event: Event, moveFocus: () => void, controlledExit: boolean) => void;
}

export const NativePopupTabContext = React.createContext<{
  register: (entry: Omit<PopupTabRegistration, "id">) => (() => void) | undefined;
} | null>(null);

/** Whether a PortalHost owns popup Tab order, whether or not a modal has suspended it. */
const NativePopupTabHostContext = React.createContext(false);

export const NativePopoverFocusContext = React.createContext<{
  register: (popupTag: number) => () => void;
  focus: (popupTag: number, targetTag: number) => boolean;
  focusToolbarDialog?: (popupTag: number) => void;
  recoverHiddenPress: (popupTag: number, targetTag: number) => void;
} | null>(null);
export const NativeModalTabContext = React.createContext<((tag: number) => () => void) | null>(null);
export const NativePopupEscapeRootsContext = React.createContext<((tag: number) => () => void) | null>(null);
/** Open lists that Android's arrow focus search must not leave. */
export const NativePopupArrowRootsContext = React.createContext<((tag: number) => () => void) | null>(null);
function usePopupRootBindings(enabled: boolean) {
  const [tags, setTags] = React.useState<number[]>([]);
  const register = React.useCallback((tag: number) => {
    setTags((current) => [...current, tag]);
    return () => setTags((current) => {
      const index = current.indexOf(tag);
      return index === -1 ? current : [...current.slice(0, index), ...current.slice(index + 1)];
    });
  }, []);
  return { register: enabled ? register : null, tags: enabled && tags.length ? tags : undefined };
}

interface PopupReturnExclusion {
  popupTag: number;
  referenceTag: number;
}

export const NativePopupReturnExclusionContext = React.createContext<
  ((popupTag: number, referenceTag: number) => () => void) | null
>(null);
export const NativePopupViewFocusContext = React.createContext<((target: HTMLElement, emptyModal?: boolean, withoutTabStop?: boolean, editor?: boolean) => boolean) | null>(null);
// Android's stock View refs expose focus() even when RN disables its imperative View command.
// Keep the public host identity and restore its method when the registration ends.
function installNativeHostFocus(host: HTMLElement, request: (target: HTMLElement) => boolean) {
  if (typeof host.focus !== "function" || Object.prototype.hasOwnProperty.call(host, "focus") ||
      !Object.isExtensible(host)) return undefined;
  const previous = host.focus;
  const focus = (...args: Parameters<typeof previous>) => {
    if (!request(host)) previous.apply(host, args);
  };
  Object.defineProperty(host, "focus", { configurable: true, writable: true, value: focus });
  return () => {
    if (host.focus === focus) Reflect.deleteProperty(host, "focus");
  };
}

// \`withoutTabStop\` gives a View that Tab skips, such as a popup, the focus its ref asks for.
export function useNativeHostFocusRef(stockHost: boolean, withoutTabStop = false) {
  const request = React.useContext(NativePopupViewFocusContext);
  const detach = React.useRef<(() => void) | undefined>(undefined);
  return React.useCallback((host: HTMLElement | null) => {
    detach.current?.();
    detach.current = stockHost && request && host
      ? installNativeHostFocus(host, withoutTabStop ? (target) => request(target, false, true) : request)
      : undefined;
  }, [request, stockHost, withoutTabStop]);
}
export const NativeContextMenuFocusContext = React.createContext<{
  focus: (popupTag: number, targetTag: number, eventTime: number) => void;
  restore: (popupTag: number, targetTag: number) => void;
} | null>(null);
export const NativeRetainedEscapeTabContext = React.createContext<
  ((anchorTag: number | undefined) => void) | null
>(null);

let nextPopupTabBinding = 0;

interface ComboboxTabBinding {
  inputTag: number;
  popupTag: number;
}

export const NativeComboboxTabContext = React.createContext<
  ((binding: ComboboxTabBinding) => () => void) | null
>(null);

type NavigationMenuTabBinding = Pick<PopoverTabBinding, "popupTag" | "triggerTag">;

export const NativeNavigationMenuTabContext = React.createContext<
  ((binding: NavigationMenuTabBinding) => () => void) | null
>(null);

export const NativeToastKeyboardContext = React.createContext<{
  update: (entry: ToastViewportRegistration) => void;
  remove: (tag: number) => void;
  restoreBeforeClose: (focusedTag: number) => void;
} | null>(null);

interface ScopeProps extends ViewProps {
  popoverTabBindings?: readonly PopoverTabBinding[] | undefined;
  popupTabBindings?: readonly PopupTabBinding[] | undefined;
  toolbarDialogTriggerTag?: number | undefined;
  popoverFocusTag?: number | undefined;
  popoverTriggerTag?: number | undefined;
  popupArrowRoots?: readonly number[] | undefined;
  popupEscapeRoots?: readonly number[] | undefined;
  modalTabRoots?: readonly number[] | undefined;
  popupReturnExclusions?: readonly PopupReturnExclusion[] | undefined;
  popupViewFocus?: boolean | undefined;
  scriptedPopupFocus?: boolean | undefined;
  focusNonTabStop?: boolean | undefined;
  focusDisabledRadio?: boolean | undefined;
  contextMenuTab?: boolean | undefined;
  controlledPopupTabBindings?: readonly PopupTabBinding[] | undefined;
  comboboxTabBindings?: readonly ComboboxTabBinding[] | undefined;
  comboboxActiveOption?: string | undefined;
  comboboxChipStartKey?: "ArrowLeft" | "ArrowRight" | undefined;
  navigationMenuTabBindings?: readonly NavigationMenuTabBinding[] | undefined;
  navigationMenuTrigger?: boolean | undefined;
  inputTag?: number | undefined;
  buttonActivation?: boolean | undefined;
  choiceActivation?: boolean | undefined;
  skipKeyboardTab?: boolean | undefined;
  accessibilityTraversalBeforeTag?: number | undefined;
  accessibilityTraversalAfterTag?: number | undefined;
  excludedTabTarget?: number | undefined;
  sliderThumb?: boolean | undefined;
  sliderContactFocus?: boolean | undefined;
  sliderTabOnly?: boolean | undefined;
  sliderAccessibilityRange?: boolean | undefined;
  sliderContentInvalid?: boolean | undefined;
  menuTrigger?: boolean | undefined;
  viewContentInvalid?: boolean | undefined;
  popupTrigger?: boolean | undefined;
  dialogTriggerEscape?: boolean | undefined;
  hoverEscapeId?: number | undefined;
  unfocusedEscapeId?: number | undefined;
  filterTrigger?: boolean | undefined;
  menuBindings?: readonly { tag: number; keys: readonly NativeHardwareKey[] }[] | undefined;
  menuTabAnchor?: NativeMenuTabAnchor | undefined;
  retainedExitTabAnchor?: number | undefined;
  dialogKeyboardMode?: "trap" | "modal" | undefined;
  editorContentInvalid?: boolean | undefined;
  textInputMode?: "editable" | "readonly" | "disabled" | undefined;
  readOnlyText?: string | undefined;
  otpComposition?: boolean | undefined;
  onOtpComposition?: ((event: NativeOtpCompositionEvent) => void) | undefined;
  otpBatchBackspace?: boolean | undefined;
  onOtpBatchBackspace?: ((event: NativeOtpBatchBackspaceEvent) => void) | undefined;
  otpPaste?: boolean | undefined;
  deferReleaseFocus?: boolean | undefined;
  numberFieldPaste?: boolean | undefined;
  onOtpPaste?: ((event: NativeOtpPasteEvent) => void) | undefined;
  toastViewports?: readonly ToastViewportBinding[] | undefined;
  toastHoverEnabled?: boolean | undefined;
  onToastScopeHover?: ((event: NativeSyntheticEvent<{ previousViewport: number; viewport: number }>) => void) | undefined;
  onToastScopeFocus?: ((event: ToastScopeFocusEvent) => void) | undefined;
  keyBindings: readonly NativeHardwareKey[];
  onHardwareKey?: ((event: HardwareKeyEvent) => void) | undefined;
}

const HardwareScope = NativeHardwareScopeView as HostComponent<ScopeProps> | null;
export const hasNativeUnfocusedEscape = scopeProps?.unfocusedEscapeId != null;
export const hasNativeHardwareInput = HardwareScope !== null;
export const hasNativeHardwareMenu = scopeProps?.menuBindings != null;
export const hasNativeFilterTrigger = hasNativeHardwareMenu && scopeProps?.filterTrigger != null;
const filterCommands = hasNativeFilterTrigger
  ? codegenNativeCommands<{
      commitFilterKey: (
        ref: React.ComponentRef<NonNullable<typeof HardwareScope>>,
        triggerTag: number,
        editorTag: number,
        key: string,
      ) => void;
    }>({ supportedCommands: ["commitFilterKey"] })
  : null;
export const hasNativeMenuTab = scopeProps?.menuTabAnchor != null;
export const hasNativeContextMenuTab = scopeProps?.contextMenuTab != null;
export const hasNativeReadOnlyInput = scopeProps?.textInputMode != null;
const hasNativeOtpComposition = scopeProps?.otpComposition != null;
const hasNativeOtpBatchBackspace = scopeProps?.otpBatchBackspace != null;
const hasNativeOtpPaste = scopeProps?.otpPaste != null;
const hasNativeDeferReleaseFocus = scopeProps?.deferReleaseFocus != null;
export const hasNativeNumberFieldPaste =
  Platform.OS === "android" && Platform.Version >= 31 && scopeProps?.numberFieldPaste != null;
export type NativeNumberFieldPasteEvent = NativeSyntheticEvent<{
  target: number;
  eventCount: number;
  complete: boolean;
}>;
const hasNativeComboboxActiveOption = scopeProps?.comboboxActiveOption != null;
export const hasNativeComboboxChipStartKey =
  scopeProps?.comboboxChipStartKey != null && scopeProps?.focusNonTabStop != null;
const hasNativePopoverTab = scopeProps?.popoverTabBindings != null;
const hasNativeRetainedEscapeTab = scopeProps?.retainedExitTabAnchor != null;
const hasNativePopupTab = scopeProps?.popupTabBindings != null;
const hasNativeKeyboardTabExclusion = scopeProps?.skipKeyboardTab != null;
const hasNativeAccessibilityTraversal =
  scopeProps?.accessibilityTraversalBeforeTag != null &&
  scopeProps?.accessibilityTraversalAfterTag != null;
const controlledPopupTabCommands = scopeProps?.controlledPopupTabBindings != null
  ? codegenNativeCommands<{
      focusControlledPopupTabTarget: (
        ref: React.ComponentRef<NonNullable<typeof HardwareScope>>,
        sourceTag: number,
        triggerTag: number,
        popupTag: number,
        backward: boolean,
      ) => void;
    }>({ supportedCommands: ["focusControlledPopupTabTarget"] })
  : null;
const hasNativeComboboxTab = scopeProps?.comboboxTabBindings != null;
const hasNativeNavigationMenuTab = scopeProps?.navigationMenuTabBindings != null;
const hasNativeSliderThumb = scopeProps?.sliderThumb != null;
const sliderContactCommands = scopeProps?.sliderContactFocus != null
  ? codegenNativeCommands<{
      focusSliderThumb: (ref: React.ComponentRef<NonNullable<typeof HardwareScope>>) => void;
    }>({ supportedCommands: ["focusSliderThumb"] })
  : null;
const hasNativeSliderAccessibilityRange =
  Platform.OS === "android" && Platform.Version >= 29 &&
  scopeProps?.sliderAccessibilityRange != null;
const popoverFocusCommands = scopeProps?.popoverFocusTag != null
  ? codegenNativeCommands<{
      focusPopoverTarget: (
        ref: React.ComponentRef<NonNullable<typeof HardwareScope>>,
        popupTag: number,
        targetTag: number,
      ) => void;
      recoverHiddenPopoverFocus: (
        ref: React.ComponentRef<NonNullable<typeof HardwareScope>>,
        popupTag: number,
        targetTag: number,
      ) => void;
    }>({ supportedCommands: ["focusPopoverTarget", "recoverHiddenPopoverFocus"] })
  : null;
const hasNativePopupArrowRoots = scopeProps?.popupArrowRoots != null;
const hasNativePopupEscapeRoots = scopeProps?.popupEscapeRoots != null;
const hasNativeModalTabs = scopeProps?.modalTabRoots != null;
const hasPopupReturnExclusions = scopeProps?.popupReturnExclusions != null;
const popupViewFocusCommands = scopeProps?.popupViewFocus != null
  ? codegenNativeCommands<{
      focusPopupView: (
        ref: React.ComponentRef<NonNullable<typeof HardwareScope>>,
        tag: number,
        emptyModal?: boolean,
        withoutTabStop?: boolean,
      ) => void;
    }>({ supportedCommands: ["focusPopupView"] })
  : null;
const scriptedPopupFocusCommands = Platform.OS === "android" && scopeProps?.scriptedPopupFocus != null
  ? codegenNativeCommands<{
      focusScriptedPopup: (
        ref: React.ComponentRef<NonNullable<typeof HardwareScope>>,
        popupTag: number,
        triggerTag: number,
      ) => void;
    }>({ supportedCommands: ["focusScriptedPopup"] })
  : null;

export function useNativeScriptedPopupFocus(enabled: boolean) {
  const scope = React.useRef<React.ComponentRef<NonNullable<typeof HardwareScope>>>(null);
  const focus = React.useCallback((popup: HTMLElement, trigger: HTMLElement) => {
    if (!scope.current || !scriptedPopupFocusCommands) return false;
    const popupTag = nativeHardwareMenuTag(popup);
    const triggerTag = nativeHardwareMenuTag(trigger);
    if (popupTag == null || triggerTag == null) return false;
    scriptedPopupFocusCommands.focusScriptedPopup(scope.current, popupTag, triggerTag);
    return true;
  }, []);
  if (!enabled || !HardwareScope || !scriptedPopupFocusCommands) return null;
  return {
    focus,
    registration: <HardwareScope
      ref={scope}
      scriptedPopupFocus
      keyBindings={none}
      style={styles.registration}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
    />,
  };
}
const contextMenuFocusCommands = hasNativeContextMenuTab
  ? codegenNativeCommands<{
      focusContextMenuPopup: (
        ref: React.ComponentRef<NonNullable<typeof HardwareScope>>,
        popupTag: number,
        targetTag: number,
        eventTime: number,
      ) => void;
      restoreContextMenuFocus: (
        ref: React.ComponentRef<NonNullable<typeof HardwareScope>>,
        popupTag: number,
        targetTag: number,
      ) => void;
    }>({ supportedCommands: ["focusContextMenuPopup", "restoreContextMenuFocus"] })
  : null;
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
const menuLeaveCommands = hasNativeHardwareMenu
  ? codegenNativeCommands<{
      focusMenuTargetFrom: (
        ref: React.ComponentRef<NonNullable<typeof HardwareScope>>,
        sourceTag: number,
        tag: number,
      ) => void;
    }>({ supportedCommands: ["focusMenuTargetFrom"] })
  : null;
const menuTabCommands = hasNativeMenuTab
  ? codegenNativeCommands<{
      focusMenuTabTarget: (
        ref: React.ComponentRef<NonNullable<typeof HardwareScope>>,
        sourceTag: number,
        targetTag: number,
      ) => void;
    }>({ supportedCommands: ["focusMenuTabTarget"] })
  : null;
const toastCommands = scopeProps?.toastViewports != null
  ? codegenNativeCommands<{
      applyToastShortcut: (
        ref: React.ComponentRef<NonNullable<typeof HardwareScope>>,
        tag: number,
        key: string,
        backward: boolean,
      ) => void;
    }>({ supportedCommands: ["applyToastShortcut"] })
  : null;
export const hasNativeToolbarDialogFocus = Platform.OS === "android" && scopeProps?.toolbarDialogTriggerTag != null;
const toolbarDialogCommands = hasNativeToolbarDialogFocus
  ? codegenNativeCommands<{
      focusToolbarDialogPopup: (ref: React.ComponentRef<NonNullable<typeof HardwareScope>>, tag: number) => void;
    }>({ supportedCommands: ["focusToolbarDialogPopup"] })
  : null;
const dialogCommands = scopeProps?.dialogKeyboardMode != null
  ? codegenNativeCommands<{
      focusDialogTarget: (
        ref: React.ComponentRef<NonNullable<typeof HardwareScope>>,
        tag: number,
        fallback: boolean,
      ) => void;
    }>({ supportedCommands: ["focusDialogTarget"] })
  : null;
const dialogFocus = new WeakMap<object, (tag: number, fallback: boolean, allowModalFallback: boolean) => boolean>();

export function focusNativeDialogTarget(
  store: object,
  target: HTMLElement,
  popup: HTMLElement | null,
  allowModalFallback = false,
) {
  // Editors own their existing imperative focus and keyboard policy.
  const command = dialogFocus.get(store);
  if (!command || !popup || (target !== popup && !popup.contains?.(target))) return false;
  const tag = nativeHardwareMenuTag(target);
  return tag != null && command(tag, target === popup, allowModalFallback);
}

const scopedEvents = new WeakSet<object>();
const menuFocus = new WeakMap<object, {
  focus(sourceTag?: number | null): boolean;
  moveTab(sourceTag: number, targetTag: number): void;
}>();
export function hasNativeHardwareMenuTarget(target: object | null | undefined) {
  return target != null && menuFocus.has(target);
}

export function focusNativeHardwareMenuTarget(
  target: object | null | undefined,
  sourceTag?: number | null,
) {
  return target != null && (menuFocus.get(target)?.focus(sourceTag) ?? false);
}

export function focusNativeMenuTabTarget(anchor: object, sourceTag: number, targetTag: number) {
  menuFocus.get(anchor)?.moveTab(sourceTag, targetTag);
}

export interface NativeMenuTabAnchor {
  tag: number;
  backwardOnly: boolean;
  contextMenu?: boolean;
  filterExcludedTags?: readonly number[];
  dispatchFilterTab?: boolean;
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

const filterScopes = new WeakMap<object, MenuScopeRef>();

export function relayNativeFilterTyping(event: React.KeyboardEvent<HTMLElement>, editor: HTMLElement) {
  if (isNativeEventPrevented(event) || event.nativeEvent?.isComposing ||
      event.keyCode === 229 || event.which === 229) return;
  const trigger = event.currentTarget;
  const scope = filterScopes.get(trigger)?.current;
  editor.focus({ preventScroll: true });
  if (!scope || !filterCommands) return;
  const triggerTag = nativeHardwareMenuTag(trigger);
  const editorTag = findNodeHandle(editor as unknown as React.ComponentRef<typeof TextInput>);
  if (triggerTag != null && editorTag != null) {
    filterCommands.commitFilterKey(scope, triggerTag, editorTag, event.key);
  }
}

function useMenuFocusRegistration(
  scopeRef: MenuScopeRef,
  targets: readonly NativeHardwareMenuTarget[],
) {
  React.useLayoutEffect(() => {
    const registrations = targets.map(({ element, tag }) => {
      const registration = {
        focus(sourceTag?: number | null) {
          if (!scopeRef.current || !menuCommands) return false;
          if (sourceTag == null) menuCommands.focusMenuTarget(scopeRef.current, tag);
          else menuLeaveCommands?.focusMenuTargetFrom(scopeRef.current, sourceTag, tag);
          return true;
        },
        moveTab(sourceTag: number, targetTag: number) {
          if (scopeRef.current && menuTabCommands) {
            menuTabCommands.focusMenuTabTarget(scopeRef.current, sourceTag, targetTag);
          }
        },
      };
      menuFocus.set(element, registration);
      return { element, registration };
    });
    return () => {
      for (const { element, registration } of registrations) {
        if (menuFocus.get(element) === registration) {
          menuFocus.delete(element);
        }
      }
    };
  }, [scopeRef, targets]);
}

export function isScopedNativeHardwareKey(event: object) {
  return scopedEvents.has(event) || (event as { rnbaseComboboxEditorEscape?: boolean })?.rnbaseComboboxEditorEscape === true;
}

export interface NativeHardwareInputProps<T extends Element> {
  children: React.ReactElement | null;
  keys: readonly NativeHardwareKey[];
  targetRef: React.RefObject<unknown>;
  onKeyDown?: React.KeyboardEventHandler<T> | undefined;
  textInput?: { disabled: boolean; readOnly: boolean; value: string } | undefined;
  editorContentInvalid?: boolean | undefined;
  comboboxActiveOption?: string | undefined;
  comboboxChipStartKey?: ScopeProps["comboboxChipStartKey"];
  /** Android leaves release focus to the TextInput press handler, so JavaScript can veto it. */
  deferReleaseFocus?: boolean | undefined;
  numberFieldPaste?: boolean | undefined;
  onOtpComposition?: ((event: NativeOtpCompositionEvent) => void) | undefined;
  onOtpBatchBackspace?: ((event: NativeOtpBatchBackspaceEvent) => void) | undefined;
  onOtpPaste?: ((event: NativeOtpPasteEvent) => void) | undefined;
}

export function isNativeFieldInvalid(element: React.ReactElement | null) {
  const props = element?.props as Pick<React.AriaAttributes, "aria-invalid"> | undefined;
  const invalid = props?.["aria-invalid"];
  return !!invalid && invalid !== "false";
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
  editorContentInvalid,
  comboboxActiveOption,
  comboboxChipStartKey,
  onOtpComposition,
  onOtpBatchBackspace,
  onOtpPaste,
  numberFieldPaste,
  deferReleaseFocus,
  scope: Scope,
}: NativeHardwareInputProps<T> & { scope: NonNullable<typeof HardwareScope> }) {
  const [tag, setTag] = React.useState<number | null>(null);
  const scopeRef = React.useRef<React.ComponentRef<typeof Scope>>(null);
  let textInputMode: ScopeProps["textInputMode"];
  if (textInput && hasNativeReadOnlyInput) {
    textInputMode = textInput.disabled ? "disabled" : textInput.readOnly ? "readonly" : "editable";
  }
  const observeOtp = hasNativeOtpComposition && textInputMode === "editable" && !!onOtpComposition;
  const activeOption = hasNativeComboboxActiveOption ? comboboxActiveOption : undefined;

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
      {tag != null && (textInputMode || activeOption || comboboxChipStartKey || (keys.length !== 0 && onKeyDown)) && (
        <Scope
          ref={scopeRef}
          inputTag={tag}
          comboboxActiveOption={activeOption}
          comboboxChipStartKey={comboboxChipStartKey}
          editorContentInvalid={scopeProps?.editorContentInvalid != null ? editorContentInvalid : undefined}
          textInputMode={textInputMode}
          readOnlyText={textInputMode === "readonly" ? textInput?.value : undefined}
          {...(observeOtp && {
            otpComposition: true,
            onOtpComposition(event: NativeOtpCompositionEvent) {
              if (event.nativeEvent.focusedTag === tag &&
                  findNodeHandle(targetRef.current as React.Component | null) === tag) {
                onOtpComposition(event);
              }
            },
          })}
          {...(observeOtp && hasNativeOtpBatchBackspace && onOtpBatchBackspace && {
            otpBatchBackspace: true,
            onOtpBatchBackspace(event: NativeOtpBatchBackspaceEvent) {
              if (event.nativeEvent.focusedTag === tag &&
                  findNodeHandle(targetRef.current as React.Component | null) === tag) {
                onOtpBatchBackspace(event);
              }
            },
          })}
          {...(textInputMode === "editable" && hasNativeOtpPaste && onOtpPaste && {
            otpPaste: true,
            onOtpPaste(event: NativeOtpPasteEvent) {
              if (event.nativeEvent.focusedTag === tag &&
                  findNodeHandle(targetRef.current as React.Component | null) === tag) {
                onOtpPaste(event);
              }
            },
          })}
          {...(textInputMode === "editable" && hasNativeDeferReleaseFocus && deferReleaseFocus && {
            deferReleaseFocus: true,
          })}
          {...(textInputMode === "editable" && hasNativeNumberFieldPaste && numberFieldPaste && {
            numberFieldPaste: true,
          })}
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
const compositeButtonActivationKeys: readonly NativeHardwareKey[] = [" "];

export function NativeHardwarePopupTrigger({
  active,
  dialogTriggerEscape,
  children,
  excludeFromTab,
  targetRef,
}: Pick<NativeHardwareInputProps<HTMLElement>, "children" | "targetRef"> & { active: boolean; dialogTriggerEscape?: boolean; excludeFromTab?: boolean }) {
  const [tag, setTag] = React.useState<number | null>(null);
  // This chooses the tree around the trigger. A value that changes while a modal is open would
  // remount the trigger's View and lose its focus, its state and the refs that return focus to it.
  const hosted = React.useContext(NativePopupTabHostContext);
  const tabScope = excludeFromTab !== undefined && scopeProps?.excludedTabTarget != null;
  const popupTrigger = active && scopeProps?.popupTrigger != null;
  React.useLayoutEffect(() => {
    setTag(popupTrigger || (tabScope && excludeFromTab) ? nativeHardwareMenuTag(targetRef.current) : null);
  });
  if (tabScope && !hosted && HardwareScope) {
    return (
      <HardwareScope
        collapsable={false}
        style={styles.inline}
        pointerEvents="box-none"
        inputTag={popupTrigger ? tag ?? undefined : undefined}
        popupTrigger={popupTrigger || undefined}
        excludedTabTarget={excludeFromTab ? tag ?? undefined : undefined}
        keyBindings={none}
      >
        {children}
      </HardwareScope>
    );
  }
  return (
    <>
      {children}
      {HardwareScope && tag != null && (
        <HardwareScope
          inputTag={tag}
          popupTrigger={popupTrigger || undefined}
          {...(dialogTriggerEscape && scopeProps?.dialogTriggerEscape != null && { dialogTriggerEscape: true })}
          {...(tabScope && excludeFromTab && { excludedTabTarget: tag })}
          keyBindings={none}
          style={styles.registration}
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
        />
      )}
    </>
  );
}

export function NativeHardwareNavigationMenuTrigger({
  children,
  targetRef,
  openKey,
}: Pick<NativeHardwareInputProps<HTMLElement>, "children" | "targetRef"> & {
  openKey: NativeHardwareKey | null;
}) {
  const [tag, setTag] = React.useState<number | null>(null);
  React.useLayoutEffect(() => {
    setTag(openKey && scopeProps?.navigationMenuTrigger != null ? nativeHardwareMenuTag(targetRef.current) : null);
  });
  return (
    <>
      {children}
      {HardwareScope && openKey && tag != null && (
        <HardwareScope
          inputTag={tag}
          navigationMenuTrigger
          keyBindings={[openKey]}
          style={styles.registration}
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
        />
      )}
    </>
  );
}

const sliderContactScopes = new WeakMap<HTMLElement, React.ComponentRef<NonNullable<typeof HardwareScope>>>();

export function focusNativeSliderThumb(thumb: HTMLElement) {
  const scope = sliderContactScopes.get(thumb);
  if (!scope || !sliderContactCommands) return false;
  sliderContactCommands.focusSliderThumb(scope);
  return true;
}

export function useNativeSliderThumbRegistration(
  targetRef: React.RefObject<HTMLElement | null>,
  enabled: boolean,
  excludeFromTab: boolean,
  stockHost: boolean,
  contentInvalid: boolean,
) {
  const scopeRef = React.useRef<React.ComponentRef<NonNullable<typeof HardwareScope>>>(null);
  const [tag, setTag] = React.useState<number | null>(null);
  const keys = hasNativeSliderThumb && enabled;
  const skipKeyboardTab = hasNativeKeyboardTabExclusion && excludeFromTab;
  const tabOnly = !keys && skipKeyboardTab && scopeProps?.sliderTabOnly != null;
  const active = keys || tabOnly || hasNativeSliderAccessibilityRange;
  React.useLayoutEffect(() => {
    const host = targetRef.current as unknown as React.ComponentRef<typeof View> | null;
    setTag(active && typeof host?.setNativeProps === "function" ? findNodeHandle(host) : null);
  });
  React.useLayoutEffect(() => {
    const target = targetRef.current;
    const scope = scopeRef.current;
    if (!keys || !sliderContactCommands || !target || !scope) return undefined;
    sliderContactScopes.set(target, scope);
    const restoreFocus = stockHost ? installNativeHostFocus(target, focusNativeSliderThumb) : undefined;
    return () => {
      restoreFocus?.();
      if (sliderContactScopes.get(target) === scope) sliderContactScopes.delete(target);
    };
  }, [keys, stockHost, tag, targetRef]);
  return active && HardwareScope && tag != null ? (
    <HardwareScope
      ref={scopeRef}
      inputTag={tag}
      sliderThumb={keys || undefined}
      sliderContactFocus={keys && sliderContactCommands ? true : undefined}
      sliderTabOnly={tabOnly || undefined}
      sliderAccessibilityRange={hasNativeSliderAccessibilityRange || undefined}
      sliderContentInvalid={scopeProps?.sliderContentInvalid != null ? contentInvalid : undefined}
      skipKeyboardTab={(skipKeyboardTab && (keys || tabOnly)) || undefined}
      keyBindings={none}
      style={styles.registration}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
    />
  ) : null;
}

/** Deliver RN key and click events for custom Buttons and stock composite Space. */
export function useNativeButtonKeyboard(
  targetRef: React.RefObject<HTMLElement | null>,
  enabled: boolean,
  excludeFromTab: boolean,
  spaceOnly = false,
  traversal?: { before?: HTMLElement | null | undefined; after?: HTMLElement | null | undefined },
) {
  const scopeRef = React.useRef<React.ComponentRef<NonNullable<typeof HardwareScope>>>(null);
  const [tag, setTag] = React.useState<number | null>(null);
  const active = Boolean(buttonCommands && enabled);
  const skipKeyboardTab = hasNativeKeyboardTabExclusion && excludeFromTab;
  const beforeTag = hasNativeAccessibilityTraversal && traversal?.before
    ? findNodeHandle(traversal.before as unknown as React.Component)
    : null;
  const afterTag = hasNativeAccessibilityTraversal && traversal?.after
    ? findNodeHandle(traversal.after as unknown as React.Component)
    : null;
  const needsScope = active || skipKeyboardTab || beforeTag != null || afterTag != null;
  React.useLayoutEffect(() => {
    setTag(needsScope ? nativeHardwareMenuTag(targetRef.current) : null);
  });
  const activate = React.useCallback((event: React.KeyboardEvent) => {
    dispatchLinkedButtonActivation(scopeRef.current, tag, event);
  }, [tag]);
  return {
    activate: active && tag != null ? activate : undefined,
    registration: needsScope && HardwareScope && tag != null ? (
      <HardwareScope
        ref={scopeRef}
        inputTag={tag}
        buttonActivation={active || undefined}
        skipKeyboardTab={skipKeyboardTab || undefined}
        accessibilityTraversalBeforeTag={hasNativeAccessibilityTraversal ? (beforeTag ?? -1) : undefined}
        accessibilityTraversalAfterTag={hasNativeAccessibilityTraversal ? (afterTag ?? -1) : undefined}
        keyBindings={active ? (spaceOnly ? compositeButtonActivationKeys : buttonActivationKeys) : none}
        style={styles.registration}
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
      />
    ) : null,
  };
}

type HardwareScopeRef = React.RefObject<React.ComponentRef<NonNullable<typeof HardwareScope>> | null>;

function dispatchLinkedButtonActivation(scope: HardwareScopeRef['current'], tag: number | null, event: React.KeyboardEvent) {
  if (!scope || tag == null) return;
  const native = event.nativeEvent;
  buttonCommands?.activateButton(
    scope,
    tag,
    native.key ?? event.key,
    native.altKey ?? event.altKey ?? false,
    native.ctrlKey ?? event.ctrlKey ?? false,
    native.metaKey ?? event.metaKey ?? false,
    native.shiftKey ?? event.shiftKey ?? false,
  );
}

export function useNativeChoiceKeyboard(targetRef: React.RefObject<HTMLElement | null>, enabled: boolean): {
  choiceScopeRef: HardwareScopeRef | undefined;
  activate: ((event: React.KeyboardEvent) => void) | undefined;
} {
  const scopeRef = React.useRef<React.ComponentRef<NonNullable<typeof HardwareScope>>>(null);
  const activate = React.useCallback((event: React.KeyboardEvent) => {
    dispatchLinkedButtonActivation(scopeRef.current, nativeHardwareMenuTag(targetRef.current), event);
  }, [targetRef]);
  return scopeProps?.choiceActivation != null && buttonCommands && enabled
    ? { choiceScopeRef: scopeRef, activate }
    : { choiceScopeRef: undefined, activate: undefined };
}

// Add activation to a View's existing registration so arrows and typeahead keep one owner.
export function useNativeViewButtonKeyboard(targetRef: React.RefObject<HTMLElement | null>, enabled: boolean): {
  buttonScopeRef: HardwareScopeRef | undefined;
  activate: ((event: React.KeyboardEvent) => void) | undefined;
} {
  const scopeRef = React.useRef<React.ComponentRef<NonNullable<typeof HardwareScope>>>(null);
  const activate = React.useCallback((event: React.KeyboardEvent) => {
    dispatchLinkedButtonActivation(scopeRef.current, nativeHardwareMenuTag(targetRef.current), event);
  }, [targetRef]);
  return buttonCommands && enabled
    ? { buttonScopeRef: scopeRef, activate }
    : { buttonScopeRef: undefined, activate: undefined };
}

export function NativeHardwareMenuTrigger(props: NativeHardwareInputProps<HTMLElement> & {
  filterTrigger?: boolean;
  imperativeFocus?: boolean;
}) {
  return <NativeHardwareViewTarget {...props} menuFocus />;
}

const radioBlurCommands = HardwareScope && UIManager.getViewManagerConfig?.("RnbaseHardwareKeyScope")?.Commands?.blurRadioTarget != null
  ? codegenNativeCommands<{
      blurRadioTarget: (scope: React.ComponentRef<NonNullable<typeof HardwareScope>>, tag: number) => void;
    }>({ supportedCommands: ["blurRadioTarget"] })
  : null;

export const hasNativeRadioFieldFocus = radioBlurCommands != null;

function installHostMethod(host: HTMLElement, name: "focus" | "blur", method: () => void) {
  const original = Object.getOwnPropertyDescriptor(host, name);
  Object.defineProperty(host, name, { configurable: true, writable: true, value: method });
  return () => {
    if (host[name] !== method) return;
    if (original) Object.defineProperty(host, name, original);
    else Reflect.deleteProperty(host, name);
  };
}

export function NativeHardwareViewTarget({
  children,
  keys,
  targetRef,
  onKeyDown,
  menuFocus = false,
  imperativeFocus = false,
  focusNonTabStop = false,
  focusDisabledTarget = false,
  filterTrigger = false,
  viewContentInvalid,
  excludeFromTab = false,
  choiceScopeRef,
  buttonScopeRef,
}: NativeHardwareInputProps<HTMLElement> & { menuFocus?: boolean; viewContentInvalid?: boolean; imperativeFocus?: boolean; focusNonTabStop?: boolean; focusDisabledTarget?: boolean; filterTrigger?: boolean; excludeFromTab?: boolean; choiceScopeRef?: HardwareScopeRef | undefined; buttonScopeRef?: HardwareScopeRef | undefined }) {
  const localScopeRef = React.useRef<React.ComponentRef<NonNullable<typeof HardwareScope>>>(null);
  const scopeRef = choiceScopeRef ?? buttonScopeRef ?? localScopeRef;
  const [targets, setTargets] = React.useState<readonly NativeHardwareMenuTarget[]>(noTargets);
  const pendingFocus = React.useRef<HTMLElement | null>(null);
  const canFocusNonTabStop = focusNonTabStop && Platform.OS === "android" && scopeProps?.focusNonTabStop != null;
  const canFocusDisabledTarget = focusDisabledTarget && scopeProps?.focusDisabledRadio != null;
  const usesNativeFocus = imperativeFocus || canFocusNonTabStop || canFocusDisabledTarget;
  const viewKeys = focusNonTabStop && !canFocusNonTabStop
    ? none
    : buttonScopeRef ? [...keys, ...buttonActivationKeys] : keys;
  const target = targets[0];
  React.useLayoutEffect(() => {
    if (!hasNativeHardwareMenu) {
      return;
    }
    const element = targetRef.current as HTMLElement | null;
    // A filtered menu's closed trigger still owns the return-focus command.
    const tag = menuFocus || usesNativeFocus || choiceScopeRef || (hasNativeFilterTrigger && filterTrigger) || viewKeys.length > 0
      ? nativeHardwareMenuTag(element) : null;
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
    if (!usesNativeFocus || !menuCommands || pendingFocus.current !== element) {
      pendingFocus.current = null;
    }
    if (!usesNativeFocus || !menuCommands || !element || nativeHardwareMenuTag(element) == null) {
      return;
    }
    // Stock Fabric can leave View.focus() disabled. Retain the actual host ref
    // and wait for the tagged native scope if focus is requested during mount.
    const restoreFocus = installHostMethod(element, "focus", () => {
      const scope = scopeRef.current;
      if (!scope || target?.element !== element) {
        pendingFocus.current = element;
        return;
      }
      pendingFocus.current = null;
      menuCommands.focusMenuTarget(scope, target.tag);
    });
    const restoreBlur = canFocusDisabledTarget && radioBlurCommands && target?.element === element
      ? installHostMethod(element, "blur", () => {
          pendingFocus.current = null;
          if (scopeRef.current) radioBlurCommands.blurRadioTarget(scopeRef.current, target.tag);
        })
      : undefined;
    if (pendingFocus.current === element && target?.element === element) {
      element.focus();
    }
    return () => {
      restoreBlur?.();
      restoreFocus();
    };
  });
  useMenuFocusRegistration(scopeRef, menuFocus ? targets : noTargets);
  React.useLayoutEffect(() => {
    if (!hasNativeFilterTrigger || !filterTrigger || !target) return;
    filterScopes.set(target.element, scopeRef);
    return () => { filterScopes.delete(target.element); };
  }, [filterTrigger, target]);
  let content = children;
  if (canFocusDisabledTarget && canFocusNonTabStop && React.isValidElement<ViewProps>(children)) {
    // The Android focus command temporarily enables the View. Keep TouchTargetHelper's
    // disabled hit behavior for the chip and preserve the caller's policy for its children.
    const styledMode = StyleSheet.flatten(children.props.style)?.pointerEvents;
    const mode = styledMode ?? children.props.pointerEvents;
    const pointerEvents = mode === "box-only" || mode === "none" ? "none" : "box-none";
    content = React.cloneElement(children, {
      pointerEvents,
      ...(styledMode != null && { style: [children.props.style, { pointerEvents }] }),
    });
  }
  if (!hasNativeHardwareMenu || !HardwareScope || !target) {
    return content;
  }
  return (
    <>
      {content}
      <HardwareScope
        ref={scopeRef}
        inputTag={target.tag}
        menuTrigger
        viewContentInvalid={scopeProps?.viewContentInvalid != null ? viewContentInvalid : undefined}
        focusNonTabStop={canFocusNonTabStop || undefined}
        focusDisabledRadio={canFocusDisabledTarget || undefined}
        choiceActivation={choiceScopeRef ? true : undefined}
        buttonActivation={buttonScopeRef ? true : undefined}
        skipKeyboardTab={(hasNativeKeyboardTabExclusion && excludeFromTab) || undefined}
        filterTrigger={(hasNativeFilterTrigger && filterTrigger) || undefined}
        keyBindings={viewKeys}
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
  menuTabAnchor,
  dialogKeyboardMode,
  dialogFocusStore,
  popoverTriggerTag,
  toolbarDialogTriggerTag,
}: {
  open: boolean;
  children: React.ReactNode;
  onKeyDown: (event: React.KeyboardEvent, focusedTag: number) => void;
  menuTargets?: readonly NativeHardwareMenuTarget[] | undefined;
  menuTabAnchor?: NativeMenuTabAnchor | undefined;
  dialogKeyboardMode?: ScopeProps["dialogKeyboardMode"];
  dialogFocusStore?: object | undefined;
  popoverTriggerTag?: number | undefined;
  toolbarDialogTriggerTag?: number | undefined;
}) {
  const scopeRef = React.useRef<React.ComponentRef<NonNullable<typeof HardwareScope>>>(null);
  const [popoverFocusTag, setPopoverFocusTag] = React.useState<number>();
  const popoverFocus = React.useMemo(() => {
    if (!popoverFocusCommands) return null;
    return {
      register(popupTag: number) {
        setPopoverFocusTag(popupTag);
        return () => setPopoverFocusTag((current) => current === popupTag ? undefined : current);
      },
      focus(popupTag: number, targetTag: number) {
        if (!scopeRef.current) return false;
        popoverFocusCommands.focusPopoverTarget(scopeRef.current, popupTag, targetTag);
        return true;
      },
      focusToolbarDialog(popupTag: number) {
        if (scopeRef.current) toolbarDialogCommands?.focusToolbarDialogPopup(scopeRef.current, popupTag);
      },
      recoverHiddenPress(popupTag: number, targetTag: number) {
        if (scopeRef.current) {
          popoverFocusCommands.recoverHiddenPopoverFocus(scopeRef.current, popupTag, targetTag);
        }
      },
    };
  }, []);
  const [retainedExitTabAnchor, setRetainedExitTabAnchor] = React.useState<number>();
  useMenuFocusRegistration(scopeRef, open ? menuTargets : noTargets);
  const modalTabs = usePopupRootBindings(hasNativeModalTabs);
  const popupArrows = usePopupRootBindings(hasNativePopupArrowRoots);
  const popupEscape = usePopupRootBindings(hasNativePopupEscapeRoots);
  const activeDialogMode = dialogCommands && open ? dialogKeyboardMode : undefined;
  React.useLayoutEffect(() => {
    if (!dialogCommands || !activeDialogMode || !dialogFocusStore) return;
    const focus = (tag: number, fallback: boolean, allowModalFallback: boolean) => {
      if (!scopeRef.current || (activeDialogMode === "modal" && !(fallback && allowModalFallback))) {
        return false;
      }
      dialogCommands.focusDialogTarget(scopeRef.current, tag, fallback);
      return true;
    };
    dialogFocus.set(dialogFocusStore, focus);
    return () => {
      if (dialogFocus.get(dialogFocusStore) === focus) dialogFocus.delete(dialogFocusStore);
    };
  }, [activeDialogMode, dialogFocusStore]);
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
      menuTabAnchor={open ? menuTabAnchor : undefined}
      onKeyDown={open && menuTabAnchor?.dispatchFilterTab ? (event: KeyDownEvent) => {
        const host = scopeRef.current;
        const native = event.nativeEvent as typeof event.nativeEvent & {
          focusedTag?: number; rnbaseFilterTabScope?: number; rnbaseFilterTabTarget?: number;
        };
        if (host && native.rnbaseFilterTabTarget && native.focusedTag &&
            native.rnbaseFilterTabScope === findNodeHandle(host) && !isNativeEventPrevented(event)) {
          menuTabCommands?.focusMenuTabTarget(host, native.focusedTag, native.rnbaseFilterTabTarget);
        }
      } : undefined}
      retainedExitTabAnchor={hasNativeRetainedEscapeTab && !open ? retainedExitTabAnchor : undefined}
      modalTabRoots={modalTabs.tags}
      popupArrowRoots={popupArrows.tags}
      popupEscapeRoots={popupEscape.tags}
      dialogKeyboardMode={activeDialogMode}
      popoverFocusTag={open ? popoverFocusTag : undefined}
      toolbarDialogTriggerTag={open && toolbarDialogCommands ? toolbarDialogTriggerTag : undefined}
      popoverTriggerTag={open && scopeProps?.popoverTriggerTag != null ? popoverTriggerTag : undefined}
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
      <NativeModalTabContext.Provider value={modalTabs.register}>
        <NativePopupArrowRootsContext.Provider value={popupArrows.register}>
        <NativePopupEscapeRootsContext.Provider value={popupEscape.register}>
        <NativePopoverFocusContext.Provider value={popoverFocus}>
          <NativeRetainedEscapeTabContext.Provider value={hasNativeRetainedEscapeTab ? setRetainedExitTabAnchor : null}>
            {children}
          </NativeRetainedEscapeTabContext.Provider>
        </NativePopoverFocusContext.Provider>
        </NativePopupEscapeRootsContext.Provider>
        </NativePopupArrowRootsContext.Provider>
      </NativeModalTabContext.Provider>
    </HardwareScope>
  );
}

const styles = StyleSheet.create({
  inline: { display: "contents" },
  registration: { position: "absolute", width: 0, height: 0 },
});

/** Uses the PortalHost's existing outer View as the bounded keyboard scope. */
export function NativeToastKeyboardHost({
  toastShortcutsEnabled,
  hoverEscapeId,
  unfocusedEscapeId,
  ...props
}: ViewProps & {
  toastShortcutsEnabled: boolean;
  hoverEscapeId?: number | undefined;
  unfocusedEscapeId?: number | undefined;
}) {
  const currentHost = React.useRef<React.ComponentRef<NonNullable<typeof HardwareScope>>>(null);
  const contextMenuFocus = React.useMemo(() => {
    if (!contextMenuFocusCommands) return null;
    return {
      focus(popupTag: number, targetTag: number, eventTime: number) {
        if (currentHost.current) {
          contextMenuFocusCommands.focusContextMenuPopup(currentHost.current, popupTag, targetTag, eventTime);
        }
      },
      restore(popupTag: number, targetTag: number) {
        if (currentHost.current) {
          contextMenuFocusCommands.restoreContextMenuFocus(currentHost.current, popupTag, targetTag);
        }
      },
    };
  }, []);
  const modalTabs = usePopupRootBindings(hasNativeModalTabs);
  const popupArrows = usePopupRootBindings(hasNativePopupArrowRoots);
  const popupEscape = usePopupRootBindings(hasNativePopupEscapeRoots);
  const [returnExclusions, setReturnExclusions] = React.useState<PopupReturnExclusion[]>([]);
  const excludePopupReturn = React.useCallback((popupTag: number, referenceTag: number) => {
    const entry = { popupTag, referenceTag };
    setReturnExclusions((entries) => [...entries, entry]);
    return () => setReturnExclusions((entries) => entries.filter((item) => item !== entry));
  }, []);
  const focusPopupView = React.useCallback((target: HTMLElement, emptyModal = false, withoutTabStop = false, editor = false) => {
    const host = currentHost.current;
    // The scope focuses a text editor only for a caller that names it as one.
    const tag = editor ? findNodeHandle(target as unknown as React.ComponentRef<typeof View>) : nativeHardwareMenuTag(target);
    if (!popupViewFocusCommands || tag == null || !host?.contains?.(target as unknown as Node)) {
      return false;
    }
    if (withoutTabStop) popupViewFocusCommands.focusPopupView(host, tag, emptyModal, true);
    else if (emptyModal) popupViewFocusCommands.focusPopupView(host, tag, true);
    else popupViewFocusCommands.focusPopupView(host, tag);
    return true;
  }, []);
  const [entries, setEntries] = React.useState(() => new Map<number, ToastViewportRegistration>());
  const popupRegistrations = React.useRef(new Map<number, PopupTabRegistration>());
  const [tabRegistrations, setTabRegistrations] = React.useState<PopupTabRegistration[]>([]);
  const [comboboxTabBindings, setComboboxTabBindings] = React.useState<ComboboxTabBinding[]>([]);
  const registerComboboxTab = React.useCallback((binding: ComboboxTabBinding) => {
    setComboboxTabBindings((bindings) => [...bindings, binding]);
    return () => setComboboxTabBindings((bindings) => bindings.filter((entry) => entry !== binding));
  }, []);
  const [navigationMenuTabBindings, setNavigationMenuTabBindings] = React.useState<NavigationMenuTabBinding[]>([]);
  const registerNavigationMenuTab = React.useCallback((binding: NavigationMenuTabBinding) => {
    setNavigationMenuTabBindings((bindings) => [...bindings, binding]);
    return () => setNavigationMenuTabBindings((bindings) => bindings.filter((entry) => entry !== binding));
  }, []);
  const popupTabRegistry = React.useMemo(() => {
    if (!(menuTabCommands && (hasNativePopupTab || hasNativePopoverTab)) &&
        !controlledPopupTabCommands) return null;
    function publish() {
      setTabRegistrations([...popupRegistrations.current.values()]);
    }
    return {
      register(entry: Omit<PopupTabRegistration, "id">) {
        const supportsBoundary = menuTabCommands && (hasNativePopupTab ||
          (hasNativePopoverTab && !entry.backwardOnly));
        if (!supportsBoundary && !(controlledPopupTabCommands && entry.resolveCommittedOrder)) {
          return undefined;
        }
        const id = ++nextPopupTabBinding;
        popupRegistrations.current.set(id, { ...entry, id });
        publish();
        return () => {
          popupRegistrations.current.delete(id);
          publish();
        };
      },
    };
  }, []);
  const popupTabBindings = React.useMemo(
    () => hasNativePopupTab && menuTabCommands
      ? tabRegistrations.map(({ id, popupTag, triggerTag, backwardOnly, focusEmptyPopup }) =>
          ({ id, popupTag, triggerTag, backwardOnly, ...(focusEmptyPopup && { focusEmptyPopup }) }))
      : undefined,
    [tabRegistrations],
  );
  const legacyPopoverTabBindings = React.useMemo(
    () => hasNativePopoverTab && !hasNativePopupTab && menuTabCommands
      ? tabRegistrations.filter(({ backwardOnly }) => !backwardOnly)
          .map(({ id, popupTag, triggerTag }) => ({ id, popupTag, triggerTag }))
      : undefined,
    [tabRegistrations],
  );
  const controlledPopupTabBindings = React.useMemo(
    () => controlledPopupTabCommands
      ? tabRegistrations.filter(({ resolveCommittedOrder }) => resolveCommittedOrder)
          .map(({ id, popupTag, triggerTag, backwardOnly }) => ({ id, popupTag, triggerTag, backwardOnly }))
      : undefined,
    [tabRegistrations],
  );
  const registry = React.useMemo(() => ({
    update(entry: ToastViewportRegistration) {
      setEntries((current) => {
        const old = current.get(entry.tag);
        if (old?.active === entry.active && old.firstTag === entry.firstTag &&
            old.mouseOrigin === entry.mouseOrigin &&
            old.onFocusChange === entry.onFocusChange && old.onHoverChange === entry.onHoverChange && old.endingTags.length === entry.endingTags.length &&
            old.endingTags.every((tag, index) => tag === entry.endingTags[index])) {
          return current;
        }
        const next = new Map(current);
        if (entry.active && !old?.active) next.delete(entry.tag);
        return next.set(entry.tag, entry);
      });
    },
    remove(tag: number) {
      setEntries((current) => {
        if (!current.has(tag)) return current;
        const next = new Map(current);
        next.delete(tag);
        return next;
      });
    },
    restoreBeforeClose(focusedTag: number) {
      if (currentHost.current) {
        toastCommands?.applyToastShortcut(currentHost.current, focusedTag, "RestoreBeforeClose", false);
      }
    },
  }), []);
  const toastViewports = React.useMemo(
    () => toastShortcutsEnabled
      ? [...entries.values()].map(({ tag, active, firstTag, endingTags, mouseOrigin }) => ({
          tag, active, firstTag, ...(endingTags.length && { endingTags }),
          ...(mouseOrigin && { mouseOrigin }),
        }))
      : [],
    [entries, toastShortcutsEnabled],
  );
  function handlePopupTab({ nativeEvent }: HardwareKeyEvent) {
    if (nativeEvent.key !== "Tab" || !toastShortcutsEnabled) return;
    // The controlled protocol uses the original event field with a positive destination.
    const controlledExit = nativeEvent.popoverTabBinding != null &&
      (nativeEvent.menuTabTarget ?? 0) > 0;
    const id = controlledExit ? nativeEvent.popoverTabBinding :
      hasNativePopupTab ? nativeEvent.popupTabBinding : nativeEvent.popoverTabBinding;
    if (id == null) return;
    const entry = popupRegistrations.current.get(id);
    if (!entry || (controlledExit && !(controlledPopupTabCommands && entry.resolveCommittedOrder)) ||
        (nativeEvent.shiftKey
          ? nativeEvent.focusedTag !== entry.triggerTag
          : entry.backwardOnly || nativeEvent.focusedTag <= 0 || nativeEvent.focusedTag === entry.triggerTag ||
            (!hasNativePopupTab && !controlledExit && nativeEvent.focusedTag !== entry.popupTag))) return;

    entry.onTab(nativeEvent as unknown as Event, () => {
      const host = currentHost.current;
      if (!host) return;
      if (controlledExit) {
        controlledPopupTabCommands?.focusControlledPopupTabTarget(
          host, nativeEvent.focusedTag, entry.triggerTag, entry.popupTag, nativeEvent.shiftKey,
        );
      } else if (nativeEvent.focusedTag !== entry.triggerTag) {
        // A backward no-neighbor Tab was consumed with focus already on the trigger.
        menuTabCommands?.focusMenuTabTarget(host, nativeEvent.focusedTag, entry.triggerTag);
      }
    }, controlledExit);
  }
  if (!HardwareScope || (!toastCommands && !popupTabRegistry && !hasNativeComboboxTab && !hasNativeNavigationMenuTab && !popupViewFocusCommands && !hasPopupReturnExclusions && !hasNativeModalTabs && !contextMenuFocus)) {
    return <View {...props} />;
  }
  return (
    <NativeContextMenuFocusContext.Provider value={contextMenuFocus}>
    <NativeModalTabContext.Provider value={modalTabs.register}>
      <NativePopupArrowRootsContext.Provider value={popupArrows.register}>
      <NativePopupEscapeRootsContext.Provider value={popupEscape.register}>
      <NativePopupReturnExclusionContext.Provider value={hasPopupReturnExclusions ? excludePopupReturn : null}>
      <NativePopupViewFocusContext.Provider value={popupViewFocusCommands ? focusPopupView : null}>
      <NativeNavigationMenuTabContext.Provider value={hasNativeNavigationMenuTab ? registerNavigationMenuTab : null}>
      <NativeComboboxTabContext.Provider value={hasNativeComboboxTab && toastShortcutsEnabled ? registerComboboxTab : null}>
        <NativeToastKeyboardContext.Provider value={registry}>
          <NativePopupTabHostContext.Provider value={popupTabRegistry !== null}>
          <NativePopupTabContext.Provider value={toastShortcutsEnabled ? popupTabRegistry : null}>
          <HardwareScope
            {...props}
            ref={currentHost}
            keyBindings={none}
            contextMenuTab={contextMenuFocus != null || undefined}
            hoverEscapeId={scopeProps?.hoverEscapeId != null ? hoverEscapeId : undefined}
            unfocusedEscapeId={hasNativeUnfocusedEscape ? unfocusedEscapeId : undefined}
            modalTabRoots={modalTabs.tags}
            popupArrowRoots={popupArrows.tags}
            popupEscapeRoots={popupEscape.tags}
            popupReturnExclusions={hasPopupReturnExclusions && returnExclusions.length ? returnExclusions : undefined}
            popupViewFocus={popupViewFocusCommands != null || undefined}
            toastViewports={toastViewports}
            popoverTabBindings={toastShortcutsEnabled ? legacyPopoverTabBindings : undefined}
            popupTabBindings={toastShortcutsEnabled ? popupTabBindings : undefined}
            controlledPopupTabBindings={toastShortcutsEnabled ? controlledPopupTabBindings : undefined}
            comboboxTabBindings={hasNativeComboboxTab && toastShortcutsEnabled ? comboboxTabBindings : undefined}
            navigationMenuTabBindings={hasNativeNavigationMenuTab ? navigationMenuTabBindings : undefined}
            onHardwareKey={popupTabRegistry ? handlePopupTab : undefined}
            {...(scopeProps?.toastHoverEnabled != null && entries.size > 0 && {
              toastHoverEnabled: toastViewports.length > 0,
              onToastScopeHover: ({ nativeEvent: { previousViewport, viewport } }) => {
                entries.get(previousViewport)?.onHoverChange(false);
                entries.get(viewport)?.onHoverChange(true);
              },
            })}
            onToastScopeFocus={({ nativeEvent: { previousViewport, viewport, focusedTag } }) => {
              if (previousViewport !== viewport) entries.get(previousViewport)?.onFocusChange(0);
              entries.get(viewport)?.onFocusChange(focusedTag);
            }}
            onKeyDown={(event: KeyDownEvent) => {
              props.onKeyDown?.(event);
              const native = event.nativeEvent as KeyDownEvent["nativeEvent"] & {
                rnbaseToastKey?: boolean;
                target?: number;
              };
              if (native.rnbaseToastKey && native.target && currentHost.current &&
                  !isNativeEventPrevented(event)) {
                toastCommands?.applyToastShortcut(currentHost.current, native.target, native.key, native.shiftKey);
              }
            }}
          />
          </NativePopupTabContext.Provider>
          </NativePopupTabHostContext.Provider>
        </NativeToastKeyboardContext.Provider>
      </NativeComboboxTabContext.Provider>
      </NativeNavigationMenuTabContext.Provider>
      </NativePopupViewFocusContext.Provider>
      </NativePopupReturnExclusionContext.Provider>
      </NativePopupEscapeRootsContext.Provider>
      </NativePopupArrowRootsContext.Provider>
    </NativeModalTabContext.Provider>
    </NativeContextMenuFocusContext.Provider>
  );
}
`,
);
