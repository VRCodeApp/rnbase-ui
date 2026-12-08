import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/Components/TextInput/TextInput");
jest.unmock("react-native/Libraries/Components/ScrollView/ScrollView");
jest.unmock("react-native/Libraries/Text/Text");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/Utilities/Platform", () => {
  const android = jest.requireActual("react-native/Libraries/Utilities/Platform.android");
  if (process.env.RNBASE_NUMBER_FIELD_PASTE_EXCHANGE) {
    Object.defineProperty(android.default ?? android, "Version", { get: () => 35 });
  }
  return android;
});
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);
jest.mock("react-native", () => {
  const native = jest.requireActual<typeof import("react-native")>("react-native");
  const registry = require("react-native/Libraries/NativeComponent/NativeComponentRegistry");
  const scope = "RnbaseHardwareKeyScope";
  const hasScope = process.env.RNBASE_OTP_LABEL_NO_BRIDGE !== "1";
  const chipRemove = Boolean(process.env.RNBASE_COMBOBOX_CHIP_REMOVE_EXCHANGE);
  const hasDisabledFocus = Boolean(
    chipRemove ||
    process.env.RNBASE_RADIO_GROUP_FIELD_EXCHANGE ||
    (process.env.RNBASE_COMBOBOX_CHIP_FOCUS_EXCHANGE &&
      process.env.RNBASE_COMBOBOX_CHIP_FOCUS_LEGACY_BRIDGE !== "1"),
  );
  const props = {
    ...(process.env.RNBASE_INVALID_SUBMIT_EXCHANGE && {
      textInputMode: "String",
      editorContentInvalid: "boolean",
      sliderThumb: "boolean",
      sliderContactFocus: "boolean",
    }),
    ...(hasDisabledFocus && { focusDisabledRadio: "boolean" }),
    ...(process.env.RNBASE_RADIO_GROUP_FIELD_EXCHANGE && {
      choiceActivation: "boolean",
      skipKeyboardTab: "boolean",
    }),
    ...((chipRemove || process.env.RNBASE_COMBOBOX_CHIP_FOCUS_EXCHANGE) &&
      process.env.RNBASE_COMBOBOX_CHIP_FOCUS_LEGACY_BRIDGE !== "1" && {
        focusNonTabStop: "boolean",
        textInputMode: "String",
        readOnlyText: "String",
        ...(process.env.RNBASE_COMBOBOX_CHIP_FOCUS_LEGACY_EDITOR_SCOPE !== "1" && {
          comboboxChipStartKey: "String",
        }),
      }),
    inputTag: "number",
    toastViewports: "Array",
    ...(process.env.RNBASE_TOAST_TIMER_LEGACY_HOVER !== "1" && { toastHoverEnabled: "boolean" }),
    ...(process.env.RNBASE_COMBOBOX_CHIPS_MOUSE_EXCHANGE && {
      textInputMode: "String",
      readOnlyText: "String",
    }),
    ...(process.env.RNBASE_NUMBER_FIELD_PASTE_EXCHANGE && {
      textInputMode: "String",
      readOnlyText: "String",
      ...(!process.env.RNBASE_NUMBER_FIELD_PASTE_LEGACY && { numberFieldPaste: "boolean" }),
    }),
    ...((process.env.RNBASE_FILTER_LIST_FOCUS_EXCHANGE ||
      process.env.RNBASE_FILTER_POPUP_FOCUS_EXCHANGE ||
      process.env.RNBASE_FILTER_RESTING_MOUSE_EXCHANGE ||
      process.env.RNBASE_RETAINED_FILTER_EDITOR_EXCHANGE ||
      process.env.RNBASE_SELECTION_FILTER_EXCHANGE) && {
      filterTrigger: "boolean",
      textInputMode: "String",
      readOnlyText: "String",
    }),
    ...((process.env.RNBASE_FILTER_LIST_FOCUS_EXCHANGE ||
      process.env.RNBASE_FILTER_RESTING_MOUSE_EXCHANGE ||
      process.env.RNBASE_COMBOBOX_GRID_EXCHANGE) && { comboboxActiveOption: "String" }),
    ...(process.env.RNBASE_RETAINED_FILTER_EDITOR_EXCHANGE &&
      process.env.RNBASE_FILTER_ACTIVE_OPTION_LEGACY !== "1" && { comboboxActiveOption: "String" }),
    ...(process.env.RNBASE_POPUP_EDITOR_COMPOSITION_EXCHANGE && { textInputMode: "String" }),
    ...(process.env.RNBASE_TYPEAHEAD_EXCHANGE && {
      textInputMode: "String",
      readOnlyText: "String",
    }),
    ...(((process.env.RNBASE_COMBOBOX_READ_ONLY_EXCHANGE &&
      process.env.RNBASE_COMBOBOX_READ_ONLY_LEGACY !== "1") ||
      process.env.RNBASE_AUTOCOMPLETE_HIGHLIGHT_EXCHANGE) && {
      textInputMode: "String",
      readOnlyText: "String",
      comboboxActiveOption: "String",
    }),
    ...(process.env.RNBASE_OTP_EDITOR_EXCHANGE && {
      textInputMode: "String",
      readOnlyText: "String",
      otpComposition: "boolean",
      ...(!process.env.RNBASE_OTP_LEGACY_BATCH_BRIDGE && { otpBatchBackspace: "boolean" }),
      ...(!process.env.RNBASE_OTP_PASTE_FALLBACK && { otpPaste: "boolean" }),
      deferReleaseFocus: "boolean",
      compositeEndpointTags: "Array",
      compositeTabOrientation: "String",
      compositeTabStop: "number",
    }),
    ...((process.env.RNBASE_EMPTY_COMPOSITION_EXCHANGE ||
      process.env.RNBASE_COMBOBOX_RESTORATION_EXCHANGE) && {
      textInputMode: "String",
      comboboxArrowBindings: "Array",
    }),
    ...(process.env.RNBASE_MENU_FILTER_COMPOSITION_EXCHANGE && {
      textInputMode: "String",
      ...(!process.env.RNBASE_MENU_FILTER_LEGACY_BRIDGE && { otpComposition: "boolean" }),
    }),
    buttonActivation: "boolean",
    keyBindings: "Array",
    menuBindings: "Array",
    menuTrigger: "boolean",
    popupTrigger: "boolean",
    dialogTriggerEscape: "boolean",
    ...(process.env.RNBASE_POPOVER_TAB_LEGACY !== "1" && { excludedTabTarget: "number" }),
    unfocusedEscapeId: "number",
    ...((process.env.RNBASE_HOVER_POPUP_ESCAPE_EXCHANGE ||
      process.env.RNBASE_HOVER_TRIGGER_WINDOW_RETURN_EXCHANGE) && { hoverEscapeId: "number" }),
    dialogKeyboardMode: "String",
    ...(process.env.RNBASE_PRIVATE_POPUP_ESCAPE_LEGACY !== "1" && { popupEscapeRoots: "Array" }),
    ...(process.env.RNBASE_PRIVATE_MODAL_TAB_LEGACY !== "1" && { modalTabRoots: "Array" }),
    menuTabAnchor: "Map",
    popoverFocusTag: "number",
    ...(process.env.RNBASE_POPOVER_TOOLBAR_EXCHANGE && {
      popoverTriggerTag: "number",
      toolbarDialogTriggerTag: "number",
      compositeEndpointTags: "Array",
      compositeTabOrientation: "String",
      compositeTabStop: "number",
      compositeCaptureAllArrows: "boolean",
    }),
    ...(process.env.RNBASE_POPOVER_TOOLBAR_CONTROL !== "legacy-return" && {
      popupViewFocus: "boolean",
    }),
    ...(process.env.RNBASE_POPUP_INITIAL_FOCUS_EXCHANGE &&
      process.env.RNBASE_DRAWER_SCRIPTED_POPUP_LEGACY !== "1" && { scriptedPopupFocus: "boolean" }),
    contextMenuTab: "boolean",
    popoverTabBindings: "Array",
    retainedExitTabAnchor: "number",
    ...(process.env.RNBASE_PRIVATE_FLOATING_INITIAL_FOCUS_EXCHANGE &&
      !process.env.RNBASE_PRIVATE_FLOATING_INITIAL_FOCUS_LEGACY && {
        popupReturnExclusions: "Array",
      }),
    popupTabBindings: "Array",
    ...(process.env.RNBASE_POPOVER_TAB_EXCHANGE && {
      comboboxTabBindings: "Array",
    }),
    ...((process.env.RNBASE_POPOVER_TAB_EXCHANGE ||
      process.env.RNBASE_INVALID_SUBMIT_EXCHANGE ||
      process.env.RNBASE_MENU_FILTER_RETURN_EXCHANGE ||
      process.env.RNBASE_FILTER_LIST_FOCUS_EXCHANGE) && {
      skipKeyboardTab: "boolean",
    }),
  };
  const Scope = registry.get(scope, () => ({
    uiViewClassName: scope,
    directEventTypes: {
      topHardwareKey: { registrationName: "onHardwareKey" },
      topOtpComposition: { registrationName: "onOtpComposition" },
      topOtpBatchBackspace: { registrationName: "onOtpBatchBackspace" },
      topOtpPaste: { registrationName: "onOtpPaste" },
      topNumberFieldPaste: { registrationName: "onNumberFieldPaste" },
      topToastScopeHover: { registrationName: "onToastScopeHover" },
      topToastScopeFocus: { registrationName: "onToastScopeFocus" },
    },
    validAttributes: Object.fromEntries(Object.keys(props).map((key) => [key, true])),
  }));
  const wheel = "RnbaseNumberFieldWheel";
  const disabledRegistration = "RnbaseDisabledFocusRegistration";
  const disabledProps = {
    targetTag: "number",
    targetDisabled: "boolean",
    mouseFocusTimestamp: "number",
    ...(process.env.RNBASE_TOOLTIP_DISABLED_TARGET_LEGACY !== "1" && {
      targetHoverable: "boolean",
    }),
  };
  const DisabledRegistration =
    chipRemove ||
    process.env.RNBASE_RADIO_GROUP_FIELD_EXCHANGE ||
    process.env.RNBASE_TOOLTIP_DISABLED_TARGET_EXCHANGE ||
    process.env.RNBASE_POPOVER_TOOLBAR_EXCHANGE
      ? registry.get(disabledRegistration, () => ({
          uiViewClassName: disabledRegistration,
          validAttributes: Object.fromEntries(Object.keys(disabledProps).map((key) => [key, true])),
        }))
      : undefined;
  const Wheel = process.env.RNBASE_NUMBER_FIELD_PASTE_EXCHANGE
    ? registry.get(wheel, () => ({
        uiViewClassName: wheel,
        validAttributes: { inputTag: true, onNumberFieldWheel: true },
        directEventTypes: { topNumberFieldWheel: { registrationName: "onNumberFieldWheel" } },
      }))
    : undefined;
  const radioGroup = "RnbaseRadioGroup";
  const toolbar = "RnbaseToolbarFocus";
  const toolbarExchange = Boolean(process.env.RNBASE_POPOVER_TOOLBAR_EXCHANGE);
  const Toolbar = toolbarExchange
    ? registry.get(toolbar, () => {
        const base =
          require("react-native/Libraries/Renderer/shims/ReactNativeViewConfigRegistry").get(
            "RCTView",
          );
        return {
          ...base,
          uiViewClassName: toolbar,
          validAttributes: { ...base.validAttributes, toolbarFocus: true },
        };
      })
    : undefined;
  const hasRadioGroup = Boolean(
    process.env.RNBASE_INVALID_SUBMIT_EXCHANGE || process.env.RNBASE_RADIO_GROUP_FIELD_EXCHANGE,
  );
  const slider = "RnbaseSliderControl";
  const SliderControl =
    process.env.RNBASE_SLIDER_BUTTONS_EXCHANGE || process.env.RNBASE_INVALID_SUBMIT_EXCHANGE
      ? registry.get(slider, () => ({
          ...require("react-native/Libraries/Renderer/shims/ReactNativeViewConfigRegistry").get(
            "RCTView",
          ),
          uiViewClassName: slider,
        }))
      : undefined;
  const Group = hasRadioGroup
    ? registry.get(radioGroup, () => ({
        ...require("react-native/Libraries/Renderer/shims/ReactNativeViewConfigRegistry").get(
          "RCTView",
        ),
        uiViewClassName: radioGroup,
      }))
    : undefined;
  return new Proxy(native, {
    get(target, key, receiver) {
      if (key === "UIManager")
        return {
          ...native.UIManager,
          hasViewManagerConfig: (name: string) =>
            (hasScope && name === scope) ||
            (toolbarExchange && name === toolbar) ||
            (Wheel !== undefined && name === wheel) ||
            (DisabledRegistration !== undefined && name === disabledRegistration) ||
            (SliderControl !== undefined && name === slider) ||
            (hasRadioGroup && name === radioGroup) ||
            native.UIManager.hasViewManagerConfig(name),
          getViewManagerConfig: (name: string) =>
            hasScope && name === scope
              ? {
                  NativeProps: props,
                  ...(hasDisabledFocus && {
                    Commands: { blurRadioTarget: 3 },
                  }),
                }
              : DisabledRegistration && name === disabledRegistration
                ? { NativeProps: disabledProps }
                : toolbarExchange && name === toolbar
                  ? {
                      NativeProps: { toolbarFocus: "Map" },
                      Commands: { focusToolbarItem: 3, focusToolbarItemFromKeyboard: 4 },
                    }
                  : native.UIManager.getViewManagerConfig(name),
        };
      if (key === "requireNativeComponent")
        return (name: string) =>
          name === wheel && Wheel
            ? Wheel
            : name === disabledRegistration && DisabledRegistration
              ? DisabledRegistration
              : name === slider && SliderControl
                ? SliderControl
                : hasScope && name === scope
                  ? Scope
                  : name === toolbar && Toolbar
                    ? Toolbar
                    : name === radioGroup && Group
                      ? Group
                      : native.requireNativeComponent(name);
      return Reflect.get(target, key, receiver);
    },
  });
});

