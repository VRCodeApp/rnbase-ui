import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.setTimeout(360_000);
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
    RnbaseDisabledFocusRegistration: { targetTag: "number", targetDisabled: "boolean" },
    RnbaseHardwareKeyScope: {
      inputTag: "number",
      buttonActivation: "boolean",
      keyBindings: "Array",
      menuBindings: "Array",
      menuTabAnchor: "Map",
      menuTrigger: "boolean",
      dialogKeyboardMode: "String",
      popupViewFocus: "boolean",
      textInputMode: "String",
      comboboxActiveOption: "String",
      comboboxTabBindings: "Array",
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
              ? { NativeProps: attributes[name] }
              : native.UIManager.getViewManagerConfig(name),
        };
      if (key === "requireNativeComponent")
        return (name: string) => managers[name] ?? native.requireNativeComponent(name);
      return Reflect.get(target, key, receiver);
    },
  });
});

jest.unmock("react-native/Libraries/Components/ScrollView/ScrollView");

type Rect = [number, number, number, number];
type AndroidEvent = {
  tag: number;
  type: string;
  payload: Record<string, unknown>;
  primaryResponderClick?: boolean;
};
type Reading = {
  genericKeys: boolean;
  pointerEvents: boolean;
  navigation?: {
    offset: number;
    focusBefore: number;
    controlFocused: boolean;
    preImeHandled: boolean | null;
    dispatchHandled: boolean | null;
    defaultHandled: boolean | null;
  };
  bounds: Record<number, Rect>;
  offset: number;
  events: AndroidEvent[];
  focus: number;
  hit: number;
  rejectedCommands: { tag: number; name: string }[];
  identities: Record<
    number,
    {
      testID: string;
      nativeID?: string;
      nodeId: string;
      focused: boolean;
      shown: boolean;
      enabled: boolean;
      description: string | null;
      stateDescription: string | null;
      text: string | null;
      selected: boolean;
    }
  >;
  accessibilityEvents: [sourceNode: string, type: number, changes: number][];
};
let bounds: Reading["bounds"] = {};
const fabric = createFabricHarness({
  viewFocus: process.env.RNBASE_POPUP_SCROLL_IMPERATIVE !== "0",
  imperativeEvents: process.env.RNBASE_POPUP_SCROLL_IMPERATIVE !== "0",
  getBoundingClientRect: (node) => bounds[node.tag] ?? [0, 0, 0, 0],
});
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { NativeModules, View, Text, TextInput, Pressable, findNodeHandle } =
  require("react-native") as typeof import("react-native");
let primaryRelease: number[] | undefined;
Object.defineProperty(NativeModules, "RnbaseMouseModifiers", {
  configurable: true,
  value: {
    consumeReleaseModifiers: () => -1,
    isPrimaryResponderClick: (...identity: number[]) =>
      primaryRelease !== undefined &&
      identity.length === primaryRelease.length &&
      identity.every((part, index) => part === primaryRelease?.[index]),
  },
});
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { Form } = require("@rnbase-ui/react/form") as typeof import("@rnbase-ui/react/form");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { Popover } =
  require("@rnbase-ui/react/popover") as typeof import("@rnbase-ui/react/popover");
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");

const items = Array.from({ length: 12 }, (_, i) => `Item ${i}`);
const searchLabels = ["Alpha", "Bravo", "Charlie"];
const selectTrailingSpace = "typeahead-trailing-space";
const selectSpaceInSearch = "typeahead-internal-space";
const selectOptionLabels = "typeahead-option-labels";
const selectLabelPrefix = "typeahead-label-prefix";
const selectKeyboardHighlight = "typeahead-highlight-reason";
const selectGroupedNavigation = "group-navigation";
const selectSearchOptions: Record<string, readonly (readonly [string, string])[] | undefined> = {
  [selectOptionLabels]: [
    ["us", "United States"],
    ["fr", "France"],
    ["ca", "Canada"],
  ],
  [selectLabelPrefix]: [
    ["a", "Canada"],
    ["b", "Finland"],
    ["c", "France"],
  ],
};
const { inlineSelectionScenes } = require("#combobox-editor-window-cases") as {
  inlineSelectionScenes: [string, number | "native"][];
};
const activeOptionEvidence = process.env.RNBASE_POPUP_ACTIVE_OPTION;
const listStyle = { height: 100, padding: 0 };
const row = ({ highlighted }: { highlighted: boolean }) => ({
  height: 30,
  borderBottomWidth: highlighted ? 2 : 0,
});

const rovingCases = [
  {
    line: 742,
    items: ["Aa", "Ba", "Bb", "Ca", "Cb", "Cd"],
    search: [
      ["c", 3],
      ["d", 5],
    ],
  },
  { line: 810, items: ["Apple", "Banana", "Blueberry"], search: [["b", 2]] },
  {
    line: 847,
    items: ["1", "2", "3", "4"],
    search: [
      ["b", 1],
      ["b", 2],
      ["b", 2],
    ],
  },
  {
    line: 901,
    items: ["Aa", "Ba", "", "", "", "", "Bc"],
    search: [
      ["b", 1],
      ["c", 6],
    ],
  },
  {
    line: 937,
    items: ["Aa", "Ba", "Bb", "Bą"],
    search: [
      ["b", 1],
      ["ą", 3],
    ],
  },
  { line: 968, items: ["Aa", "ąa", "ąb", "ąc"], search: [["ą", 1]] },
] as const;
type RovingCase = (typeof rovingCases)[number];
type RovingFixture = { original: RovingCase; detached: boolean; outer: boolean };
type ForwardTabFixture = { detached: boolean; outer: boolean; close: "accept" | "veto" | "focus" };

function ForwardTabMenu({
  detached,
  outer,
  close,
  onClose,
}: ForwardTabFixture & { onClose: (reason: string) => void }) {
  const [handle] = React.useState(() => new Menu.Handle());
  const callerTarget = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  const trigger = (
    <Menu.Trigger testID="trigger" handle={detached ? handle : undefined}>
      Toggle
    </Menu.Trigger>
  );
  const content = (
    <>
      <TextInput testID="before" />
      <Menu.Root
        handle={detached ? handle : undefined}
        modal={false}
        onOpenChange={(open, details) => {
          if (open) return;
          onClose(details.reason);
          if (close === "veto") details.cancel();
          if (close === "focus") callerTarget.current?.focus();
        }}
      >
        {!detached && trigger}
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup testID="popup">
              <Menu.Item testID="row-0" style={row}>
                Item 1
              </Menu.Item>
              <Menu.Item testID="row-1" style={row}>
                Item 2
              </Menu.Item>
              <Menu.Item testID="row-2" style={row} disabled>
                Item 3
              </Menu.Item>
              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger testID="row-3" style={row}>
                  Item 4
                </Menu.SubmenuTrigger>
                <Menu.Portal>
                  <Menu.Positioner>
                    <Menu.Popup>
                      <Menu.Item>Item 4.1</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.SubmenuRoot>
              <Menu.Item testID="row-4" style={row}>
                Item 5
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      {detached && trigger}
      <TextInput testID="after" />
      {close === "focus" && <TextInput ref={callerTarget} testID="caller-target" />}
    </>
  );
  return (
    <View testID="surface">
      <PortalHost>
        {outer ? (
          <Popover.Root>
            <Popover.Trigger testID="outer-trigger">Open outer</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup testID="outer-popup" initialFocus={false}>
                  {content}
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        ) : (
          content
        )}
      </PortalHost>
    </View>
  );
}

function RovingMenu({
  original,
  detached,
  outer,
  onActivate,
}: RovingFixture & { onActivate: (item: string) => void }) {
  const [handle] = React.useState(() => new Menu.Handle());
  const [open, setOpen] = React.useState(original.line !== 847);
  const trigger = (
    <Menu.Trigger testID="trigger" handle={detached ? handle : undefined}>
      Toggle
    </Menu.Trigger>
  );
  const nonStringifiable = [
    undefined,
    <View>
      <Text>Nested Content</Text>
    </View>,
    undefined,
    null,
  ];
  const content = (
    <>
      <Button testID="before">Before</Button>
      <Menu.Root
        handle={detached ? handle : undefined}
        open={original.line === 847 ? undefined : open}
        onOpenChange={original.line === 847 ? undefined : setOpen}
      >
        {!detached && trigger}
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup testID="popup">
              {original.items.map((label, index) => {
                const renderedDisabled = original.line === 810 && index === 1;
                return (
                  <Menu.Item
                    key={index}
                    testID={`row-${index}`}
                    style={row}
                    label={original.line === 847 ? ["Aa", "Ba", "Bb", "Ca"][index] : undefined}
                    disabled={outer && index === 3}
                    nativeButton={renderedDisabled}
                    render={renderedDisabled ? <Pressable disabled /> : undefined}
                    onClick={() => onActivate(label)}
                  >
                    {original.line === 901 && index >= 2 && index <= 5
                      ? nonStringifiable[index - 2]
                      : label}
                  </Menu.Item>
                );
              })}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      {detached && trigger}
      <Button testID="after">After</Button>
    </>
  );
  return (
    <View testID="surface">
      <PortalHost>
        {outer ? (
          <Popover.Root>
            <Popover.Trigger testID="outer-trigger">Open outer</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup testID="outer-popup" initialFocus={false}>
                  {content}
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        ) : (
          content
        )}
      </PortalHost>
    </View>
  );
}
const families = ["menu", "select", "combobox"] as const;
type Family = (typeof families)[number];
type NavigationEvent = Parameters<
  NonNullable<React.ComponentProps<typeof Menu.Item>["onKeyDown"]>
>[0];
type NavigationObservation = { key: string; target: number | null; ownTarget: boolean };

type FormSubmitEvent = Parameters<NonNullable<React.ComponentProps<typeof Form>["onSubmit"]>>[0];
type ObserveSubmission = (
  event: FormSubmitEvent,
  form: React.ComponentRef<typeof Form> | null,
  submitter: React.ComponentRef<typeof Button> | null,
) => void;

const fruitOptions = ["apple", "banana", "cherry"];
const multipleFruitOptions = [...fruitOptions, "date", "elderberry"];

