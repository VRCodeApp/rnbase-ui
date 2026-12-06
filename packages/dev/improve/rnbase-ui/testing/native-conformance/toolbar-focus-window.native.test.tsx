import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.setTimeout(180_000);
jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/Components/TextInput/TextInput");
jest.unmock("react-native/Libraries/Text/Text");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/Utilities/Platform", () =>
  jest.requireActual("react-native/Libraries/Utilities/Platform.android"),
);
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);
jest.mock("react-native", () => {
  const native = jest.requireActual<typeof import("react-native")>("react-native");
  const registry = require("react-native/Libraries/NativeComponent/NativeComponentRegistry");
  const attributes = {
    RnbaseDisabledFocusRegistration: {
      targetTag: "number",
      targetDisabled: "boolean",
      targetHoverable: "boolean",
      mouseFocusTimestamp: "number",
    },
    RnbaseToolbarFocus: { toolbarFocus: "Map" },
    RnbaseHardwareKeyScope: {
      inputTag: "number",
      buttonActivation: "boolean",
      keyBindings: "Array",
      menuBindings: "Array",
      menuTrigger: "boolean",
      dialogKeyboardMode: "String",
      textInputMode: "String",
      ...(process.env.RNBASE_TOGGLE_TRANSITIONS_MANAGER !== "legacy" && {
        compositeEndpointTags: "Array",
        compositeTabOrientation: "String",
        compositeTabOnly: "boolean",
        compositeEditorDirection: "String",
        compositeTabStop: "number",
        compositeCaptureAllArrows: "boolean",
      }),
    },
  };
  const managers = Object.fromEntries(
    Object.entries(attributes).map(([name, props]) => [
      name,
      registry.get(name, () => {
        const {
          get,
        } = require("react-native/Libraries/Renderer/shims/ReactNativeViewConfigRegistry");
        const base = get("RCTView");
        return {
          ...base,
          uiViewClassName: name,
          directEventTypes:
            name === "RnbaseHardwareKeyScope"
              ? {
                  ...base.directEventTypes,
                  topHardwareKey: { registrationName: "onHardwareKey" },
                }
              : base.directEventTypes,
          validAttributes: {
            ...base.validAttributes,
            ...Object.fromEntries(Object.keys(props).map((key) => [key, true])),
          },
        };
      }),
    ]),
  );
  return new Proxy(native, {
    get(target, key, receiver) {
      if (key === "UIManager")
        return {
          ...native.UIManager,
          hasViewManagerConfig: (name: keyof typeof attributes) =>
            name in attributes || native.UIManager.hasViewManagerConfig(name),
          getViewManagerConfig: (name: keyof typeof attributes) =>
            name in attributes
              ? {
                  NativeProps: attributes[name],
                  ...(name === "RnbaseToolbarFocus" &&
                    process.env.RNBASE_TOGGLE_TRANSITIONS_MANAGER !== "legacy" && {
                      Commands: { focusToolbarItem: 3, focusToolbarItemFromKeyboard: 4 },
                    }),
                }
              : native.UIManager.getViewManagerConfig(name),
        };
      if (key === "requireNativeComponent")
        return (name: string) => managers[name] ?? native.requireNativeComponent(name);
      return Reflect.get(target, key, receiver);
    },
  });
});

const toolbarDefaultFlags = process.env.RNBASE_TOOLBAR_DEFAULT_FLAGS === "1";
const fabric = createFabricHarness({
  viewFocus: !toolbarDefaultFlags,
  imperativeEvents: !toolbarDefaultFlags,
});
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { View, Pressable, TextInput } = require("react-native") as typeof import("react-native");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");
const { CompositeRoot, CompositeItem } =
  require("@rnbase-ui/react/internals/composite") as typeof import("@rnbase-ui/react/internals/composite");
const { Checkbox } =
  require("@rnbase-ui/react/checkbox") as typeof import("@rnbase-ui/react/checkbox");
const { Toolbar } =
  require("@rnbase-ui/react/toolbar") as typeof import("@rnbase-ui/react/toolbar");
const { DirectionProvider } =
  require("@rnbase-ui/react/direction-provider") as typeof import("@rnbase-ui/react/direction-provider");
const { ToggleGroup } =
  require("@rnbase-ui/react/toggle-group") as typeof import("@rnbase-ui/react/toggle-group");
const { Toggle } = require("@rnbase-ui/react/toggle") as typeof import("@rnbase-ui/react/toggle");
const { NumberField } =
  require("@rnbase-ui/react/number-field") as typeof import("@rnbase-ui/react/number-field");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { Popover } =
  require("@rnbase-ui/react/popover") as typeof import("@rnbase-ui/react/popover");

type Key =
  | "Tab"
  | "ArrowRight"
  | "ArrowLeft"
  | "ArrowUp"
  | "ArrowDown"
  | "Enter"
  | " "
  | "Escape"
  | "A";
type Step = (
  | { key: Key; pointer?: never; multiple?: never }
  | {
      pointer: "mouse" | "touch";
      target?: "one" | "two" | "editor";
      hover?: boolean;
      key?: never;
      multiple?: never;
    }
  | { multiple: boolean; key?: never; pointer?: never }
) & {
  pressed?: readonly boolean[];
  from?: string;
  focus?: string | null;
  beforeDisabled?: boolean;
  shift?: boolean;
  selection?: [number, number];
  caret?: [number, number];
  editorEditable?: boolean;
  changes?: unknown[];
  disabledMiddle?: boolean;
  value?: string;
  text?: string;
  keyRoute?: "stock-editor" | "toolbar" | "composite";
  editable?: boolean;
  checked?: boolean;
  enabled?: boolean;
  dropsFocusOnMouseDown?: boolean;
  focusCommand?: "editor" | "outside" | "none";
};
type Scenario = {
  id: string;
  family:
    | "standalone-button"
    | "mixed"
    | "loop"
    | "disabled"
    | "initial"
    | "enabled"
    | "skip-editor"
    | "editor"
    | "combobox-composite"
    | "composite-editor"
    | "stock-editor"
    | "disabled-pointer"
    | "number"
    | "toggle"
    | "toggle-transitions"
    | "trigger"
    | "activation";
  steps: Step[];
  initialPressed?: readonly boolean[];
  traceFocusPath?: boolean;
  disabled?: boolean;
  excluded?: boolean;
  rtl?: boolean;
  vertical?: boolean;
  mode?: string;
};
const right = "ArrowRight";
const left = "ArrowLeft";
const up = "ArrowUp";
const down = "ArrowDown";
const tab = "Tab";
const enter = "Enter";
const space = " ";
const steps = (...keys: [Key, string][]): Step[] => keys.map(([key, focus]) => ({ key, focus }));
const route = (
  id: string,
  family: Scenario["family"],
  sequence: Step[],
  options: Partial<Scenario> = {},
): Scenario => ({ id, family, steps: sequence, ...options });

