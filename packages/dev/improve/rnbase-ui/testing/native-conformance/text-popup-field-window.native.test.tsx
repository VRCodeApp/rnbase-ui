import * as React from "react";

import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.setTimeout(330_000);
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
  const attributes = {
    RnbaseDisabledFocusRegistration: { targetTag: "number", targetDisabled: "boolean" },
    RnbaseHardwareKeyScope: {
      inputTag: "number",
      buttonActivation: "boolean",
      keyBindings: "Array",
      menuBindings: "Array",
      menuTrigger: "boolean",
      dialogKeyboardMode: "String",
      menuTabAnchor: "Map",
      popoverFocusTag: "number",
      popupViewFocus: "boolean",
      popoverTabBindings: "Array",
      retainedExitTabAnchor: "number",
      popupTabBindings: "Array",
      comboboxTabBindings: "Array",
      comboboxTabAnchor: "Map",
      comboboxArrowBindings: "Array",
      textInputMode: "String",
      editorContentInvalid: "boolean",
      filterTrigger: "boolean",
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

const fabric = createFabricHarness({
  viewFocus: true,
  imperativeEvents: true,
  getBoundingClientRect: ({ props }) => {
    if (props?.testID === "input" || props?.testID === "trigger") return [0, 0, 240, 48];
    return [0, 100, 240, 48];
  },
});
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { Pressable, Text, View, findNodeHandle } =
  require("react-native") as typeof import("react-native");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");
const { Autocomplete } =
  require("@rnbase-ui/react/autocomplete") as typeof import("@rnbase-ui/react/autocomplete");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { Field } = require("@rnbase-ui/react/field") as typeof import("@rnbase-ui/react/field");
const { Form } = require("@rnbase-ui/react/form") as typeof import("@rnbase-ui/react/form");
const { Input } = require("@rnbase-ui/react/input") as typeof import("@rnbase-ui/react/input");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

const cases = require("#text-popup-field-window-cases") as [string, string][];

type FieldState = { focused?: boolean; touched?: boolean; valid?: boolean | null };
const callbacks = () => ({
  state: {} as FieldState,
  validate: jest.fn(),
  value: jest.fn(),
  submit: jest.fn(),
  open: jest.fn(),
  triggerBlur: jest.fn(),
  popupBlur: jest.fn(),
  inputBlur: jest.fn(),
  inputState: {} as FieldState,
  highlighted: null as string | null,
  ownerSubmissions: jest.fn(),
  otherSubmissions: jest.fn(),
  otherValues: jest.fn(),
  ancestorEscape: jest.fn(),
  editorEscape: jest.fn(),
  escapeCapture: jest.fn(),
});
type Callbacks = ReturnType<typeof callbacks>;
function AutocompleteListForm({
  calls,
  list,
}: {
  calls: Callbacks;
  list: React.Ref<React.ComponentRef<typeof Autocomplete.List>>;
}) {
  const ownerForm = React.useRef<React.ComponentRef<typeof Form>>(null);
  const otherForm = React.useRef<React.ComponentRef<typeof Form>>(null);
  const otherButton = React.useRef<React.ComponentRef<typeof Button>>(null);
  return (
    <View testID="surface">
      <PortalHost>
        <Form
          ref={ownerForm}
          testID="owner-form"
          onSubmit={(event) => {
            calls.ownerSubmissions({
              owner: findNodeHandle(ownerForm.current),
              submitter: findNodeHandle(event.nativeEvent.submitter ?? null),
            });
          }}
          onFormSubmit={calls.submit}
        >
          <Field.Root name="q">
            <Autocomplete.Root
              items={["alpha", "alpine"]}
              submitOnItemClick
              onItemHighlighted={(value) => {
                calls.highlighted = value ?? null;
              }}
            >
              <Autocomplete.Input testID="input" showSoftInputOnFocus={false} />
              <Autocomplete.Portal>
                <Autocomplete.Positioner>
                  <Autocomplete.Popup testID="popup">
                    <Autocomplete.List ref={list} testID="list">
                      {(item: string) => (
                        <Autocomplete.Item key={item} value={item} testID={item}>
                          {item}
                        </Autocomplete.Item>
                      )}
                    </Autocomplete.List>
                  </Autocomplete.Popup>
                </Autocomplete.Positioner>
              </Autocomplete.Portal>
            </Autocomplete.Root>
          </Field.Root>
        </Form>
        <Form
          ref={otherForm}
          testID="other-form"
          onSubmit={(event) => {
            calls.otherSubmissions({
              owner:
                Object.is(event.target, otherForm.current) &&
                Object.is(event.currentTarget, otherForm.current),
              submitter: Object.is(event.nativeEvent.submitter, otherButton.current),
            });
          }}
          onFormSubmit={calls.otherValues}
        >
          <Input testID="other-input" name="other" defaultValue="unrelated" />
          <Button ref={otherButton} testID="other-submit" type="submit">
            Submit unrelated form
          </Button>
        </Form>
      </PortalHost>
    </View>
  );
}
const triggerOnly = (id: string) =>
  ["combobox-13091", "combobox-13134", "control-no-validation", "control-wrong-focus"].includes(id);
const retypes = (id: string) => id.startsWith("autocomplete-348");

function EscapeFixture({ id, calls, hidden }: { id: string; calls: Callbacks; hidden: boolean }) {
  const inline = id === "escape-4192";
  const items = inline || id === "escape-populated" ? ["a", "b"] : [];
  const list = (
    <Combobox.List testID="list">
      {(value: string) => (
        <Combobox.Item key={value} value={value}>
          <Text>{value}</Text>
        </Combobox.Item>
      )}
    </Combobox.List>
  );
  return (
    <View
      testID="surface"
      {...{
        onKeyDownCapture: (event: { nativeEvent: { key?: string }; stopPropagation(): void }) => {
          if (event.nativeEvent.key === "Escape") {
            calls.escapeCapture(event.nativeEvent);
            if (id === "escape-capture-veto") event.stopPropagation();
          }
        },
        onKeyDown: (event: { nativeEvent: { key?: string } }) => {
          if (event.nativeEvent.key === "Escape") calls.ancestorEscape(event.nativeEvent);
        },
      }}
    >
      <PortalHost>
        <Combobox.Root inline={inline} items={items} defaultOpen onOpenChange={calls.open}>
          <Combobox.Input
            testID="input"
            showSoftInputOnFocus={false}
            onKeyDown={(event) => {
              if (event.nativeEvent.key !== "Escape") return;
              calls.editorEscape(event.nativeEvent);
              if (id === "escape-editor-veto") {
                event.preventBaseUIHandler();
                event.stopPropagation();
              }
            }}
          />
          {inline ? (
            list
          ) : (
            <Combobox.Portal>
              <Combobox.Positioner
                testID="positioner"
                style={hidden ? { display: "none" } : undefined}
              >
                <Combobox.Popup testID="popup">
                  {list}
                  {id === "escape-4293" && (
                    <Combobox.Empty testID="empty">
                      <Text>No results.</Text>
                    </Combobox.Empty>
                  )}
                </Combobox.Popup>
              </Combobox.Positioner>
            </Combobox.Portal>
          )}
        </Combobox.Root>
      </PortalHost>
    </View>
  );
}

function Fixture({ id, calls }: { id: string; calls: Callbacks }) {
  if (retypes(id)) {
    const insertNext = id === "autocomplete-348-inserted-next";
    return (
      <View testID="surface">
        <PortalHost>
          <Autocomplete.Root
            items={["alpha", "alpine", "beta"]}
            autoHighlight
            onOpenChange={calls.open}
            onValueChange={calls.value}
            onItemHighlighted={(value) => {
              calls.highlighted = value ?? null;
            }}
          >
            <Autocomplete.Input
              testID="input"
              showSoftInputOnFocus={false}
              onBlur={calls.inputBlur}
            />
            <Autocomplete.Portal>
              <Autocomplete.Positioner testID="positioner">
                <Autocomplete.Popup testID="popup">
                  <Autocomplete.List testID="list">
                    {(item) => (
                      <Autocomplete.Item key={item} value={item} testID={item}>
                        {item}
                      </Autocomplete.Item>
                    )}
                  </Autocomplete.List>
                </Autocomplete.Popup>
              </Autocomplete.Positioner>
            </Autocomplete.Portal>
            {insertNext && <Pressable testID="inserted" accessibilityRole="button" />}
            <Pressable testID="outside" accessibilityRole="button" />
          </Autocomplete.Root>
        </PortalHost>
      </View>
    );
  }
  const autocomplete =
    id.startsWith("autocomplete-") ||
    id === "combobox-14500" ||
    id === "control-autocomplete-selection";
  const parts = autocomplete ? Autocomplete : Combobox;
  const triggerField = triggerOnly(id);
  const innerEditor = id === "combobox-12221" || id === "combobox-14500";
  const submit = [
    "combobox-13312",
    "combobox-12221",
    "autocomplete-3182",
    "control-combobox-selection",
  ].includes(id);
  const change = ["combobox-13359", "autocomplete-3227", "control-autocomplete-selection"].includes(
    id,
  );
  const mode =
    submit || id === "control-no-validation" ? "onSubmit" : change ? "onChange" : "onBlur";
  const items =
    id === "combobox-14500"
      ? []
      : triggerField || id === "combobox-13359" || id === "combobox-13398"
        ? [["1", "Option 1"]]
        : autocomplete
          ? submit || id === "control-autocomplete-selection"
            ? [
                ["one", "Option 1"],
                ["two", "Option 2"],
              ]
            : [["valid", "Valid Option"]]
          : [
              ["a", "a"],
              ["b", "b"],
            ];
  const editor = (
    <parts.Input
      testID="input"
      showSoftInputOnFocus={false}
      className={(state: FieldState) => {
        calls.inputState = state;
        return undefined;
      }}
      render={id === "combobox-12221" ? <Input testID="input" /> : undefined}
    />
  );
  const invalidValue = autocomplete
    ? submit || id === "control-autocomplete-selection"
      ? "one"
      : "invalid"
    : submit
      ? "a"
      : "1";
  const popupProps = {
    required: submit,
    defaultOpen: id === "combobox-14500",
    defaultValue: id === "combobox-14500" ? "query" : undefined,
    onOpenChange: calls.open,
    onValueChange: calls.value,
    onItemHighlighted(value: string | undefined) {
      calls.highlighted = value ?? null;
    },
  };
  const Root: React.ComponentType<React.PropsWithChildren<typeof popupProps>> = parts.Root;
  const content = (
    <Field.Root
      name={id === "combobox-12221" ? "combobox" : undefined}
      validationMode={mode}
      className={(state) => {
        calls.state = state;
        return undefined;
      }}
      validate={(value, details) => {
        calls.validate(value, details);
        if (id === "combobox-14500") return;
        return triggerField || value === invalidValue ? "error" : null;
      }}
    >
      <Root {...popupProps}>
        {triggerField || innerEditor ? (
          <parts.Trigger testID="trigger" onBlur={calls.triggerBlur}>
            Open
          </parts.Trigger>
        ) : (
          editor
        )}
        {(id === "combobox-13312" || id === "control-combobox-selection") && (
          <Combobox.Clear testID="clear" keepMounted>
            Clear
          </Combobox.Clear>
        )}
        <parts.Portal>
          <parts.Positioner testID="positioner">
            <parts.Popup testID="popup" onBlur={calls.popupBlur}>
              {innerEditor && editor}
              {items.length > 0 && (
                <parts.List testID="list">
                  {items.map(([value, label]) => (
                    <parts.Item key={value} value={value} testID={value}>
                      {label}
                    </parts.Item>
                  ))}
                </parts.List>
              )}
            </parts.Popup>
          </parts.Positioner>
        </parts.Portal>
      </Root>
      {id === "combobox-12221" && (
        <Field.Error match="valueMissing" testID="error">
          required
        </Field.Error>
      )}
      {(id === "combobox-13398" || id === "autocomplete-3260") && <Field.Error testID="error" />}
    </Field.Root>
  );
  return (
    <View testID="surface">
      <PortalHost>
        {submit ? (
          <Form onFormSubmit={calls.submit}>
            {content}
            <Button testID="submit" type="submit">
              Submit
            </Button>
          </Form>
        ) : (
          <>
            {content}
            <Button testID="outside">
              <Text>Outside</Text>
            </Button>
          </>
        )}
      </PortalHost>
    </View>
  );
}

const exchange = process.env.RNBASE_TEXT_POPUP_FIELD_EXCHANGE!;
const filter = new RegExp(process.env.RNBASE_TEXT_POPUP_FIELD_FILTER ?? ".");
const selected = cases.filter(([id]) => filter.test(id));
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
type Node = NonNullable<ReturnType<typeof find>>;
type NativeEvent = {
  tag: number;
  type: string;
  projectedInitialText?: boolean;
  payload: {
    key?: string;
    text?: string;
    focusedTag?: number;
    relatedTarget?: number;
    pointerType?: string;
  };
};
type Frame = {
  focus: number;
  beforeCommands: number;
  beforeInput: number;
  observed?: {
    tag: number;
    className: string;
    focused: boolean;
    focusable: boolean;
    nativeID: string;
    genericKeys: boolean;
  };
  text?: string;
  editorContentInvalid?: boolean;
  listVisible: boolean;
  genericKeys: boolean;
  events: NativeEvent[];
};
type ProjectedNode = {
  tag: number;
  name: string;
  props: Record<string, unknown>;
  children: ProjectedNode[];
};
const hosts = new Set([
  "RCTView",
  "AndroidTextInput",
  "RCTScrollView",
  "RCTScrollContentView",
  "RnbaseHardwareKeyScope",
  "RnbaseDisabledFocusRegistration",
]);
const projectedProps = new Set([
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
  "targetTag",
  "targetDisabled",
  "inputTag",
  "buttonActivation",
  "keyBindings",
  "menuBindings",
  "menuTrigger",
  "dialogKeyboardMode",
  "menuTabAnchor",
  "popoverFocusTag",
  "popupViewFocus",
  "popoverTabBindings",
  "retainedExitTabAnchor",
  "popupTabBindings",
  "comboboxTabBindings",
  "comboboxTabAnchor",
  "comboboxArrowBindings",
  "textInputMode",
  "editorContentInvalid",
  "filterTrigger",
  "editable",
  "text",
  "showSoftInputOnFocus",
  "submitBehavior",
  "placeholder",
  "selection",
  "autoCapitalize",
  "onClick",
  "onPointerDown",
  "onPointerDownCapture",
  "onPointerUp",
  "onPointerUpCapture",
  "onPointerEnter",
  "onPointerLeave",
  "onPointerMove",
]);
const commandNames = new Set([
  "focus",
  "blur",
  "focusTarget",
  "focusMenuTarget",
  "focusPopupView",
  "focusPopoverTarget",
  "focusDialogTarget",
  "setTextAndSelection",
]);

function write(name: string, value: unknown) {
  const file = join(exchange, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}
async function settle(ms: number) {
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
});

(exchange ? test : test.skip).each(selected)("%s %s", async (id, title) => {
  const calls = callbacks();
  const list = React.createRef<React.ComponentRef<typeof Autocomplete.List>>();
  const control = id === "control-autocomplete-list-submit";
  const listSubmit = id === "autocomplete-2275" || id === "autocomplete-2787" || control;
  let index = 0;
  let observedListTag: number | undefined;
  let current = new Map<number, Node>();
  const trace: unknown[] = [];
  const failures: string[] = [];
  const editorValidityChecks: {
    text: string | undefined;
    expected: boolean;
    contentInvalid: boolean | undefined;
  }[] = [];
  function check(assertion: () => void) {
    try {
      assertion();
    } catch (error) {
      failures.push(`After packet ${index - 1}: ${String(error)}`);
    }
  }
  async function packet(
    action?: string,
    options: { target?: string; key?: string; text?: string; observe?: string } = {},
  ) {
    const timeout = index === 0 ? 300_000 : 45_000;
    const prefix = `${id}-${index++}`;
    const previous = current;
    current = new Map();
    function project(node: Node): ProjectedNode {
      current.set(node.tag, node);
      return {
        tag: node.tag,
        name: node.name,
        props: Object.fromEntries(
          Object.entries(node.props ?? {}).filter(([name]) => projectedProps.has(name)),
        ),
        children: node.children.filter((child) => hosts.has(child.name)).map(project),
      };
    }
    const commands = fabric.dispatchCommand.mock.calls
      .filter(([, name]) => commandNames.has(name))
      .map(([node, name, args]) => ({ tag: node.tag, name, args }));
    fabric.dispatchCommand.mockClear();
    observedListTag = find("list")?.tag ?? observedListTag;
    write(prefix + "-send", {
      tree: project(find("surface")!),
      commands,
      action,
      key: options.key,
      text: options.text,
      target: options.target ? find(options.target)?.tag : undefined,
      observe: options.observe ? find(options.observe)?.tag : undefined,
      input: find("input")?.tag,
      list: observedListTag,
    });
    const frame = await read(prefix + "-receive", timeout);
    await fabric.dispatchBatch(
      frame.events.flatMap(({ tag, type, payload, projectedInitialText }) => {
        const node = current.get(tag) ?? previous.get(tag);
        return node && !projectedInitialText ? [{ node, type, payload }] : [];
      }),
    );
    await settle(54);
    const name = (tag: number) =>
      current.get(tag)?.props?.testID ?? previous.get(tag)?.props?.testID ?? tag;
    const result = {
      action,
      ...options,
      focus: name(frame.focus),
      beforeCommands: name(frame.beforeCommands),
      beforeInput: name(frame.beforeInput),
      nativeText: frame.text,
      editorContentInvalid: frame.editorContentInvalid,
      nativeListVisible: frame.listVisible,
      listMounted: find("list") != null,
      genericKeys: frame.genericKeys,
      observed: frame.observed,
      commands: commands.map(({ tag, ...command }) => ({ ...command, target: name(tag) })),
      events: frame.events.map(({ tag, type, payload, projectedInitialText }) => ({
        type,
        target: name(tag),
        projectedInitialText,
        key: payload.key,
        text: payload.text,
        pointerType: payload.pointerType,
        relatedTarget: payload.relatedTarget,
        focusedTarget: payload.focusedTag == null ? undefined : name(payload.focusedTag),
      })),
      focused: calls.state.focused,
      touched: calls.state.touched,
      valid: calls.state.valid,
      highlight: calls.highlighted,
      opens: calls.open.mock.calls.map(([open, details]) => [open, details.reason]),
      inputBlurs: calls.inputBlur.mock.calls.length,
      validation: calls.validate.mock.calls.map(([value]) => value),
      values: calls.value.mock.calls.map(([value]) => value),
      ...(listSubmit && {
        submissions: calls.submit.mock.calls.map(([values]) => values),
        ownerSubmissions: calls.ownerSubmissions.mock.calls.map(([submission]) => submission),
        otherSubmissions: calls.otherSubmissions.mock.calls.map(([submission]) => submission),
        otherValues: calls.otherValues.mock.calls.map(([values]) => values),
      }),
    };
    trace.push(result);
    return result;
  }
  function focus(frame: { focus: unknown }, expected: string) {
    check(() => expect(frame.focus).toBe(expected));
  }
  async function ensureEditor(frame: { focus: unknown }) {
    focus(frame, "input");
    if (frame.focus !== "input") focus(await packet("focus", { target: "input" }), "input");
  }
  async function press(target: string) {
    await packet("mouse-down", { target });
    await packet("mouse-up", { target });
    return packet();
  }
  async function key(value: string) {
    await packet("key-down", { key: value });
    await packet("key-up", { key: value });
    return packet();
  }
  async function text(value: string) {
    let result;
    for (const letter of value) result = await packet("text", { text: letter });
    return result;
  }
  const invalid = () => calls.state.valid === false;
  async function checkEditorInvalid(expected: boolean) {
    const frame = await packet();
    editorValidityChecks.push({
      text: frame.nativeText,
      expected,
      contentInvalid: frame.editorContentInvalid,
    });
    check(() => expect(invalid()).toBe(expected));
    check(() => expect(frame.editorContentInvalid).toBe(expected));
  }
  const validate = () => calls.validate.mock.calls.map(([value]) => value);
  const values = () => calls.value.mock.calls.map(([value]) => value);
  const opens = () => calls.open.mock.calls.map(([open, details]) => [open, details.reason]);
  function untouched() {
    check(() => expect(calls.state.focused).toBe(true));
    check(() => expect(calls.state.touched).toBe(false));
    check(() => expect(invalid()).toBe(false));
    check(() => expect(validate()).toEqual([]));
  }

  try {
    await React.act(async () =>
      fabric.renderer.render(
        id.startsWith("escape-") ? (
          <EscapeFixture id={id} calls={calls} hidden={false} />
        ) : listSubmit ? (
          <AutocompleteListForm calls={calls} list={list} />
        ) : (
          <Fixture id={id} calls={calls} />
        ),
        surface,
        null,
        true,
      ),
    );
    const initial = await packet();
    if (id.startsWith("escape-")) {
      const hidden = id === "escape-4253" || id === "escape-4293";
      const inline = id === "escape-4192";
      if (!inline) expect(find("positioner")).toBeDefined();
      if (hidden) {
        await React.act(async () =>
          fabric.renderer.render(
            <EscapeFixture id={id} calls={calls} hidden />,
            surface,
            null,
            true,
          ),
        );
        const hiddenFrame = await packet();
        expect(hiddenFrame.listMounted).toBe(true);
        expect(hiddenFrame.nativeListVisible).toBe(false);
        expect(find("positioner")?.props).toMatchObject({ display: "none" });
      }
      const clicked = await press("input");
      expect(clicked.focus).toBe("input");
      if (inline) expect(clicked.nativeListVisible).toBe(true);
      const editorTag = find("input")!.tag;
      const escaped = await key("Escape");
      const veto = id === "escape-editor-veto" || id === "escape-capture-veto";
      expect(calls.escapeCapture.mock.calls.map(([event]) => event.target)).toEqual([editorTag]);
      expect(calls.editorEscape.mock.calls.map(([event]) => event.target)).toEqual(
        id === "escape-capture-veto" ? [] : [editorTag],
      );
      expect(calls.ancestorEscape).toHaveBeenCalledTimes(inline || id === "escape-4253" ? 1 : 0);
      if (veto) {
        expect(opens()).toEqual([]);
        expect(escaped.listMounted).toBe(true);
      } else if (!inline) {
        expect(opens()).toEqual([[false, "escape-key"]]);
        expect(escaped.listMounted).toBe(false);
      }
    } else if (listSubmit) {
      focus(await packet("focus", { target: "input" }), "input");
      const typed = await text("al");
      expect(typed?.nativeText).toBe("al");
      const highlighted = await key("ArrowDown");
      expect(highlighted.highlight).toBe("alpha");
      focus(highlighted, "input");
      expect(find("alpha")).toBeDefined();
      expect(find("alpine")).toBeDefined();

      const listTag = find("list")!.tag;
      expect(findNodeHandle(list.current)).toBe(listTag);
      await React.act(async () => list.current!.focus());
      const requested = await packet(undefined, { observe: "list" });
      expect(requested.beforeCommands).toBe("input");
      expect(requested.commands).toContainEqual(
        expect.objectContaining({ name: "focus", target: "list" }),
      );
      expect(requested.observed).toEqual(
        expect.objectContaining({
          tag: listTag,
          className: "ReactViewGroup",
          nativeID: expect.any(String),
        }),
      );
      await packet();
      const destination = await packet(undefined, { observe: "list" });
      expect(destination.observed).toEqual({ ...requested.observed, focused: false });
      expect(destination.highlight).toBe("alpha");
      expect(destination.nativeText).toBe("al");
      expect(calls.submit).not.toHaveBeenCalled();
      expect(calls.otherValues).not.toHaveBeenCalled();

      if (control) {
        focus(await packet("focus", { target: "other-submit" }), "other-submit");
      } else {
        focus(destination, "input");
      }
      const ownerTag = find("owner-form")!.tag;
      const enter = await packet("key-down", { key: "Enter" });
      check(() => expect(enter.beforeInput).toBe(control ? "other-submit" : "input"));
      const released = await packet("key-up", { key: "Enter" });
      const events = [...enter.events, ...released.events];
      const submitted = await packet();
      if (control) {
        expect(events).toContainEqual(
          expect.objectContaining({
            type: "topClick",
            target: "other-submit",
          }),
        );
        expect(submitted.submissions).toEqual([]);
        expect(submitted.ownerSubmissions).toEqual([]);
        expect(submitted.otherValues).toEqual([{ other: "unrelated" }]);
        expect(submitted.otherSubmissions).toEqual([{ owner: true, submitter: true }]);
      } else {
        check(() =>
          expect(events).toContainEqual(
            expect.objectContaining({
              type: "topSubmitEditing",
              target: "input",
              text: "al",
            }),
          ),
        );
        expect(submitted.submissions).toEqual([{ q: "alpha" }]);
        expect(submitted.ownerSubmissions).toEqual([{ owner: ownerTag, submitter: null }]);
        expect(submitted.otherValues).toEqual([]);
        expect(submitted.otherSubmissions).toEqual([]);
        expect(submitted.nativeText).toBe("alpha");
      }
    } else if (triggerOnly(id)) {
      focus(await packet("focus", { target: "trigger" }), "trigger");
      await key("Enter");
      check(() => expect(find("popup")).toBeDefined());
      if (id === "control-wrong-focus") {
        const external = await packet("focus", { target: "outside" });
        focus(external, "outside");
        check(() =>
          expect(external.events).toEqual(
            expect.arrayContaining([
              expect.objectContaining({ type: "topFocus", target: "outside" }),
            ]),
          ),
        );
        focus(await packet(), "outside");
        check(() =>
          expect(calls.state.focused && !calls.state.touched && validate().length === 0).toBe(
            false,
          ),
        );
        check(() => expect(calls.state.touched).toBe(true));
        check(() => expect(invalid()).toBe(true));
      } else {
        focus(await packet("focus", { target: "popup" }), "popup");
        await packet();
        untouched();
        check(() => expect(calls.triggerBlur).toHaveBeenCalledTimes(1));
        if (id !== "combobox-13091") {
          focus(await packet("focus", { target: "outside" }), "outside");
          focus(await packet(), "outside");
          check(() => expect(calls.popupBlur).toHaveBeenCalledTimes(1));
          check(() => expect(calls.state.touched).toBe(true));
          check(() => expect(calls.state.focused).toBe(false));
          check(() => expect(validate()).toHaveLength(id === "control-no-validation" ? 0 : 1));
          check(() => expect(invalid()).toBe(id !== "control-no-validation"));
          check(() =>
            expect(opens()).toEqual([
              [true, "trigger-press"],
              [false, "focus-out"],
            ]),
          );
        }
      }
    } else if (id === "combobox-12221") {
      check(() => expect(find("error")).toBeUndefined());
      focus(await press("submit"), "trigger");
      check(() => expect(calls.submit).not.toHaveBeenCalled());
      check(() => expect(invalid()).toBe(true));
      check(() => expect(find("error")).toBeDefined());
      const entry = await press("trigger");
      focus(entry, "input");
      check(() => expect(calls.inputState.valid).not.toBe(false));
    } else if (id === "combobox-14500") {
      focus(initial, "input");
      check(() => expect(initial.nativeText).toBe("query"));
      check(() => expect(validate()).toEqual([]));
      await press("outside");
      check(() => expect(validate()).toEqual(["query"]));
      check(() => expect(opens()).toEqual([[false, "outside-press"]]));
    } else if (id === "combobox-13312" || id === "control-combobox-selection") {
      await checkEditorInvalid(false);
      await press("submit");
      await checkEditorInvalid(true);
      await ensureEditor(await press("input"));
      focus(await key("ArrowDown"), "input");
      check(() => expect(calls.highlighted).toBe("a"));
      focus(await key("ArrowDown"), "input");
      check(() => expect(calls.highlighted).toBe("b"));
      const picked = await key("Enter");
      check(() => expect(values()).toEqual(["b"]));
      check(() => expect(picked.nativeText).toBe("b"));
      await checkEditorInvalid(false);
      focus(await press("clear"), "input");
      if (id === "control-combobox-selection") {
        await ensureEditor(await press("input"));
        await key("ArrowDown");
        check(() => expect(calls.highlighted).toBe("a"));
        await key("Enter");
        check(() => expect(values()).toEqual(["b", null, "a"]));
        await checkEditorInvalid(true);
      } else {
        focus(await key("Tab"), "submit");
        await checkEditorInvalid(true);
      }
    } else if (id === "combobox-13359" || id === "combobox-13398") {
      await checkEditorInvalid(false);
      await ensureEditor(await press("input"));
      focus(await key("ArrowDown"), "input");
      check(() => expect(calls.highlighted).toBe("1"));
      const picked = await key("Enter");
      focus(picked, "input");
      check(() => expect(picked.nativeText).toBe("1"));
      check(() => expect(values()).toEqual(["1"]));
      if (id === "combobox-13398") {
        check(() => expect(validate()).toEqual([]));
        await checkEditorInvalid(false);
        focus(await key("Tab"), "outside");
      }
      check(() => expect(validate()).toEqual(["1"]));
      await checkEditorInvalid(true);
    } else if (retypes(id)) {
      const editor = find("input")!;
      check(() => expect(editor.name).toBe("AndroidTextInput"));
      check(() => expect(find("outside")?.name).toBe("RCTView"));
      focus(await press("input"), "input");
      check(() => expect(find("list")).toBeUndefined());

      const typed = await text("al");
      check(() => expect(typed?.nativeText).toBe("al"));
      const ready = await packet();
      focus(ready, "input");
      check(() => expect(ready.nativeListVisible).toBe(true));
      check(() => expect(calls.highlighted).toBe("alpha"));
      check(() => expect(find("alpha")).toBeDefined());

      const enterDown = await packet("key-down", { key: "Enter" });
      const enterUp = await packet("key-up", { key: "Enter" });
      const picked = await packet();
      check(() =>
        expect(enterDown.events.filter(({ type }) => type === "topSubmitEditing")).toEqual([
          expect.objectContaining({ target: "input", text: "al" }),
        ]),
      );
      check(() =>
        expect(enterUp.events.some(({ type }) => type === "topSubmitEditing")).toBe(false),
      );
      focus(picked, "input");
      check(() => expect(picked.nativeText).toBe("alpha"));
      check(() => expect(picked.nativeListVisible).toBe(false));
      check(() => expect(find("list")).toBeUndefined());
      check(() => expect(values()).toEqual(["a", "al", "alpha"]));

      const cleared = await packet("replace-text", { text: "" });
      focus(cleared, "input");
      check(() => expect(cleared.nativeText).toBe(""));
      const retyped = await packet("text", { text: "a" });
      focus(retyped, "input");
      check(() => expect(retyped.nativeText).toBe("a"));
      check(() =>
        expect(retyped.events.filter(({ type }) => type === "topChange")).toEqual([
          expect.objectContaining({ target: "input", text: "a" }),
        ]),
      );
      const reopened = await packet();
      focus(reopened, "input");
      check(() => expect(reopened.nativeListVisible).toBe(true));
      check(() => expect(calls.inputBlur).not.toHaveBeenCalled());
      check(() => expect(find("input")?.tag).toBe(editor.tag));
      const beforeTab = opens().length;

      const next = id === "autocomplete-348" ? "outside" : "inserted";
      const down = await packet("key-down", { key: "Tab" });
      const up = await packet("key-up", { key: "Tab" });
      const settled = await packet();
      for (const frame of [down, up, settled]) {
        focus(frame, next);
        check(() =>
          expect(frame.commands.filter(({ name }) => name !== "setTextAndSelection")).toEqual([]),
        );
        check(() => expect(frame.nativeText).toBe("a"));
      }
      check(() => expect(down.beforeInput).toBe("input"));
      check(() =>
        expect(down.events.filter(({ type }) => type === "topKeyDown")).toEqual(
          down.genericKeys ? [expect.objectContaining({ target: "input", key: "Tab" })] : [],
        ),
      );
      check(() =>
        expect(up.events.filter(({ type }) => type === "topKeyUp")).toEqual(
          up.genericKeys ? [expect.objectContaining({ target: next, key: "Tab" })] : [],
        ),
      );
      check(() =>
        expect(down.events).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ type: "topBlur", target: "input" }),
            expect.objectContaining({ type: "topFocus", target: next }),
          ]),
        ),
      );
      check(() => expect(settled.nativeListVisible).toBe(false));
      check(() => expect(find("list")).toBeUndefined());
      check(() => expect(opens().slice(beforeTab)).toEqual([[false, "focus-out"]]));
      check(() => expect(calls.inputBlur).toHaveBeenCalledTimes(1));
      check(() => expect(values()).toEqual(["a", "al", "alpha", "", "a"]));
    } else if (id === "autocomplete-3182") {
      await checkEditorInvalid(false);
      const submitted = await press("submit");
      await checkEditorInvalid(true);
      await ensureEditor(submitted);
      for (const [value, expected] of [
        ["two", false],
        ["one", true],
        ["three", false],
      ] as const) {
        if (value !== "two") await packet("replace-text", { text: "" });
        const typed = await text(value);
        check(() => expect(typed?.nativeText).toBe(value));
        await checkEditorInvalid(expected);
      }
    } else if (id === "control-autocomplete-selection") {
      await ensureEditor(await press("input"));
      await key("ArrowDown");
      check(() => expect(calls.highlighted).toBeNull());
      await key("ArrowDown");
      check(() => expect(calls.highlighted).toBe("one"));
      await key("ArrowDown");
      check(() => expect(calls.highlighted).toBe("two"));
      await checkEditorInvalid(false);
      const valid = await key("Enter");
      check(() => expect(valid.nativeText).toBe("two"));
      await checkEditorInvalid(false);
      await packet("replace-text", { text: "" });
      await ensureEditor(await press("input"));
      await key("ArrowDown");
      check(() => expect(calls.highlighted).toBeNull());
      await key("ArrowDown");
      check(() => expect(calls.highlighted).toBe("one"));
      const invalidSelection = await key("Enter");
      check(() => expect(invalidSelection.nativeText).toBe("one"));
      await checkEditorInvalid(true);
    } else {
      await checkEditorInvalid(false);
      await ensureEditor(await press("input"));
      const typed = await text("invalid");
      check(() => expect(typed?.nativeText).toBe("invalid"));
      if (id === "autocomplete-3260") {
        check(() => expect(validate()).toEqual([]));
        await checkEditorInvalid(false);
        focus(await key("Tab"), "outside");
      }
      check(() => expect(validate()).toContain("invalid"));
      await checkEditorInvalid(true);
    }
  } finally {
    write(id + "-" + index + "-send", { action: "done" });
    write(id + "-summary", {
      title,
      trace,
      failures,
      ...(editorValidityChecks.length > 0 && { editorValidityChecks }),
      ...(id.startsWith("escape-") && {
        ancestor: calls.ancestorEscape.mock.calls.map(([event]) => [event.key, event.target]),
      }),
      opens: opens(),
      validation: validate(),
      values: values(),
    });
  }
  expect(failures).toEqual([]);
});