function LateSelectionList({
  scenario,
  resolved,
  onValueChange,
  onHighlight,
}: {
  scenario: string;
  resolved: boolean;
  onValueChange: (values: string[]) => void;
  onHighlight: (value: string | undefined, details: { reason: string }) => void;
}) {
  const [value, setValue] = React.useState<string | null>(null);
  const afterBlur = scenario.startsWith("late-blur");
  const multiple = scenario.startsWith("late-multiple");
  const options = multiple
    ? multipleFruitOptions
    : afterBlur || resolved
      ? fruitOptions
      : ["apple", "cherry"];
  const list = (
    <Combobox.List testID="scroller" style={{ height: 40 }}>
      {(option: string) => (
        <Combobox.Item
          value={option}
          key={option}
          testID={`row-${multipleFruitOptions.indexOf(option)}`}
          style={row}
        >
          <Text>{option}</Text>
        </Combobox.Item>
      )}
    </Combobox.List>
  );
  const children = (
    <>
      <Combobox.Input testID="trigger" />
      {list}
    </>
  );
  return (
    <View testID="surface">
      {multiple ? (
        <Combobox.Root
          inline
          open
          multiple
          items={options}
          defaultValue={["apple", "date"]}
          highlightItemOnHover={scenario !== "late-multiple-optout"}
          onValueChange={onValueChange}
          onItemHighlighted={onHighlight}
        >
          {children}
        </Combobox.Root>
      ) : (
        <Combobox.Root
          inline
          open
          items={options}
          {...(afterBlur ? { value, onValueChange: setValue } : { defaultValue: "banana" })}
        >
          {children}
        </Combobox.Root>
      )}
      <Button testID="after">Blur target</Button>
      {afterBlur && (
        <Button testID="submit" onClick={() => setValue("banana")}>
          Resolve selection
        </Button>
      )}
    </View>
  );
}