const compositeEditorCases: Scenario[] = [
  route(
    "combobox-14526",
    "combobox-composite",
    [
      { pointer: "mouse", target: "editor", focus: "editor" },
      { key: left, from: "editor", focus: "two", keyRoute: "composite" },
      { key: right, from: "two", focus: "editor", keyRoute: "composite" },
    ],
    { traceFocusPath: true },
  ),
  route(
    "combobox-14526-caret",
    "combobox-composite",
    [
      { pointer: "mouse", target: "editor", focus: "editor" },
      {
        key: left,
        from: "editor",
        focus: "editor",
        selection: [2, 2],
        caret: [1, 1],
        keyRoute: "stock-editor",
      },
      { key: left, from: "editor", focus: "editor", caret: [0, 0], keyRoute: "stock-editor" },
      { key: left, from: "editor", focus: "two", keyRoute: "composite" },
      { key: right, from: "two", focus: "editor", keyRoute: "composite" },
    ],
    { mode: "text", traceFocusPath: true },
  ),
  route(
    "combobox-14526-veto",
    "combobox-composite",
    [
      { pointer: "mouse", target: "editor", focus: "editor" },
      { key: left, from: "editor", focus: "editor", keyRoute: "composite", changes: ["veto"] },
    ],
    { mode: "veto", traceFocusPath: true },
  ),
  route("composite-editor-registered", "composite-editor", [
    { key: "Tab", focus: "one" },
    { key: "ArrowRight", from: "one", focus: "editor", keyRoute: "toolbar", caret: [0, 4] },
    {
      key: "ArrowRight",
      from: "editor",
      focus: "editor",
      selection: [1, 1],
      caret: [2, 2],
      keyRoute: "stock-editor",
      text: "abcd",
    },
    {
      key: "A",
      from: "editor",
      focus: "editor",
      caret: [3, 3],
      keyRoute: "stock-editor",
      text: "abacd",
    },
    {
      key: "ArrowRight",
      from: "editor",
      focus: "editor",
      caret: [4, 4],
      keyRoute: "stock-editor",
      text: "abacd",
    },
    {
      key: "ArrowRight",
      from: "editor",
      focus: "editor",
      caret: [5, 5],
      keyRoute: "stock-editor",
      text: "abacd",
    },
    { key: "ArrowRight", from: "editor", focus: "three", keyRoute: "toolbar" },
    {
      key: "ArrowLeft",
      from: "three",
      focus: "editor",
      keyRoute: "toolbar",
      caret: [0, 5],
      text: "abacd",
    },
  ]),
  route(
    "composite-editor-plain",
    "composite-editor",
    [
      {
        key: "ArrowRight",
        from: "editor",
        focus: "editor",
        selection: [1, 1],
        caret: [2, 2],
        keyRoute: "stock-editor",
        text: "abcd",
      },
      {
        key: "A",
        from: "editor",
        focus: "editor",
        caret: [3, 3],
        keyRoute: "stock-editor",
        text: "abacd",
      },
    ],
    { mode: "plain" },
  ),
  route(
    "composite-editor-veto",
    "composite-editor",
    [
      { key: "Tab", focus: "one" },
      { key: "ArrowRight", from: "one", focus: "editor", keyRoute: "toolbar", caret: [0, 4] },
      {
        key: "ArrowRight",
        from: "editor",
        focus: "editor",
        selection: [4, 4],
        caret: [4, 4],
        keyRoute: "toolbar",
        text: "abcd",
        changes: ["caller-veto"],
      },
    ],
    { mode: "veto" },
  ),
  route(
    "composite-editor-buttons",
    "composite-editor",
    [
      { key: "Tab", focus: "one" },
      { key: "ArrowRight", from: "one", focus: "three", keyRoute: "toolbar" },
      { key: "ArrowLeft", from: "three", focus: "one", keyRoute: "toolbar" },
    ],
    { mode: "buttons" },
  ),
];