export function createPopupWindowHarness(
  options: Pick<
    NonNullable<Parameters<typeof createFabricHarness>[0]>,
    "getBoundingClientRect" | "getInnerSize" | "measureInWindow" | "viewFocus" | "imperativeEvents"
  >,
) {
  const fabric = createFabricHarness({ viewFocus: true, imperativeEvents: true, ...options });
  require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
    () => ({ native: false, verify: false }),
  );
  return fabric;
}

type Fabric = ReturnType<typeof createPopupWindowHarness>;
export type PopupWindowNode = NonNullable<ReturnType<Fabric["find"]>>;

type Projection = {
  tag: number;
  name: string;
  props: { [key: string]: unknown };
  children: Projection[];
};
const projectedProps = [
  "testID",
  "nativeID",
  "accessible",
  "focusable",
  "role",
  "accessibilityRole",
  "accessibilityState",
  "importantForAccessibility",
  "display",
  "editable",
  "text",
  "showSoftInputOnFocus",
  "pointerEvents",
  "inputTag",
  "buttonActivation",
  "keyBindings",
  "menuBindings",
  "menuTrigger",
  "popupTrigger",
  "dialogTriggerEscape",
  "excludedTabTarget",
  "hoverEscapeId",
  "unfocusedEscapeId",
  "dialogKeyboardMode",
  "modalTabRoots",
  "popupEscapeRoots",
  "menuTabAnchor",
  "popoverFocusTag",
  "popupViewFocus",
  "scriptedPopupFocus",
  "contextMenuTab",
  "toastViewports",
  "toastHoverEnabled",
  "popoverTabBindings",
  "retainedExitTabAnchor",
  "popupReturnExclusions",
  "popupTabBindings",
  "onClick",
  "onPointerDown",
  "onPointerDownCapture",
  "onPointerUp",
  "onPointerUpCapture",
  "onPointerEnter",
  "onPointerMove",
  "onPointerLeave",
] as const;
const hosts = new Set([
  "RCTView",
  "AndroidTextInput",
  "RnbaseHardwareKeyScope",
  "RnbaseToolbarFocus",
  "RnbaseRadioGroup",
  "RCTScrollView",
  "RCTScrollContentView",
]);
const focusCommands = new Set([
  "focus",
  "blur",
  "focusDialogTarget",
  "focusMenuTarget",
  "focusPopoverTarget",
  "recoverHiddenPopoverFocus",
  "focusPopupView",
  "focusScriptedPopup",
  "focusContextMenuPopup",
  "restoreContextMenuFocus",
  "applyToastShortcut",
]);

export function projectPopupWindow(
  node: PopupWindowNode,
  nodes: Map<number, PopupWindowNode>,
  extraProps: readonly string[] = [],
  extraHosts: readonly string[] = [],
): Projection {
  nodes.set(node.tag, node);
  const props = (node.props ?? {}) as Record<string, unknown>;
  return {
    tag: node.tag,
    name: node.name,
    props: Object.fromEntries(
      [...projectedProps, ...extraProps].flatMap((key) =>
        props[key] === undefined ? [] : [[key, props[key]]],
      ),
    ),
    children: node.children
      .filter((child) => hosts.has(child.name) || extraHosts.includes(child.name))
      .map((child) => projectPopupWindow(child, nodes, extraProps, extraHosts)),
  };
}

export function takePopupFocusCommands(fabric: Fabric, extraCommands: readonly string[] = []) {
  const commands = fabric.dispatchCommand.mock.calls
    .filter(([, command]) => focusCommands.has(command) || extraCommands.includes(command))
    .map(([node, name, args]) => ({ tag: node.tag, name, args }));
  fabric.dispatchCommand.mockClear();
  return commands;
}
