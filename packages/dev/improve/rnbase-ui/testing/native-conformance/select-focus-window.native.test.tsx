import * as React from "react";
import type { Field as FieldTypes } from "@rnbase-ui/react/field";
import type { Select as SelectTypes } from "@rnbase-ui/react/select";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.setTimeout(180_000);
jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/Components/TextInput/TextInput");
jest.unmock("react-native/Libraries/Text/Text");
jest.unmock("react-native/Libraries/Components/ScrollView/ScrollView");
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
  const attributes: Record<string, Record<string, string>> = {
    RnbaseDisabledFocusRegistration: { targetTag: "number", targetDisabled: "boolean" },
    RnbaseToolbarFocus: { toolbarFocus: "Map" },
    RnbaseHardwareKeyScope: {
      inputTag: "number",
      buttonActivation: "boolean",
      viewContentInvalid: "boolean",
      keyBindings: "Array",
      menuBindings: "Array",
      menuTrigger: "boolean",
      dialogKeyboardMode: "String",
      menuTabAnchor: "Map",
      popoverFocusTag: "number",
      popupViewFocus: "boolean",
      popupArrowRoots: "Array",
      popupEscapeRoots: "Array",
      popoverTabBindings: "Array",
      retainedExitTabAnchor: "number",
      popupTabBindings: "Array",
    },
  };
  if (process.env.RNBASE_SELECT_INLINE_ESCAPE_MANAGER === "legacy") {
    delete attributes.RnbaseHardwareKeyScope;
  }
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
                  ...(name === "RnbaseToolbarFocus" && {
                    Commands: {
                      focusToolbarItem: 3,
                      ...(process.env.RNBASE_SELECT_TOOLBAR_MANAGER == null && {
                        focusToolbarItemFromKeyboard: 4,
                      }),
                    },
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

let triggerBounds: [number, number, number, number] | undefined;
const defaultFlags = process.env.RNBASE_SELECT_FOCUS_DEFAULT_FLAGS === "1";
const toolbarManager = process.env.RNBASE_SELECT_TOOLBAR_MANAGER;
const fabric = createFabricHarness({
  viewFocus: !defaultFlags,
  imperativeEvents: !defaultFlags,
  getBoundingClientRect: ({ props }) => {
    switch (props?.testID) {
      case "trigger":
        return triggerBounds ?? [24, 80, 144, 40];
      case "value":
        return [28, 88, 28, 16];
      case "positioner":
      case "popup":
      case "list":
        return [24, 128, 180, 144];
      default:
        return [24, 128, 180, 48];
    }
  },
});
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { Text, View, Pressable } = require("react-native") as typeof import("react-native");
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");
const { Toolbar } =
  require("@rnbase-ui/react/toolbar") as typeof import("@rnbase-ui/react/toolbar");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { Field } = require("@rnbase-ui/react/field") as typeof import("@rnbase-ui/react/field");
const { Form } = require("@rnbase-ui/react/form") as typeof import("@rnbase-ui/react/form");
const { Popover } =
  require("@rnbase-ui/react/popover") as typeof import("@rnbase-ui/react/popover");

const fieldCases = [
  [
    "root-4247",
    "<Select.Root /> › Field › does not mark as touched when focus moves into the popup",
  ],
  ["root-4288", "<Select.Root /> › Field › validates when the popup is blurred"],
  ["control-field-popup-self", "validates when the ScrollView itself blurs"],
  ["control-field-veto-close", "does not validate an outside-focus close veto"],
  ["control-field-veto-open", "validates an accepted trigger blur when opening is vetoed"],
  [
    "control-field-keyboard",
    "keeps the Field focused while the keyboard changes the highlighted option",
  ],
] as const;

const controlledRemovalTitle =
  "<Select.Root /> › prop: value › keeps a new controlled value and focus in $name mode when the previous item is removed in the same update";

const cases = [
  ["root-644-single", controlledRemovalTitle.replace("$name", "single")],
  ["root-644-multiple", controlledRemovalTitle.replace("$name", "multiple")],
  ["root-4768", "<Select.Root /> › dynamic items › skips null items when navigating"],
  ["control-4768-retained", "navigates through the intermediate options when they remain mounted"],
  ["root-4829", "<Select.Root /> › dynamic items › unselects the selected item if removed"],
  ["control-4829-outside-click", "dismisses on a stock outside activation"],
  ["item-152", "<Select.Item /> › navigating with keyboard should focus item"],
  ["item-191", "<Select.Item /> › should select item when Enter key is pressed"],
  ["control-trigger-public-focus", "focuses the public Select trigger when the bridge supports it"],
  ["item-220", "<Select.Item /> › should focus disabled items"],
  ["item-281", "<Select.Item /> › should not select disabled item when Enter is pressed"],
  [
    "popup-49",
    "<Select.Popup /> › keeps arrow keys inside the popup when the trigger lives in a toolbar",
  ],
  [
    "control-inline-toolbar-escape",
    "returns focus through Escape before ordinary Toolbar navigation",
  ],
  ["control-inline-toolbar-veto", "preserves a caller's Escape veto on an inline Select"],
  ["control-inline-toolbar-tab", "keeps an ordinary Tab stop for the closed inline Select trigger"],
  ["control-inline-toolbar-parent", "gives inline Select and its Popover parent separate Escapes"],
  ["control-inline-toolbar-closed", "observes Toolbar ArrowRight before Select has ever opened"],
  ["control-ordinary-toolbar", "observes ArrowRight from a stock Toolbar.Button"],
  [
    "popup-96",
    "<Select.Popup /> › moves focus into the items when the boundary item is already highlighted",
  ],
  [
    "popup-1734",
    "<Select.Popup /> › passes the keyboard close type of an item press to a finalFocus function",
  ],
  ["popup-1824", '<Select.Popup /> › data-instant › is "dismiss" when Escape closes the popup'],
  [
    "popup-1835",
    '<Select.Popup /> › data-instant › is "click" on the popup and the positioner when a keyboard press on the trigger opens the popup',
  ],
  [
    "popup-1848",
    '<Select.Popup /> › data-instant › is "click" when a keyboard press on an item closes the popup',
  ],
  [
    "popup-1864",
    "<Select.Popup /> › data-instant › is absent when a mouse press on an item closes the popup",
  ],
  [
    "popup-1904",
    "<Select.Popup /> › data-instant › is removed when a controlled `open` reopens the popup after a dismissal",
  ],
  ["item-493", "<Select.Item /> › should focus the selected item upon opening the popup"],
  ["control-item-493-mouse", "reopens a selected option with a primary mouse press"],
  ["control-item-493-key", "reopens a selected option with Enter on the trigger"],
  [
    "item-956",
    "<Select.Item /> › quick selection › focuses the selected item after drag-to-select so arrow navigation continues from it",
  ],
  ["control-item-956-quick-release", "a quick off-trigger release without drag does not select"],
  ["control-pointer", "a mouse item press reports mouse close type"],
  [
    "control-refresh-hover",
    "a fresh hover before each mouse press keeps the controlled row highlighted",
  ],
  ["control-field-closed-blur", "a closed Select validates once when focus leaves its trigger"],
  [
    "control-withhold-focus",
    "withholding Fabric focus commands leaves the opening trigger focused",
  ],
  ["control-outside-focus", "mouse leave preserves a focused outside control"],
  ["control-list-viewport", "the explicit List handles viewport arrows before the popup"],
  [
    "trigger-29",
    "<Select.Trigger /> › closes an aligned popup when focus lands on the trigger so it is not obscured",
  ],
  [
    "trigger-72",
    "<Select.Trigger /> › keeps a non-aligned popup open when focus lands on the trigger",
  ],
  [
    "root-2906",
    "<Select.Root /> › select inside popover › does not bubble Escape from a non-modal select to the popover",
  ],
  ["disabled-trigger-217", "<Select.Trigger /> › disabled state › cannot be focused when disabled"],
  ["root-3120", "<Select.Root /> › prop: disabled › sets the disabled state"],
  [
    "root-3150",
    "<Select.Root /> › prop: disabled › updates the disabled state when the disabled prop changes",
  ],
  ["root-3202", "<Select.Root /> › prop: readOnly › sets the readOnly state"],
  ...fieldCases.flatMap(([id, title]) => [
    [id, title] as const,
    [`${id}-form`, `${title} with Form`] as const,
  ]),
  ["root-4399", "<Select.Root /> › Field › prop: validateMode=onSubmit"],
  ["root-4447", "<Select.Root /> › Field › prop: validationMode=onChange"],
  ["root-4533", "<Select.Root /> › Field › prop: validationMode=onBlur"],
  [
    "root-6198",
    "<Select.Root /> › prop: multiple › keeps the active index on a deselected item in multiple mode",
  ],
  [
    "root-6488",
    "<Select.Root /> › prop: multiple › continues arrow navigation from the anchor rather than the top of the list",
  ],
  [
    "root-6529",
    "<Select.Root /> › prop: multiple › keeps the highlight on an item deselected with the keyboard",
  ],
  ["control-multiple-keyboard", "uses the first selected option when opening with ArrowDown"],
  [
    "control-multiple-mouse-order",
    "opens at the first rendered selection when value order is reversed",
  ],
  ["control-multiple-mouse-empty", "opens an unselected multiple Select on its first option"],
  [
    "root-7019",
    "<Select.Root /> › prop: onItemHighlighted › reports the highlighted value and index with the reason for each change",
  ],
  [
    "root-7195",
    "<Select.Root /> › prop: highlightItemOnHover › does not remove highlight when mousing out of popup when disabled",
  ],
  [
    "root-7419",
    "<Select.Root /> › opening › does not carry an ArrowUp opening over to a later pointer opening",
  ],
] as const;
const callbacks = () => ({
  triggerRef: React.createRef<React.ComponentRef<typeof Select.Trigger>>(),
  value: jest.fn(),
  update: jest.fn(),
  controlledCommit: jest.fn(),
  open: jest.fn(),
  toolbarKey: jest.fn(),
  parentOpen: jest.fn(),
  listKey: jest.fn<
    void,
    Parameters<NonNullable<React.ComponentProps<typeof Select.List>["onKeyDown"]>>
  >(),
  popupKey: jest.fn<
    void,
    Parameters<NonNullable<React.ComponentProps<typeof Select.Popup>["onKeyDown"]>>
  >(),
  neighbor: jest.fn(),
  highlight: jest.fn(),
  validate: jest.fn(),
  itemState: new Map<string, SelectTypes.Item.State>(),
  triggerState: {} as Partial<SelectTypes.Trigger.State>,
  fieldState: {} as Partial<FieldTypes.Root.State>,
  positionerSide: undefined as SelectTypes.Positioner.State["side"] | undefined,
  positionerInstant: undefined as SelectTypes.Positioner.State["instant"],
  lifecycle: [] as PopupLifecycle[],
  finalFocus: jest.fn(() => true as const),
});

type PopupLifecycle =
  | { type: "popup"; open: boolean; instant: string | null; transition: string | null }
  | { type: "open"; open: boolean; reason: string }
  | { type: "complete"; open: boolean }
  | { type: "value"; value: string | null; reason: string }
  | { type: "external-open" };

function popupInstantCase(id: string) {
  return /^popup-(1824|1835|1848|1864|1904)$/.test(id);
}

function PopupInstant({ id, calls }: { id: string; calls: ReturnType<typeof callbacks> }) {
  const controlled = id === "popup-1904";
  const [open, setOpen] = React.useState(false);
  return (
    <View testID="surface">
      <PortalHost>
        {controlled && (
          <Button
            testID="external-open"
            onClick={() => {
              calls.lifecycle.push({ type: "external-open" });
              setOpen(true);
            }}
          >
            Open externally
          </Button>
        )}
        <Select.Root
          open={controlled ? open : undefined}
          onOpenChange={(next, details) => {
            calls.lifecycle.push({ type: "open", open: next, reason: details.reason });
            calls.open(next, details);
            if (controlled) setOpen(next);
          }}
          onValueChange={(value: string | null, details) => {
            calls.lifecycle.push({ type: "value", value, reason: details.reason });
            calls.value(value, details);
          }}
          onOpenChangeComplete={(next) => calls.lifecycle.push({ type: "complete", open: next })}
        >
          <Select.Trigger testID="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner
              testID="positioner"
              alignItemWithTrigger={false}
              className={(state) => {
                calls.positionerInstant = state.instant;
                return undefined;
              }}
            >
              <Select.Popup
                testID="popup"
                className={(state) => {
                  calls.lifecycle.push({
                    type: "popup",
                    open: state.open,
                    instant: state.instant ?? null,
                    transition: state.transitionStatus ?? null,
                  });
                  return undefined;
                }}
              >
                {(controlled ? ["a"] : ["a", "b"]).map((value) => (
                  <Select.Item
                    key={value}
                    value={value}
                    testID={value}
                    className={(state) => {
                      calls.itemState.set(value, state);
                      return undefined;
                    }}
                  >
                    {value}
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      </PortalHost>
    </View>
  );
}

function multipleAnchorCase(id: string) {
  return id === "root-6488" || id === "root-6529" || id.startsWith("control-multiple-");
}

function controlledRemovalCase(id: string) {
  return id.startsWith("root-644-") || id === "root-4829" || id === "control-4829-outside-click";
}

function ControlledRemoval({ id, calls }: { id: string; calls: ReturnType<typeof callbacks> }) {
  const removalOnly = !id.startsWith("root-644-");
  const outsideClick = id === "control-4829-outside-click";
  const multiple = id === "root-644-multiple";
  const [options, setOptions] = React.useState(
    removalOnly ? ["a", "b", "c"] : ["alice", "bob", "carol", "dave"],
  );
  const [value, setValue] = React.useState<string | string[] | null>(
    removalOnly ? "a" : multiple ? ["dave"] : "dave",
  );
  React.useLayoutEffect(() => {
    calls.controlledCommit(options, value);
  }, [calls, options, value]);
  // The pinned fireEvent.click drives the setter without an outside press.
  // Keep the stock View click and exclude the PortalHost's native-only dismissal.
  const scriptUpdate = (event: { preventDefault(): void }) => {
    if (!outsideClick) event.preventDefault();
  };
  const rows = options.map((option) => (
    <Select.Item
      key={option}
      testID={option}
      value={option}
      className={(state) => {
        calls.itemState.set(option, state);
        return undefined;
      }}
    >
      {option}
    </Select.Item>
  ));
  return (
    <View testID="surface">
      <PortalHost>
        {removalOnly && (
          <>
            <Button
              testID="remove"
              onClick={(event) => {
                scriptUpdate(event);
                calls.update("remove");
                setOptions((previous) => previous.filter((option) => option !== "a"));
              }}
            >
              Remove
            </Button>
            <Button
              testID="add"
              onClick={(event) => {
                scriptUpdate(event);
                calls.update("add");
                setOptions(["a", "b", "c"]);
              }}
            >
              Add
            </Button>
          </>
        )}
        <Select.Root<string, boolean>
          multiple={multiple}
          value={value}
          onValueChange={(next, details) => {
            calls.value(next, details);
            setValue(next);
          }}
          onOpenChange={(next, details) => calls.open(next, details)}
          {...(!removalOnly && { open: true, modal: false })}
        >
          <Select.Trigger testID="trigger">
            {removalOnly ? "Toggle" : <Select.Value testID="value" />}
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner testID="positioner">
              <Select.Popup testID="popup">
                {removalOnly ? rows : <Select.List testID="list">{rows}</Select.List>}
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
        {!removalOnly && (
          <Button
            testID="update"
            onClick={(event) => {
              scriptUpdate(event);
              calls.update("replace");
              setOptions(["alice", "bob"]);
              setValue(multiple ? ["bob"] : "bob");
            }}
          >
            Update options and value
          </Button>
        )}
        <Text testID="controlled-value">{removalOnly ? value : JSON.stringify(value)}</Text>
      </PortalHost>
    </View>
  );
}

const dynamicItems = [
  "Add to Library",
  "Add to Playlist",
  "Play Next",
  "Play Last",
  "Favorite",
  "Share",
] as const;

function DynamicItems({
  filterOnOpen,
  calls,
}: {
  filterOnOpen: boolean;
  calls: ReturnType<typeof callbacks>;
}) {
  const [filtered, setFiltered] = React.useState(false);
  return (
    <View testID="surface">
      <PortalHost>
        <Select.Root
          onOpenChange={(next, details) => {
            calls.open(next, details);
            if (next && filterOnOpen) setTimeout(() => setFiltered(true), 0);
          }}
          onOpenChangeComplete={(next) => {
            if (!next) setFiltered(false);
          }}
          onValueChange={calls.value}
        >
          <Select.Trigger testID="trigger" ref={calls.triggerRef}>
            Toggle
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner testID="positioner">
              <Select.Popup testID="popup">
                {dynamicItems.map((label, index) =>
                  filtered && index >= 1 && index <= 3 ? null : (
                    <Select.Item
                      key={label}
                      testID={label}
                      className={(state) => {
                        calls.itemState.set(label, state);
                        return undefined;
                      }}
                    >
                      {label}
                    </Select.Item>
                  ),
                )}
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      </PortalHost>
    </View>
  );
}

function inlineToolbarCase(id: string) {
  return id === "popup-49" || id.startsWith("control-inline-toolbar-");
}

function Fixture({ id, calls }: { id: string; calls: ReturnType<typeof callbacks> }) {
  const inToolbar = inlineToolbarCase(id);
  const boundary = id === "popup-96";
  const listViewport = id === "control-list-viewport";
  const hoverExit = id === "root-7019" || id === "control-outside-focus";
  const dragSelection = id.includes("item-956");
  const hoverDisabled = id === "root-7195" || listViewport;
  const disabledItem = id === "item-220" || id === "item-281";
  const selectedOnReopen = id.includes("item-493");
  const itemCase = id.startsWith("item-") || selectedOnReopen || dragSelection;
  const fieldCase = id.replace(/-form$/, "");
  const fieldFocus =
    fieldCases.some(([caseId]) => caseId === fieldCase) || id === "control-field-closed-blur";
  const validation = id === "root-4399" || id === "root-4447" || id === "root-4533";
  const nested = id === "root-2906";
  const multipleAnchor = multipleAnchorCase(id);
  const multiple = id === "root-6198" || id === "control-refresh-hover" || multipleAnchor;
  const [disabled, setDisabled] = React.useState(
    ["root-3120", "root-3150", "disabled-trigger-217"].includes(id),
  );
  const [controlled, setControlled] = React.useState<string | null>("b");
  const values =
    id === "root-6488"
      ? ["a", "b", "c", "d"]
      : itemCase || nested
        ? id === "item-152" || selectedOnReopen || dragSelection
          ? ["one", "two", "three"]
          : ["one", "two"]
        : fieldCase === "control-field-keyboard"
          ? ["1", "2"]
          : fieldFocus || id === "root-4447" || id === "root-4533"
            ? ["1"]
            : validation
              ? ["1", "2"]
              : id === "trigger-72"
                ? ["a"]
                : boundary || multiple || hoverExit || hoverDisabled || id === "root-7419"
                  ? ["a", "b", "c"]
                  : ["a", "b"];
  const rows = values.map((value) => (
    <Select.Item
      testID={value}
      key={value}
      value={value}
      disabled={disabledItem && value === "two"}
      className={(state) => {
        calls.itemState.set(value, state);
        return undefined;
      }}
    >
      {validation || fieldFocus ? `Option ${value}` : value}
    </Select.Item>
  ));
  const positioner = (
    <Select.Positioner
      testID="positioner"
      className={(state) => {
        calls.positionerSide = state.side;
        return undefined;
      }}
      alignItemWithTrigger={id === "trigger-72" || id === "root-7419" ? false : undefined}
    >
      <Select.Popup
        testID="popup"
        finalFocus={id === "popup-1734" || id === "control-pointer" ? calls.finalFocus : undefined}
        onKeyDown={
          id === "control-inline-toolbar-veto"
            ? (event) => {
                calls.popupKey(event);
                if (event.nativeEvent.key === "Escape") event.preventDefault();
              }
            : listViewport
              ? calls.popupKey
              : undefined
        }
      >
        {boundary ? (
          <>
            <Pressable testID="select-all" onPress={calls.neighbor}>
              <Text>Select all</Text>
            </Pressable>
            <Select.List testID="list">{rows}</Select.List>
          </>
        ) : listViewport ? (
          <Select.List testID="list" onKeyDown={calls.listKey}>
            {rows}
          </Select.List>
        ) : (
          rows
        )}
      </Select.Popup>
    </Select.Positioner>
  );
  const select = (
    <Select.Root<string, boolean>
      defaultValue={
        inToolbar || boundary || id === "trigger-29"
          ? "a"
          : id === "root-3120" ||
              id === "root-3150" ||
              id === "root-3202" ||
              id === "disabled-trigger-217"
            ? "b"
            : undefined
      }
      defaultOpen={id.startsWith("trigger-") || hoverDisabled}
      disabled={id !== "disabled-trigger-217" && disabled}
      readOnly={id === "root-3202"}
      required={id === "root-4399"}
      modal={nested ? false : undefined}
      highlightItemOnHover={hoverDisabled || dragSelection ? false : undefined}
      {...(dragSelection
        ? { multiple: true }
        : multipleAnchor
          ? {
              multiple: true,
              defaultValue:
                id === "control-multiple-mouse-empty"
                  ? []
                  : id === "control-multiple-mouse-order"
                    ? ["c", "b"]
                    : ["b", "c"],
            }
          : multiple
            ? { multiple: true, value: ["a"] }
            : id === "root-7419"
              ? { value: controlled }
              : {})}
      onValueChange={(value, details) => {
        calls.value(value, details);
        if (id === "root-7419" && (value == null || typeof value === "string"))
          setControlled(value);
      }}
      onOpenChange={(open, details) => {
        if (
          (open && fieldCase === "control-field-veto-open") ||
          (!open && details.reason === "focus-out" && fieldCase === "control-field-veto-close")
        ) {
          details.cancel();
        }
        calls.open(open, details);
      }}
      onItemHighlighted={calls.highlight}
    >
      {inToolbar ? (
        <Toolbar.Button render={<Select.Trigger testID="trigger" />}>
          <Select.Value testID="value" />
        </Toolbar.Button>
      ) : (
        <Select.Trigger
          testID="trigger"
          ref={calls.triggerRef}
          disabled={id === "disabled-trigger-217" ? disabled : undefined}
          className={(state) => {
            calls.triggerState = state;
            return undefined;
          }}
        >
          {id === "popup-1734"
            ? "Open"
            : !fieldFocus && (
                <Select.Value testID="value" placeholder={nested ? "Pick one" : undefined} />
              )}
        </Select.Trigger>
      )}
      {inToolbar ? positioner : <Select.Portal>{positioner}</Select.Portal>}
    </Select.Root>
  );
  const field = (
    <Field.Root
      name={id.endsWith("-form") ? "choice" : undefined}
      testID={fieldFocus ? "field" : undefined}
      className={
        fieldFocus
          ? (state) => {
              calls.fieldState = state;
              return undefined;
            }
          : undefined
      }
      validationMode={id === "root-4399" ? "onSubmit" : id === "root-4447" ? "onChange" : "onBlur"}
      validate={(value) => {
        calls.validate(value);
        return fieldFocus || value === (id === "root-4399" ? "2" : "1") ? "error" : null;
      }}
    >
      {select}
      {(id === "root-4533" || fieldFocus) && <Field.Error testID="error" />}
    </Field.Root>
  );
  let content = select;
  if (id === "control-ordinary-toolbar") {
    content = (
      <Toolbar.Root testID="toolbar" onKeyDown={calls.toolbarKey}>
        <Toolbar.Button testID="trigger">First</Toolbar.Button>
        <Toolbar.Button testID="next">Next</Toolbar.Button>
      </Toolbar.Root>
    );
  } else if (id === "root-4399") {
    content = (
      <Form>
        {field}
        <Button type="submit" testID="submit">
          submit
        </Button>
      </Form>
    );
  } else if (validation || fieldFocus) {
    content = id.endsWith("-form") ? <Form>{field}</Form> : field;
  } else if (nested) {
    content = (
      <Popover.Root defaultOpen>
        <Popover.Trigger>Open popover</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner>
            <Popover.Popup testID="parent-popup">{select}</Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    );
  } else if (inToolbar) {
    content = (
      <Toolbar.Root testID="toolbar" onKeyDown={calls.toolbarKey}>
        {select}
        <Toolbar.Button testID="next" onPress={calls.neighbor}>
          Next
        </Toolbar.Button>
      </Toolbar.Root>
    );
  }
  if (id === "control-inline-toolbar-parent") {
    content = (
      <Popover.Root defaultOpen onOpenChange={calls.parentOpen}>
        <Popover.Trigger>Open parent</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner>
            <Popover.Popup testID="parent-popup">{content}</Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    );
  }
  return (
    <View testID="surface">
      <PortalHost>
        {[
          "root-3120",
          "root-3202",
          "control-inline-toolbar-tab",
          "control-trigger-public-focus",
          "item-220",
          "item-281",
        ].includes(id) && (
          <Pressable testID="before" onPress={calls.neighbor}>
            <Text>Before</Text>
          </Pressable>
        )}
        {(id === "root-3150" || id === "disabled-trigger-217") && (
          <Button testID="toggle" onPress={() => setDisabled(!disabled)}>
            toggle
          </Button>
        )}
        {id === "root-7419" && (
          <Button testID="clear" onPress={() => setControlled(null)}>
            Clear
          </Button>
        )}
        {content}
        {(fieldFocus ||
          [
            "root-3120",
            "root-3150",
            "disabled-trigger-217",
            "root-3202",
            "root-7019",
            "root-7195",
            "control-outside-focus",
            "control-refresh-hover",
            "root-4533",
          ].includes(id)) && (
          <Pressable testID="outside" onPress={calls.neighbor}>
            <Text>Outside</Text>
          </Pressable>
        )}
      </PortalHost>
    </View>
  );
}

const exchange = process.env.RNBASE_SELECT_FOCUS_EXCHANGE!;
const filter = new RegExp(process.env.RNBASE_SELECT_FOCUS_FILTER ?? ".");
const selected = cases.filter(([id]) => filter.test(id));
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
type Node = NonNullable<ReturnType<typeof find>>;
function hostText(node: Node | undefined): string {
  return node ? String(node.props?.text ?? "") + node.children.map(hostText).join("") : "";
}
type Projection = {
  tag: number;
  name: string;
  props: Record<string, unknown>;
  children: Projection[];
};
type NativeEvent = {
  tag: number;
  type: string;
  payload: {
    key?: string;
    focusedTag?: number;
    pointerType?: string;
    buttons?: number;
    button?: number;
    pointerId?: number;
    timestamp?: number;
    clientX?: number;
    clientY?: number;
    relatedTarget?: number;
    rnbaseToolbarKey?: boolean;
    rnbaseToolbarFocusFallback?: boolean;
  };
};
type Frame = {
  focus: number;
  hit: number;
  mouseInput?: {
    action: string;
    source: number;
    buttons: number;
    downTime: number;
    x: number;
    y: number;
  }[];
  before: number;
  beforeCommands: number;
  targetEnabled?: boolean;
  targetFocusable?: boolean;
  targetClass?: string;
  targetDescendantFocusability?: number;
  focusAccepted?: boolean;
  focusTimeline?: [string, number, number][];
  rejectedCommands: { tag: number; name: string; error: string }[];
  focusClickable?: boolean;
  focusRole?: string;
  focusIdentity?: number;
  genericKeys?: boolean;
  imperativeFocus?: boolean;
  imperativeEvents?: boolean;
  keyInput?: {
    action: number;
    source: number;
    keyCode: number;
    downTime: number;
    canceled: boolean;
  };
  accessibility?: Record<number, { identity: number; contentInvalid: boolean; enabled: boolean }>;
  observedHosts?: Record<
    number,
    { identity: number; nativeClass: string; attached: boolean; shown: boolean; selected?: boolean }
  >;
  triggerBounds?: [number, number, number, number];
  events: NativeEvent[];
};
const hosts = new Set([
  "RCTView",
  "AndroidTextInput",
  "RCTScrollView",
  "RCTScrollContentView",
  "RnbaseHardwareKeyScope",
  "RnbaseDisabledFocusRegistration",
  "RnbaseToolbarFocus",
]);
const props = new Set([
  "testID",
  "nativeID",
  "focusable",
  "accessible",
  "accessibilityRole",
  "role",
  "accessibilityState",
  "importantForAccessibility",
  "display",
  "pointerEvents",
  "toolbarFocus",
  "targetTag",
  "targetDisabled",
  "inputTag",
  "buttonActivation",
  "viewContentInvalid",
  "keyBindings",
  "menuBindings",
  "menuTrigger",
  "dialogKeyboardMode",
  "menuTabAnchor",
  "popoverFocusTag",
  "popupViewFocus",
  "popupArrowRoots",
  "popupEscapeRoots",
  "popoverTabBindings",
  "retainedExitTabAnchor",
  "popupTabBindings",
  "onClick",
  "onPointerDown",
  "onPointerDownCapture",
  "onPointerUp",
  "onPointerUpCapture",
  "onPointerEnter",
  "onPointerLeave",
  "onPointerMove",
]);
const commands = new Set([
  "focus",
  "blur",
  "focusTarget",
  "focusMenuTarget",
  "focusPopupView",
  "focusPopoverTarget",
  "focusDialogTarget",
  "focusToolbarItem",
  "focusToolbarItemFromKeyboard",
]);

function write(name: string, value: unknown) {
  const file = join(exchange, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}
async function settle(ms = 20) {
  await React.act(async () => new Promise((resolve) => setTimeout(resolve, ms)));
}
async function read(name: string, timeout: number): Promise<Frame> {
  const file = join(exchange, name + ".json");
  const deadline = Date.now() + timeout;
  while (!existsSync(file) && Date.now() < deadline) await settle(10);
  if (!existsSync(file)) throw new Error(`Android did not respond to ${name}`);
  return JSON.parse(readFileSync(file, "utf8"));
}

beforeAll(() => {
  if (exchange) write("scenarios", { ids: selected.map(([id]) => id) });
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  triggerBounds = undefined;
});

(exchange ? test : test.skip).each(selected)("%s %s", async (id, title) => {
  const calls = callbacks();
  const multipleAnchor = multipleAnchorCase(id);
  const controlledRemoval = controlledRemovalCase(id);
  const popupInstant = popupInstantCase(id);
  const inlineToolbar = inlineToolbarCase(id);
  const toolbarControl = inlineToolbar || id === "control-ordinary-toolbar";
  const fieldCase = id.replace(/-form$/, "");
  const dynamic = id.includes("4768");
  const traceValidity = ["root-4399", "root-4447", "root-4533"].includes(id);
  const tracedField =
    fieldCases.some(([caseId]) => caseId === fieldCase) || id === "control-field-closed-blur";
  const itemKeyboard = [
    "item-152",
    "item-191",
    "item-220",
    "item-281",
    "control-trigger-public-focus",
  ].includes(id);
  const disabledTrigger = id === "disabled-trigger-217";
  const traceIdentities =
    disabledTrigger ||
    dynamic ||
    itemKeyboard ||
    multipleAnchor ||
    controlledRemoval ||
    popupInstant ||
    toolbarControl ||
    tracedField;
  const traceMouse = multipleAnchor || popupInstant || id.includes("item-956") || tracedField;
  const observedIds = disabledTrigger
    ? ["toggle", "trigger", "outside"]
    : dynamic
      ? ["trigger", "popup", ...dynamicItems]
      : controlledRemoval
        ? ["trigger", "popup", "list", "alice", "bob", "carol", "dave", "a", "b", "c"]
        : toolbarControl
          ? ["toolbar", "trigger", "popup", "a", "b", "next"]
          : tracedField
            ? ["trigger", "popup", "1", "2", "outside"]
            : itemKeyboard
              ? ["before", "trigger", "popup", "one", "two", "three"]
              : ["trigger", "popup", "a", "b", "c", "d"];
  let step = 0;
  let nodes = new Map<number, Node>();
  const observedTags = new Set<number>();
  const trace: unknown[] = [];
  const failures: string[] = [];
  const check = (assertion: () => void) => {
    try {
      assertion();
    } catch (error) {
      failures.push(`After packet ${step - 1}: ${String(error)}`);
    }
  };
  async function packet(action?: string, testID?: string, key?: string, mouseOffsetY?: number) {
    const timeout = step === 0 ? 150_000 : 40_000;
    const prefix = id + "-" + step++;
    const previous = nodes;
    nodes = new Map();
    function project(node: Node): Projection {
      nodes.set(node.tag, node);
      return {
        tag: node.tag,
        name: node.name,
        props: Object.fromEntries(
          Object.entries(node.props ?? {}).filter(([prop]) => props.has(prop)),
        ),
        children: node.children.filter((child) => hosts.has(child.name)).map(project),
      };
    }
    const tree = project(find("surface")!);
    const nativeCommands = fabric.dispatchCommand.mock.calls
      .filter(([, command]) => commands.has(command))
      .map(([node, name, args]) => ({ tag: node.tag, name, args }));
    fabric.dispatchCommand.mockClear();
    const target = testID ? find(testID)?.tag : undefined;
    if (traceIdentities) {
      for (const id of observedIds) {
        const tag = find(id)?.tag;
        if (tag !== undefined) observedTags.add(tag);
      }
    }
    const withheldPopupTag =
      popupInstant && process.env.RNBASE_SELECT_INSTANT_WITHHOLD_MOUSE_FOCUS === "1"
        ? find("popup")?.tag
        : undefined;
    const withheldOptionTag =
      id === "popup-49" && process.env.RNBASE_SELECT_INLINE_WITHHOLD_FOCUS === "1"
        ? find("a")?.tag
        : undefined;
    const withheld = nativeCommands.filter(
      ({ tag, args }) =>
        (withheldPopupTag !== undefined &&
          (tag === withheldPopupTag || args[0] === withheldPopupTag)) ||
        (withheldOptionTag !== undefined &&
          (tag === withheldOptionTag || args[0] === withheldOptionTag)),
    );
    const applied =
      id === "control-withhold-focus"
        ? []
        : nativeCommands.filter((command) => !withheld.includes(command));
    write(prefix + "-send", {
      tree,
      commands: applied,
      action,
      target,
      key,
      mouseOffsetY,
      trigger: find("trigger")?.tag,
      ...(traceValidity && { observeAccessibility: [find("trigger")!.tag] }),
      ...(traceIdentities && { observeHosts: [...observedTags] }),
    });
    const frame = await read(prefix + "-receive", timeout);
    if (!id.startsWith("trigger-")) triggerBounds = frame.triggerBounds ?? triggerBounds;
    await fabric.dispatchBatch(
      frame.events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag) ?? previous.get(tag);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    await settle();
    const name = (tag: number) =>
      nodes.get(tag)?.props?.testID ?? previous.get(tag)?.props?.testID ?? tag;
    const result = {
      action,
      testID,
      key,
      beforeCommands: name(frame.beforeCommands),
      before: name(frame.before),
      focus: name(frame.focus),
      ...(traceValidity && { triggerNode: frame.accessibility?.[find("trigger")!.tag] }),
      ...(traceMouse && { hit: name(frame.hit), mouseInput: frame.mouseInput }),
      ...(traceIdentities && {
        focusTag: frame.focus,
        focusIdentity: frame.focusIdentity,
        genericKeys: frame.genericKeys,
        imperativeFocus: frame.imperativeFocus,
        imperativeEvents: frame.imperativeEvents,
        triggerBounds: frame.triggerBounds,
        keyInput: frame.keyInput,
        observedHosts: Object.fromEntries(
          Object.entries(frame.observedHosts ?? {})
            .filter(([tag]) => nodes.has(Number(tag)))
            .map(([tag, host]) => [name(Number(tag)), { tag: Number(tag), ...host }]),
        ),
        selected: [...calls.itemState].flatMap(([value, state]) =>
          find(value) && state.selected ? [value] : [],
        ),
      }),
      ...(controlledRemoval && {
        triggerText: hostText(find("trigger")),
        controlledValue: hostText(find("controlled-value")),
        open: find("trigger")?.props?.accessibilityState?.expanded === true,
        detachedTags: Object.entries(frame.observedHosts ?? {})
          .filter(([, host]) => !host.attached)
          .map(([tag]) => Number(tag)),
      }),
      ...(popupInstant && {
        triggerText: hostText(find("trigger")),
        open: find("trigger")?.props?.accessibilityState?.expanded === true,
        lifecycleCount: calls.lifecycle.length,
        withheld,
      }),
      ...(toolbarControl && {
        open: find("trigger")?.props?.accessibilityState?.expanded === true,
        withheld,
      }),
      targetEnabled: frame.targetEnabled,
      targetFocusable: frame.targetFocusable,
      targetClass: frame.targetClass,
      targetDescendantFocusability: frame.targetDescendantFocusability,
      focusAccepted: frame.focusAccepted,
      focusTimeline: frame.focusTimeline?.map(([phase, from, to]) => [phase, name(from), name(to)]),
      focusClickable: frame.focusClickable,
      focusRole: frame.focusRole,
      rejectedCommands: frame.rejectedCommands.map(({ tag, ...entry }) => ({
        ...entry,
        target: name(tag),
      })),
      events: frame.events.map(({ tag, type, payload }) => ({
        target: name(tag),
        type,
        key: payload.key,
        focusedTarget: payload.focusedTag == null ? undefined : name(payload.focusedTag),
        pointerType: payload.pointerType,
        ...(traceMouse && { buttons: payload.buttons }),
        button: payload.button,
        pointerId: payload.pointerId,
        timestamp: payload.timestamp,
        clientX: payload.clientX,
        clientY: payload.clientY,
        relatedTarget: payload.relatedTarget == null ? undefined : name(payload.relatedTarget),
        ...(toolbarControl && { toolbarKey: payload.rnbaseToolbarKey }),
        ...(toolbarControl && { toolbarFocusFallback: payload.rnbaseToolbarFocusFallback }),
      })),
      commands: nativeCommands.map(({ tag, name: command, args }) => {
        const toolbarNavigation = command === "focusToolbarItemFromKeyboard";
        const destination = args[toolbarNavigation ? 1 : 0];
        return {
          target: name(tag),
          command,
          destination: typeof destination === "number" ? name(destination) : name(tag),
          ...(toolbarNavigation && { source: name(args[0] as number) }),
        };
      }),
      highlighted: [...calls.itemState].flatMap(([value, state]) =>
        find(value) && state.highlighted ? [value] : [],
      ),
      field: tracedField
        ? {
            focused: calls.fieldState.focused === true,
            touched: calls.fieldState.touched === true,
            invalid: calls.fieldState.valid === false,
            triggerFocused: calls.triggerState.focused === true,
            triggerTouched: calls.triggerState.touched === true,
            triggerInvalid: calls.triggerState.valid === false,
            errorShown: Boolean(find("error")),
            validations: calls.validate.mock.calls.length,
            open: find("trigger")?.props?.accessibilityState?.expanded === true,
          }
        : undefined,
    };
    trace.push(result);
    return result;
  }
  async function key(value: string) {
    const down = await packet("key-down", undefined, value);
    const up = await packet("key-up", undefined, value);
    return { down, up, after: await packet() };
  }
  async function toolbarRight() {
    const trigger = find("trigger")?.tag;
    const next = find("next")?.tag;
    check(() => {
      expect(find("toolbar")?.name).toBe("RnbaseToolbarFocus");
      expect(find("toolbar")?.props).toMatchObject({
        toolbarFocus: { active: trigger, tags: expect.arrayContaining([trigger, next]) },
      });
    });
    const arrow = await key("ArrowRight");
    check(() => {
      expect(arrow.down.before).toBe("trigger");
      expect(arrow.down.keyInput).toMatchObject({ action: 0, keyCode: 22, source: 257 });
      expect(arrow.up.keyInput).toEqual({ ...arrow.down.keyInput, action: 1 });
      expect(arrow.down.events.filter(({ type }) => type === "topKeyDown")).toEqual([
        expect.objectContaining({
          type: "topKeyDown",
          target: "trigger",
          toolbarKey: true,
          ...(toolbarManager !== "baseline" && { toolbarFocusFallback: defaultFlags }),
        }),
      ]);
      const commands = [...arrow.up.commands, ...arrow.after.commands].filter(
        ({ command }) => command === "focusToolbarItemFromKeyboard",
      );
      expect(commands).toEqual(
        defaultFlags && toolbarManager == null
          ? [
              {
                command: "focusToolbarItemFromKeyboard",
                target: "toolbar",
                source: "trigger",
                destination: "next",
              },
            ]
          : [],
      );
      expect(arrow.up.rejectedCommands).toEqual([]);
      expect(arrow.after.rejectedCommands).toEqual([]);
      const destination = defaultFlags && toolbarManager === "legacy" ? "trigger" : "next";
      expect(arrow.after.focusIdentity).toBe(arrow.after.observedHosts?.[destination]?.identity);
      expect(arrow.after.observedHosts?.[destination]?.identity).toEqual(expect.any(Number));
    });
    expectFocus(arrow.after, defaultFlags && toolbarManager === "legacy" ? "trigger" : "next");
  }
  async function click(testID: string) {
    const down = await packet("mouse-down", testID);
    const release = await packet("mouse-up", testID);
    return { ...(await packet()), down, release };
  }
  const isOpen = () => find("trigger")?.props?.accessibilityState?.expanded;
  const highlighted = (value: string) =>
    Boolean(find(value) && calls.itemState.get(value)?.highlighted);
  const opened = () => calls.open.mock.calls.map(([open, details]) => [open, details.reason]);
  const values = () => calls.value.mock.calls.map(([value]) => value);
  const invalid = () => {
    const state = find("trigger")?.props?.accessibilityState;
    const reported = state && "invalid" in state ? state.invalid : undefined;
    return reported ?? calls.triggerState.valid === false;
  };
  let originalTriggerIdentity: number | undefined;
  async function expectTriggerValidity(expected: boolean) {
    const { triggerNode } = await packet();
    originalTriggerIdentity ??= triggerNode?.identity;
    check(() => {
      expect(invalid()).toBe(expected);
      expect(triggerNode).toMatchObject({
        identity: originalTriggerIdentity,
        enabled: true,
        contentInvalid: expected,
      });
    });
  }
  const expectFocus = (frame: { focus: unknown }, name: string) =>
    check(() => expect(frame.focus).toBe(name));

  write(id + "-plan", {
    horizontal: toolbarControl,
    selectReplay: true,
    tracePopupFocus:
      disabledTrigger ||
      dynamic ||
      itemKeyboard ||
      traceMouse ||
      controlledRemoval ||
      toolbarControl,
    traceSelectSelection: traceIdentities,
    traceSelectFieldFocus: tracedField,
  });
  try {
    const tree = dynamic ? (
      <DynamicItems filterOnOpen={id === "root-4768"} calls={calls} />
    ) : popupInstant ? (
      <PopupInstant id={id} calls={calls} />
    ) : controlledRemoval ? (
      <ControlledRemoval id={id} calls={calls} />
    ) : (
      <Fixture id={id} calls={calls} />
    );
    await React.act(async () => fabric.renderer.render(tree, surface, null, true));
    await packet();

    if (dynamic) {
      await React.act(async () => calls.triggerRef.current!.focus());
      expectFocus(await packet(), "trigger");
      check(() => expect(opened()).toEqual([]));
      const opening = await key("ArrowDown");
      const first = opening.after;
      expectFocus(first, "Add to Library");
      const filtered = id === "root-4768";
      const expected = filtered
        ? ["Favorite", "Share", "Share"]
        : ["Add to Playlist", "Play Next", "Play Last"];
      check(() => {
        expect(opened()).toEqual([[true, "list-navigation"]]);
        expect(dynamicItems.filter((label) => find(label))).toEqual(
          filtered ? ["Add to Library", "Favorite", "Share"] : dynamicItems,
        );
      });
      let source = "Add to Library";
      for (const label of expected) {
        const arrow = await key("ArrowDown");
        check(() => {
          expect(arrow.down.before).toBe(source);
          expect(arrow.down.keyInput).toMatchObject({ action: 0, keyCode: 20, source: 257 });
          expect(arrow.up.keyInput).toMatchObject({
            action: 1,
            keyCode: 20,
            downTime: arrow.down.keyInput?.downTime,
          });
          expect(arrow.after.focus).toBe(label);
          expect(arrow.after.focusIdentity).toBe(first.observedHosts?.[label]?.identity);
          expect(arrow.after.highlighted).toEqual([label]);
        });
        source = label;
      }
      check(() => expect(calls.value).not.toHaveBeenCalled());
    } else if (popupInstant) {
      const firstOpenRender = (start: number) =>
        calls.lifecycle.slice(start).find((event) => event.type === "popup" && event.open);
      const mouse = async (target: string) => {
        const frames = await click(target);
        check(() => {
          expect(frames.down.hit).toBe(target);
          expect(frames.release.hit).toBe(target);
          expect(frames.down.mouseInput?.map(({ action, buttons }) => [action, buttons])).toEqual([
            ["ACTION_DOWN", 1],
          ]);
          expect(
            frames.release.mouseInput?.map(({ action, buttons }) => [action, buttons]),
          ).toEqual([["ACTION_UP", 0]]);
        });
        return frames;
      };
      if (id === "popup-1835") {
        expectFocus(await packet("focus", "trigger"), "trigger");
        const openedWithKey = await key("Enter");
        expectFocus(openedWithKey.after, "a");
        check(() => {
          expect(openedWithKey.after.open).toBe(true);
          expect(firstOpenRender(0)).toMatchObject({ instant: "click" });
          expect(calls.positionerInstant).toBe("click");
          expect(opened()).toEqual([[true, "trigger-press"]]);
        });
      } else {
        const firstOpen = await mouse("trigger");
        expectFocus(firstOpen, "popup");
        check(() => {
          expect(firstOpen.open).toBe(true);
          expect(firstOpen.observedHosts?.popup).toMatchObject({
            attached: true,
            shown: true,
            identity: firstOpen.focusIdentity,
            tag: firstOpen.focusTag,
            nativeClass: "ReactScrollView",
          });
          expect(firstOpenRender(0)).toMatchObject({ instant: null });
          expect(opened()).toEqual([[true, "trigger-press"]]);
        });
        if (id === "popup-1848") expectFocus((await key("ArrowDown")).after, "a");
        const beforeClose = calls.lifecycle.length;
        const closing =
          id === "popup-1864"
            ? await mouse("a")
            : await key(id === "popup-1848" ? "Enter" : "Escape");
        const selecting = id === "popup-1848" || id === "popup-1864";
        const reason = selecting ? "item-press" : "escape-key";
        const instant = id === "popup-1848" ? "click" : selecting ? null : "dismiss";
        const release = "up" in closing ? closing.up : closing.release;
        check(() => {
          expect(closing.down.before).toBe(id === "popup-1848" ? "a" : "popup");
          expect(closing.down.open).toBe(true);
          expect(closing.down.lifecycleCount).toBe(beforeClose);
          expect(release.open).toBe(false);
          if (id === "popup-1848") {
            expect(release.events.filter(({ type }) => type === "topClick")).toEqual([
              expect.objectContaining({ target: "a", pointerType: undefined }),
            ]);
          }
        });
        const updates = calls.lifecycle.slice(beforeClose);
        const request = updates.findIndex((event) => event.type === "open" && !event.open);
        const render = updates.findIndex((event) => event.type === "popup" && !event.open);
        const complete = updates.findIndex((event) => event.type === "complete" && !event.open);
        check(() => expect(updates[render]).toMatchObject({ instant }));
        check(() => {
          expect(request).toBeGreaterThanOrEqual(0);
          expect(render).toBeGreaterThan(request);
          expect(complete).toBeGreaterThan(request);
          if (id !== "popup-1904") expect(complete).toBeGreaterThan(render);
          expect(opened()).toEqual([
            [true, "trigger-press"],
            [false, reason],
          ]);
          expect(values()).toEqual(selecting ? ["a"] : []);
          if (selecting) {
            expect(updates[0]).toEqual({ type: "value", value: "a", reason });
            expect(calls.value.mock.calls[0]?.[1].event).toBe(calls.open.mock.calls[1]?.[1].event);
          }
        });
        const closed = "after" in closing ? closing.after : closing;
        check(() => {
          expect(closed.open).toBe(false);
          expect(closed.triggerText).toBe(selecting ? "a" : "");
        });
        expectFocus(closed, "trigger");
        if (id === "popup-1904") {
          check(() => expect(closed.observedHosts?.popup?.shown ?? false).toBe(false));
          const reopening = calls.lifecycle.length;
          const reopened = await mouse("external-open");
          expectFocus(reopened, "popup");
          check(() => {
            expect(reopened.open).toBe(true);
            expect(reopened.observedHosts?.popup).toMatchObject({ attached: true, shown: true });
            expect(firstOpenRender(reopening)).toMatchObject({ instant: null });
            expect(calls.lifecycle[reopening]).toEqual({ type: "external-open" });
            expect(opened()).toEqual([
              [true, "trigger-press"],
              [false, "escape-key"],
            ]);
            expect(calls.lifecycle.filter(({ type }) => type === "complete")).toEqual([
              { type: "complete", open: true },
              { type: "complete", open: false },
              { type: "complete", open: true },
            ]);
          });
        }
      }
    } else if (controlledRemoval) {
      const activate = async (id: string) => {
        const click = await packet("activate", id);
        check(() =>
          expect(click.events.filter(({ type }) => type === "topClick")).toEqual([
            expect.objectContaining({ target: id }),
          ]),
        );
        return packet();
      };
      const attached = (
        before: Awaited<ReturnType<typeof packet>>,
        after: Awaited<ReturnType<typeof packet>>,
        surviving: string[],
      ) =>
        check(() => {
          for (const id of surviving) {
            const initial = before.observedHosts?.[id];
            expect(initial).toMatchObject({
              attached: true,
              nativeClass: expect.any(String),
              identity: expect.any(Number),
            });
            expect(after.observedHosts?.[id]).toMatchObject({
              attached: true,
              identity: initial?.identity,
              tag: initial?.tag,
            });
          }
        });
      if (!id.startsWith("root-644-")) {
        expectFocus(await packet("focus", "trigger"), "trigger");
        const selected = (await key("ArrowDown")).after;
        check(() => {
          expect(selected.controlledValue).toBe("a");
          expect(selected.selected).toEqual(["a"]);
          expect(selected.observedHosts?.a?.selected).toBe(true);
          expect(selected.triggerText).toBe("Toggle");
          expect(selected.open).toBe(true);
        });
        const removed = await activate("remove");
        check(() => {
          expect(find("a")).toBeUndefined();
          expect(removed.detachedTags).toContain(selected.observedHosts?.a?.tag);
          expect(removed.controlledValue).toBe("");
          expect(removed.selected).toEqual([]);
          expect(removed.observedHosts?.b?.selected).toBe(false);
          expect(removed.triggerText).toBe("Toggle");
        });
        const restored = await activate("add");
        attached(selected, removed, ["trigger", "popup", "b", "c"]);
        attached(selected, restored, ["trigger", "popup", "b", "c"]);
        check(() => {
          expect(restored.observedHosts?.a).toMatchObject({ attached: true, selected: false });
          expect(restored.observedHosts?.a?.tag).not.toBe(selected.observedHosts?.a?.tag);
          expect(restored.selected).toEqual([]);
          expect(values()).toEqual([null]);
          expect(calls.update.mock.calls).toEqual([["remove"], ["add"]]);
        });
        if (id === "root-4829") {
          check(() => {
            expect(removed.open).toBe(true);
            expect(removed.observedHosts?.b?.shown).toBe(true);
            expect(restored.open).toBe(true);
            expect(restored.observedHosts?.a?.shown).toBe(true);
            expect(opened()).toEqual([[true, "list-navigation"]]);
          });
        } else {
          check(() => {
            expect(removed.open).toBe(false);
            expect(restored.open).toBe(false);
            expect(opened()).toEqual([
              [true, "list-navigation"],
              [false, "outside-press"],
            ]);
          });
        }
      } else {
        const isMultiple = id === "root-644-multiple";
        const ownerValue = (value: string) => (isMultiple ? [value] : value);
        await packet("focus", "alice");
        const before = await packet();
        expectFocus(before, "alice");
        check(() => {
          expect(before.highlighted).toEqual(["alice"]);
          expect(before.selected).toEqual(["dave"]);
          expect(before.observedHosts?.dave?.selected).toBe(true);
          expect(before.triggerText).toBe("dave");
          expect(before.controlledValue).toBe(JSON.stringify(ownerValue("dave")));
          expect(before.focusIdentity).toBe(before.observedHosts?.alice?.identity);
        });

        const after = await activate("update");
        expectFocus(after, "alice");
        attached(before, after, ["trigger", "popup", "list", "alice", "bob"]);
        check(() => {
          expect(after.focusIdentity).toBe(before.focusIdentity);
        });
        check(() => {
          expect(after.highlighted).toEqual(["alice"]);
        });
        check(() => {
          expect(after.selected).toEqual(["bob"]);
          expect(after.observedHosts?.bob?.selected).toBe(true);
          expect(after.observedHosts?.alice?.selected).toBe(false);
          expect(after.triggerText).toBe("bob");
          expect(after.controlledValue).toBe(JSON.stringify(ownerValue("bob")));
          expect(find("carol")).toBeUndefined();
          expect(find("dave")).toBeUndefined();
          expect(after.detachedTags).toEqual(
            expect.arrayContaining([
              before.observedHosts?.carol?.tag,
              before.observedHosts?.dave?.tag,
            ]),
          );
          expect(calls.update.mock.calls).toEqual([["replace"]]);
          expect(calls.controlledCommit.mock.calls).toEqual([
            [["alice", "bob", "carol", "dave"], ownerValue("dave")],
            [["alice", "bob"], ownerValue("bob")],
          ]);
          expect(values()).toEqual([]);
          expect(opened()).toEqual([]);
        });
        const { down, after: navigated } = await key("ArrowDown");
        expectFocus(navigated, "bob");
        attached(before, navigated, ["trigger", "popup", "list", "alice", "bob"]);
        check(() => {
          expect(down.before).toBe("alice");
          expect(navigated.focusIdentity).toBe(before.observedHosts?.bob?.identity);
          expect(navigated.highlighted).toEqual(["bob"]);
          expect(navigated.selected).toEqual(["bob"]);
          expect(navigated.triggerText).toBe("bob");
          expect(values()).toEqual([]);
        });
      }
    } else if (id === "control-trigger-public-focus") {
      expectFocus(await packet("focus", "before"), "before");
      await React.act(async () => calls.triggerRef.current!.focus());
      const focused = await packet();
      const hasManager = process.env.RNBASE_SELECT_INLINE_ESCAPE_MANAGER !== "legacy";
      expectFocus(focused, hasManager || !defaultFlags ? "trigger" : "before");
      check(() => expect(opened()).toEqual([]));
      check(() => expect(values()).toEqual([]));
    } else if (id === "item-152" || id === "item-191") {
      const activation = await packet("activate", "trigger");
      check(() =>
        expect(activation.events).toEqual([
          expect.objectContaining({ type: "topClick", target: "trigger" }),
        ]),
      );
      expectFocus(await packet(), "one");
      check(() => expect(find("popup")?.props).toMatchObject({ role: "list" }));
      expectFocus((await key("ArrowDown")).after, "two");
      if (id === "item-152") {
        expectFocus((await key("ArrowDown")).after, "three");
      } else {
        await key("ArrowDown");
        await key("Enter");
        check(() => expect(calls.value.mock.calls.map(([value]) => value)).toEqual(["two"]));
        check(() => expect(hostText(find("value"))).toBe("two"));
      }
    } else if (id.includes("item-956")) {
      expectFocus(await packet("focus", "trigger"), "trigger");
      const down = await packet("mouse-down", "trigger");
      check(() => expect(down.hit).toBe("trigger"));
      check(() => expect(isOpen()).toBe(true));
      if (id === "item-956") {
        const enter = await packet("mouse-drag", "two", undefined, -8);
        const move = await packet("mouse-drag", "two");
        check(() => expect(enter.hit).toBe("two"));
        check(() => expect(move.hit).toBe("two"));
        check(() => expect((move.mouseInput?.[0].y ?? 0) - (enter.mouseInput?.[0].y ?? 0)).toBe(8));
        check(() =>
          expect(move.events).toContainEqual(
            expect.objectContaining({
              target: "two",
              type: "topPointerMove",
              pointerType: "mouse",
              buttons: 1,
            }),
          ),
        );
        check(() => expect(move.focus).not.toBe("two"));
        check(() => expect(values()).toEqual([]));
        await packet("hold-mouse");
      }
      const release = await packet("mouse-up", "two");
      check(() => expect(release.hit).toBe("two"));
      check(() => expect(release.mouseInput?.[0].downTime).toBe(down.mouseInput?.[0].downTime));
      const after = await packet();
      if (id === "item-956") {
        check(() => expect(values()).toEqual([["two"]]));
        check(() => expect(calls.itemState.get("two")?.selected).toBe(true));
        expectFocus(after, "two");
        expectFocus((await key("ArrowDown")).after, "three");
        check(() => expect(values()).toEqual([["two"]]));
      } else {
        check(() => expect(values()).toEqual([]));
        check(() => expect(calls.itemState.get("two")?.selected).toBe(false));
        check(() => expect(after.focus).not.toBe("two"));
      }
    } else if (id.includes("item-493")) {
      async function openTrigger() {
        if (id === "control-item-493-mouse") return click("trigger");
        if (id === "control-item-493-key") {
          expectFocus(await packet("focus", "trigger"), "trigger");
          return (await key("Enter")).after;
        }
        const activation = await packet("activate", "trigger");
        check(() =>
          expect(activation.events).toEqual([
            expect.objectContaining({ type: "topClick", target: "trigger" }),
          ]),
        );
        return packet();
      }
      await openTrigger();
      check(() => expect(isOpen()).toBe(true));
      const selected = await click("three");
      check(() =>
        expect(selected.release.events).toContainEqual(
          expect.objectContaining({
            type: "topClick",
            target: "three",
          }),
        ),
      );
      check(() => expect(values()).toEqual(["three"]));
      check(() => expect(isOpen()).toBe(false));
      const reopened = await openTrigger();
      check(() => expect(isOpen()).toBe(true));
      expectFocus(reopened, "three");
      check(() => expect(find("three")?.props?.accessibilityState?.selected).toBe(true));
      check(() => expect(values()).toEqual(["three"]));
    } else if (id === "item-220" || id === "item-281") {
      expectFocus(await packet("focus", "before"), "before");
      await React.act(async () => calls.triggerRef.current!.focus());
      expectFocus(await packet(), "trigger");
      check(() => expect(opened()).toEqual([]));
      for (const option of ["one", "two"]) {
        const focused = (await key("ArrowDown")).after;
        expectFocus(focused, option);
        check(() => expect(focused.focusRole).toBe("OPTION"));
        check(() => expect(hostText(find(option))).toBe(option));
      }
      check(() => expect(find("two")?.props?.accessibilityState?.disabled).toBe(true));
      if (id === "item-281") {
        const entered = await key("Enter");
        expectFocus(entered.after, "two");
        check(() => expect(entered.up.events.some(({ type }) => type === "topClick")).toBe(false));
        check(() => expect(calls.value).not.toHaveBeenCalled());
        check(() => expect(hostText(find("value"))).toBe(""));
        check(() => expect(isOpen()).toBe(true));
        expectFocus((await key("ArrowUp")).after, "one");
        const enabled = await key("Enter");
        check(() =>
          expect(enabled.up.events.filter(({ type }) => type === "topClick")).toEqual([
            expect.objectContaining({ target: "one" }),
          ]),
        );
        check(() => expect(calls.value.mock.calls.map(([value]) => value)).toEqual(["one"]));
      }
    } else if (id === "control-inline-toolbar-closed" || id === "control-ordinary-toolbar") {
      expectFocus(await packet("focus", "trigger"), "trigger");
      await toolbarRight();
      check(() => expect(opened()).toEqual([]));
    } else if (inlineToolbar) {
      if (id === "control-inline-toolbar-tab") {
        expectFocus(await packet("focus", "before"), "before");
        expectFocus((await key("Tab")).after, "trigger");
      } else {
        expectFocus(await packet("focus", "trigger"), "trigger");
      }
      const iteration = (await key("Enter")).after;
      expectFocus(iteration, "a");
      check(() => {
        expect(isOpen()).toBe(true);
        expect(iteration.observedHosts?.popup).toMatchObject({
          attached: true,
          shown: true,
          nativeClass: "ReactScrollView",
        });
        expect(iteration.observedHosts?.a).toMatchObject({
          attached: true,
          identity: iteration.focusIdentity,
          tag: iteration.focusTag,
        });
      });
      calls.toolbarKey.mockClear();
      const right = await key("ArrowRight");
      check(() => {
        expect(right.down.focus).not.toBe("next");
        expect(right.up.focus).not.toBe("next");
        expect(right.after.focus).not.toBe("next");
        expect(calls.toolbarKey).not.toHaveBeenCalled();
      });
      if (id !== "popup-49" && id !== "control-inline-toolbar-tab") {
        calls.popupKey.mockClear();
        const escaped = await key("Escape");
        if (id === "control-inline-toolbar-veto") {
          expectFocus(escaped.after, "a");
          check(() => {
            expect(isOpen()).toBe(true);
            expect(calls.popupKey.mock.calls.map(([event]) => event.nativeEvent.key)).toEqual([
              "Escape",
            ]);
            expect(opened()).toEqual([[true, "trigger-press"]]);
          });
        } else {
          expectFocus(escaped.after, "trigger");
          check(() => {
            expect(isOpen()).toBe(false);
            expect(opened()).toEqual([
              [true, "trigger-press"],
              [false, "escape-key"],
            ]);
          });
          if (id === "control-inline-toolbar-parent") {
            check(() => expect(calls.parentOpen).not.toHaveBeenCalled());
            await key("Escape");
            check(() =>
              expect(
                calls.parentOpen.mock.calls.map(([open, details]) => [open, details.reason]),
              ).toEqual([[false, "escape-key"]]),
            );
          } else {
            await toolbarRight();
          }
        }
      }
    } else if (id === "popup-96") {
      expectFocus(await packet("focus", "trigger"), "trigger");
      expectFocus((await key("Enter")).after, "a");
      check(() => expect(highlighted("a")).toBe(true));
      expectFocus(await packet("focus", "select-all"), "select-all");
      check(() => expect(highlighted("a")).toBe(true));
      expectFocus((await key("ArrowDown")).after, "a");
      expectFocus((await key("ArrowDown")).after, "b");
    } else if (id === "popup-1734") {
      expectFocus(await packet("focus", "trigger"), "trigger");
      expectFocus((await key("ArrowDown")).after, "a");
      const activated = await key("Enter");
      expectFocus(activated.after, "trigger");
      check(() => expect(isOpen()).toBe(false));
      check(() => expect(calls.finalFocus.mock.calls).toEqual([["keyboard"]]));
      check(() => expect(calls.open.mock.lastCall?.[1]).toMatchObject({ reason: "item-press" }));
    } else if (id === "control-pointer") {
      await click("trigger");
      check(() => expect(isOpen()).toBe(true));
      await click("a");
      check(() => expect(values()).toEqual(["a"]));
      check(() => expect(calls.finalFocus.mock.calls).toEqual([["mouse"]]));
    } else if (id === "control-withhold-focus") {
      expectFocus(await packet("focus", "trigger"), "trigger");
      const activation = await key("Enter");
      expectFocus(activation.after, "trigger");
      check(() => expect(highlighted("a")).toBe(true));
      check(() =>
        expect(activation.after.commands.map(({ destination }) => destination)).toContain("a"),
      );
    } else if (id.startsWith("trigger-")) {
      check(() => expect(isOpen()).toBe(true));
      check(() => expect(calls.positionerSide).toBe(id === "trigger-29" ? "none" : "bottom"));
      expectFocus(await packet("focus", "trigger"), "trigger");
      await packet();
      check(() => expect(isOpen()).toBe(id === "trigger-72"));
      check(() => expect(opened()).toEqual(id === "trigger-29" ? [[false, "none"]] : []));
    } else if (id === "root-2906") {
      await click("trigger");
      check(() => expect(isOpen()).toBe(true));
      await key("Escape");
      check(() => expect(isOpen()).toBe(false));
      check(() => expect(find("parent-popup")).toBeDefined());
      await key("Escape");
      check(() => expect(find("parent-popup")).toBeUndefined());
    } else if (disabledTrigger) {
      const start = await packet("focus-from-touch", "toggle");
      const original = start.observedHosts?.trigger;
      check(() => {
        expect(original).toMatchObject({
          nativeClass: "ReactViewGroup",
          attached: true,
          shown: true,
        });
        expect(calls.triggerState.disabled).toBe(true);
        expect(find("trigger")?.props?.accessibilityState?.disabled).toBe(true);
      });
      for (const [index, destination] of ["outside", "trigger", "outside"].entries()) {
        expectFocus(await packet("focus-from-touch", "toggle"), "toggle");
        const tab = await key("Tab");
        check(() => {
          expect(tab.down.keyInput).toMatchObject({ action: 0, keyCode: 61, source: 257 });
          expect(tab.up.keyInput).toMatchObject({
            action: 1,
            keyCode: 61,
            source: 257,
            downTime: tab.down.keyInput?.downTime,
          });
          expect(tab.after.focus).toBe(destination);
          expect(tab.after.focusIdentity).toBe(tab.after.observedHosts?.[destination]?.identity);
          expect(tab.after.observedHosts?.trigger).toEqual(original);
          expect(calls.triggerState.disabled).toBe(destination === "outside");
          expect(opened()).toEqual([]);
        });
        if (index < 2) await click("toggle");
      }
    } else if (id === "root-3120" || id === "root-3150") {
      check(() => expect(calls.triggerState.disabled).toBe(true));
      const preceding = id === "root-3150" ? "toggle" : "before";
      expectFocus(await packet("focus", preceding), preceding);
      expectFocus((await key("Tab")).after, "outside");
      await key("Enter");
      check(() => expect(calls.neighbor).toHaveBeenCalledTimes(1));
      await click("trigger");
      check(() => expect(opened()).toEqual([]));
      if (id === "root-3150") {
        const togglePress = await click("toggle");
        check(() => expect(calls.triggerState.disabled).toBe(false));
        if (togglePress.focus !== "toggle") expectFocus((await key("Tab")).after, "toggle");
        expectFocus((await key("Tab")).after, "trigger");
        await click("trigger");
        check(() => expect(opened()).toEqual([[true, "trigger-press"]]));
      }
    } else if (id === "root-3202") {
      check(() => expect(calls.triggerState.readOnly).toBe(true));
      expectFocus(await packet("focus", "before"), "before");
      expectFocus((await key("Tab")).after, "trigger");
    } else if (tracedField && fieldCase !== "control-field-closed-blur") {
      const untouched = {
        focused: true,
        touched: false,
        invalid: false,
        validations: 0,
        triggerFocused: true,
        triggerTouched: false,
        triggerInvalid: false,
        errorShown: false,
      };
      const invalidated = {
        focused: false,
        touched: true,
        invalid: true,
        validations: 1,
        triggerFocused: false,
        triggerTouched: true,
        triggerInvalid: true,
        errorShown: true,
      };
      const start = await packet("focus", "trigger");
      expectFocus(start, "trigger");
      check(() => {
        expect(start.field).toEqual({ ...untouched, open: false });
        expect(start).toMatchObject({
          genericKeys: !defaultFlags,
          imperativeFocus: !defaultFlags,
          imperativeEvents: !defaultFlags,
        });
      });

      const press = await packet("mouse-down", "trigger");
      const openedOnMouseDown = opened();
      const release = await packet("mouse-up", "trigger");
      const openedPopup = await packet();
      check(() => {
        expect(press.hit).toBe("trigger");
        expect(release.hit).toBe("trigger");
        expect(press.events).toContainEqual(
          expect.objectContaining({
            target: "trigger",
            type: "topBlur",
            relatedTarget: undefined,
          }),
        );
        const down = press.events.find(({ type }) => type === "topPointerDown");
        expect(down).toMatchObject({
          target: "trigger",
          pointerType: "mouse",
          button: 0,
          buttons: 1,
          clientX: expect.any(Number),
          clientY: expect.any(Number),
        });
        expect(release.events.filter(({ type }) => type === "topPointerUp")).toEqual([
          expect.objectContaining({
            target: "trigger",
            pointerType: "mouse",
            button: 0,
            buttons: 0,
            clientX: down?.clientX,
            clientY: down?.clientY,
          }),
        ]);
        expect(release.events.filter(({ type }) => type === "topClick")).toEqual([
          expect.objectContaining({ target: "trigger", pointerType: "mouse", button: 0 }),
        ]);
      });
      if (fieldCase === "control-field-veto-open") {
        check(() => expect(openedPopup.field?.open).toBe(false));
        check(() => expect(openedOnMouseDown).toEqual([[true, "trigger-press"]]));
        check(() => expect(opened()).toEqual(openedOnMouseDown));
        check(() => expect(calls.open.mock.calls[0]?.[1].isCanceled).toBe(true));
        check(() => expect(press.field).toEqual({ ...invalidated, open: false }));
        const outside = await packet("focus-from-touch", "outside");
        expectFocus(outside, "outside");
        check(() => expect(outside.focusAccepted).toBe(true));
        check(() =>
          expect(outside.focusTimeline).toEqual([
            ["action", -1, "trigger"],
            ["action", "trigger", "outside"],
          ]),
        );
        check(() =>
          expect(outside.events.map(({ target, type }) => [target, type])).toEqual([
            ["trigger", "topFocus"],
            ["trigger", "topBlur"],
            ["outside", "topFocus"],
          ]),
        );
        const settled = await packet();
        check(() => expect(settled.field).toEqual({ ...invalidated, open: false, validations: 2 }));
      } else {
        check(() => expect(press.field).toEqual({ ...untouched, open: true }));
        check(() => expect(release.field).toEqual({ ...untouched, open: true }));
        expectFocus(release, "1");
        expectFocus(openedPopup, "1");
        check(() => {
          expect(release.focusTimeline).toEqual([
            ["commands", -1, "popup"],
            ["commands", "popup", "1"],
          ]);
          expect(release.rejectedCommands).toEqual([]);
          expect(openedPopup.observedHosts?.popup?.nativeClass).toBe("ReactScrollView");
          expect(openedPopup.observedHosts?.popup?.identity).toBe(
            release.observedHosts?.popup?.identity,
          );
          expect(release.focusIdentity).toBe(release.observedHosts?.["1"]?.identity);
          expect(openedPopup.focusIdentity).toBe(release.focusIdentity);
          expect(openedPopup.field).toEqual({ ...untouched, open: true });
          expect(openedPopup.selected).toEqual([]);
          expect(opened()).toEqual([[true, "trigger-press"]]);
        });

        const direct = await packet("focus", "popup");
        expectFocus(direct, "1");
        check(() => {
          expect(direct.targetClass).toBe("ReactScrollView");
          expect(direct.targetDescendantFocusability).toBe(0x40000); // FOCUS_AFTER_DESCENDANTS
          expect(direct.focusAccepted).toBe(true);
          expect(direct.focusIdentity).toBe(openedPopup.focusIdentity);
          expect(direct.focusTimeline).toEqual([]);
          expect(direct.field).toEqual({ ...untouched, open: true });
        });
        const scrollViewItself = fieldCase === "control-field-popup-self";
        if (scrollViewItself) {
          const forced = await packet("focus-list", "popup");
          expectFocus(forced, "popup");
          check(() => {
            expect(forced.focusAccepted).toBe(true);
            expect(forced.focusIdentity).toBe(openedPopup.observedHosts?.popup?.identity);
          });
          check(() =>
            expect(forced.events.map(({ target, type }) => [target, type])).toEqual([
              ["1", "topBlur"],
              ["popup", "topFocus"],
            ]),
          );
          check(() => expect(forced.field).toEqual({ ...untouched, open: true }));
        }
        if (fieldCase === "control-field-keyboard") {
          for (const [arrow, keyCode, source, destination] of [
            ["ArrowDown", 20, "1", "2"],
            ["ArrowUp", 19, "2", "1"],
          ] as const) {
            const { down, up, after } = await key(arrow);
            expectFocus(down, source);
            expectFocus(up, destination);
            expectFocus(after, destination);
            check(() => {
              expect(down.keyInput).toMatchObject({ action: 0, keyCode, source: 257 });
              expect(up.keyInput).toEqual({ ...down.keyInput, action: 1 });
              expect(down.events).toContainEqual(
                expect.objectContaining({
                  type: "topHardwareKey",
                  key: arrow,
                  focusedTarget: source,
                }),
              );
              expect(up.rejectedCommands).toEqual([]);
              expect(after.focusIdentity).toBe(openedPopup.observedHosts?.[destination]?.identity);
              expect(after.highlighted).toEqual([destination]);
              expect(after.selected).toEqual([]);
              expect(after.field).toEqual({ ...untouched, open: true });
            });
          }
          check(() =>
            expect(
              calls.highlight.mock.calls.map(([value, details]) => [
                value,
                details.reason,
                details.index,
              ]),
            ).toEqual([
              ["1", "none", 0],
              ["2", "keyboard", 1],
              ["1", "keyboard", 0],
            ]),
          );
        }
        if (fieldCase !== "root-4247") {
          const outside = await packet("focus", "outside");
          expectFocus(outside, "outside");
          check(() =>
            expect(outside.events).toEqual(
              expect.arrayContaining([
                expect.objectContaining({
                  target: scrollViewItself ? "popup" : "1",
                  type: "topBlur",
                  relatedTarget: undefined,
                }),
              ]),
            ),
          );
          const settled = await packet();
          const veto = fieldCase === "control-field-veto-close";
          expectFocus(settled, "outside");
          check(() =>
            expect(settled.field).toEqual(
              veto ? { ...untouched, open: true } : { ...invalidated, open: false },
            ),
          );
          check(() =>
            expect(opened()).toEqual([
              [true, "trigger-press"],
              [false, "focus-out"],
            ]),
          );
          check(() => expect(calls.open.mock.calls.at(-1)?.[1].isCanceled).toBe(veto));
        }
      }
    } else if (id === "control-field-closed-blur") {
      expectFocus(await packet("focus", "trigger"), "trigger");
      check(() => expect(calls.validate).not.toHaveBeenCalled());
      expectFocus(await packet("focus", "outside"), "outside");
      await packet();
      check(() => expect(calls.validate).toHaveBeenCalledTimes(1));
      check(() => expect(calls.triggerState.touched).toBe(true));
      check(() => expect(calls.triggerState.focused).toBe(false));
      check(() => expect(invalid()).toBe(true));
      check(() => expect(opened()).toEqual([]));
    } else if (id === "root-4399") {
      await expectTriggerValidity(false);
      await click("submit");
      await expectTriggerValidity(true);
      expectFocus(await packet(), "trigger");
      await key("ArrowDown");
      await key("Enter");
      await expectTriggerValidity(false);
      await click("trigger");
      await key("ArrowDown");
      await key("Enter");
      await expectTriggerValidity(true);
      await click("trigger");
      await key("ArrowUp");
      await key("Enter");
      await expectTriggerValidity(false);
      check(() => expect(values()).toEqual(["1", "2", "1"]));
    } else if (id === "root-4447" || id === "root-4533") {
      await expectTriggerValidity(false);
      await click("trigger");
      expectFocus((await key("ArrowDown")).after, "1");
      await key("Enter");
      check(() => expect(values()).toEqual(["1"]));
      if (id === "root-4533") {
        expectFocus((await key("Tab")).after, "outside");
      }
      await expectTriggerValidity(true);
    } else if (multipleAnchor) {
      const keyboard = id === "control-multiple-keyboard";
      const empty = id === "control-multiple-mouse-empty";
      let opening;
      if (keyboard) {
        expectFocus((await key("Tab")).after, "trigger");
        opening = (await key("ArrowDown")).after;
      } else {
        const down = await packet("mouse-down", "trigger");
        const up = await packet("mouse-up", "trigger");
        check(() => {
          expect(down.hit).toBe("trigger");
          expect(up.hit).toBe("trigger");
          expect(down.mouseInput).toEqual([
            expect.objectContaining({ action: "ACTION_DOWN", source: 8194, buttons: 1 }),
          ]);
          expect(up.mouseInput).toEqual([
            expect.objectContaining({ action: "ACTION_UP", source: 8194, buttons: 0 }),
          ]);
          expect(up.mouseInput?.[0]).toMatchObject({
            x: down.mouseInput?.[0].x,
            y: down.mouseInput?.[0].y,
            downTime: down.mouseInput?.[0].downTime,
          });
          const [left, top, width, height] = down.triggerBounds!;
          expect(down.mouseInput?.[0]).toMatchObject({ x: left + width / 2, y: top + height / 2 });
          expect(up.events.filter(({ type }) => type === "topClick")).toEqual([
            expect.objectContaining({ target: "trigger", pointerType: "mouse", button: 0 }),
          ]);
        });
        opening = await packet();
      }

      const checkKey = (entry: Awaited<ReturnType<typeof key>>, source: string, keyCode: number) =>
        check(() => {
          expect(entry.down.before).toBe(source);
          expect(entry.down.keyInput).toMatchObject({
            action: 0,
            source: 257,
            keyCode,
            canceled: false,
          });
          expect(entry.up.keyInput).toMatchObject({
            action: 1,
            source: 257,
            keyCode,
            downTime: entry.down.keyInput?.downTime,
            canceled: false,
          });
        });
      const checkOption = (frame: typeof opening, option: string, selected: string[]) => {
        expectFocus(frame, option);
        check(() => {
          expect(frame.highlighted).toEqual([option]);
          expect(frame.selected).toEqual(selected);
          const focus = frame.observedHosts?.[option];
          expect(focus).toEqual(
            expect.objectContaining({
              tag: frame.focusTag,
              identity: frame.focusIdentity,
              attached: true,
              shown: true,
              nativeClass: "ReactViewGroup",
            }),
          );
          for (const [value, initial] of Object.entries(opening.observedHosts ?? {})) {
            expect(frame.observedHosts?.[value]).toEqual(
              expect.objectContaining({
                tag: initial.tag,
                identity: initial.identity,
                attached: true,
                ...(["a", "b", "c", "d"].includes(value) && { selected: selected.includes(value) }),
              }),
            );
          }
        });
      };
      check(() => {
        expect(isOpen()).toBe(true);
        expect(opened()).toEqual([[true, keyboard ? "list-navigation" : "trigger-press"]]);
        expect(opening).toMatchObject({
          genericKeys: !defaultFlags,
          imperativeFocus: !defaultFlags,
          imperativeEvents: !defaultFlags,
        });
      });
      if (empty) {
        checkOption(opening, "a", []);
        const down = await key("ArrowDown");
        checkKey(down, "a", 20);
        checkOption(down.after, "b", []);
      } else {
        checkOption(opening, "b", ["b", "c"]);
        if (id === "root-6488") {
          const down = await key("ArrowDown");
          checkKey(down, "b", 20);
          checkOption(down.after, "c", ["b", "c"]);
          const up = await key("ArrowUp");
          checkKey(up, "c", 19);
          checkOption(up.after, "b", ["b", "c"]);
        } else if (id === "root-6529") {
          const enter = await key("Enter");
          checkKey(enter, "b", 66);
          check(() => {
            expect(enter.down.selected).toEqual(["b", "c"]);
            expect(enter.down.events.filter(({ type }) => type === "topClick")).toEqual([]);
            expect(enter.up.events.filter(({ type }) => type === "topClick")).toEqual([
              expect.objectContaining({ target: "b" }),
            ]);
          });
          checkOption(enter.after, "b", ["c"]);
          check(() => expect(values()).toEqual([["c"]]));
          check(() => expect(calls.value.mock.calls[0]?.[1].reason).toBe("item-press"));
          check(() => expect(isOpen()).toBe(true));
          check(() => expect(opened()).toHaveLength(1));
        }
      }
      if (id !== "root-6529") check(() => expect(values()).toEqual([]));
    } else if (id === "root-6198" || id === "control-refresh-hover") {
      await click("trigger");
      await packet("hover", "b");
      for (let index = 0; index < 2; index++) {
        if (index === 1 && id === "control-refresh-hover") await packet("hover", "b");
        const { release } = await click("b");
        const rowEvents = release.events.filter(({ target }) => target === "b");
        const pointerUp = rowEvents.find(({ type }) => type === "topPointerUp");
        const leave = rowEvents.find(({ type }) => type === "topPointerLeave");
        check(() =>
          expect(rowEvents.filter(({ type }) => type === "topClick")).toEqual([
            expect.objectContaining({ pointerType: "mouse" }),
          ]),
        );
        if (index === 1 && id === "root-6198") {
          check(() => expect(leave).toEqual({ ...pointerUp, type: "topPointerLeave" }));
        } else {
          check(() => expect(leave).toBeUndefined());
        }
        check(() => expect(highlighted("b")).toBe(true));
        check(() => expect(calls.itemState.get("a")?.selected).toBe(true));
      }
      check(() =>
        expect(values()).toEqual([
          ["a", "b"],
          ["a", "b"],
        ]),
      );
      if (id === "control-refresh-hover") {
        const left = await packet("hover", "outside");
        check(() =>
          expect(left.events).toContainEqual(
            expect.objectContaining({
              target: "b",
              type: "topPointerLeave",
              pointerType: "mouse",
              button: -1,
            }),
          ),
        );
        await packet();
        check(() => expect(highlighted("b")).toBe(false));
      }
    } else if (id === "root-7019" || id === "control-outside-focus") {
      expectFocus(await packet("focus", "trigger"), "trigger");
      expectFocus((await key("ArrowDown")).after, "a");
      expectFocus((await key("ArrowDown")).after, "b");
      await packet("hover", "c");
      expectFocus(await packet(), "c");
      check(() => expect(highlighted("c")).toBe(true));
      if (id === "control-outside-focus") {
        expectFocus(await packet("focus", "outside"), "outside");
      }
      const left = await packet("hover", "outside");
      check(() =>
        expect(left.events).toContainEqual(
          expect.objectContaining({
            target: "c",
            type: "topPointerLeave",
            pointerType: "mouse",
            button: -1,
          }),
        ),
      );
      const afterLeave = await packet();
      check(() => expect(highlighted("c")).toBe(false));
      if (id === "control-outside-focus") {
        expectFocus(afterLeave, "outside");
        check(() => expect(afterLeave.commands).toEqual([]));
      } else {
        expectFocus(afterLeave, "popup");
        const arrow = await key("ArrowUp");
        expectFocus(arrow.down, "popup");
        check(() =>
          expect(arrow.down.events).toEqual([
            expect.objectContaining({
              type: "topHardwareKey",
              key: "ArrowUp",
              focusedTarget: "popup",
            }),
          ]),
        );
        expectFocus(arrow.up, "c");
        expectFocus(arrow.after, "c");
        await key("Escape");
        check(() => expect(isOpen()).toBe(false));
        check(() =>
          expect(
            calls.highlight.mock.calls.map(([value, details]) => [
              value,
              details.reason,
              details.index,
            ]),
          ).toEqual([
            ["a", "none", 0],
            ["b", "keyboard", 1],
            ["c", "pointer", 2],
            [undefined, "pointer", -1],
            ["c", "keyboard", 2],
            [undefined, "none", -1],
          ]),
        );
      }
    } else if (id === "root-7195") {
      await packet("hover", "a");
      expectFocus(await packet(), "popup");
      check(() => expect(calls.highlight).not.toHaveBeenCalled());
      const arrow = await key("ArrowDown");
      expectFocus(arrow.down, "popup");
      expectFocus(arrow.up, "a");
      expectFocus(arrow.after, "a");
      check(() => expect(highlighted("a")).toBe(true));
      const left = await packet("hover", "outside");
      check(() =>
        expect(left.events).toContainEqual(
          expect.objectContaining({
            target: "a",
            type: "topPointerLeave",
            pointerType: "mouse",
            button: -1,
          }),
        ),
      );
      expectFocus(await packet(), "a");
      check(() => expect(highlighted("a")).toBe(true));
      check(() =>
        expect(
          calls.highlight.mock.calls.map(([value, details]) => [
            value,
            details.reason,
            details.index,
          ]),
        ).toEqual([["a", "keyboard", 0]]),
      );
    } else if (id === "control-list-viewport") {
      expectFocus(await packet(), "list");
      calls.listKey.mockImplementationOnce((event) => event.preventDefault());
      expectFocus((await key("ArrowDown")).after, "list");
      check(() => expect(calls.popupKey).not.toHaveBeenCalled());
      check(() => expect(calls.highlight).not.toHaveBeenCalled());
      expectFocus((await key("ArrowDown")).after, "a");
      check(() => expect(calls.listKey).toHaveBeenCalledTimes(2));
      check(() => expect(calls.popupKey).toHaveBeenCalledTimes(1));
      check(() => expect(highlighted("a")).toBe(true));
    } else if (id === "root-7419") {
      expectFocus(await packet("focus", "trigger"), "trigger");
      expectFocus((await key("ArrowUp")).after, "b");
      await key("Escape");
      check(() => expect(isOpen()).toBe(false));
      await click("clear");
      expectFocus(await click("trigger"), "popup");
      await settle(50);
      check(() => expect(highlighted("c")).toBe(false));
    }
    if (tracedField) check(() => expect(calls.value).not.toHaveBeenCalled());
  } finally {
    write(id + "-" + step + "-send", { action: "done" });
    write(id + "-summary", {
      title,
      trace,
      failures,
      opens: opened(),
      values: calls.value.mock.calls.map(([value, details]) => [value, details.reason]),
      finalFocus: calls.finalFocus.mock.calls,
      highlights: calls.highlight.mock.calls.map(([value, details]) => [
        value,
        details.reason,
        details.index,
      ]),
      validation: calls.validate.mock.calls,
      ...(controlledRemoval && {
        updates: calls.update.mock.calls,
        controlledCommits: calls.controlledCommit.mock.calls,
      }),
      ...(popupInstant && { lifecycle: calls.lifecycle }),
      ...(toolbarControl && {
        toolbarKeys: calls.toolbarKey.mock.calls.map(([event]) => event.key),
        popupKeys: calls.popupKey.mock.calls.map(([event]) => event.nativeEvent.key),
        parentOpen: calls.parentOpen.mock.calls.map(([open, details]) => [open, details.reason]),
      }),
    });
  }
  expect(failures).toEqual([]);
});