const cases: Scenario[] = [
  route(
    "pointer-disabled-editor",
    "disabled-pointer",
    [
      { key: tab, focus: "one", editable: false },
      {
        pointer: "mouse",
        target: "editor",
        from: "one",
        focus: null,
        dropsFocusOnMouseDown: true,
        editable: false,
        enabled: false,
      },
      {
        pointer: "mouse",
        target: "editor",
        disabledMiddle: false,
        focus: "editor",
        editable: true,
        enabled: true,
      },
      { key: "A", from: "editor", focus: "editor", text: "a", changes: ["a"] },
    ],
    { mode: "toolbar-editor" },
  ),
  route(
    "pointer-ordinary-sibling",
    "disabled-pointer",
    [
      { key: tab, focus: "one", editable: false },
      {
        pointer: "mouse",
        target: "editor",
        from: "one",
        focus: null,
        dropsFocusOnMouseDown: true,
        editable: false,
        enabled: false,
      },
      {
        pointer: "mouse",
        target: "editor",
        disabledMiddle: false,
        focus: "editor",
        editable: true,
        enabled: true,
      },
      { key: "A", from: "editor", focus: "editor", text: "a", changes: ["a"] },
    ],
    { mode: "sibling-editor" },
  ),
  ...["readonly-editor", "accessibility-disabled-editor"].map((mode) =>
    route(
      `pointer-${mode}`,
      "disabled-pointer",
      [
        { key: tab, focus: "one", editable: false },
        {
          pointer: "mouse",
          target: "editor",
          disabledMiddle: false,
          focus: null,
          editable: false,
          enabled: false,
        },
        { key: "A", editable: false, enabled: false },
      ],
      { mode },
    ),
  ),
  route(
    "pointer-checkbox",
    "disabled-pointer",
    [
      { pointer: "mouse", target: "two", checked: false, enabled: false },
      {
        pointer: "mouse",
        target: "two",
        disabledMiddle: false,
        checked: true,
        enabled: true,
        changes: [true],
      },
    ],
    { mode: "checkbox" },
  ),
  route(
    "pointer-disabled-button",
    "disabled-pointer",
    [
      {
        pointer: "mouse",
        target: "two",
        hover: true,
        from: "outside-before",
        focus: "outside-before",
        enabled: false,
        changes: ["hover"],
      },
      { pointer: "mouse", target: "two", enabled: false },
      {
        pointer: "mouse",
        target: "two",
        disabledMiddle: false,
        enabled: true,
        changes: ["press"],
      },
    ],
    { mode: "button" },
  ),
  ...["stock", "custom"].flatMap((mode) =>
    [true, false].map((excluded) =>
      route(
        `standalone-button-${mode}-${excluded ? "disabled" : "focusable-disabled"}`,
        "standalone-button",
        excluded
          ? [
              { key: tab, focus: "outside" },
              { key: enter, focus: "outside", changes: ["neighbor"] },
            ]
          : steps([tab, "one"], [enter, "one"], [space, "one"], [tab, "outside"]),
        { mode, disabled: true, excluded },
      ),
    ),
  ),
  route(
    "standalone-button-mouse-disable-on-click",
    "standalone-button",
    [
      { key: tab, focus: "one" },
      { pointer: "mouse", from: "one", focus: "one", changes: ["button"] },
      { pointer: "mouse", from: "one", focus: "one", beforeDisabled: true },
      { key: enter, from: "one", focus: "one" },
      { key: space, from: "one", focus: "one" },
    ],
    { mode: "disable-on-click" },
  ),
  route(
    "standalone-button-mouse-respects-neighbor",
    "standalone-button",
    [
      { key: tab, focus: "one" },
      {
        pointer: "mouse",
        from: "one",
        focus: "editor",
        focusCommand: "editor",
        changes: ["button"],
      },
      { key: "A", from: "editor", focus: "editor", text: "a", changes: ["a"] },
    ],
    { mode: "disable-and-focus-editor" },
  ),
  route("standalone-button-mouse-unfocused", "standalone-button", [
    { pointer: "mouse", from: "outside-before", focus: null, changes: ["button"] },
  ]),
  route(
    "standalone-button-mouse-pointer-veto",
    "standalone-button",
    [
      { key: tab, focus: "one" },
      { pointer: "mouse", from: "one", focus: null, changes: ["button"] },
    ],
    { mode: "veto-pointer" },
  ),
  route("standalone-button-pointer-finger", "standalone-button", [
    { key: tab, focus: "one" },
    { pointer: "touch", from: "one", focus: null, changes: ["button"] },
  ]),
  route("standalone-button-pointer-after-finger", "standalone-button", [
    { key: tab, focus: "one" },
    { pointer: "touch", from: "one", focus: null, changes: ["button"] },
    { pointer: "mouse", focus: null, changes: ["button"] },
  ]),
  route(
    "standalone-button-pointer-ancestor-veto",
    "standalone-button",
    [
      { key: tab, focus: "one" },
      { pointer: "mouse", from: "one", focus: "one", changes: ["button"] },
      { pointer: "mouse", from: "one", focus: null },
    ],
    { mode: "veto-disabled-from-parent" },
  ),
  route(
    "standalone-button-disable-on-click",
    "standalone-button",
    [
      { key: tab, focus: "one" },
      { key: enter, focus: "one", changes: ["button"] },
      { key: space, from: "one", focus: "one" },
      ...steps([enter, "one"], [tab, "outside"]),
    ],
    { mode: "disable-on-click" },
  ),
  route(
    "standalone-button-disable-from-neighbor",
    "standalone-button",
    [
      ...steps([tab, "one"], [tab, "outside"]),
      { key: enter, focus: "outside", changes: ["neighbor"] },
      { key: space, from: "outside", focus: "outside", changes: ["neighbor"] },
      { key: tab, shift: true, focus: "one" },
      { key: enter, focus: "one" },
    ],
    { mode: "disable-from-neighbor" },
  ),
  route(
    "standalone-button-disable-and-focus-neighbor",
    "standalone-button",
    [
      { key: tab, focus: "one" },
      { key: enter, from: "one", focus: "editor", focusCommand: "editor", changes: ["button"] },
      { key: "A", from: "editor", focus: "editor", text: "a", changes: ["a"] },
      { key: tab, shift: true, focus: "one" },
      { key: enter, focus: "one" },
    ],
    { mode: "disable-and-focus-editor" },
  ),
  ...(["mouse", "keyboard"] as const).map((input) => {
    const target = toolbarDefaultFlags ? "one" : "outside";
    const activation: Step = input === "mouse" ? { pointer: "mouse" } : { key: enter };
    return route(
      "standalone-button-view-ref-" + input,
      "standalone-button",
      [
        { key: tab, focus: "one" },
        {
          ...activation,
          from: "one",
          focus: target,
          focusCommand: toolbarDefaultFlags ? "none" : "outside",
          changes: ["button"],
        },
        {
          key: space,
          from: target,
          focus: target,
          changes: toolbarDefaultFlags ? [] : ["neighbor"],
        },
      ],
      { mode: "disable-and-focus-view" },
    );
  }),
  route(
    "standalone-button-reenable",
    "standalone-button",
    [
      ...steps([tab, "one"], [enter, "one"], [tab, "outside"]),
      { key: enter, focus: "outside", changes: ["neighbor"] },
      { key: tab, shift: true, focus: "one" },
      { key: enter, focus: "one", changes: ["button"] },
      { key: space, focus: "one", changes: ["button"] },
    ],
    { mode: "reenable" },
  ),
  route("standalone-button-enabled", "standalone-button", [
    { key: tab, focus: "one" },
    { key: enter, focus: "one", changes: ["button"] },
    { key: space, focus: "one", changes: ["button"] },
  ]),
  ...[false, true].flatMap((rtl) =>
    [false, true].map((vertical) => {
      const next = vertical ? down : rtl ? left : right;
      const previous = vertical ? up : rtl ? right : left;
      return route(
        `mixed-${rtl ? "rtl" : "ltr"}-${vertical ? "vertical" : "horizontal"}`,
        "mixed",
        steps(
          [tab, "one"],
          [next, "link"],
          [next, "two"],
          [next, "three"],
          [next, "editor"],
          [next, "one"],
          [previous, "editor"],
          [previous, "three"],
          [tab, "outside"],
          [tab, "three"],
        ).map((step, index) => (index === 9 ? { ...step, shift: true } : step)),
        { rtl, vertical, traceFocusPath: true },
      );
    }),
  ),
  route("no-wrap", "loop", steps([tab, "one"], [left, "one"], [right, "three"], [right, "three"]), {
    traceFocusPath: true,
  }),
  ...[false, true].map((excluded) =>
    route(
      excluded ? "disabled-exclusion" : "disabled-default",
      "disabled",
      [
        ...steps(
          [tab, "one"],
          [right, "two"],
          ...(!excluded ? [[right, "three"] as [Key, string]] : []),
          [right, "editor"],
          [right, "one"],
          [left, "editor"],
          [left, excluded ? "two" : "three"],
        ),
      ],
      { excluded },
    ),
  ),
  route("initial-disabled", "initial", steps([tab, "two"], [right, "three"], [right, "two"])),
  route("enabled-opt-out", "enabled", steps([tab, "one"], [right, "two"], [right, "three"])),
  route("disabled-editor-exclusion", "skip-editor", steps([tab, "one"], [right, "three"]), {
    traceFocusPath: true,
  }),
  ...[false, true].map((rtl) => {
    const next = rtl ? left : right;
    const previous = rtl ? right : left;
    return route(
      rtl ? "editor-rtl" : "editor-ltr",
      "editor",
      [
        ...steps([tab, "one"]),
        { key: next, focus: "editor", caret: [0, 4] },
        { key: next, focus: "editor", selection: [1, 3] },
        { key: next, focus: "editor", selection: [2, 2], shift: true },
        { key: next, focus: "three", selection: [4, 4] },
        { key: previous, focus: "editor" },
        { key: previous, focus: "one", selection: [0, 0] },
      ],
      { rtl, traceFocusPath: true },
    );
  }),
  ...[false, true].map((vertical) => {
    const next = vertical ? down : right;
    const previous = vertical ? up : left;
    return route(
      vertical ? "selected-entry-vertical" : "selected-entry-horizontal",
      "editor",
      [
        { key: tab, focus: "one" },
        { key: next, from: "one", focus: "editor", caret: [0, 4], text: "abcd" },
        { key: right, from: "editor", focus: "editor", caret: [4, 4], text: "abcd" },
        { key: next, from: "editor", focus: "three" },
        { key: previous, from: "three", focus: "editor", caret: [0, 4], text: "abcd" },
        { key: left, from: "editor", focus: "editor", caret: [0, 0], text: "abcd" },
        { key: previous, from: "editor", focus: "one" },
      ],
      { vertical },
    );
  }),
  route(
    "selected-entry-disabled-tab",
    "editor",
    [
      { key: tab, focus: "one" },
      { key: right, from: "one", focus: "editor", text: "abcd", editorEditable: false },
      { key: tab, from: "editor", focus: "outside" },
      {
        key: tab,
        shift: true,
        from: "outside",
        focus: "editor",
        text: "abcd",
        editorEditable: false,
      },
    ],
    { disabled: true, mode: "disabled-tab" },
  ),
  route("selected-entry-stock-editor", "stock-editor", [
    { key: tab, focus: "editor", text: "abcd", caret: [0, 0], editorEditable: true },
    { key: right, from: "editor", focus: "editor", selection: [0, 4], caret: [4, 4] },
    { key: left, from: "editor", focus: "editor", selection: [0, 4], caret: [0, 0] },
    { key: tab, from: "editor", focus: "outside" },
  ]),
  route(
    "disabled-editor-roving-vertical",
    "editor",
    steps([tab, "one"], [down, "editor"], [down, "three"], [up, "editor"], [up, "one"]),
    { mode: "uncontrolled", disabled: true, vertical: true, traceFocusPath: true },
  ),
  route(
    "disabled-editor-vertical",
    "editor",
    [
      ...steps([tab, "one"], [down, "editor"]),
      { key: "A", focus: "editor", value: "updated", text: "updated" },
      ...steps([down, "three"], [up, "editor"], [up, "one"]),
    ],
    { disabled: true, vertical: true },
  ),
  ...[false, true].map((disabled) =>
    route(
      disabled ? "number-disabled" : "number-editable",
      "number",
      [
        ...steps([tab, "editor"]),
        { key: up, focus: "editor", changes: disabled ? [] : [6] },
        { key: down, focus: "editor", changes: disabled ? [] : [5] },
      ],
      { disabled },
    ),
  ),
  ...["menu", "select", "dialog", "popover"].map((mode) =>
    route(
      `${mode}-disabled`,
      "trigger",
      [...steps([tab, "one"], [enter, "one"], [space, "one"]), { key: up }, { key: down }],
      { mode, disabled: true },
    ),
  ),
  route(
    "toggle-rendered",
    "toggle",
    [
      ...steps([tab, "one"]),
      { key: enter, focus: "one", changes: [true], pressed: [true, false, false] },
      ...steps([right, "two"]),
      { key: space, focus: "two", changes: [true], pressed: [true, true, false] },
      ...steps([right, "three"]),
      { key: enter, focus: "three", changes: [true], pressed: [true, false, true] },
    ],
    { mode: "rendered", initialPressed: [false, false, false] },
  ),
  route(
    "toggle-rendered-disabled",
    "toggle",
    steps(
      [tab, "one"],
      [enter, "one"],
      [space, "one"],
      [right, "two"],
      [enter, "two"],
      [space, "two"],
      [right, "three"],
      [enter, "three"],
      [space, "three"],
    ),
    { mode: "rendered", disabled: true },
  ),
  route(
    "toggle-exclusive",
    "toggle",
    [
      ...steps([tab, "one"], [right, "two"], [right, "three"]),
      { key: enter, focus: "three", changes: [["three"]], pressed: [false, false, true] },
    ],
    { initialPressed: [true, false, false] },
  ),
  route("toggle-disabled-child", "toggle", steps([tab, "one"], [right, "three"]), {
    mode: "disabled-child",
  }),
  route(
    "toggle-multiple",
    "toggle",
    [
      ...steps([tab, "one"], [right, "two"]),
      { key: enter, focus: "two", changes: [["one", "two"]], pressed: [true, true] },
    ],
    { mode: "multiple", initialPressed: [true, false] },
  ),
  route(
    "toggle-controlled",
    "toggle",
    [
      ...steps([tab, "one"]),
      { key: enter, focus: "one", changes: [["one"]], pressed: [true, false] },
    ],
    { mode: "controlled", initialPressed: [false, false] },
  ),
  route("toggle-disabled-group", "toggle", steps([tab, "one"], [right, "three"]), {
    mode: "disabled-group",
  }),
  route(
    "toggle-runtime-disabled",
    "toggle",
    [...steps([tab, "one"]), { key: right, focus: "three", disabledMiddle: true }],
    { mode: "runtime-disabled", initialPressed: [false, false, false] },
  ),
  ...["standalone", "toolbar-group"].map((mode) =>
    route(
      `toggle-311-${mode}`,
      "toggle-transitions",
      [
        { key: tab, focus: "one", pressed: [true, false] },
        { key: right, from: "one", focus: "two", pressed: [true, false] },
        {
          pointer: "mouse",
          target: "two",
          focus: "two",
          pressed: [false, true],
          changes: [["two"]],
        },
        { multiple: true, from: "two", focus: "two", pressed: [false, true] },
        {
          pointer: "mouse",
          target: "one",
          focus: "one",
          pressed: [true, true],
          changes: [["two", "one"]],
        },
        {
          pointer: "mouse",
          target: "two",
          focus: "two",
          pressed: [true, false],
          changes: [["one"]],
        },
        { multiple: false, from: "two", focus: "two", pressed: [true, false] },
        {
          pointer: "mouse",
          target: "two",
          focus: "two",
          pressed: [false, true],
          changes: [["two"]],
        },
        { key: left, from: "two", focus: "one", pressed: [false, true] },
      ],
      { mode },
    ),
  ),
  route(
    "toggle-311-veto",
    "toggle-transitions",
    [
      { key: tab, focus: "one", pressed: [true, false] },
      { key: right, from: "one", focus: "two", pressed: [true, false] },
      { pointer: "mouse", target: "two", focus: "two", pressed: [true, false], changes: [["two"]] },
      { key: left, from: "two", focus: "one", pressed: [true, false] },
    ],
    { mode: "veto" },
  ),
  ...(["pointer-veto", "touch", "legacy", "legacy-toolbar"] as const).map((mode) =>
    route(
      `toggle-311-${mode}`,
      "toggle-transitions",
      [
        { key: tab, focus: "one", pressed: [true, false] },
        { key: right, from: "one", focus: "two", pressed: [true, false] },
        {
          pointer: mode === "touch" ? "touch" : "mouse",
          target: "two",
          focus: null,
          pressed: [false, true],
          changes: [["two"]],
        },
      ],
      { mode },
    ),
  ),
  route("activation-controls", "activation", [
    ...steps([tab, "one"], [right, "two"]),
    { key: enter, focus: "two", changes: [] },
    { key: space, focus: "two", changes: [] },
    ...steps([right, "three"]),
    { key: enter, focus: "three", changes: ["stock"] },
    { key: space, focus: "three", changes: ["stock"] },
    ...steps([tab, "outside"]),
    { key: enter, focus: "outside", changes: ["standalone"] },
  ]),
];