function Fixture({
  firstOptionRef,
  family,
  scenario,
  onActivate,
  onSelect,
  onHighlight,
  onArrowVeto,
  onNavigation,
  onSubmit,
  onOpenAttempt,
  removeActive,
}: {
  family: Family;
  scenario: string;
  onActivate: (target: string) => void;
  onSelect: (value: string | null) => void;
  onHighlight: (value: string | undefined, details: { reason: string }) => void;
  onArrowVeto: () => void;
  onNavigation?: (event: NavigationEvent) => void;
  onSubmit: ObserveSubmission;
  onOpenAttempt: () => void;
  removeActive?: boolean;
  firstOptionRef: React.RefObject<React.ComponentRef<typeof Select.Item> | null>;
}) {
  const form = React.useRef<React.ComponentRef<typeof Form>>(null);
  const submitter = React.useRef<React.ComponentRef<typeof Button>>(null);
  function vetoArrow(event: { preventDefault(): void }) {
    if ("key" in event && event.key === "ArrowDown") {
      onArrowVeto();
      event.preventDefault();
    }
  }
  function vetoTypeahead(event: { nativeEvent: unknown; stopPropagation(): void }) {
    if ((event.nativeEvent as { key?: string }).key === "I") event.stopPropagation();
  }
  const editor =
    scenario === "typeahead-guards" ? (
      <View onKeyDown={(event) => event.stopPropagation()}>
        <TextInput testID="typeahead-editor" />
      </View>
    ) : null;
  const searchItems = scenario === "typeahead-pause" || scenario === "typeahead-buffer";
  const options =
    removeActive || scenario === "boundary-empty"
      ? []
      : scenario === "boundary-single"
        ? items.slice(0, 1)
        : searchItems
          ? searchLabels
          : items;
  function isDisabled(index: number) {
    if (scenario === "boundary-disabled") return true;
    if (scenario === "keys-disabled-ends" || scenario === "disabled-end-activation") {
      return index === 0 || index === items.length - 1;
    }
    if (scenario === "keys-disabled") return index === 2;
    return scenario === "disabled-first" && index === 0;
  }
  const selectedValue = scenario.startsWith("selected-")
    ? items[scenario === "selected-nearby" ? 2 : 8]
    : undefined;
  const hasOutsideButtons = scenario.startsWith("boundary-") || scenario.startsWith("commit-");
  const trackActivation =
    scenario === "hover-enter" ||
    scenario === "disabled-end-activation" ||
    selectedValue !== undefined ||
    scenario === "typeahead" ||
    scenario.startsWith("a11y-") ||
    hasOutsideButtons;
  const content =
    family === "menu" ? (
      <Menu.Root>
        <Menu.Trigger testID="trigger">Open menu</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup testID="popup">
              {scenario === "space-unrelated" && (
                <View
                  testID="unrelated-button"
                  role="button"
                  focusable
                  onClick={() => onActivate("unrelated")}
                />
              )}
              <Menu.List testID="scroller" style={listStyle}>
                {options.map((item, index) => (
                  <Menu.Item
                    key={item}
                    style={row}
                    testID={`row-${index}`}
                    disabled={isDisabled(index) || (index === 1 && scenario === "space-disabled")}
                    closeOnClick={scenario !== "space-no-generic"}
                    onKeyDown={(event) => {
                      onNavigation?.(event);
                      if (scenario === "typeahead-guards") vetoTypeahead(event);
                      if (scenario === "space-key-veto" && "key" in event && event.key === " ") {
                        event.preventDefault();
                      }
                    }}
                    onClick={(event) => {
                      onActivate(item);
                      if (scenario === "space-click-veto") event.preventBaseUIHandler();
                    }}
                  >
                    <Text>{item}</Text>
                  </Menu.Item>
                ))}
              </Menu.List>
              {editor}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    ) : scenario === selectKeyboardHighlight || scenario === selectGroupedNavigation ? (
      <Select.Root<string> onItemHighlighted={onHighlight}>
        <Select.Trigger testID="trigger">
          <Select.Value />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner alignItemWithTrigger={scenario === selectKeyboardHighlight}>
            <Select.Popup testID="scroller" style={listStyle}>
              {scenario === selectKeyboardHighlight ? (
                <>
                  <Select.Item testID="row-0" value="apple" style={row}>
                    Apple
                  </Select.Item>
                  <Select.Item testID="row-1" value="banana" style={row}>
                    Banana
                  </Select.Item>
                </>
              ) : (
                <>
                  <Select.Group testID="fruit-group" style={{ height: 75 }}>
                    <Select.GroupLabel testID="fruit-label" style={{ height: 15 }}>
                      Fruits
                    </Select.GroupLabel>
                    <Select.Item testID="row-0" value="apple" style={row}>
                      apple
                    </Select.Item>
                    <Select.Item testID="row-1" value="banana" style={row}>
                      banana
                    </Select.Item>
                  </Select.Group>
                  <Select.Separator testID="separator" style={{ height: 2 }} />
                  <Select.Group testID="vegetable-group" style={{ height: 75 }}>
                    <Select.GroupLabel testID="vegetable-label" style={{ height: 15 }}>
                      Vegetables
                    </Select.GroupLabel>
                    <Select.Item testID="row-2" value="carrot" style={row}>
                      carrot
                    </Select.Item>
                    <Select.Item testID="row-3" value="leek" style={row}>
                      leek
                    </Select.Item>
                  </Select.Group>
                </>
              )}
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    ) : selectSearchOptions[scenario] ? (
      <Select.Root<string>>
        <Select.Trigger testID="trigger">
          <Select.Value />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner alignItemWithTrigger={false}>
            <Select.Popup testID="scroller" style={listStyle}>
              {selectSearchOptions[scenario].map(([value, label], index) => (
                <Select.Item
                  key={value}
                  value={value}
                  label={label}
                  testID={`row-${index}`}
                  style={row}
                >
                  <Select.ItemText>{`Option ${index + 1}`}</Select.ItemText>
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    ) : scenario === selectTrailingSpace || scenario === selectSpaceInSearch ? (
      <Select.Root<string> defaultOpen onValueChange={onSelect}>
        <Select.Trigger testID="trigger">
          <Select.Value testID="value" />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup testID="scroller" style={listStyle}>
              <Select.Item
                ref={firstOptionRef}
                value="one"
                testID="row-0"
                style={row}
                onClick={() => onActivate("one")}
              >
                Item One
              </Select.Item>
              <Select.Item value="two" testID="row-1" style={row} onClick={() => onActivate("two")}>
                Item Two
              </Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    ) : family === "select" ? (
      <Select.Root<string>
        defaultValue={selectedValue}
        onValueChange={trackActivation ? onSelect : undefined}
        onOpenChange={
          scenario === "commit-veto"
            ? (next, details) => {
                if (next) {
                  onOpenAttempt();
                  details.cancel();
                }
              }
            : undefined
        }
      >
        <Select.Trigger
          testID="trigger"
          onKeyDown={scenario === "commit-arrow-veto" ? vetoArrow : undefined}
        >
          <Select.Value />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner alignItemWithTrigger={false}>
            <Select.Popup
              testID="popup"
              onKeyDown={scenario === "veto-popup" ? vetoArrow : undefined}
            >
              <Select.List
                testID="scroller"
                style={listStyle}
                onKeyDown={scenario === "veto-list" ? vetoArrow : undefined}
              >
                {options.map((item, index) => (
                  <Select.Item
                    key={item}
                    value={item}
                    onKeyDown={
                      scenario === "typeahead-guards"
                        ? vetoTypeahead
                        : scenario === "veto-item"
                          ? vetoArrow
                          : onNavigation
                    }
                    onClick={trackActivation ? () => onActivate(item) : undefined}
                    disabled={isDisabled(index)}
                    style={row}
                    testID={`row-${index}`}
                  >
                    <Select.ItemText>{item}</Select.ItemText>
                  </Select.Item>
                ))}
              </Select.List>
              {editor}
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    ) : (
      <Combobox.Root
        items={options}
        defaultValue={selectedValue}
        onValueChange={trackActivation ? onSelect : undefined}
      >
        <Combobox.Input
          testID="trigger"
          accessibilityLabel={activeOptionEvidence ? "Primary editor" : undefined}
          onKeyDown={onNavigation}
        />
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup
              testID="popup"
              style={scenario === "hover-leave" ? { height: 150 } : undefined}
            >
              <Combobox.List testID="scroller" style={listStyle}>
                {(item: string) => (
                  <Combobox.Item
                    key={item}
                    value={item}
                    onClick={trackActivation ? () => onActivate(item) : undefined}
                    disabled={isDisabled(items.indexOf(item))}
                    style={row}
                    testID={`row-${items.indexOf(item)}`}
                    accessibilityLabel={
                      scenario === "a11y-option-name" && item === items[0]
                        ? "First choice"
                        : undefined
                    }
                  >
                    <Text>{item}</Text>
                  </Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    );
  const withNeighbors = (
    <>
      {hasOutsideButtons && (
        <Pressable testID="before" role="button" onPress={() => onActivate("before")}>
          <Text>Before</Text>
        </Pressable>
      )}
      {content}
      {scenario === "a11y-two-editors" && (
        <Combobox.Root items={["Other item"]} open>
          <Combobox.Input testID="other-editor" accessibilityLabel="Other editor" />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  {(item: string) => (
                    <Combobox.Item value={item}>
                      <Text>{item}</Text>
                    </Combobox.Item>
                  )}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      )}
      {(hasOutsideButtons || scenario === "hover-leave") && (
        <Pressable testID="after" role="button" onPress={() => onActivate("after")}>
          <Text>After</Text>
        </Pressable>
      )}
    </>
  );
  return (
    <View testID="surface">
      <PortalHost>
        {scenario === "commit-form" ? (
          <Form
            ref={form}
            onSubmit={(event) => {
              event.preventDefault();
              onSubmit(event, form.current, submitter.current);
            }}
          >
            {withNeighbors}
            <Button ref={submitter} testID="submit" type="submit">
              Submit
            </Button>
          </Form>
        ) : scenario === "dialog-escape" ? (
          <Dialog.Root defaultOpen>
            <Dialog.Portal>
              <Dialog.Popup testID="parent-dialog">{withNeighbors}</Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        ) : (
          withNeighbors
        )}
      </PortalHost>
    </View>
  );
}

const surface = 1;
const find = (id: string) => fabric.find(surface, id);
type Node = NonNullable<ReturnType<typeof find>>;
function hostText(node: Node): string {
  return String(node.props?.text ?? "") + node.children.map(hostText).join("");
}
const nativeNames = new Set([
  "RCTView",
  "RCTScrollView",
  "RCTScrollContentView",
  "AndroidTextInput",
  "RnbaseHardwareKeyScope",
  "RnbaseDisabledFocusRegistration",
]);
const nativeProps = [
  "testID",
  "focusable",
  "accessible",
  "accessibilityLabel",
  "pointerEvents",
  "height",
  "scrollsChildToFocus",
  "scrollEnabled",
  "scrollEventThrottle",
  "targetTag",
  "targetDisabled",
  "inputTag",
  "keyBindings",
  "menuBindings",
  "menuTabAnchor",
  "menuTrigger",
  "textInputMode",
  "comboboxActiveOption",
  "comboboxTabBindings",
  "submitBehavior",
  "returnKeyType",
  "multiline",
  "dialogKeyboardMode",
  "popupViewFocus",
  "buttonActivation",
  "onClick",
  "onPointerEnter",
  "onPointerLeave",
  "onPointerMove",
  "onPointerDown",
  "onPointerUp",
] as const;
type Projection = {
  tag: number;
  name: string;
  props: Record<string, unknown>;
  children: Projection[];
};
function project(node: Node, nodes: Map<number, Node>, observeFocus = false): Projection {
  nodes.set(node.tag, node);
  const projectedProps = observeFocus
    ? [...nativeProps, "nativeID", "role", "accessibilityRole", "accessibilityState"]
    : nativeProps;
  return {
    tag: node.tag,
    name: node.name,
    props: Object.fromEntries(
      projectedProps.flatMap((key) => {
        const value = (node.props as Record<string, unknown> | undefined)?.[key];
        return value === undefined ? [] : [[key, value]];
      }),
    ),
    children: node.children
      .filter((child) => nativeNames.has(child.name))
      .map((child) => project(child, nodes, observeFocus)),
  };
}

const exchange = process.env.RNBASE_POPUP_SCROLL_EXCHANGE;
const scheduleExchangePoll = setTimeout;
const filter = new RegExp(process.env.RNBASE_POPUP_SCROLL_FILTER ?? ".");
type Scenario = {
  family: Family;
  name: string;
  line: number | "native";
  id: string;
  roving?: RovingFixture;
  forwardTab?: ForwardTabFixture;
};
const { cases: popupListTabCases } = require("#popup-list-tab-cases") as {
  cases: { name: string; line: number }[];
};
const menuSpaceScenarios = [
  "space-activation",
  "space-no-generic",
  "space-key-veto",
  "space-click-veto",
  "space-disabled",
  "space-unrelated",
  "space-canceled-release",
].map<Scenario>((name) => ({ family: "menu", name, line: "native", id: `menu-${name}` }));
const scenarios = families
  .flatMap<Scenario>((family) => {
    const cases: [name: string, line: Scenario["line"]][] = [
      ["commit-enter", 629],
      ["commit-space", 629],
      ["commit-escape", 958],
      ...popupListTabCases.map(({ name, line }): [string, number] => [name, line]),
      ["commit-form", 649],
      ["boundary-first", 841],
      ["boundary-last", 859],
      ["boundary-single", 901],
      ["boundary-empty", 922],
      ["boundary-disabled", 942],
      ["keys-step", 602],
      ["keys-focus", 617],
      ["keys-disabled", 684],
      ["navigation-default", 824],
      ["navigation-default-veto", "native"],
      ["hover-focus", 231],
      ["hover-arrow", 265],
      ["hover-enter", 281],
      ["hover-after-key", 298],
      ["pointer-opening", 475],
      ["disabled-first", 527],
      ["reopening", 554],
      ["stationary", 418],
      ["edges", 444],
      ["opening", 515],
      ["minimal", 754],
      ["dialog-escape", 1054],
    ];
    if (family === "combobox") {
      cases.push(...inlineSelectionScenes);
    }
    if (family !== "menu") {
      cases.push(
        ["selected-down", 567],
        ["selected-up", 567],
        ["selected-mark", 579],
        ["selected-reveal", 587],
      );
    }
    if (family !== "combobox") {
      cases.push(
        ["commit-open-enter", 536],
        ["commit-open-space", 536],
        ["keys-ends", 702],
        ["keys-disabled-ends", 735],
        ["end-home", 718],
        ["typeahead", 786],
        ["typeahead-pause", 800],
      );
    }
    if (family === "combobox" && activeOptionEvidence) {
      cases.push(["hover-leave", 243], ["a11y-open-first", 489], ["a11y-open-last", 502]);
    }
    if (family === "menu") cases.push(["wrap", 883]);
    if (family === "select") {
      cases.push(
        [selectTrailingSpace, 522],
        [selectSpaceInSearch, 5582],
        [selectOptionLabels, 5504],
        [selectLabelPrefix, "native"],
        [selectKeyboardHighlight, 7074],
        [selectGroupedNavigation, 7236],
      );
    }
    return cases.map(([name, line]) => ({ family, name, line, id: `${family}-${name}` }));
  })
  .concat(
    activeOptionEvidence
      ? ["a11y-two-editors", "a11y-removed", "a11y-option-name"].map<Scenario>((name) => ({
          family: "combobox",
          name,
          id: `combobox-${name}`,
          line: "native",
        }))
      : [],
  )
  .concat(
    ["item", "list", "popup"].map<Scenario>((part) => ({
      family: "select",
      name: `veto-${part}`,
      id: `select-veto-${part}`,
      line: "native",
    })),
  )
  .concat(
    ["commit-veto", "commit-arrow-veto", "commit-pointer-reopen"].map<Scenario>((name) => ({
      family: "select",
      name,
      id: "select-" + name,
      line: "native",
    })),
  )
  .concat(
    (["select", "combobox"] as const).map<Scenario>((family) => ({
      family,
      name: "selected-nearby",
      id: family + "-selected-nearby",
      line: "native",
    })),
  )
  .concat(
    (["menu", "select"] as const).map<Scenario>((family) => ({
      family,
      name: "typeahead-buffer",
      id: family + "-typeahead-buffer",
      line: "native",
    })),
  )
  .concat(menuSpaceScenarios, {
    family: "select",
    name: "disabled-end-activation",
    id: "select-disabled-end-activation",
    line: "native",
  })
  .concat(
    (["menu", "select"] as const).map<Scenario>((family) => ({
      family,
      name: "typeahead-guards",
      id: `${family}-typeahead-guards`,
      line: "native",
    })),
  )
  .concat(
    [false, true].flatMap((detached) =>
      [
        ...rovingCases.map((original) => ({ original, outer: false })),
        { original: rovingCases[2], outer: true },
      ].map<Scenario>(({ original, outer }) => ({
        family: "menu",
        name: "roving",
        line: outer ? "native" : original.line,
        id: `menu-roving-${outer ? "outer" : original.line}-${detached ? "detached" : "contained"}`,
        roving: { original, detached, outer },
      })),
    ),
  )
  .concat(
    [false, true].flatMap((detached) =>
      (
        [
          { outer: false, close: "accept" },
          { outer: true, close: "accept" },
          { outer: false, close: "veto" },
          { outer: false, close: "focus" },
        ] as const
      ).map<Scenario>(({ outer, close }) => ({
        family: "menu",
        name: "forward-tab",
        line: !outer && close === "accept" ? 1877 : "native",
        id: `menu-forward-tab-${outer ? "outer" : close}-${detached ? "detached" : "contained"}`,
        forwardTab: { detached, outer, close },
      })),
    ),
  )
  .filter(({ id }) => filter.test(id));
function write(name: string, value: unknown) {
  const path = join(exchange!, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}
async function read(name: string): Promise<Reading> {
  const path = join(exchange!, name + ".json");
  const deadline = Date.now() + 240_000;
  while (!existsSync(path) && Date.now() < deadline) {
    await React.act(async () => new Promise((resolve) => scheduleExchangePoll(resolve, 10)));
  }
  return JSON.parse(readFileSync(path, "utf8"));
}
const highlight = () =>
  items.flatMap((_, index) =>
    find(`row-${index}`)?.props?.borderBottomWidth === 2 ? [index] : [],
  );

beforeAll(() => {
  if (exchange)
    write(
      "scenarios",
      scenarios.map(({ id }) => id),
    );
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  bounds = {};
  primaryRelease = undefined;
  jest.useRealTimers();
});

type Action = {
  name: string;
  key?: string;
  modifier?: "Control" | "Alt" | "Meta" | "Shift";
  canceled?: boolean;
  x?: number;
  y?: number;
  tag?: number;
};
(exchange ? test : test.skip).each(scenarios)(
  "Android popup list — $id (upstream $line)",
  async ({ id, name, family, roving, forwardTab }) => {
    const testsSearchTimeout = name === "typeahead-pause" || name === "typeahead-buffer";
    const testsSelectSpace = name === selectTrailingSpace || name === selectSpaceInSearch;
    const usesTypeahead =
      roving ||
      forwardTab ||
      name === "typeahead" ||
      testsSelectSpace ||
      name === selectKeyboardHighlight ||
      Boolean(selectSearchOptions[name]) ||
      testsSearchTimeout ||
      name === "space-canceled-release";
    if (usesTypeahead) {
      // Advance UI frames with Android and exclude time spent waiting for the exchange files.
      jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] });
    }
    let step = 0;
    let current!: Reading;
    const trace: {
      action: Action;
      reading: Reading;
      highlighted: number[];
      open: boolean;
      activationCount: number;
      activeDescendant?: string;
      selectionCount?: number;
      valueText?: string;
    }[] = [];
    const activations: string[] = [];
    const closeReasons: string[] = [];
    const selections: (string | null)[] = [];
    const multipleChanges = jest.fn<void, [string[]]>();
    const onHighlight = jest.fn();
    const arrowVeto = jest.fn();
    const submit = jest.fn((...args: Parameters<ObserveSubmission>) => {
      const [event, form, button] = args;
      return {
        type: event.type,
        canceled: event.isDefaultPrevented(),
        form:
          form !== null && Object.is(event.currentTarget, form) && Object.is(event.target, form),
        submitter: button !== null && Object.is(event.nativeEvent.submitter, button),
      };
    });
    const navigationEvents: NavigationObservation[] = [];
    let vetoNavigation = false;
    const navigationTrace: { key: string; defaultPrevented: boolean }[] = [];
    const observesNavigation = name.startsWith("navigation-default");
    const observeNavigation = (event: NavigationEvent) => {
      const key =
        "key" in event && typeof event.key === "string" ? event.key : event.nativeEvent.key;
      navigationEvents.push({
        key,
        target: findNodeHandle(event.target as React.ComponentRef<typeof View>) ?? null,
        ownTarget: event.target === event.currentTarget,
      });
      if (vetoNavigation && key === "ArrowDown") event.preventBaseUIHandler();
    };
    const openAttempt = jest.fn();
    const popupCommands: { tag: number; name: string; args: unknown[] }[] = [];
    const isOpen = () => find("trigger")?.props?.accessibilityState?.expanded === true;
    const lateSelection = name.startsWith("late-");
    const observeFocus =
      lateSelection ||
      Boolean(roving || forwardTab) ||
      name === "pointer-opening" ||
      name === "disabled-first" ||
      name === "dialog-escape" ||
      name === "disabled-end-activation" ||
      name === "reopening" ||
      name.startsWith("selected-") ||
      name.startsWith("commit-") ||
      name.startsWith("a11y-") ||
      name.startsWith("boundary-") ||
      name.startsWith("veto-") ||
      name.startsWith("hover-") ||
      name.startsWith("keys-") ||
      observesNavigation ||
      name === selectKeyboardHighlight ||
      name === selectGroupedNavigation ||
      testsSelectSpace ||
      Boolean(selectSearchOptions[name]) ||
      name === "typeahead-guards" ||
      testsSearchTimeout;
    fabric.dispatchCommand.mockClear();
    const firstOptionRef = React.createRef<React.ComponentRef<typeof Select.Item>>();
    const render = (updateItems = false) =>
      React.act(async () =>
        fabric.renderer.render(
          lateSelection ? (
            <LateSelectionList
              scenario={name}
              onValueChange={(values) => multipleChanges(values)}
              onHighlight={onHighlight}
              resolved={updateItems || name === "late-initial"}
            />
          ) : roving ? (
            <RovingMenu {...roving} onActivate={(item) => activations.push(item)} />
          ) : forwardTab ? (
            <ForwardTabMenu {...forwardTab} onClose={(reason) => closeReasons.push(reason)} />
          ) : (
            <Fixture
              firstOptionRef={firstOptionRef}
              family={family}
              scenario={name}
              onActivate={(item) => activations.push(item)}
              onSelect={(value) => selections.push(value)}
              onHighlight={onHighlight}
              onArrowVeto={arrowVeto}
              onNavigation={observesNavigation ? observeNavigation : undefined}
              onSubmit={submit}
              onOpenAttempt={openAttempt}
              removeActive={updateItems}
            />
          ),
          surface,
          null,
          true,
        ),
      );
    await render();

    function activeDescendant() {
      const trigger = find("trigger");
      if (!trigger) return undefined;
      // RN keeps the ARIA relation in the committed host props, outside its native view config.
      const handle = trigger.handle as {
        stateNode: { canonical: { currentProps: { "aria-activedescendant"?: string } } };
      };
      return handle.stateNode.canonical.currentProps["aria-activedescendant"];
    }

    async function request(action: Action) {
      const nodes = new Map<number, Node>();
      const tree = project(find("surface")!, nodes, observeFocus);
      const commands = fabric.dispatchCommand.mock.calls
        .filter(([, command]) =>
          [
            "scrollTo",
            "focus",
            "focusTarget",
            "focusMenuTarget",
            "focusMenuTabTarget",
            "focusPopupView",
            "blur",
          ].includes(command),
        )
        .map(([node, command, args]) => ({ tag: node.tag, name: command, args }));
      popupCommands.push(...commands.filter(({ name }) => name === "scrollTo"));
      fabric.dispatchCommand.mockClear();
      const file = `${id}-${step++}`;
      write(file + "-request", {
        action,
        tree,
        commands,
        observeFocus,
        observeActiveOption: Boolean(activeOptionEvidence && family === "combobox"),
      });
      current = await read(file + "-result");
      bounds = current.bounds;
      if (activeOptionEvidence && family === "combobox") {
        const editor = current.identities[find("trigger")!.tag];
        for (const [sourceNode, type, changes] of current.accessibilityEvents) {
          expect(sourceNode).toBe(editor?.nodeId);
          expect(editor?.focused).toBe(true);
          expect(type).toBe(2048); // TYPE_WINDOW_CONTENT_CHANGED
          expect(changes & 64).toBe(64); // CONTENT_CHANGE_TYPE_STATE_DESCRIPTION
        }
      }
      for (const event of current.events) {
        if (lateSelection) {
          const { targetSurface, target, identifier, timestamp } = event.payload;
          primaryRelease = event.primaryResponderClick
            ? [targetSurface, target, identifier, timestamp].map(Number)
            : undefined;
        }
        const target = nodes.get(event.tag);
        if (!target) continue;
        if (observesNavigation && ["topHardwareKey", "topKeyDown"].includes(event.type)) {
          // Fabric's LegacySyntheticEvent inherits RN's Event. Observe the actual JS
          // canceled flag without substituting a handler or modifying the native payload.
          const EventClass = require("react-native/src/private/webapis/dom/events/Event")
            .default as typeof Event;
          const preventDefault = jest.spyOn(EventClass.prototype, "preventDefault");
          try {
            await fabric.dispatchNode(target, event.type, event.payload);
            navigationTrace.push({
              key: String(event.payload.key),
              defaultPrevented: preventDefault.mock.contexts.some(
                (event) => event.defaultPrevented,
              ),
            });
          } finally {
            preventDefault.mockRestore();
          }
        } else {
          await fabric.dispatchNode(target, event.type, event.payload);
        }
      }
      trace.push({
        action,
        reading: current,
        highlighted: highlight(),
        open: isOpen(),
        activationCount: activations.length,
        ...(observeFocus && family === "combobox" && { activeDescendant: activeDescendant() }),
        ...(testsSelectSpace && {
          selectionCount: selections.length,
          valueText: hostText(find("value")!),
        }),
      });
      return current;
    }

    async function settle() {
      for (let frame = 0; frame < 3; frame++) {
        if (usesTypeahead) {
          await React.act(async () => {
            jest.advanceTimersByTime(17);
          });
        } else {
          await React.act(
            async () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
          );
        }
        await request({ name: "settle" });
      }
    }

    async function open(key?: string) {
      if (key || !observeFocus) await request({ name: "focus", tag: find("trigger")!.tag });
      else await request({ name: "settle" });
      if (key) await press(key);
      else {
        const [x, y] = bounds[find("trigger")!.tag]!;
        const down = await request({ name: "mouse-down", x: x + 10, y: y + 10 });
        expect(down.hit).toBe(find("trigger")!.tag);
        await request({ name: "mouse-up", x: x + 10, y: y + 10 });
        await settle();
      }
      expect(find("scroller")?.name).toBe("RCTScrollView");
      expect(isOpen()).toBe(true);
    }

    function nativeIdentity(node: Node) {
      const identity = current.identities[node.tag]!;
      expect(identity).toMatchObject({ testID: node.props!.testID });
      if (node.props!.nativeID) expect(identity.nativeID).toBe(node.props!.nativeID);
      return identity;
    }

    function focusOnItem(index: number) {
      const item = find(`row-${index}`)!;
      const identity = nativeIdentity(item);
      expect(identity.enabled).toBe(true);
      expect(highlight()).toEqual([index]);
      if (family === "combobox") {
        expect(current.focus).toBe(find("trigger")!.tag);
        expect(nativeIdentity(find("trigger")!).focused).toBe(true);
        expect(identity.focused).toBe(false);
        expect(identity.nativeID).toEqual(expect.any(String));
        expect(activeDescendant()).toBe(identity.nativeID);
        if (activeOptionEvidence) expect(identity.selected).toBe(false);
        checkActiveOption(
          name === "a11y-option-name" && index === 0 ? "First choice" : items[index]!,
        );
      } else {
        expect(current.focus).toBe(item.tag);
        expect(identity.focused).toBe(true);
      }
    }

    function noHighlight() {
      expect(highlight()).toEqual([]);
      if (family === "combobox") {
        expect(activeDescendant()).toBeUndefined();
        checkActiveOption(null);
      }
    }

    function checkActiveOption(label: string | null) {
      if (!activeOptionEvidence || family !== "combobox") return;
      const editor = find("trigger")!;
      const owner = nativeIdentity(editor);
      expect(current.focus).toBe(editor.tag);
      expect(owner).toMatchObject({
        focused: true,
        stateDescription: activeOptionEvidence === "baseline" ? null : label,
      });
      expect(owner.description).toContain("Primary editor");
      const other = find("other-editor");
      if (other) {
        expect(nativeIdentity(other)).toMatchObject({ focused: false, stateDescription: null });
      }
    }

    async function press(key: string) {
      const down = await request({ name: "down", key });
      const up = await request({ name: "up", key });
      // The scoped Escape route waits for release. Select also has generic key capture.
      const events = key === "Escape" ? [...down.events, ...up.events] : down.events;
      expect(
        events.some(
          (event) =>
            (event.type === "topHardwareKey" || event.type === "topKeyDown") &&
            event.payload.key === key,
        ),
      ).toBe(true);
      await settle();
    }

    const keyEvents = (reading: Reading) =>
      reading.events.filter(({ type }) => /^top(?:KeyDown|KeyUp|Click)$/.test(type));

    function expectPrintablePhase(reading: Reading, type: "topKeyDown" | "topKeyUp", key: string) {
      expect(reading.events.filter((event) => event.type === "topHardwareKey")).toEqual([]);
      expect(keyEvents(reading)).toEqual([
        { tag: reading.focus, type, payload: expect.objectContaining({ key }) },
      ]);
    }

    async function pressPrintable(key: string) {
      const down = await request({
        name: "down",
        key,
        ...(/^[A-Z]$/.test(key) && { modifier: "Shift" as const }),
      });
      const up = await request({ name: "up", key });
      if (testsSelectSpace && key === " ") {
        // Select captures Space while typing, including its native default click on release.
        expect(down.events.filter(({ type }) => type === "topHardwareKey")).toEqual([
          {
            tag: expect.any(Number),
            type: "topHardwareKey",
            payload: expect.objectContaining({ key, focusedTag: down.focus }),
          },
        ]);
        expect(keyEvents(down)).toEqual([]);
        expect(keyEvents(up)).toEqual([]);
        expect(up.events.some(({ type }) => type === "topHardwareKey")).toBe(false);
      } else {
        expectPrintablePhase(down, "topKeyDown", key);
        expectPrintablePhase(up, "topKeyUp", key);
      }
      await settle();
    }

    async function menuSpace(tag: number, canceled = false) {
      const down = await request({ name: "down", key: " " });
      expect(down.focus).toBe(tag);
      expect(keyEvents(down)).toEqual([
        { tag, type: "topKeyDown", payload: expect.objectContaining({ key: " ", code: "Space" }) },
      ]);
      const activationCount = activations.length;
      const up = await request({ name: "up", key: " ", canceled });
      await settle();
      const blurred = [...down.events, ...up.events].some(
        (event) => event.tag === tag && event.type === "topBlur",
      );
      return { release: keyEvents(up), activationCount, blurred };
    }

    async function navigate(from: number, to: number) {
      for (let index = from; index !== to;) {
        await press(to > from ? "ArrowDown" : "ArrowUp");
        index += to > from ? 1 : -1;
        expect(highlight()).toEqual([index]);
      }
    }

    function visible(index: number) {
      const [, top, , height] = current.bounds[find(`row-${index}`)!.tag]!;
      const [, viewportTop, , viewportHeight] = current.bounds[find("scroller")!.tag]!;
      expect(height).toBe(30);
      expect(viewportHeight).toBe(100);
      expect(top).toBeGreaterThanOrEqual(viewportTop - 1);
      expect(top + height).toBeLessThanOrEqual(viewportTop + viewportHeight + 1);
    }

    function partlyVisible(index: number, edge: "top" | "bottom", visibleHeight: number) {
      const [, top, , height] = current.bounds[find(`row-${index}`)!.tag]!;
      const [, viewportTop, , viewportHeight] = current.bounds[find("scroller")!.tag]!;
      const overlap =
        Math.min(top + height, viewportTop + viewportHeight) - Math.max(top, viewportTop);
      expect(overlap).toBe(visibleHeight);
      if (edge === "top") {
        expect(top).toBeLessThan(viewportTop);
        expect(top + height).toBeGreaterThan(viewportTop);
      } else {
        const bottom = viewportTop + viewportHeight;
        expect(top).toBeLessThan(bottom);
        expect(top + height).toBeGreaterThan(bottom);
      }
    }

    async function hover(y: number, index?: number) {
      const [left, top] = current.bounds[find("scroller")!.tag]!;
      const result = await request({ name: "hover", x: left + 10, y: top + y });
      if (index !== undefined) expect(result.hit).toBe(find(`row-${index}`)!.tag);
      await settle();
      if (index !== undefined) expect(highlight()).toEqual([index]);
      return result;
    }

    async function sendKey(key: string, modifier?: Action["modifier"]) {
      await request({ name: "down", key, modifier });
      await request({ name: "up", key });
      await settle();
    }

    function expectOwner(id: string) {
      const owner = find(id)!;
      expect(current.focus).toBe(owner.tag);
      expect(nativeIdentity(owner).focused).toBe(true);
    }

    async function pressHost(id: string, finger = false) {
      const tag = find(id)!.tag;
      const [left, top] = current.bounds[tag]!;
      const contact = finger ? "finger" : "mouse";
      const down = await request({ name: contact + "-down", x: left + 8, y: top + 8 });
      expect(down.hit).toBe(tag);
      const release = await request({ name: contact + "-up", x: left + 8, y: top + 8 });
      await settle();
      return release;
    }

    async function clickRovingTrigger() {
      const trigger = find("trigger")!;
      const [x, y] = current.bounds[trigger.tag]!;
      const down = await request({ name: "mouse-down", x: x + 10, y: y + 10 });
      expect(down.hit).toBe(trigger.tag);
      await request({ name: "mouse-up", x: x + 10, y: y + 10 });
      await settle();
      expect(isOpen()).toBe(true);
    }

    async function verifyForwardTab({ outer, close }: ForwardTabFixture) {
      await settle();
      if (outer) {
        await request({ name: "focus", tag: find("outer-trigger")!.tag });
        await sendKey("Enter");
      }
      const outerTag = find("outer-popup")?.tag;
      if (outer) expect(outerTag).toEqual(expect.any(Number));
      await clickRovingTrigger();
      const firstItem = find("row-0")!;
      const after = find("after")!;
      expect(after.name).toBe("AndroidTextInput");
      await request({ name: "focus", tag: firstItem.tag });
      await settle();
      expectOwner("row-0");

      const down = await request({ name: "down", key: "Tab" });
      expect(down.events).toContainEqual(
        expect.objectContaining({
          type: "topHardwareKey",
          payload: expect.objectContaining({
            key: "Tab",
            focusedTag: firstItem.tag,
            menuTabTarget: after.tag,
          }),
        }),
      );
      await request({ name: "up", key: "Tab" });
      await settle();
      expect(closeReasons).toEqual(["focus-out"]);
      if (close === "veto") {
        expect(isOpen()).toBe(true);
        expectOwner("row-0");
      } else {
        expect(find("popup")).toBeUndefined();
        expectOwner(close === "focus" ? "caller-target" : "after");
      }
      if (outer) expect(find("outer-popup")?.tag).toBe(outerTag);
    }

    async function verifyRovingMenu({ original, outer }: RovingFixture) {
      await settle();
      let outerPopupTag: number | undefined;
      if (outer) {
        await request({ name: "focus", tag: find("outer-trigger")!.tag });
        await sendKey("Enter");
        outerPopupTag = find("outer-popup")?.tag;
        expect(outerPopupTag).toEqual(expect.any(Number));
      }
      if (original.line === 847) {
        await request({ name: "focus", tag: find("before")!.tag });
        await sendKey("Tab");
        expectOwner("trigger");
        await clickRovingTrigger();
        // A primary Android mouse press on the Menu without a List enters the first row.
        focusOnItem(0);
      } else {
        expect(isOpen()).toBe(true);
        await request({ name: "focus", tag: find("row-0")!.tag });
        await settle();
        expectOwner("row-0");
      }
      for (const [key, index] of original.search) {
        await pressPrintable(key);
        focusOnItem(index);
      }
      if (original.line === 810) {
        expect(nativeIdentity(find("row-1")!)).toMatchObject({ enabled: false, focused: false });
        expect(highlight()).toEqual([2]);
      }
      expect(activations).toEqual([]);
      if (outer) {
        await sendKey("ArrowDown");
        expectOwner("row-3");
        expect(nativeIdentity(find("row-3")!).enabled).toBe(false);
        await sendKey("Enter");
        expectOwner("row-3");
        expect(activations).toEqual([]);
        expect(isOpen()).toBe(true);
      }

      await sendKey("Escape");
      expect(isOpen()).toBe(false);
      expectOwner("trigger");
      if (outer) expect(find("outer-popup")?.tag).toBe(outerPopupTag);
      await sendKey("Tab", "Shift");
      expectOwner("before");
      await sendKey("Tab");
      expectOwner("trigger");
      await sendKey("Enter");
      focusOnItem(0);
      await pressPrintable(original.search[0][0]);
      focusOnItem(original.search[0][1]);
      await sendKey("Escape");
      expect(isOpen()).toBe(false);
      expectOwner("trigger");
      if (outer) expect(find("outer-popup")?.tag).toBe(outerPopupTag);
    }

    async function verifyCommit() {
      const trigger = find("trigger")!;
      if (name === "commit-arrow-veto") {
        await request({ name: "focus", tag: trigger.tag });
        await sendKey("ArrowDown");
        expect(arrowVeto).toHaveBeenCalledTimes(1);
        expect(isOpen()).toBe(false);
        expect(current.focus).toBe(trigger.tag);
        return;
      }
      if (name === "commit-veto") {
        await request({ name: "focus", tag: trigger.tag });
        await sendKey(" ");
        expect(openAttempt).toHaveBeenCalledTimes(1);
        expect(isOpen()).toBe(false);
        expect(current.focus).toBe(trigger.tag);
        expect(activations).toEqual([]);
        return;
      }
      if (name === "commit-pointer-reopen") {
        await request({ name: "focus", tag: trigger.tag });
        await sendKey("Enter");
        focusOnItem(0);
        await sendKey("Escape");
        expect(isOpen()).toBe(false);
        await open();
        noHighlight();
        expect(current.focus).toBe(find("scroller")!.tag);
        expect(activations).toEqual([]);
        return;
      }
      const isForm = name === "commit-form";
      if (isForm) {
        await open();
        await sendKey("Escape");
        expect(isOpen()).toBe(false);
      }
      if (name.startsWith("commit-open-") || (isForm && family !== "combobox")) {
        await request({ name: "focus", tag: trigger.tag });
        await sendKey(name === "commit-open-space" ? " " : "Enter");
        expect(isOpen()).toBe(true);
        expect(activations).toEqual([]);
        expect(selections).toEqual([]);
        if (!isForm) {
          focusOnItem(0);
          return;
        }
        await sendKey("Escape");
        expect(isOpen()).toBe(false);
      }
      await open("ArrowDown");
      await press("ArrowDown");
      focusOnItem(1);
      if (name === "commit-tab" || name === "commit-shift-tab") {
        const backward = name === "commit-shift-tab";
        const destination = backward ? (family === "combobox" ? "before" : "trigger") : "after";
        const target = find(destination)!;
        const initialIdentity = nativeIdentity(target).nodeId;
        const source = current.focus;
        const down = await request({
          name: "down",
          key: "Tab",
          modifier: backward ? "Shift" : undefined,
        });
        if (family === "combobox") {
          expect(down.focus).toBe(target.tag);
          expect(down.events).toContainEqual(
            expect.objectContaining({ tag: source, type: "topBlur" }),
          );
        } else {
          expect(down.events).toContainEqual(
            expect.objectContaining({
              type: "topHardwareKey",
              payload: expect.objectContaining({
                key: "Tab",
                focusedTag: source,
                menuTabTarget: target.tag,
                shiftKey: backward,
              }),
            }),
          );
        }
        await request({ name: "up", key: "Tab" });
        await settle();
        expect(find("trigger")?.props?.accessibilityState?.expanded).toBe(false);
        expectOwner(destination);
        expect(find(destination)?.tag).toBe(target.tag);
        expect(nativeIdentity(target).nodeId).toBe(initialIdentity);
        expect(activations).toEqual([]);
        expect(selections).toEqual([]);
        return;
      }
      const cancel = name === "commit-escape";
      await sendKey(cancel ? "Escape" : name === "commit-space" ? " " : "Enter");
      expect(isOpen()).toBe(false);
      expect(activations).toEqual(cancel ? [] : [items[1]]);
      expect(selections).toEqual(cancel || family === "menu" ? [] : [items[1]]);
      if (isForm) {
        expect(submit).toHaveBeenCalledTimes(0);
        await request({ name: "focus", tag: find("submit")!.tag });
        await sendKey("Enter");
        expect(submit).toHaveBeenCalledTimes(1);
        expect(submit.mock.results[0]?.value).toEqual({
          type: "submit",
          canceled: true,
          form: true,
          submitter: true,
        });
      } else {
        expect(current.focus).toBe(trigger.tag);
        expect(nativeIdentity(trigger).focused).toBe(true);
        if (cancel) expect(activeDescendant()).toBeUndefined();
      }
    }

    async function verifyLateSelection() {
      await settle();
      const scroller = find("scroller")!.tag;
      if (name.startsWith("late-multiple")) {
        const apple = find("row-0")!;
        const date = find("row-3")!;
        expect(highlight()).toEqual([0]);
        expect(activeDescendant()).toBe(nativeIdentity(apple).nativeID);
        expect(nativeIdentity(date).selected).toBe(true);
        await request({ name: "user-scroll", y: 90 });
        await settle();
        expect(current.offset).toBe(90);
        onHighlight.mockClear();
        const finger = name === "late-multiple-finger";
        const supportsHighlight = !finger && name !== "late-multiple-optout";
        if (!finger) await hover(8, current.pointerEvents && supportsHighlight ? 3 : undefined);
        const release = await pressHost("row-3", finger);
        expect(
          release.events.find(({ type }) => type === "topTouchEnd")?.primaryResponderClick,
        ).toBe(!finger && !current.pointerEvents);
        expect(multipleChanges.mock.calls).toEqual([[["apple"]]]);
        expect(onHighlight.mock.calls.map(([value, details]) => [value, details.reason])).toEqual(
          supportsHighlight ? [["date", "pointer"]] : [],
        );
        expect(nativeIdentity(date).selected).toBe(false);
        expect(nativeIdentity(apple).selected).toBe(true);
        const activeRow = supportsHighlight ? date : apple;
        expect(highlight()).toEqual([supportsHighlight ? 3 : 0]);
        expect(activeDescendant()).toBe(nativeIdentity(activeRow).nativeID);
        expect(current.offset).toBe(90);
        return;
      }
      if (name === "late-initial") {
        const selected = find("row-1")!;
        expect(highlight()).toEqual([1]);
        expect(activeDescendant()).toBe(nativeIdentity(selected).nativeID);
        expect(nativeIdentity(selected).selected).toBe(true);
        expect(current.offset).toBe(20);
        expect(popupCommands).toContainEqual({
          tag: scroller,
          name: "scrollTo",
          args: [0, 20, false],
        });
        return;
      }
      await request({ name: "user-scroll", y: 12 });
      await settle();
      expect(current.offset).toBe(12);
      if (name.startsWith("late-blur")) {
        await pressHost("trigger");
        expectOwner("trigger");
        await pressHost("after");
        if (name === "late-blur-tab") {
          if (current.focus === find("trigger")!.tag) await sendKey("Tab");
          expect(current.focus).not.toBe(find("trigger")!.tag);
          expect(trace.flatMap(({ reading }) => reading.events)).toContainEqual(
            expect.objectContaining({ type: "topBlur", tag: find("trigger")!.tag }),
          );
        }
      } else {
        const moved = await hover(8, current.pointerEvents ? 0 : undefined);
        expect(moved.hit).toBe(find("row-0")!.tag);
        const pointerTargets = moved.events
          .filter(({ type }) => type === "topPointerMove")
          .map(({ tag }) => tag);
        expect(pointerTargets).toEqual(current.pointerEvents ? [find("row-0")!.tag] : []);
        if (name === "late-hover-delivery") {
          expect(highlight()).toEqual(current.pointerEvents ? [0] : []);
          return;
        }
        expect(highlight()).toEqual([0]);
        if (name === "late-leave") {
          const after = find("after")!.tag;
          const [left, top] = current.bounds[after]!;
          expect((await request({ name: "hover", x: left + 8, y: top + 8 })).hit).toBe(after);
          await settle();
          expect(highlight()).toEqual([]);
        }
      }
      if (name !== "late-leave") expect(popupCommands).toEqual([]);
      const priorCommands = popupCommands.length;
      const offset = current.offset;
      if (name.startsWith("late-blur")) await pressHost("submit");
      else await render(true);
      await settle();
      expect(find("scroller")!.tag).toBe(scroller);
      const banana = find("row-1")!;
      expect(nativeIdentity(banana).selected).toBe(true);
      const active = name === "late-hover" ? 0 : undefined;
      expect(highlight()).toEqual(active === undefined ? [] : [active]);
      expect(activeDescendant()).toBe(
        active === undefined ? undefined : nativeIdentity(find(`row-${active}`)!).nativeID,
      );
      expect(popupCommands.slice(priorCommands)).toEqual([]);
      expect(current.offset).toBe(offset);
    }

    try {
      if (lateSelection) {
        await verifyLateSelection();
        return;
      }
      if (forwardTab) {
        await verifyForwardTab(forwardTab);
        return;
      }
      if (roving) {
        await verifyRovingMenu(roving);
        return;
      }
      if (name === selectKeyboardHighlight || name === selectGroupedNavigation) {
        await open("ArrowDown");
        focusOnItem(0);
        if (name === selectKeyboardHighlight) {
          expect(nativeIdentity(find("row-0")!).description).toBe("Apple");
          onHighlight.mockClear();
          await pressPrintable("b");
          focusOnItem(1);
          expect(onHighlight.mock.calls).toEqual([
            ["banana", expect.objectContaining({ reason: "keyboard" })],
          ]);
        } else {
          for (const id of ["fruit-label", "separator", "vegetable-label"]) {
            nativeIdentity(find(id)!);
          }
          for (const [key, index, label] of [
            ["ArrowDown", 1, "banana"],
            ["ArrowDown", 2, "carrot"],
            ["End", 3, "leek"],
            ["Home", 0, "apple"],
          ] as const) {
            await press(key);
            focusOnItem(index);
            expect(nativeIdentity(find(`row-${index}`)!).description).toBe(label);
          }
        }
        return;
      }
      if (selectSearchOptions[name]) {
        await open("ArrowDown");
        expect(isOpen()).toBe(true);
        focusOnItem(0);
        expect(nativeIdentity(find("row-0")!).description).toBe("Option 1");
        await pressPrintable("f");
        focusOnItem(1);
        await pressPrintable("r");
        const match = name === selectLabelPrefix ? 2 : 1;
        focusOnItem(match);
        expect(nativeIdentity(find(`row-${match}`)!).description).toBe(`Option ${match + 1}`);
        return;
      }
      if (testsSelectSpace) {
        await settle();
        expect(isOpen()).toBe(true);
        const first = find("row-0")!;
        const second = find("row-1")!;
        expect([hostText(first), hostText(second)]).toEqual(["Item One", "Item Two"]);
        expect(nativeIdentity(first)).toMatchObject({ description: "Item One", selected: false });
        expect(nativeIdentity(second)).toMatchObject({ description: "Item Two", selected: false });
        if (name === selectTrailingSpace) {
          expectOwner("scroller");
          expect(firstOptionRef.current).toBeTruthy();
          await React.act(async () => firstOptionRef.current!.focus());
          // Read the public request before advancing the popup's pending opening timer.
          await request({ name: "settle" });
          expectOwner("row-0");
        } else {
          await request({ name: "focus", tag: first.tag });
        }
        await settle();
        expectOwner("row-0");

        for (const key of name === selectSpaceInSearch ? "Item T" : "item t ") {
          await pressPrintable(key);
          expect(activations).toEqual([]);
          expect(selections).toEqual([]);
          expect(hostText(find("value")!)).toBe("");
          expect(isOpen()).toBe(true);
        }
        focusOnItem(1);
        expect(nativeIdentity(second).selected).toBe(false);
        if (name === selectSpaceInSearch) return;

        const [left, top, width, height] = current.bounds[second.tag]!;
        const x = left + Math.floor(width / 2);
        const y = top + Math.floor(height / 2);
        const down = await request({ name: "mouse-down", x, y });
        expect(down.hit).toBe(second.tag);
        expect(down.events).toContainEqual(
          expect.objectContaining({ tag: second.tag, type: "topTouchStart" }),
        );
        expect(selections).toEqual([]);
        const up = await request({ name: "mouse-up", x, y });
        expect(up.hit).toBe(second.tag);
        expect(up.events).toContainEqual(
          expect.objectContaining({ tag: second.tag, type: "topTouchEnd" }),
        );
        const pointerPhases = [...down.events, ...up.events].filter(({ type }) =>
          ["topPointerDown", "topPointerUp", "topClick"].includes(type),
        );
        expect(pointerPhases).toEqual(
          down.pointerEvents
            ? [
                ...["topPointerDown", "topPointerUp"].map((type) => ({
                  tag: second.tag,
                  type,
                  payload: expect.objectContaining({
                    pointerType: "mouse",
                    isPrimary: true,
                    button: 0,
                    buttons: type === "topPointerDown" ? 1 : 0,
                  }),
                })),
                {
                  tag: second.tag,
                  type: "topClick",
                  payload: expect.objectContaining({ pointerType: "mouse", button: 0 }),
                },
              ]
            : [],
        );
        await settle();
        expect(activations).toEqual(["two"]);
        expect(selections).toEqual(["two"]);
        expect(isOpen()).toBe(false);
        expect(hostText(find("value")!)).toBe("two");
        return;
      }
      if (name.startsWith("selected-")) {
        const index = name === "selected-nearby" ? 2 : 8;
        const key =
          name === "selected-up" ? "ArrowUp" : name === "selected-down" ? "ArrowDown" : undefined;
        await open(key);
        if (name === "selected-mark" || name === "selected-nearby") {
          const selected = items.flatMap((_, position) =>
            nativeIdentity(find(`row-${position}`)!).selected ? [position] : [],
          );
          expect(selected).toEqual([index]);
        }
        if (name !== "selected-mark") expect(highlight()).toEqual([index]);
        if (name === "selected-reveal" || name === "selected-nearby") visible(index);
        expect(activations).toEqual([]);
        expect(selections).toEqual([]);
      } else if (name === "dialog-escape") {
        await open("ArrowDown");
        const parent = find("parent-dialog")!;
        expect(nativeIdentity(parent).shown).toBe(true);
        focusOnItem(0);
        await press("Escape");
        expect(isOpen()).toBe(false);
        expect(find("parent-dialog")?.tag).toBe(parent.tag);
        expect(nativeIdentity(parent).shown).toBe(true);
        await press("Escape");
        expect(find("parent-dialog")).toBeUndefined();
        expect(current.identities[parent.tag]).toBeUndefined();
        expect(activations).toEqual([]);
        expect(selections).toEqual([]);
      } else if (name.startsWith("commit-")) {
        await verifyCommit();
        expect(trace.flatMap(({ reading }) => reading.rejectedCommands)).not.toContainEqual(
          expect.objectContaining({ missingDestination: true }),
        );
      } else if (name.startsWith("a11y-")) {
        const last = name === "a11y-open-last";
        await open(last ? "ArrowUp" : "ArrowDown");
        focusOnItem(last ? 11 : 0);
        if (name === "a11y-option-name") {
          expect(nativeIdentity(find("row-0")!).description).toBe("First choice");
          await press("ArrowDown");
          focusOnItem(1);
        } else if (name === "a11y-removed") {
          await render(true);
          await settle();
          noHighlight();
          expect(find("row-0")).toBeUndefined();
        } else if (name === "a11y-two-editors") {
          await press("ArrowDown");
          focusOnItem(1);
          await press("Escape");
          noHighlight();
          expect(isOpen()).toBe(false);
        }
      } else if (observesNavigation) {
        await open("ArrowDown");
        focusOnItem(0);
        const veto = name === "navigation-default-veto";
        vetoNavigation = veto;
        const keySteps: [key: string, index: number][] = veto
          ? [["ArrowDown", 0]]
          : [
              ["ArrowDown", 1],
              ["ArrowUp", 0],
            ];
        if (!veto && family !== "combobox") keySteps.push(["End", 11], ["Home", 0]);
        for (const [key, index] of keySteps) {
          const start = await request({ name: "position-ancestor" });
          expect(start.navigation?.offset).toBe(160);
          const focused = start.focus;
          navigationEvents.length = 0;
          const before = navigationTrace.length;
          const down = await request({ name: "down", key });
          await request({ name: "up", key });
          await settle();
          expect(down.navigation).toMatchObject({
            offset: 160,
            focusBefore: focused,
            defaultHandled: null,
          });
          expect(down.navigation?.preImeHandled || down.navigation?.dispatchHandled).toBe(true);
          expect(current.navigation?.offset).toBe(160);
          expect(navigationEvents).toEqual([{ key, target: focused, ownTarget: true }]);
          expect(navigationTrace.slice(before)).toEqual([{ key, defaultPrevented: !veto }]);
          focusOnItem(index);
        }
        if (!veto) {
          if (family === "combobox") {
            for (const key of ["End", "Home"]) {
              const before = navigationTrace.length;
              const down = await request({ name: "down", key });
              await request({ name: "up", key });
              expect(down.events.filter(({ type }) => type === "topHardwareKey")).toEqual([]);
              expect(
                navigationTrace.slice(before).some(({ defaultPrevented }) => defaultPrevented),
              ).toBe(false);
              await settle();
              focusOnItem(0);
            }
          }
          for (const [key] of keySteps) {
            await request({ name: "focus-navigation-control" });
            await request({ name: "position-ancestor" });
            const down = await request({ name: "down", key });
            await request({ name: "up", key });
            expect(down.navigation).toMatchObject({
              controlFocused: true,
              preImeHandled: false,
              defaultHandled: true,
            });
            expect(down.navigation?.offset).not.toBe(160);
          }
        }
      } else if (name.startsWith("veto-")) {
        await open("ArrowDown");
        focusOnItem(0);
        expect(arrowVeto).toHaveBeenCalledTimes(0);
        await press("ArrowDown");
        focusOnItem(0);
        expect(arrowVeto).toHaveBeenCalledTimes(1);
      } else if (name.startsWith("boundary-")) {
        await request({ name: "settle" });
        for (const id of ["before", "after"]) {
          const outside = find(id)!;
          await request({ name: "focus", tag: outside.tag });
          expect(current.focus).toBe(outside.tag);
        }
        await open(name === "boundary-last" ? "ArrowUp" : "ArrowDown");
        const itemCount = items.filter((_, index) => find(`row-${index}`)).length;
        if (name === "boundary-first" || name === "boundary-last") {
          const first = name === "boundary-first";
          const start = first ? 0 : items.length - 1;
          expect(itemCount).toBe(items.length);
          expect(highlight()).toEqual([start]);
          if (family === "combobox") focusOnItem(start);
          await press(first ? "ArrowUp" : "ArrowDown");
          if (family === "combobox") {
            noHighlight();
            expect(current.focus).toBe(find("trigger")!.tag);
          } else {
            const destination = family === "select" ? start : items.length - 1 - start;
            focusOnItem(destination);
          }
        } else if (name === "boundary-single") {
          expect(itemCount).toBe(1);
          visible(0);
          expect(highlight()).toEqual([0]);
          if (family === "combobox") checkActiveOption(items[0]!);
          await press("ArrowDown");
          if (family === "combobox") {
            noHighlight();
            await press("ArrowDown");
          }
          expect(highlight()).toEqual([0]);
          if (family === "combobox") checkActiveOption(items[0]!);
          await request({ name: "down", key: "Enter" });
          await request({ name: "up", key: "Enter" });
          await settle();
          expect(isOpen()).toBe(false);
          expect(activations).toEqual([items[0]]);
          if (family === "combobox") noHighlight();
        } else {
          const empty = name === "boundary-empty";
          expect(itemCount).toBe(empty ? 0 : items.length);
          const focusInPopup = () => {
            const popup = find("popup");
            if (!popup) return false;
            const popupHosts = new Map<number, Node>();
            project(popup, popupHosts);
            return popupHosts.has(current.focus);
          };
          const trigger = find("trigger")!.tag;
          if (empty) {
            if (family === "combobox") expect(current.focus).toBe(trigger);
            else expect(focusInPopup()).toBe(true);
          } else {
            visible(0);
            for (const [index] of items.entries()) {
              expect(nativeIdentity(find(`row-${index}`)!).enabled).toBe(false);
            }
          }
          for (const key of ["ArrowDown", "ArrowUp", "Enter"]) {
            await request({ name: "down", key });
            await request({ name: "up", key });
          }
          await settle();
          if (family === "combobox") noHighlight();
          const focusedInPopup = focusInPopup();
          if (empty && family === "combobox") expect(current.focus).toBe(trigger);
          else if (empty) expect(focusedInPopup).toBe(true);
          else expect(focusedInPopup || current.focus === trigger).toBe(true);
          expect(activations).toEqual([]);
          expect(selections).toEqual([]);
        }
      } else if (name === "disabled-end-activation") {
        await open("ArrowDown");
        await press("End");
        const last = find("row-11")!;
        expect(current.focus).toBe(last.tag);
        expect(nativeIdentity(last).enabled).toBe(false);
        for (const key of ["Enter", " "]) {
          await request({ name: "down", key });
          await request({ name: "up", key });
          await settle();
          expect(isOpen()).toBe(true);
          expect(activations).toEqual([]);
          expect(selections).toEqual([]);
        }
        await press("Home");
        expect(highlight()).toEqual([0]);
      } else if (name.startsWith("keys-")) {
        await open("ArrowDown");
        const [start] = highlight();
        expect(start).toBeDefined();
        if (name.endsWith("ends")) {
          const disabled = name === "keys-disabled-ends";
          expect(nativeIdentity(find("row-11")!).enabled).toBe(!disabled);
          expect(nativeIdentity(find("row-0")!).enabled).toBe(!disabled);
          await press("End");
          expect(highlight()).toEqual([11]);
          await press("Home");
          expect(highlight()).toEqual([0]);
        } else if (name === "keys-disabled") {
          expect(start).toBe(0);
          expect(nativeIdentity(find("row-2")!).enabled).toBe(false);
          await navigate(0, 1);
          await press("ArrowDown");
          expect(highlight()).toEqual([2]);
          checkActiveOption(items[2]!);
          await press("ArrowUp");
          expect(highlight()).toEqual([1]);
          checkActiveOption(items[1]!);
        } else {
          const checkIndex =
            name === "keys-focus"
              ? focusOnItem
              : (index: number) => expect(highlight()).toEqual([index]);
          checkIndex(start!);
          await press("ArrowDown");
          checkIndex(start! + 1);
          await press("ArrowUp");
          checkIndex(start!);
        }
      } else if (name.startsWith("hover-")) {
        if (name === "hover-after-key") {
          await open("ArrowDown");
          await navigate(highlight()[0]!, 3);
        } else {
          await open();
          if (family === "combobox") noHighlight();
        }
        const index = {
          "hover-focus": 2,
          "hover-leave": 1,
          "hover-arrow": 4,
          "hover-enter": 6,
          "hover-after-key": 1,
        }[name]!;
        const viewport = find("scroller")!;
        const item = find(`row-${index}`)!;
        let relativeTop = current.bounds[item.tag]![1] - current.bounds[viewport.tag]![1];
        const height = current.bounds[item.tag]![3];
        if (relativeTop < 0 || relativeTop + height > current.bounds[viewport.tag]![3]) {
          await request({ name: "user-scroll", y: current.offset + relativeTop });
          await settle();
          relativeTop = current.bounds[item.tag]![1] - current.bounds[viewport.tag]![1];
        }
        await hover(relativeTop + Math.floor(height / 2), index);
        focusOnItem(index);
        if (name === "hover-leave") {
          const [x, y] = bounds[find("after")!.tag]!;
          const leave = await request({ name: "hover", x: x + 10, y: y + 10 });
          expect(leave.hit).toBe(find("after")!.tag);
          await settle();
          noHighlight();
          await request({ name: "down", key: "Enter" });
          await request({ name: "up", key: "Enter" });
          await settle();
          expect(activations).toEqual([]);
          expect(selections).toEqual([]);
        } else if (name === "hover-arrow") {
          await press("ArrowDown");
          focusOnItem(5);
        } else if (name === "hover-enter") {
          await request({ name: "down", key: "Enter" });
          await request({ name: "up", key: "Enter" });
          await settle();
          expect(isOpen()).toBe(false);
          if (family === "combobox") noHighlight();
          expect(activations).toEqual([items[6]]);
          expect(selections).toEqual(family === "menu" ? [] : [items[6]]);
        }
      } else if (name === "pointer-opening") {
        await open();
        noHighlight();
        if (family === "combobox") {
          expect(current.focus).toBe(find("trigger")!.tag);
          expect(nativeIdentity(find("trigger")!).focused).toBe(true);
        } else {
          const viewport = find("scroller")!;
          expect(current.focus).toBe(viewport.tag);
          expect(nativeIdentity(viewport).focused).toBe(true);
        }
        await press("ArrowDown");
        focusOnItem(0);
      } else if (name === "disabled-first") {
        await open("ArrowDown");
        expect(nativeIdentity(find("row-0")!).enabled).toBe(false);
        focusOnItem(1);
      } else if (name === "reopening") {
        await open("ArrowDown");
        focusOnItem(0);
        await navigate(0, 7);
        focusOnItem(7);
        await press("Escape");
        expect(find("trigger")?.props?.accessibilityState?.expanded).toBe(false);
        if (family === "combobox") noHighlight();
        await open();
        noHighlight();
        const reopenedFocus = find(family === "combobox" ? "trigger" : "scroller")!;
        expect(current.focus).toBe(reopenedFocus.tag);
        expect(nativeIdentity(reopenedFocus).focused).toBe(true);
      } else if (name === "opening" || name === "wrap") {
        await open("ArrowUp");
        expect(highlight()).toEqual([11]);
        expect(current.offset).toBe(260);
        visible(11);
        if (name === "wrap") {
          await press("ArrowDown");
          expect(highlight()).toEqual([0]);
          expect(current.offset).toBe(0);
          visible(0);
        }
      } else if (name === "edges") {
        await open();
        expect(current.offset).toBe(0);
        partlyVisible(3, "bottom", 10);
        await hover(95, 3);
        expect(current.offset).toBe(0);
        await request({ name: "user-scroll", y: 45 });
        await settle();
        expect(current.offset).toBe(45);
        partlyVisible(1, "top", 15);
        await hover(5, 1);
        expect(current.offset).toBe(45);
        expect(popupCommands).toEqual([]);
      } else if (name === "stationary") {
        await open();
        await hover(45, 1);
        const initial = current.offset;
        await navigate(1, 9);
        expect(current.offset).toBeGreaterThan(initial);
        const stationary = await hover(45);
        expect(stationary.hit).not.toBe(find("row-1")!.tag);
        expect(stationary.events).toContainEqual(
          expect.objectContaining({ tag: find("row-1")!.tag, type: "topPointerLeave" }),
        );
        if (family !== "combobox") {
          expect(stationary.events).toContainEqual(
            expect.objectContaining({ tag: stationary.hit, type: "topPointerEnter" }),
          );
        }
        expect(stationary.events.some(({ type }) => type === "topPointerMove")).toBe(false);
        expect(highlight()).toEqual([9]);
        visible(9);
        const hit = items.findIndex((_, index) => stationary.hit === find(`row-${index}`)!.tag);
        expect(hit).toBeGreaterThanOrEqual(0);
        expect(hit).not.toBe(9);
        await hover(46, hit);
      } else if (testsSearchTimeout) {
        await open("ArrowDown");
        focusOnItem(0);
        await pressPrintable("b");
        focusOnItem(1);
        if (name === "typeahead-pause") {
          await React.act(async () => {
            jest.advanceTimersByTime(1000);
          });
        }
        await pressPrintable("c");
        focusOnItem(name === "typeahead-pause" ? 2 : 1);
        expect(isOpen()).toBe(true);
      } else if (name === "typeahead-guards") {
        await open("ArrowDown");
        focusOnItem(0);
        for (const modifier of ["Control", "Alt", "Meta"] as const) {
          const down = await request({ name: "down", key: "i", modifier });
          const up = await request({ name: "up", key: "i" });
          expect(keyEvents(down)).toHaveLength(down.genericKeys ? 1 : 0);
          expect(keyEvents(up)).toHaveLength(up.genericKeys ? 1 : 0);
          await settle();
          focusOnItem(0);
        }
        const down = await request({ name: "down", key: "I" });
        expectPrintablePhase(down, "topKeyDown", "I");
        const up = await request({ name: "up", key: "I", canceled: true });
        if (up.genericKeys) expectPrintablePhase(up, "topKeyUp", "I");
        else expect(keyEvents(up)).toEqual([]);
        await settle();
        focusOnItem(0);

        if (!up.genericKeys) {
          const canceledDown = await request({ name: "down", key: "I", canceled: true });
          expect(keyEvents(canceledDown)).toEqual([]);
          const unmatchedUp = await request({ name: "up", key: "I" });
          expect(keyEvents(unmatchedUp)).toEqual([]);
        }

        const input = find("typeahead-editor")!;
        await request({ name: "focus", tag: input.tag });
        const inputDown = await request({ name: "down", key: "t" });
        const inputUp = await request({ name: "up", key: "t" });
        if (inputDown.genericKeys) {
          expectPrintablePhase(inputDown, "topKeyDown", "t");
          expectPrintablePhase(inputUp, "topKeyUp", "t");
        } else {
          expect(keyEvents(inputDown)).toEqual([]);
          expect(keyEvents(inputUp)).toEqual([]);
        }
        await settle();
        expect(nativeIdentity(input)).toMatchObject({ focused: true, text: "t" });
        expect(isOpen()).toBe(true);
      } else if (name.startsWith("space-") && name !== "space-canceled-release") {
        const unrelated = name === "space-unrelated";
        await open(unrelated ? undefined : "ArrowDown");
        const target = find(
          unrelated ? "unrelated-button" : name === "space-disabled" ? "row-1" : "row-0",
        )!.tag;
        await request({ name: "focus", tag: target });
        const { release, activationCount } = await menuSpace(target);
        if (unrelated) {
          expect(release).toEqual([
            { tag: target, type: "topKeyUp", payload: expect.objectContaining({ key: " " }) },
            { tag: target, type: "topClick", payload: { timeStamp: expect.any(Number) } },
          ]);
          expect(activationCount).toBe(0);
          expect(activations).toEqual(["unrelated"]);
          expect(isOpen()).toBe(true);
        } else {
          const closes = name === "space-activation";
          expect(release).toEqual([
            {
              tag: closes ? expect.any(Number) : target,
              type: "topKeyUp",
              payload: expect.objectContaining({ key: " " }),
            },
          ]);
          const expected = name === "space-key-veto" || name === "space-disabled" ? [] : ["Item 0"];
          expect(activationCount).toBe(expected.length);
          expect(activations).toEqual(expected);
          expect(isOpen()).toBe(!closes);
        }
      } else {
        await open("ArrowDown");
        const openingHighlight = highlight();
        expect(openingHighlight).toHaveLength(1);
        if (name === "minimal") {
          expect(openingHighlight).toEqual([0]);
          await navigate(0, 8);
          visible(8);
          expect(current.offset).toBe(170);
          const offset = current.offset;
          const count = popupCommands.length;
          await navigate(8, 7);
          visible(7);
          expect(current.offset).toBe(offset);
          expect(popupCommands.length).toBe(count);
          await navigate(7, 9);
          visible(9);
          expect(current.offset - offset).toBeGreaterThan(0);
          expect(current.offset - offset).toBeLessThanOrEqual(31);
          expect(current.offset).toBe(200);
          const lowerOffset = current.offset;
          await navigate(9, 2);
          visible(2);
          expect(current.offset).toBeLessThan(lowerOffset);
          expect(current.offset).toBe(60);
        } else if (name === "end-home") {
          await press("End");
          expect(highlight()).toEqual([11]);
          visible(11);
          expect(current.offset).toBe(260);
          await press("Home");
          expect(highlight()).toEqual([0]);
          visible(0);
          expect(current.offset).toBe(0);
        } else if (family === "menu") {
          for (const key of "Item") await pressPrintable(key);
          const match = (openingHighlight[0]! + 1) % items.length;
          expect(highlight()).toEqual([match]);
          const target = find(`row-${match}`)!.tag;
          const { release, blurred } = await menuSpace(target, name === "space-canceled-release");
          await pressPrintable("9");
          expect(highlight()).toEqual([9]);
          visible(9);
          expect(current.offset).toBe(200);
          expect(current.focus).toBe(find("row-9")!.tag);
          expect(release).toEqual([
            { tag: target, type: "topKeyUp", payload: expect.objectContaining({ key: " " }) },
          ]);
          expect(blurred).toBe(false);
          expect(activations).toEqual([]);
          expect(isOpen()).toBe(true);
        } else {
          for (const key of "Item") await pressPrintable(key);
          await press(" ");
          await pressPrintable("9");
          expect(highlight()).toEqual([9]);
          visible(9);
          expect(current.offset).toBe(200);
          expect(current.focus).toBe(find("row-9")!.tag);
          expect(isOpen()).toBe(true);
          expect(selections).toEqual([]);
          expect(activations).toEqual([]);
        }
      }
      if (activeOptionEvidence && family === "combobox") {
        const tag = find("trigger")!.tag;
        const changes: (string | null)[] = [];
        const deliveredToParent: (string | null)[] = [];
        let previous: string | null = null;
        for (const { reading } of trace) {
          const description = reading.identities[tag]?.stateDescription ?? null;
          if (description !== previous) changes.push(description);
          previous = description;
          for (const _event of reading.accessibilityEvents) deliveredToParent.push(description);
        }
        expect(deliveredToParent).toEqual(changes);
      }
      // Only the scrolling cases require all scroll commands to address the same viewport.
      if (observeFocus) return;
      const viewport = find("scroller")?.tag;
      for (const command of popupCommands) {
        expect(command.tag).toBe(viewport);
        expect(command.args).toEqual([0, expect.any(Number), false]);
        expect(command.args[1]).toBeGreaterThanOrEqual(0);
        expect(command.args[1]).toBeLessThanOrEqual(260);
      }
    } finally {
      write(id + "-summary", {
        trace,
        popupCommands,
        activations,
        selections,
        closeReasons,
        ...(observesNavigation && { navigationTrace }),
      });
      write(`${id}-${step}-request`, { action: { name: "done" } });
    }
  },
);