const surface = 1;
const find = (id: string) => fabric.find(surface, id);
type Node = NonNullable<ReturnType<typeof find>>;
type NativeRecord = { type: string; tag: number; payload: Record<string, unknown> };
type TrackedHost = {
  identity: number;
  checked?: boolean;
  enabled?: boolean;
  viewEnabled?: boolean;
  checkable?: boolean;
  accessibilityClass?: string;
  focusable?: boolean;
  touchFocusable?: boolean;
  className?: string;
  editable?: boolean;
  hasKeyListener?: boolean;
  text?: string;
};
type Android = {
  focus: number;
  accessibilityEnabled?: boolean;
  accessibilityLabel?: string;
  events: NativeRecord[];
  selection?: [number, number];
  editorEditable?: boolean;
  text?: string;
  focusClass?: string;
  focusIdentity?: number;
  genericKeys?: boolean;
  touchMode?: boolean;
  contact?: { tag: number; x: number; y: number };
  trackedHosts?: Record<string, TrackedHost>;
};
const projectedProps = [
  "testID",
  "accessible",
  "focusable",
  "role",
  "accessibilityRole",
  "accessibilityLabel",
  "accessibilityState",
  "importantForAccessibility",
  "editable",
  "text",
  "selectTextOnFocus",
  "targetTag",
  "targetDisabled",
  "targetHoverable",
  "mouseFocusTimestamp",
  "inputTag",
  "buttonActivation",
  "keyBindings",
  "menuBindings",
  "menuTrigger",
  "dialogKeyboardMode",
  "textInputMode",
  "compositeEndpointTags",
  "compositeTabOrientation",
  "compositeTabOnly",
  "compositeEditorDirection",
  "compositeTabStop",
  "compositeCaptureAllArrows",
  "onPointerDown",
  "onPointerDownCapture",
  "onPointerUp",
  "onPointerMove",
  "onClick",
  "onSelectionChange",
  "toolbarFocus",
] as const;

function project(node: Node): {
  tag: number;
  name: string;
  props: Record<string, unknown>;
  children: ReturnType<typeof project>[];
} {
  const props = (node.props ?? {}) as Record<string, unknown>;
  return {
    tag: node.tag,
    name: node.name,
    props: Object.fromEntries(
      projectedProps
        .filter((key) => props[key] !== undefined)
        .map((key) => [key, typeof props[key] === "function" ? true : props[key]]),
    ),
    children: node.children
      .filter((child) =>
        [
          "RCTView",
          "AndroidTextInput",
          "RnbaseHardwareKeyScope",
          "RnbaseDisabledFocusRegistration",
          "RnbaseToolbarFocus",
        ].includes(child.name),
      )
      .map(project),
  };
}

function StandaloneButton({
  scenario: { disabled, excluded, mode },
  changed,
}: {
  scenario: Scenario;
  changed: (value: unknown) => void;
}) {
  const [clicked, setClicked] = React.useState(false);
  const neighbor = React.useRef<React.ComponentRef<typeof View>>(null);
  const editor = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  return (
    <View
      testID="surface"
      onPointerDownCapture={
        mode === "veto-disabled-from-parent" && clicked
          ? (event) => event.preventDefault()
          : undefined
      }
    >
      <Pressable testID="outside-before" onPress={() => {}} />
      <Button
        testID="one"
        accessibilityLabel="Save"
        disabled={disabled || (mode === "reenable" ? !clicked : clicked)}
        focusableWhenDisabled={!excluded}
        nativeButton={mode !== "custom"}
        onPointerDown={mode === "veto-pointer" ? (event) => event.preventDefault() : undefined}
        render={mode === "custom" ? <View /> : undefined}
        onClick={() => {
          changed("button");
          if (mode === "disable-and-focus-view") neighbor.current?.focus();
          if (
            mode === "disable-and-focus-editor" &&
            process.env.RNBASE_TOOLBAR_EDITOR_FOCUS_FAULT !== "1"
          ) {
            editor.current!.focus();
          }
          if (
            mode === "disable-on-click" ||
            mode === "disable-and-focus-editor" ||
            mode === "disable-and-focus-view" ||
            mode === "veto-disabled-from-parent"
          )
            setClicked(true);
        }}
      />
      {mode === "disable-and-focus-editor" ? (
        <TextInput
          ref={editor}
          testID="editor"
          showSoftInputOnFocus={false}
          onChangeText={changed}
        />
      ) : (
        <Pressable
          ref={neighbor}
          testID="outside"
          onPress={() => {
            changed("neighbor");
            if (mode === "disable-from-neighbor" || mode === "reenable") setClicked(true);
          }}
        />
      )}
    </View>
  );
}

const toggleHosts = ["toggle-group", "one", "two"] as const;
type ToggleHost = (typeof toggleHosts)[number];
type ToggleElement = React.ComponentRef<typeof Toggle>;
type ToggleRefs = Record<ToggleHost, React.RefCallback<ToggleElement>>;

function ToggleTransitions({
  scenario,
  multiple,
  refs,
  changed,
}: {
  scenario: Scenario;
  multiple: boolean;
  refs: ToggleRefs;
  changed: (value: unknown) => void;
}) {
  const group = (
    <ToggleGroup
      data-testid="toggle-group"
      defaultValue={["one"]}
      multiple={multiple}
      ref={refs["toggle-group"]}
      onValueChange={(value, details) => {
        changed(value);
        if (scenario.mode === "veto") details.cancel();
      }}
    >
      <Toggle value="one" testID="one" ref={refs.one}>
        One
      </Toggle>
      <Toggle
        value="two"
        testID="two"
        ref={refs.two}
        onPointerDown={
          scenario.mode === "pointer-veto" ? (event) => event.preventDefault() : undefined
        }
      >
        Two
      </Toggle>
    </ToggleGroup>
  );
  return (
    <View testID="surface">
      <Pressable testID="outside-before" onPress={() => {}} />
      {scenario.mode === "toolbar-group" || scenario.mode === "legacy-toolbar" ? (
        <Toolbar.Root testID="toolbar">
          <Toolbar.Group>{group}</Toolbar.Group>
        </Toolbar.Root>
      ) : (
        group
      )}
      <Pressable testID="outside" onPress={() => {}} />
    </View>
  );
}

function DisabledPointerFixture({
  mode,
  disabled,
  changed,
}: {
  mode: Scenario["mode"];
  disabled: boolean;
  changed: (value: unknown) => void;
}) {
  return (
    <View testID="surface">
      <Pressable testID="outside-before" onPress={() => {}} />
      {mode === "sibling-editor" ? (
        <Toolbar.Root testID="toolbar">
          <Toolbar.Button testID="one" />
          <TextInput
            testID="editor"
            editable={!disabled}
            onChangeText={changed}
            onPointerDown={() => {}}
          />
        </Toolbar.Root>
      ) : (
        <Toolbar.Root testID="toolbar">
          <Toolbar.Button testID="one" />
          {mode === "checkbox" ? (
            <Toolbar.Button
              testID="two"
              disabled={disabled}
              render={<Checkbox.Root disabled={disabled} onCheckedChange={changed} />}
            />
          ) : mode === "button" ? (
            <Toolbar.Button
              testID="two"
              disabled={disabled}
              onPress={() => changed("press")}
              onPointerMove={() => changed("hover")}
            />
          ) : (
            <Toolbar.Input
              testID="editor"
              disabled={disabled}
              editable={mode === "readonly-editor" ? false : undefined}
              accessibilityState={
                mode === "accessibility-disabled-editor" ? { disabled: true } : undefined
              }
              onChangeText={changed}
            />
          )}
        </Toolbar.Root>
      )}
      <Pressable testID="outside" onPress={() => {}} />
    </View>
  );
}

function Fixture({
  scenario,
  changed,
  disabledMiddle,
  value,
}: {
  scenario: Scenario;
  changed: (value: unknown) => void;
  disabledMiddle: boolean;
  value?: string;
}) {
  const [controlled, setControlled] = React.useState<string[]>([]);
  const { disabled, excluded, family, mode } = scenario;
  if (family === "standalone-button")
    return <StandaloneButton scenario={scenario} changed={changed} />;
  if (family === "combobox-composite") {
    return (
      <View testID="surface">
        <Pressable testID="outside-before" onPress={() => {}} />
        <CompositeRoot orientation="horizontal" data-testid="composite">
          <CompositeItem tag="button" data-testid="one">
            Item 1
          </CompositeItem>
          <CompositeItem tag="button" data-testid="two">
            Item 2
          </CompositeItem>
          <Combobox.Root defaultInputValue={mode === "text" ? "abcd" : undefined}>
            <Combobox.Input
              testID="editor"
              onKeyDown={
                mode === "veto"
                  ? (event) => {
                      if (event.nativeEvent.key === left) {
                        event.preventDefault();
                        changed("veto");
                      }
                    }
                  : undefined
              }
              render={(props) => <CompositeItem tag="input" props={[props]} />}
            />
          </Combobox.Root>
        </CompositeRoot>
      </View>
    );
  }
  if (family === "stock-editor") {
    return (
      <View testID="surface">
        <Pressable testID="outside-before" onPress={() => {}} />
        <TextInput testID="editor" defaultValue="abcd" />
        <Pressable testID="outside" onPress={() => {}} />
      </View>
    );
  }
  let content: React.ReactNode;
  if (family === "mixed" || family === "disabled") {
    content = (
      <>
        <Toolbar.Button testID="one" disabled={disabled || family === "disabled"} />
        {family === "mixed" && (
          <Toolbar.Link testID="link" href="https://base-ui.com">
            Link
          </Toolbar.Link>
        )}
        <Toolbar.Group>
          <Toolbar.Button testID="two" disabled={family === "disabled"} />
          <Toolbar.Button
            testID="three"
            disabled={family === "disabled"}
            focusableWhenDisabled={!excluded}
          />
        </Toolbar.Group>
        <Toolbar.Input testID="editor" defaultValue="" disabled={family === "disabled"} />
      </>
    );
  } else if (family === "composite-editor") {
    content = (
      <>
        <Toolbar.Button testID="one" />
        <View testID="wrapper">
          {mode === "plain" ? (
            <TextInput testID="editor" defaultValue="abcd" />
          ) : mode === "buttons" ? null : (
            <Toolbar.Input testID="editor" defaultValue="abcd" />
          )}
        </View>
        <Toolbar.Button testID="three" />
      </>
    );
  } else if (family === "editor" || family === "skip-editor") {
    const controlledEditor = disabled && mode !== "disabled-tab" && mode !== "uncontrolled";
    content = (
      <>
        <Toolbar.Button testID="one" />
        <Toolbar.Input
          testID="editor"
          defaultValue={controlledEditor ? undefined : family === "skip-editor" ? "" : "abcd"}
          value={controlledEditor ? (value ?? "abcd") : undefined}
          disabled={disabled || family === "skip-editor"}
          focusableWhenDisabled={family !== "skip-editor"}
        />
        {mode !== "disabled-tab" && <Toolbar.Button testID="three" />}
      </>
    );
  } else if (family === "number") {
    content = (
      <NumberField.Root defaultValue={5} min={1} max={10} onValueChange={changed}>
        <NumberField.Group>
          <NumberField.Decrement testID="decrement" />
          <Toolbar.Input testID="editor" disabled={disabled} render={<NumberField.Input />} />
          <NumberField.Increment testID="increment" />
        </NumberField.Group>
      </NumberField.Root>
    );
  } else if (family === "toggle") {
    if (mode === "rendered") {
      const button = (id: string, value: string) => (
        <Toolbar.Button
          testID={id}
          value={value}
          disabled={disabled}
          render={<Toggle onPressedChange={changed} />}
        />
      );
      content = (
        <>
          {button("one", "apple")}
          <ToggleGroup>
            {button("two", "one")}
            {button("three", "two")}
          </ToggleGroup>
        </>
      );
    } else if (mode === "disabled-group") {
      content = (
        <>
          <Toolbar.Button testID="one" />
          <Toolbar.Group disabled>
            <ToggleGroup>
              <Toggle testID="group-one" value="one" />
              <Toggle testID="group-two" value="two" />
            </ToggleGroup>
          </Toolbar.Group>
          <Toolbar.Button testID="three" />
        </>
      );
    } else {
      content = (
        <ToggleGroup
          defaultValue={mode === "controlled" || mode === "runtime-disabled" ? undefined : ["one"]}
          value={mode === "controlled" ? controlled : undefined}
          multiple={mode === "multiple"}
          onValueChange={(value) => {
            changed(value);
            if (mode === "controlled") setControlled(value);
          }}
        >
          <Toggle value="one" testID="one" />
          <Toggle value="two" testID="two" disabled={disabledMiddle || mode === "disabled-child"} />
          {mode !== "controlled" && mode !== "multiple" && <Toggle value="three" testID="three" />}
        </ToggleGroup>
      );
    }
  } else if (family === "trigger") {
    if (mode === "menu")
      content = (
        <Menu.Root onOpenChange={changed}>
          <Toolbar.Button
            testID="one"
            disabled={disabled}
            render={<Menu.Trigger />}
            onClick={() => changed("disabled trigger click")}
          />
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup testID="popup">
                <Menu.Item>Item</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      );
    if (mode === "select")
      content = (
        <Select.Root onOpenChange={changed}>
          <Toolbar.Button
            testID="one"
            disabled={disabled}
            render={<Select.Trigger />}
            onClick={() => changed("disabled trigger click")}
          />
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup testID="popup">
                <Select.Item value="item">Item</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      );
    if (mode === "dialog")
      content = (
        <Dialog.Root onOpenChange={changed} modal={false}>
          <Toolbar.Button
            testID="one"
            disabled={disabled}
            render={<Dialog.Trigger />}
            onClick={disabled ? () => changed("disabled trigger click") : undefined}
          />
          <Dialog.Portal>
            <Dialog.Popup testID="popup" />
          </Dialog.Portal>
        </Dialog.Root>
      );
    if (mode === "popover")
      content = (
        <Popover.Root onOpenChange={changed}>
          <Toolbar.Button
            testID="one"
            disabled={disabled}
            render={<Popover.Trigger />}
            onClick={disabled ? () => changed("disabled trigger click") : undefined}
          />
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup testID="popup" />
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      );
  } else {
    content = (
      <>
        <Toolbar.Button
          testID="one"
          disabled={family === "initial"}
          focusableWhenDisabled={family === "loop" ? undefined : false}
        />
        {family !== "loop" && (
          <Toolbar.Button
            testID="two"
            focusableWhenDisabled={false}
            onKeyDown={
              family === "activation"
                ? (event) => {
                    const { key } = event.nativeEvent;
                    if (key === "Enter") event.preventDefault();
                    if (key === " ") event.preventBaseUIHandler();
                  }
                : undefined
            }
            onClick={family === "activation" ? () => changed("vetoed") : undefined}
          />
        )}
        <Toolbar.Button
          testID="three"
          onClick={family === "activation" ? () => changed("stock") : undefined}
        />
      </>
    );
  }
  const direction = scenario.rtl ? "rtl" : "ltr";
  return (
    <View testID="surface">
      <Pressable testID="outside-before" onPress={() => {}} />
      <DirectionProvider direction={direction}>
        <Toolbar.Root
          testID="toolbar"
          dir={
            family === "editor" || family === "loop" || family === "skip-editor"
              ? undefined
              : direction
          }
          orientation={scenario.vertical ? "vertical" : "horizontal"}
          loopFocus={family === "loop" ? false : undefined}
          onKeyDown={
            family === "composite-editor" && mode === "veto"
              ? (event) => {
                  if (
                    event.nativeEvent.key === "ArrowRight" &&
                    "target" in event.nativeEvent &&
                    event.nativeEvent.target === find("editor")?.tag
                  ) {
                    event.preventBaseUIHandler();
                    changed("caller-veto");
                  }
                }
              : undefined
          }
        >
          {content}
        </Toolbar.Root>
      </DirectionProvider>
      <Pressable testID="outside" onPress={() => changed("standalone")} />
    </View>
  );
}

const exchange = process.env.RNBASE_TOOLBAR_FOCUS_EXCHANGE;
const filter = new RegExp(process.env.RNBASE_TOOLBAR_FOCUS_FILTER ?? ".");
const compositeEditor = process.env.RNBASE_COMPOSITE_EDITOR_WINDOW === "1";
const genericKeys =
  !toolbarDefaultFlags && process.env.RNBASE_COMPOSITE_EDITOR_GENERIC_KEYS !== "0";
const legacyToggleManager = process.env.RNBASE_TOGGLE_TRANSITIONS_MANAGER === "legacy";
const selected = (compositeEditor ? compositeEditorCases : cases).filter(
  ({ id, family, mode }) =>
    filter.test(id) &&
    (family !== "toggle-transitions" ||
      Boolean(mode?.startsWith("legacy")) === legacyToggleManager),
);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
function write(name: string, value: unknown) {
  const file = join(exchange!, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}
async function read(name: string, timeout = 45_000): Promise<Android> {
  const file = join(exchange!, name + ".json");
  const start = Date.now();
  while (!existsSync(file) && Date.now() - start < timeout) {
    await React.act(async () => wait(10));
  }
  return JSON.parse(readFileSync(file, "utf8"));
}
const trackedCommands = new Set([
  "focus",
  "blur",
  "focusTarget",
  "focusCompositeTab",
  "focusToolbarItem",
  "focusToolbarItemFromKeyboard",
  "setTextAndSelection",
  "activateButton",
]);

beforeAll(async () => {
  if (!exchange) return;
  await React.act(async () => fabric.renderer.render(<View />, surface, null, true));
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  write("scenarios", { ids: selected.map(({ id }) => id) });
  await read("android-ready", 300_000);
}, 360_000);
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

(exchange ? test : test.skip).each(selected)("mounted Android Toolbar: $id", async (scenario) => {
  const changed = jest.fn<void, [unknown]>();
  const toggleTransitions = scenario.family === "toggle-transitions";
  const disabledPointer = scenario.family === "disabled-pointer";
  const tracePointer =
    disabledPointer ||
    scenario.mode === "disable-and-focus-editor" ||
    scenario.mode === "disable-and-focus-view";
  const refs = new Map<ToggleHost, ToggleElement>();
  const refCallbacks = Object.fromEntries(
    toggleHosts.map((id) => [
      id,
      (view: ToggleElement | null) => {
        if (view) refs.set(id, view);
        else refs.delete(id);
      },
    ]),
  ) as ToggleRefs;
  let multiple = false;
  const render = (disabledMiddle = disabledPointer, value?: string) =>
    React.act(async () =>
      fabric.renderer.render(
        toggleTransitions ? (
          <ToggleTransitions
            scenario={scenario}
            changed={changed}
            multiple={multiple}
            refs={refCallbacks}
          />
        ) : disabledPointer ? (
          <DisabledPointerFixture
            mode={scenario.mode}
            disabled={disabledMiddle}
            changed={changed}
          />
        ) : (
          <Fixture
            scenario={scenario}
            changed={changed}
            disabledMiddle={disabledMiddle}
            value={value}
          />
        ),
        surface,
        null,
        true,
      ),
    );
  await render();
  if (scenario.initialPressed) expect(changed).not.toHaveBeenCalled();
  const initialRefs = new Map(refs);
  const toggleTags = toggleTransitions
    ? Object.fromEntries(toggleHosts.map((id) => [id, find(id)!.tag]))
    : undefined;
  const stateHosts = scenario.initialPressed
    ? ["one", "two", "three"].slice(0, scenario.initialPressed.length)
    : [];
  const focusPath = scenario.traceFocusPath
    ? new Set([
        "outside-before",
        ...scenario.steps.flatMap(({ focus }) => (focus ? [focus] : [])),
        ...(scenario.family === "skip-editor" ? ["editor"] : []),
      ])
    : undefined;
  const trackedHosts = focusPath
    ? Object.fromEntries(Array.from(focusPath, (id) => [id, find(id)!.tag]))
    : stateHosts.length
      ? Object.fromEntries(stateHosts.map((id) => [id, find(id)!.tag]))
      : tracePointer
        ? Object.fromEntries(
            ["one", "two", "editor", "outside"].flatMap((id) => {
              const node = find(id);
              return node ? [[id, node.tag]] : [];
            }),
          )
        : toggleTags;
  const checked = () => ["one", "two"].map((id) => find(id)?.props?.accessibilityState?.checked);
  if (toggleTransitions) {
    expect(initialRefs.size).toBe(toggleHosts.length);
    expect(checked()).toEqual([true, false]);
    const hasScope = scenario.mode !== "toolbar-group" && !legacyToggleManager;
    expect(find("toggle-group")?.name).toBe(hasScope ? "RnbaseHardwareKeyScope" : "RCTView");
  }
  const standaloneTag = scenario.family === "standalone-button" ? find("one")!.tag : undefined;
  const tree = () => project(find("surface")!);
  const pointerInput = scenario.steps.some((step) => step.pointer !== undefined);
  const pointerEvents = process.env.RNBASE_COMPOSITE_EDITOR_POINTER_EVENTS !== "0";
  write(scenario.id + "-plan", {
    tree: tree(),
    start: find(compositeEditor && scenario.mode === "plain" ? "editor" : "outside-before")!.tag,
    button: standaloneTag,
    pointerInput,
    pointerEvents,
    vertical: scenario.vertical,
    traceEditor: compositeEditor || Boolean(focusPath),
    traceHostDetails: stateHosts.length > 0,
    tracePointer,
    trackedHosts,
    steps: scenario.steps,
  });
  const issues: unknown[] = [];
  const records = [];
  const nodes = () => {
    const result = new Map<number, Node>();
    function walk(node: Node) {
      result.set(node.tag, node);
      node.children.forEach(walk);
    }
    walk(find("surface")!);
    return result;
  };
  const name = (node?: Node) => node?.props?.testID;
  let nativeIdentities: Record<string, number> | undefined;
  let previousPressed: readonly boolean[] = scenario.initialPressed ?? [true, false];
  for (const [index, step] of scenario.steps.entries()) {
    const prefix = scenario.id + "-" + index;
    const targetTag = step.pointer && step.target ? trackedHosts?.[step.target] : standaloneTag;
    // RN's hit test targets the parent when the editor is disabled at the View level.
    const deliveredTag = (frame: Android) =>
      step.pointer && step.target === "editor" && frame.trackedHosts?.editor?.viewEnabled === false
        ? find("toolbar")!.tag
        : targetTag;
    const previous = nodes();
    changed.mockClear();
    fabric.dispatchCommand.mockClear();
    const frames: Android[] = [];
    const stepCommands = [];
    let expectedEnabled = true;
    const phases = [
      "before",
      "down",
      "settled",
      "up",
      ...(tracePointer || stateHosts.length ? ["after"] : []),
    ];
    for (const phase of phases) {
      const frame = await read(
        prefix + "-" + phase,
        index === 0 && phase === "before" ? 150_000 : undefined,
      );
      frames.push(frame);
      if (phase === "before" && step.beforeDisabled !== undefined) {
        if (
          frame.focus !== standaloneTag ||
          frame.accessibilityEnabled !== !step.beforeDisabled ||
          frame.accessibilityLabel !== "Save"
        ) {
          issues.push({
            step,
            phase,
            focused: frame.focus,
            enabled: frame.accessibilityEnabled,
            label: frame.accessibilityLabel,
          });
        }
      }
      if (standaloneTag !== undefined && phase === (tracePointer ? "after" : "up")) {
        const state = find("one")?.props?.accessibilityState as { disabled?: boolean } | undefined;
        expectedEnabled = state?.disabled !== true;
      }
      const current = nodes();
      if (pointerInput) {
        await fabric.dispatchBatch(
          frame.events.flatMap(({ tag, type, payload }) => {
            const node = current.get(tag);
            return node ? [{ node, type, payload }] : [];
          }),
        );
        if (step.pointer !== undefined && (phase === "down" || (phase === "up" && !step.hover))) {
          const type = !pointerEvents
            ? phase === "down"
              ? "topTouchStart"
              : "topTouchEnd"
            : step.hover
              ? "topPointerMove"
              : phase === "down"
                ? "topPointerDown"
                : "topPointerUp";
          const eventTag = deliveredTag(frame);
          if (
            !frame.events.some(
              (event) =>
                event.tag === eventTag &&
                event.type === type &&
                (pointerEvents
                  ? event.payload.pointerType === step.pointer
                  : event.payload.target === eventTag) &&
                (!tracePointer ||
                  (frame.contact?.tag === targetTag &&
                    event.payload.screenX === frame.contact?.x &&
                    event.payload.screenY === frame.contact?.y &&
                    event.payload.target === eventTag &&
                    event.payload.button === (step.hover ? -1 : 0) &&
                    event.payload.buttons === (phase === "down" && !step.hover ? 1 : 0))),
            )
          ) {
            issues.push({ step, phase, pointerEvents: frame.events });
          }
        }
      } else {
        for (const event of frame.events) {
          const target = current.get(event.tag);
          if (target) {
            try {
              await fabric.dispatchNode(target, event.type, event.payload);
            } catch (error) {
              issues.push({ step, phase, event: event.type, error: String(error) });
            }
          }
        }
      }
      if (phase === "before" && step.multiple !== undefined) {
        multiple = step.multiple;
        await render();
      } else if (
        phase === "before" &&
        (step.disabledMiddle !== undefined || step.value !== undefined)
      ) {
        await render(step.disabledMiddle, step.value);
      }
      if (tracePointer || stateHosts.length || focusPath) {
        const identities = Object.fromEntries(
          Object.entries(frame.trackedHosts!).map(([id, host]) => [id, host.identity]),
        );
        nativeIdentities ??= identities;
        if (
          JSON.stringify(identities) !== JSON.stringify(nativeIdentities) ||
          Object.entries(trackedHosts!).some(([id, tag]) => find(id)?.tag !== tag)
        ) {
          issues.push({ step, phase, identities, nativeIdentities, trackedHosts });
        }
      }
      if (focusPath) {
        const hosts = frame.trackedHosts!;
        const focusedId = name(current.get(frame.focus));
        const editor = hosts.editor;
        if (
          (focusedId
            ? hosts[focusedId]?.identity !== frame.focusIdentity
            : !(step.pointer && frame.focus === -1 && (phase === "down" || phase === "settled"))) ||
          frame.genericKeys !== genericKeys ||
          (phase === "before" &&
            step.selection &&
            (focusedId !== "editor" ||
              JSON.stringify(frame.selection) !== JSON.stringify(step.selection))) ||
          (editor &&
            (editor.className !== "ReactEditText" ||
              editor.editable !== !(scenario.disabled || scenario.family === "skip-editor")))
        ) {
          issues.push({ step, phase, focusedId, frame });
        }
      }
      if (stateHosts.length) {
        const hosts = frame.trackedHosts!;
        const pressed = stateHosts.map((id) => hosts[id]!.checked);
        const expected =
          phase === "before"
            ? previousPressed
            : phase === "after"
              ? (step.pressed ?? previousPressed)
              : undefined;
        if (
          stateHosts.some(
            (id) =>
              !hosts[id]!.checkable || hosts[id]!.accessibilityClass !== "android.widget.Button",
          ) ||
          (expected && JSON.stringify(pressed) !== JSON.stringify(expected)) ||
          (step.disabledMiddle && phase === "after" && hosts.two?.enabled !== false)
        ) {
          issues.push({ step, phase, hosts, pressed, expected });
        }
      }
      if (toggleTransitions) {
        try {
          const hosts = frame.trackedHosts!;
          const identities = Object.fromEntries(toggleHosts.map((id) => [id, hosts[id]!.identity]));
          nativeIdentities ??= identities;
          expect(identities).toEqual(nativeIdentities);
          for (const id of toggleHosts) {
            expect(refs.get(id)).toBe(initialRefs.get(id));
            expect(find(id)?.tag).toBe(toggleTags![id]);
          }
          expect([hosts.one!.checked, hosts.two!.checked]).toEqual(previousPressed);
          expect(checked()).toEqual(phase === "up" ? step.pressed : previousPressed);
        } catch (error) {
          issues.push({ step, phase, checked: checked(), error: String(error) });
        }
      }
      const commands = fabric.dispatchCommand.mock.calls
        .filter(([, command]) => trackedCommands.has(command))
        .map(([node, command, args]) => ({ tag: node.tag, name: command, args }));
      stepCommands.push(commands);
      fabric.dispatchCommand.mockClear();
      write(prefix + (phase === "before" ? "-start" : `-${phase}-commit`), {
        tree: tree(),
        commands,
      });
    }
    const final = frames.at(-1)!;
    if (tracePointer) {
      const [before, downFrame, , upFrame] = frames;
      const editor = final.trackedHosts?.editor;
      const target = step.pointer && step.target ? final.trackedHosts?.[step.target] : editor;
      if (
        (step.editable !== undefined &&
          (editor?.className !== "ReactEditText" || editor.editable !== step.editable)) ||
        (step.enabled !== undefined && target?.enabled !== step.enabled) ||
        (step.checked !== undefined &&
          (before!.trackedHosts?.two?.checked !== false ||
            target?.checkable !== true ||
            target.checked !== step.checked)) ||
        (step.dropsFocusOnMouseDown &&
          (before!.touchMode !== false ||
            downFrame!.touchMode !== true ||
            !downFrame!.events.some(
              ({ type, tag }) => type === "topBlur" && tag === before!.focus,
            ) ||
            frames.slice(1).some(({ focus }) => focus !== -1) ||
            stepCommands.flat().length !== 0)) ||
        (step.pointer &&
          !step.hover &&
          !upFrame!.events.some(
            ({ type, tag }) => type === "topClick" && tag === deliveredTag(upFrame!),
          ))
      ) {
        issues.push({ step, editor, target });
      }
      if (step.focusCommand !== undefined) {
        const actual = stepCommands.flat().filter(({ name }) => name === "focus");
        const expected =
          step.focusCommand === "none"
            ? []
            : [{ tag: trackedHosts![step.focusCommand], name: "focus", args: [] }];
        if (JSON.stringify(actual) !== JSON.stringify(expected)) {
          issues.push({ step, focusCommands: actual, expected });
        }
      }
    }
    if (toggleTransitions && step.pointer !== undefined) {
      const target = toggleTags![step.target!];
      const clickTargets = frames.flatMap(({ events }) =>
        events.filter(({ type }) => type === "topClick").map(({ tag }) => tag),
      );
      const movesFocus = step.focus !== null;
      const toolbar = scenario.mode === "toolbar-group";
      const pointerCommands = movesFocus
        ? [
            {
              tag: toolbar ? find("toolbar")!.tag : toggleTags!["toggle-group"],
              name: toolbar ? "focusToolbarItem" : "focusCompositeTab",
              args: toolbar ? [target] : [-1, target],
            },
          ]
        : [];
      if (
        JSON.stringify(clickTargets) !== JSON.stringify([target]) ||
        JSON.stringify(stepCommands.flat()) !== JSON.stringify(pointerCommands) ||
        (movesFocus && frames[2]!.focus !== target)
      ) {
        issues.push({ step, clickTargets, stepCommands, expected: pointerCommands });
      }
    }
    if (toggleTransitions && !legacyToggleManager && (step.key === right || step.key === left)) {
      const toolbar = scenario.mode === "toolbar-group";
      const downEvents = frames[1]!.events.filter(({ type }) => type === "topKeyDown");
      const upEvents = final.events.filter(({ type }) => type === "topKeyUp");
      if (
        frames[1]!.focus !== frames[0]!.focus ||
        downEvents.length !== 1 ||
        downEvents[0]?.tag !== frames[0]!.focus ||
        downEvents[0]?.payload.key !== step.key ||
        downEvents[0]?.payload[toolbar ? "rnbaseToolbarKey" : "rnbaseCompositeKey"] !== true ||
        upEvents.length !== 1 ||
        upEvents[0]?.tag !== toggleTags![step.focus!] ||
        upEvents[0]?.payload.key !== step.key
      ) {
        issues.push({ step, downEvents, upEvents });
      }
    }
    if (step.keyRoute) {
      const [before, down] = frames;
      const expectedKeyCount = step.keyRoute !== "stock-editor" || genericKeys ? 1 : 0;
      const downEvents = down!.events.filter(({ type }) => type === "topKeyDown");
      if (
        before!.genericKeys !== genericKeys ||
        downEvents.length !== expectedKeyCount ||
        downEvents.some(
          ({ tag, payload }) =>
            tag !== before!.focus ||
            payload.target !== before!.focus ||
            (payload.rnbaseToolbarKey === true) !== (step.keyRoute === "toolbar") ||
            (payload.rnbaseCompositeKey === true) !== (step.keyRoute === "composite"),
        ) ||
        (step.keyRoute === "stock-editor" &&
          (before!.focusClass !== "ReactEditText" ||
            frames.some((frame) => frame.focusIdentity !== before!.focusIdentity)))
      ) {
        issues.push({
          step,
          genericKeys,
          downEvents,
          identities: frames.map((frame) => frame.focusIdentity),
        });
      }
    }
    const focused = final.focus === -1 ? null : name(nodes().get(final.focus));
    const from = name(previous.get(frames[0]!.focus));
    if (step.pressed) previousPressed = step.pressed;
    if (
      step.multiple !== undefined &&
      frames.some(({ focus, events }) => focus !== toggleTags?.two || events.length > 0)
    ) {
      issues.push({
        step,
        updateFocus: frames.map(({ focus }) => focus),
        frameEvents: frames.map(({ events }) => events),
      });
    }
    const changes = changed.mock.calls.map(([value]) => value);
    if (standaloneTag !== undefined && find("one")?.tag !== standaloneTag) {
      issues.push({ step, initialTag: standaloneTag, mountedTag: find("one")?.tag });
    }
    if (scenario.family === "standalone-button" && focused === "one") {
      if (final.accessibilityEnabled !== expectedEnabled) {
        issues.push({ step, expectedEnabled, accessibilityEnabled: final.accessibilityEnabled });
      }
    }
    if (scenario.family === "trigger") {
      const trigger = find("one");
      const expanded = trigger?.props?.accessibilityState?.expanded;
      if (
        scenario.disabled
          ? expanded !== false
          : step.key === "Enter" && (!expanded || !find("popup"))
      ) {
        issues.push({ step, expanded, popupMounted: Boolean(find("popup")) });
      }
    }
    records.push({
      key: step.key,
      pointer: step.pointer,
      from,
      focused,
      changes,
      ...(toggleTransitions && { multiple: step.multiple, pressed: checked(), stepCommands }),
      ...(tracePointer && {
        hover: step.pointer && step.hover,
        trackedHosts,
        phases,
        stepCommands,
      }),
      frames,
    });
    if (
      (step.from !== undefined && from !== step.from) ||
      (step.focus !== undefined && focused !== step.focus) ||
      JSON.stringify(changes) !== JSON.stringify(step.changes ?? []) ||
      (step.caret && JSON.stringify(step.caret) !== JSON.stringify(final.selection)) ||
      (step.editorEditable !== undefined && final.editorEditable !== step.editorEditable) ||
      (step.text !== undefined && final.text !== step.text)
    ) {
      issues.push({
        step,
        from,
        focused,
        changes,
        selection: final.selection,
        editorEditable: final.editorEditable,
        text: final.text,
      });
    }
  }
  write(scenario.id + "-summary", records);
  expect(issues).toEqual([]);
});
