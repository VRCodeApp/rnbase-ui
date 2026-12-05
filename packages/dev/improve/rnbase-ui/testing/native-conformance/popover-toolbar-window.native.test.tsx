import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

const pointerEvents = process.env.RNBASE_POPOVER_TOOLBAR_POINTER_EVENTS !== "0";
const imperativeFlags = process.env.RNBASE_POPOVER_TOOLBAR_IMPERATIVE_FLAGS;
const imperativeFocus = imperativeFlags === undefined ? pointerEvents : imperativeFlags === "1";
const fabric = createPopupWindowHarness({
  getBoundingClientRect: () => [80, 48, 80, 48],
  viewFocus: imperativeFocus,
  imperativeEvents: imperativeFocus,
});
const { NativeModules, Text, TextInput, View } =
  require("react-native") as typeof import("react-native");
let mousePress: { identity: number[]; route: number } | undefined;
Object.defineProperty(NativeModules, "RnbaseMouseModifiers", {
  configurable: true,
  value: {
    getPrimaryPressRoute: (...identity: number[]) =>
      mousePress && identity.every((value, index) => value === mousePress?.identity[index])
        ? mousePress.route
        : 0,
  },
});
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { AlertDialog } =
  require("@rnbase-ui/react/alert-dialog") as typeof import("@rnbase-ui/react/alert-dialog");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");
const { Popover } =
  require("@rnbase-ui/react/popover") as typeof import("@rnbase-ui/react/popover");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Toolbar } =
  require("@rnbase-ui/react/toolbar") as typeof import("@rnbase-ui/react/toolbar");

const { Tabs } = require("@rnbase-ui/react/tabs") as typeof import("@rnbase-ui/react/tabs");

const directory = process.env.RNBASE_POPOVER_TOOLBAR_EXCHANGE;
const genericKeys = process.env.RNBASE_POPOVER_TOOLBAR_GENERIC_KEYS !== "0";
const surface = 1;
const toolbarInteraction = (
  component: "AlertDialog" | "Dialog" | "Popover",
  assertion = "handles interactions",
) => "<Toolbar.Button /> › rendering other Base UI components › " + component + " › " + assertion;
const cases = [
  { id: "tabs-popover", title: "<Tabs.Root /> › popups › works inside Popover" },
  { id: "tabs-dialog", title: "<Tabs.Root /> › popups › works inside Dialog" },
  { id: "tabs-dialog-touch", title: "keeps touch opening from focusing a Dialog tab" },
  { id: "tabs-popover-touch", title: "keeps touch opening from focusing a Popover tab" },
  { id: "210", title: "does not relay composite keys from the popup to the toolbar" },
  { id: "242", title: "keeps composite keys working inside the popup content" },
  { id: "242-touch", title: "keeps the Popover editor unfocused after a finger opens it" },
  { id: "inner", title: "keeps the nested Toolbar's directional navigation and caller veto" },
  { id: "ordinary", title: "keeps ordinary directional navigation in the outer Toolbar" },
  {
    id: "dialog-arrow",
    title: toolbarInteraction("Dialog", "prevents composite keydowns from escaping"),
  },
  {
    id: "alert-arrow",
    title: toolbarInteraction("AlertDialog", "prevents composite keydowns from escaping"),
  },
  {
    id: "alert-arrow-touch",
    title: "keeps the touch-opened AlertDialog popup focused without editing",
  },
  { id: "alert-return", title: toolbarInteraction("AlertDialog") },
  {
    id: "alert-return-veto",
    title: "keeps the modal popup focused when the caller cancels Escape",
  },
  {
    id: "alert-return-final-focus",
    title: "honors a Toolbar AlertDialog finalFocus callback returning false",
  },
  {
    id: "alert-return-caller-editor",
    title: "preserves the caller's outside editor on AlertDialog close",
  },
  { id: "dialog-opt-out", title: "honors disabled initial focus inside a Toolbar" },
  { id: "dialog-editor", title: "keeps the caller's editor as the initial focus target" },
  { id: "dialog-enabled", title: toolbarInteraction("Dialog") },
  { id: "popover-enabled", title: toolbarInteraction("Popover") },
  {
    id: "dialog-enabled-veto",
    title: "keeps the portalled Dialog open when the caller vetoes Escape",
  },
  {
    id: "popover-enabled-veto",
    title: "keeps the portalled Popover open when the caller vetoes Escape",
  },
  {
    id: "dialog-enabled-opt-out",
    title: "honors false finalFocus on a keyboard-opened Toolbar Dialog",
  },
  {
    id: "dialog-enabled-caller-editor",
    title: "keeps the caller's outside editor focused when Escape closes the Toolbar Dialog",
  },
  {
    id: "menu-336",
    title: "<Toolbar.Button /> › rendering other Base UI components › Menu › handles interactions",
  },
  {
    id: "select-472",
    title:
      "<Toolbar.Button /> › rendering other Base UI components › Select › handles interactions",
  },
  { id: "menu-disabled", title: "keeps a disabled Toolbar Menu trigger keyboard-focusable" },
  { id: "select-disabled", title: "keeps a disabled Toolbar Select trigger keyboard-focusable" },
  { id: "menu-standalone", title: "opens and navigates a standalone Menu by keyboard" },
  { id: "select-standalone", title: "opens and selects in a standalone Select by keyboard" },
  { id: "menu-veto-open", title: "honors a Toolbar Menu opening veto" },
  { id: "menu-veto-close", title: "honors a Toolbar Menu Escape veto" },
  { id: "select-veto-open", title: "honors a Toolbar Select opening veto" },
  { id: "select-veto-value", title: "honors a Toolbar Select value veto" },
  { id: "select-veto-close", title: "honors a Toolbar Select close veto" },
  {
    id: "menu-mouse-veto-open",
    title:
      "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › canceling changes › stays closed when onOpenChange is canceled",
  },
  {
    id: "select-mouse-veto-open",
    title: "honors one opening veto per Android mouse gesture on a filterable Select",
  },
] as const;
const filter = new RegExp(process.env.RNBASE_POPOVER_TOOLBAR_FILTER ?? ".");
const selected = cases.filter(({ id }) => filter.test(id));
const listKeyCodes = {
  Tab: 61,
  Enter: 66,
  " ": 62,
  ArrowDown: 20,
  ArrowUp: 19,
  ArrowRight: 22,
  Escape: 111,
};
type ID = (typeof cases)[number]["id"];
type Frame = {
  before: number;
  focus: number;
  focusClass: string | null;
  focusIdentity: number;
  windowFocused: boolean;
  focusAncestors: number[];
  focusTimeline: [string, number, number][];
  selection?: [number, number];
  text?: string;
  attachedTags: number[];
  hit: number;
  genericKeys: boolean;
  imperativeFocus: boolean;
  imperativeEvents: boolean;
  pointerEvents: boolean;
  mouseInput: {
    action: string;
    source: number;
    pointerId: number;
    buttons: number;
    downTime: number;
  }[];
  stockRightCandidate?: number;
  keyInput?: { action: number; keyCode: number; source: number; downTime: number };
  observedHosts?: Record<number, { identity: number; attached: boolean; shown: boolean }>;
  events: {
    tag: number;
    type: string;
    primaryPressRoute?: number;
    payload: {
      key?: string;
      target?: number;
      targetSurface?: number;
      identifier?: number;
      timestamp?: number;
    };
  }[];
};
const observed = [
  "toolbar",
  "before",
  "first",
  "trigger",
  "last",
  "popup",
  "inside",
  "editor",
  "return-editor",
  "tab-list",
  "overview",
  "projects",
  "account",
  "inner-toolbar",
  "inner-first",
  "inner-last",
  "item-1",
  "item-2",
  "item-3",
  "item-a",
  "item-b",
];
const find = (id: string) => fabric.find(surface, id);
const tag = (id: string) => find(id)?.tag;

function isDialogCase(id: ID) {
  return id.startsWith("dialog-") || id.startsWith("alert-");
}

function isKeyboardOpen(id: ID) {
  return (
    id.startsWith("alert-return") ||
    id.startsWith("dialog-enabled") ||
    id.startsWith("popover-enabled")
  );
}

function isListPopup(id: ID) {
  return id.startsWith("menu-") || id.startsWith("select-");
}

function isMouseVeto(id: ID) {
  return id === "menu-mouse-veto-open" || id === "select-mouse-veto-open";
}

type OpenAttempt = {
  open: boolean;
  reason: string;
  canceled: boolean;
  pointerType?: string;
  pointerId?: number;
  timestamp?: number;
  responder: boolean;
};

function ListPopup({
  id,
  onChange,
  onAttempt,
}: {
  id: ID;
  onChange: (record: string) => void;
  onAttempt: (attempt: OpenAttempt) => void;
}) {
  const disabled = id.endsWith("-disabled");
  const mouseVeto = isMouseVeto(id);
  const standalone = id.endsWith("-standalone") || mouseVeto;
  const menu = id.startsWith("menu-");
  const firstMouseOpenCanceled = React.useRef(false);
  const click = mouseVeto ? undefined : () => onChange("click");
  function handleOpen(
    value: boolean,
    details: { reason: string; event: object; isCanceled: boolean; cancel(): void },
  ) {
    onChange(`open:${value}:${details.reason}`);
    if (mouseVeto) {
      if (value && !firstMouseOpenCanceled.current) {
        firstMouseOpenCanceled.current = true;
        details.cancel();
      }
      const event = details.event as {
        pointerType?: string;
        pointerId?: number;
        timestamp?: number;
      };
      onAttempt({
        open: value,
        reason: details.reason,
        canceled: details.isCanceled,
        pointerType: event.pointerType,
        pointerId: event.pointerId,
        timestamp: event.timestamp,
        responder: "changedTouches" in event,
      });
    } else if (id === `${menu ? "menu" : "select"}-veto-${value ? "open" : "close"}`) {
      details.cancel();
    }
  }
  const menuItems = mouseVeto ? (
    <Menu.Item testID="item-1">Rename</Menu.Item>
  ) : (
    <>
      <Menu.Item testID="item-1">1</Menu.Item>
      <Menu.Item testID="item-2">2</Menu.Item>
      <Menu.Item testID="item-3">3</Menu.Item>
    </>
  );
  const selectItems = (
    <>
      <Select.Item value="a" testID="item-a">
        a
      </Select.Item>
      <Select.Item value="b" testID="item-b">
        b
      </Select.Item>
    </>
  );
  const popup = menu ? (
    <Menu.Root onOpenChange={handleOpen}>
      {standalone ? (
        <Menu.Trigger testID="trigger" onClick={click}>
          {mouseVeto ? "Actions" : "Toggle"}
        </Menu.Trigger>
      ) : (
        <Toolbar.Button
          disabled={disabled}
          onClick={click}
          render={<Menu.Trigger testID="trigger">Toggle</Menu.Trigger>}
        />
      )}
      <Menu.Portal>
        <Menu.Positioner>
          <Menu.Popup testID="popup">
            {mouseVeto ? (
              <>
                <Menu.Input
                  testID="editor"
                  aria-label="Filter actions"
                  showSoftInputOnFocus={false}
                />
                <Menu.List>{menuItems}</Menu.List>
              </>
            ) : (
              menuItems
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  ) : (
    <Select.Root
      defaultValue="a"
      onOpenChange={handleOpen}
      onValueChange={(value, details) => {
        onChange(`value:${value}:${details.reason}`);
        if (id === "select-veto-value") details.cancel();
      }}
    >
      {standalone ? (
        <Select.Trigger testID="trigger" />
      ) : (
        <Toolbar.Button
          disabled={disabled}
          render={
            disabled ? (
              <Select.Trigger testID="trigger" nativeButton={false} />
            ) : (
              <Select.Trigger testID="trigger" />
            )
          }
        />
      )}
      {id === "select-veto-value" && (
        <Select.Value>{(value) => <View testID={`value-${value}`} />}</Select.Value>
      )}
      <Select.Portal>
        <Select.Positioner>
          <Select.Popup testID="popup">
            {mouseVeto ? (
              <>
                <Select.Input
                  testID="editor"
                  aria-label="Filter values"
                  showSoftInputOnFocus={false}
                />
                <Select.List>{selectItems}</Select.List>
              </>
            ) : (
              selectItems
            )}
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
  const filterable = menu ? (
    <Menu.FilterProvider>{popup}</Menu.FilterProvider>
  ) : (
    <Select.FilterProvider>{popup}</Select.FilterProvider>
  );
  return (
    <View testID="surface" collapsable={false}>
      <PortalHost>
        <View testID="before" focusable />
        {mouseVeto ? (
          filterable
        ) : standalone ? (
          popup
        ) : (
          <Toolbar.Root data-testid="toolbar">{popup}</Toolbar.Root>
        )}
      </PortalHost>
    </View>
  );
}

function Fixture({
  id,
  show,
  veto,
  onChange,
  onAttempt,
  onKey,
}: {
  id: ID;
  show: boolean;
  veto: boolean;
  onChange: (record: string) => void;
  onAttempt: (attempt: OpenAttempt) => void;
  onKey: (host: string, key: string) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const editor = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  const returnEditor = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  function overlayChange(value: boolean, details: { reason: string; cancel(): void }) {
    onChange(`${value}:${details.reason}`);
    if (!value && veto) details.cancel();
    if (!value && id.endsWith("caller-editor")) returnEditor.current!.focus();
  }
  if (id.startsWith("tabs-")) {
    const tabs = (
      <Tabs.Root defaultValue="overview" onValueChange={(value) => onChange("tab:" + value)}>
        <Tabs.List testID="tab-list">
          <Tabs.Tab testID="overview" value="overview">
            Overview
          </Tabs.Tab>
          <Tabs.Tab testID="projects" value="projects">
            Projects
          </Tabs.Tab>
          <Tabs.Tab testID="account" value="account">
            Account
          </Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="overview" />
        <Tabs.Panel value="projects" />
        <Tabs.Panel value="account" />
      </Tabs.Root>
    );
    return (
      <View testID="surface" collapsable={false}>
        <PortalHost>
          {id.startsWith("tabs-dialog") ? (
            <Dialog.Root onOpenChange={overlayChange}>
              <Dialog.Trigger testID="trigger">Open</Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Popup testID="popup">{tabs}</Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          ) : (
            <Popover.Root onOpenChange={overlayChange}>
              <Popover.Trigger testID="trigger">Open</Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner sideOffset={8}>
                  <Popover.Popup testID="popup">{tabs}</Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
          )}
        </PortalHost>
      </View>
    );
  }
  if (isListPopup(id)) return <ListPopup id={id} onChange={onChange} onAttempt={onAttempt} />;
  if (isDialogCase(id)) {
    const modal = id.startsWith("alert-");
    const parts = modal ? AlertDialog : Dialog;
    const keyboard = isKeyboardOpen(id);
    return (
      <View testID="surface" collapsable={false}>
        <PortalHost>
          <View testID="before" focusable />
          <Toolbar.Root
            data-testid="toolbar"
            onKeyDown={(event) => onKey("outer", event.nativeEvent.key)}
          >
            <parts.Root {...(!modal && { modal: false })} onOpenChange={overlayChange}>
              <Toolbar.Button render={<parts.Trigger testID="trigger" />}>dialog</Toolbar.Button>
              <parts.Portal>
                {keyboard && <parts.Backdrop />}
                <parts.Popup
                  testID="popup"
                  initialFocus={
                    id === "dialog-opt-out" ? false : id === "dialog-editor" ? editor : undefined
                  }
                  finalFocus={
                    id === "dialog-enabled-opt-out"
                      ? false
                      : id === "alert-return-final-focus"
                        ? (type) => {
                            onChange(`finalFocus:${type}`);
                            return false;
                          }
                        : undefined
                  }
                >
                  {(id === "dialog-editor" ||
                    id === "dialog-opt-out" ||
                    id === "alert-arrow-touch") && (
                    <TextInput
                      ref={editor}
                      testID="editor"
                      defaultValue="ab"
                      showSoftInputOnFocus={false}
                    />
                  )}
                  {keyboard && <parts.Title testID="title">title text</parts.Title>}
                </parts.Popup>
              </parts.Portal>
            </parts.Root>
            {!keyboard && <Toolbar.Button data-testid="last">empty</Toolbar.Button>}
          </Toolbar.Root>
          {id.endsWith("caller-editor") && (
            <TextInput ref={returnEditor} testID="return-editor" showSoftInputOnFocus={false} />
          )}
        </PortalHost>
      </View>
    );
  }
  if (id.startsWith("popover-enabled")) {
    return (
      <View testID="surface" collapsable={false}>
        <PortalHost>
          <View testID="before" focusable />
          <Toolbar.Root data-testid="toolbar">
            <Popover.Root onOpenChange={overlayChange}>
              <Toolbar.Button render={<Popover.Trigger testID="trigger" />}>Open</Toolbar.Button>
              <Popover.Portal>
                <Popover.Positioner>
                  <Popover.Popup testID="popup" style={{ width: 80 }}>
                    <Text testID="title">Content</Text>
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
          </Toolbar.Root>
        </PortalHost>
      </View>
    );
  }
  return (
    <View testID="surface" collapsable={false}>
      <PortalHost>
        <View testID="before" focusable />
        <Toolbar.Root
          data-testid="toolbar"
          onKeyDown={(event) => onKey("outer", event.nativeEvent.key)}
        >
          <Toolbar.Button data-testid="first">First</Toolbar.Button>
          {id === "ordinary" ? (
            <Toolbar.Button data-testid="trigger">Open</Toolbar.Button>
          ) : (
            <Popover.Root
              open={show && open}
              onOpenChange={(value, details) => {
                setOpen(value);
                onChange(`${value}:${details.reason}`);
              }}
            >
              <Toolbar.Button render={<Popover.Trigger testID="trigger" />}>Open</Toolbar.Button>
              {show && (
                <Popover.Portal>
                  <Popover.Positioner>
                    <Popover.Popup
                      testID="popup"
                      style={{ width: 80 }}
                      onKeyDown={(event) => onKey("popup", event.nativeEvent.key)}
                    >
                      {id === "210" ? (
                        <Button testID="inside">Inside</Button>
                      ) : id === "242" || id === "242-touch" ? (
                        <TextInput testID="editor" defaultValue="ab" showSoftInputOnFocus={false} />
                      ) : (
                        <Toolbar.Root data-testid="inner-toolbar">
                          <Toolbar.Button
                            data-testid="inner-first"
                            onKeyDown={(event) => {
                              onKey("inner", event.nativeEvent.key);
                              if (veto) event.preventBaseUIHandler();
                            }}
                          >
                            Inner first
                          </Toolbar.Button>
                          <Toolbar.Button data-testid="inner-last">Inner last</Toolbar.Button>
                        </Toolbar.Root>
                      )}
                    </Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              )}
            </Popover.Root>
          )}
          <Toolbar.Button data-testid="last">Last</Toolbar.Button>
        </Toolbar.Root>
      </PortalHost>
    </View>
  );
}

function write(name: string, data: unknown) {
  const file = join(directory!, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(data));
  renameSync(file + ".tmp", file);
}

async function read(name: string): Promise<Frame> {
  const file = join(directory!, name + ".json");
  const deadline = Date.now() + 100_000;
  while (!existsSync(file) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return JSON.parse(readFileSync(file, "utf8"));
}

jest.setTimeout(150_000);
beforeAll(() => {
  if (directory) write("scenarios", { ids: selected.map(({ id }) => id) });
});
afterEach(async () => {
  jest.restoreAllMocks();
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

(directory ? test : test.skip).each(selected)("$title", async ({ id }) => {
  const trace: unknown[] = [];
  const changes: string[] = [];
  const attempts: OpenAttempt[] = [];
  const keys: string[] = [];
  const issues: string[] = [];
  let step = 0;
  let nodes = new Map<number, PopupWindowNode>();
  const knownTags = new Set<number>();
  const frames = new Map<number, FrameRequestCallback>();
  let frameNumber = 0;
  jest.spyOn(globalThis, "requestAnimationFrame").mockImplementation((run) => {
    frames.set(++frameNumber, run);
    return frameNumber;
  });
  jest.spyOn(globalThis, "cancelAnimationFrame").mockImplementation((id) => {
    if (id != null) frames.delete(id);
  });

  function check(label: string, assert: () => void) {
    try {
      assert();
    } catch (error) {
      issues.push(`${label}: ${String(error)}`);
    }
  }

  function render(show = true, veto = false) {
    return React.act(async () => {
      fabric.renderer.render(
        <Fixture
          id={id}
          show={show}
          veto={veto}
          onChange={(record) => changes.push(record)}
          onAttempt={(attempt) => attempts.push(attempt)}
          onKey={(host, key) => keys.push(`${host}:${key}`)}
        />,
        surface,
        null,
        true,
      );
    });
  }

  async function packet(label: string, action?: string, target?: string, key?: string) {
    const previous = nodes;
    nodes = new Map();
    const tree = projectPopupWindow(
      find("surface")!,
      nodes,
      [
        "toolbarFocus",
        "compositeEndpointTags",
        "compositeTabOrientation",
        "compositeTabStop",
        "compositeCaptureAllArrows",
        "popoverTriggerTag",
        "toolbarDialogTriggerTag",
        "targetTag",
        "targetDisabled",
        "targetHoverable",
        "mouseFocusTimestamp",
      ],
      ["RnbaseDisabledFocusRegistration"],
    );
    const file = `${id}-${step++}`;
    const commands = takePopupFocusCommands(fabric, [
      "activateButton",
      "focusCompositeTab",
      "focusToolbarDialogPopup",
      ...(process.env.RNBASE_POPOVER_TOOLBAR_CONTROL !== "omit-toolbar-focus"
        ? ["focusToolbarItem", "focusToolbarItemFromKeyboard"]
        : []),
    ]);
    const tags = Object.fromEntries(observed.map((name) => [name, tag(name)]));
    for (const value of Object.values(tags)) {
      if (value != null) knownTags.add(value);
    }
    write(file + "-send", {
      tree,
      commands,
      action,
      key,
      target: target && tag(target),
      trigger: tag("trigger"),
      observeTags: [...knownTags],
      observeHosts:
        isListPopup(id) || isKeyboardOpen(id) || isDialogCase(id) || id.startsWith("tabs-")
          ? [...knownTags]
          : undefined,
    });
    const result = await read(file + "-receive");
    const start = result.events.find((event) => event.type === "topTouchStart");
    mousePress = start?.primaryPressRoute
      ? {
          route: start.primaryPressRoute,
          identity: [
            start.payload.targetSurface!,
            start.payload.target!,
            start.payload.identifier!,
            start.payload.timestamp!,
          ],
        }
      : undefined;
    await fabric.dispatchBatch(
      result.events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag) ?? previous.get(tag);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    trace.push({ label, tags, commands, result, changes: [...changes], keys: [...keys] });
    return result;
  }

  async function settle(label: string) {
    let result = await packet(label);
    for (let i = 0; i < 4 && frames.size; i++) {
      const callbacks = [...frames.values()];
      frames.clear();
      await React.act(async () => callbacks.forEach((run) => run(performance.now())));
      result = await packet(label + " frame " + i);
    }
    return result;
  }

  async function press(key: string, label = key) {
    const down = await packet(label + " down", "key-down", undefined, key);
    const up = await packet(label + " up", "key-up");
    return { down, up, settled: await settle(label) };
  }

  function focused(result: Frame, host: string, label: string) {
    check(label, () => {
      expect(tag(host)).toBeDefined();
      expect(result.focus).toBe(tag(host));
    });
  }

  async function listKey(key: keyof typeof listKeyCodes, label: string = key) {
    const input = await press(key, label);
    check(label + " is an Android keyboard down and release", () => {
      expect(input.down.keyInput).toMatchObject({
        action: 0,
        source: 257,
        keyCode: listKeyCodes[key],
      });
      expect(input.up.keyInput).toMatchObject({ ...input.down.keyInput, action: 1 });
    });
    return input.settled;
  }

  write(id + "-plan", {
    popoverToolbar: true,
    tracePopupFocus: true,
    filterListReplay: isMouseVeto(id) || id === "alert-arrow-touch",
    tracePopupPressRoute:
      id.startsWith("tabs-") || id === "242" || id === "242-touch" || id === "dialog-opt-out",
  });
  try {
    const vetoClose = id.endsWith("enabled-veto") || id === "alert-return-veto";
    await render(true, vetoClose);
    const mounted = await settle("mounted");
    check("the Window uses the requested stock RN key flags", () => {
      expect(mounted.genericKeys).toBe(genericKeys);
      expect(mounted.imperativeFocus).toBe(imperativeFocus);
      expect(mounted.imperativeEvents).toBe(imperativeFocus);
      expect(mounted.pointerEvents).toBe(pointerEvents);
      expect(mounted.windowFocused).toBe(true);
    });
    if (id.startsWith("tabs-")) {
      expect(tag("popup")).toBeUndefined();
      const touch = id.endsWith("-touch");
      const source = touch ? "finger" : "mouse";
      const down = await packet(
        source + " presses Open",
        touch ? "touch-down" : "mouse-down",
        "trigger",
      );
      const up = await packet(
        source + " releases Open",
        touch ? "touch-up" : "mouse-up",
        "trigger",
      );
      check("the gesture hits the trigger and opens the closed popup once", () => {
        expect(down.hit).toBe(tag("trigger"));
        expect(up.hit).toBe(tag("trigger"));
        const start = down.events.find((event) => event.type === "topTouchStart");
        expect(start?.primaryPressRoute).toBe(touch ? 0 : pointerEvents ? 2 : 1);
        expect(changes).toEqual(["true:trigger-press"]);
      });
      const opened = await settle("initial popup focus");
      for (const value of ["overview", "projects", "account"]) {
        expect(tag(value)).toBeDefined();
      }
      if (touch) {
        expect([tag("overview"), tag("projects"), tag("account")]).not.toContain(opened.focus);
        expect(issues).toEqual([]);
        return;
      }
      focused(opened, "overview", "opening focuses the first tab");
      const right = await press("ArrowRight");
      focused(right.settled, "projects", "ArrowRight focuses the second tab");
      check("manual navigation keeps Overview selected", () => {
        expect(find("overview")?.props).toMatchObject({ accessibilityState: { selected: true } });
        expect(find("projects")?.props).toMatchObject({ accessibilityState: { selected: false } });
        expect(changes).toEqual(["true:trigger-press"]);
      });
      expect(issues).toEqual([]);
      return;
    }
    if (id === "242-touch") {
      const down = await packet("finger presses Open", "touch-down", "trigger");
      const up = await packet("finger releases Open", "touch-up", "trigger");
      const opened = await settle("finger opening settles");
      expect(down.hit).toBe(tag("trigger"));
      expect(up.hit).toBe(tag("trigger"));
      expect(down.events.find((event) => event.type === "topTouchStart")?.primaryPressRoute).toBe(
        0,
      );
      expect(changes).toEqual(["true:trigger-press"]);
      expect(tag("editor")).toBeDefined();
      expect(opened.windowFocused).toBe(true);
      expect(opened.focus).not.toBe(tag("trigger"));
      expect(opened.focus).not.toBe(tag("editor"));
      expect(opened.focus).not.toBe(tag("last"));
      expect(issues).toEqual([]);
      return;
    }
    if (isKeyboardOpen(id)) {
      const trigger = tag("trigger");
      check("the public overlay starts closed", () => {
        expect(trigger).toBeDefined();
        expect(find("title")).toBeUndefined();
        expect(changes).toEqual([]);
      });
      await packet("focus before Toolbar", "focus", "before");
      const entered = await listKey("Tab");
      focused(entered, "trigger", "Tab focuses the Toolbar trigger");
      check("Tab leaves it closed", () => {
        expect(find("title")).toBeUndefined();
        expect(changes).toEqual([]);
      });
      const opened = await listKey("Enter");
      const popup = tag("popup");
      const openOwner = isDialogCase(id) ? "popup" : "trigger";
      focused(opened, openOwner, "keyboard opening has the expected Window focus owner");
      check("Enter opens once and mounts the public content", () => {
        expect(find("title")).toBeDefined();
        expect(tag("trigger")).toBe(trigger);
        expect(opened.attachedTags).toContain(popup);
        expect(opened.observedHosts?.[popup!]?.shown).toBe(true);
        if (openOwner === "popup") expect(opened.focusAncestors).not.toContain(tag("toolbar"));
        expect(opened.focusIdentity).not.toBe(0);
        expect(changes).toEqual(["true:trigger-press"]);
      });
      const expected = ["true:trigger-press", "false:escape-key"];
      if (vetoClose) {
        const canceled = await listKey("Escape", "vetoed Escape");
        focused(canceled, openOwner, "the veto keeps the same Window focus owner");
        check("Escape reaches the caller before the veto", () => {
          expect(changes).toEqual(expected);
          expect(tag("popup")).toBe(popup);
          expect(canceled.observedHosts?.[popup!]?.identity).toBe(
            opened.observedHosts?.[popup!]?.identity,
          );
          expect(canceled.focusIdentity).toBe(opened.focusIdentity);
          expect(find("title")).toBeDefined();
        });
        expected.push("false:escape-key");
        await render();
      }
      const closed = await listKey("Escape");
      const legacyReturn = process.env.RNBASE_POPOVER_TOOLBAR_CONTROL === "legacy-return";
      if (id === "dialog-enabled-opt-out" || id === "alert-return-final-focus") {
        if (id === "alert-return-final-focus") {
          expected.push("finalFocus:keyboard");
          focused(
            closed,
            "before",
            "the Window uses its ordinary fallback when the caller vetoes return",
          );
        }
        check("explicit false leaves the trigger unfocused", () =>
          expect(closed.focus).not.toBe(trigger),
        );
      } else if (id.endsWith("caller-editor")) {
        focused(closed, "return-editor", "the caller's editor receives and keeps Window focus");
        check("the caller used a stock editor", () =>
          expect(closed.focusClass).toBe("ReactEditText"),
        );
      } else if (!imperativeFocus && legacyReturn && isDialogCase(id)) {
        focused(
          closed,
          "before",
          "a bridge without the return command leaves stock focus on the preceding view",
        );
      } else {
        focused(closed, "trigger", "Escape restores the original Toolbar trigger");
        check("the trigger keeps its original native View", () =>
          expect(closed.focusIdentity).toBe(entered.focusIdentity),
        );
      }
      check("Escape closes once and removes the content", () => {
        expect(changes).toEqual(expected);
        if (id.startsWith("alert-return")) {
          expect(
            (find("toolbar")?.props as { toolbarFocus?: unknown } | undefined)?.toolbarFocus,
          ).toMatchObject({ active: trigger });
          expect(closed.observedHosts?.[trigger!]?.identity).toBe(entered.focusIdentity);
        }
        expect(tag("trigger")).toBe(trigger);
        expect(closed.attachedTags).not.toContain(popup);
        expect(find("title")).toBeUndefined();
      });
      expect(issues).toEqual([]);
      return;
    } else if (isListPopup(id)) {
      const menu = id.startsWith("menu-");
      const trigger = tag("trigger");
      function expectClosed(frame: Frame) {
        const popup = tag("popup");
        expect(find("trigger")?.props?.accessibilityState?.expanded).toBe(false);
        expect(popup == null ? undefined : frame.observedHosts?.[popup]?.shown).not.toBe(true);
      }
      check("starts closed with no callbacks", () => {
        expect(trigger).toBeDefined();
        expectClosed(mounted);
        expect(changes).toEqual([]);
      });
      if (isMouseVeto(id)) {
        check("the Window uses the requested pointer dispatch", () => {
          expect(mounted.pointerEvents).toBe(pointerEvents);
        });
        await packet("focus trigger", "focus", "trigger");
        const request = "open:true:trigger-press";
        async function clickTrigger(label: string, downRequests: string[]) {
          const down = await packet(label + " down", "mouse-down", "trigger");
          check(label + " down is the primary Android mouse at the trigger", () => {
            expect(down.hit).toBe(trigger);
            expect(down.mouseInput).toEqual([
              expect.objectContaining({
                action: "ACTION_DOWN",
                source: 8194,
                buttons: 1,
                pointerId: 0,
              }),
            ]);
            expect(
              down.events.filter(({ type }) => type === "topPointerDown").map(({ tag }) => tag),
            ).toEqual(pointerEvents ? [trigger] : []);
            expect(changes).toEqual(downRequests);
          });
          const up = await packet(label + " up", "mouse-up", "trigger");
          check(label + " release hits the same trigger and retains the gesture identity", () => {
            expect(up.hit).toBe(trigger);
            expect(up.mouseInput).toEqual([
              expect.objectContaining({ ...down.mouseInput[0], action: "ACTION_UP", buttons: 0 }),
            ]);
            const releases = up.events.filter(({ type }) =>
              ["topTouchEnd", "topPointerUp", "topClick"].includes(type),
            );
            expect(releases.map(({ type, tag }) => [type, tag])).toEqual(
              (pointerEvents ? ["topTouchEnd", "topPointerUp", "topClick"] : ["topTouchEnd"]).map(
                (type) => [type, trigger],
              ),
            );
          });
          return settle(label);
        }
        const vetoed = await clickTrigger("first mouse gesture", pointerEvents ? [request] : []);
        check(
          "one canceled request leaves the mounted trigger collapsed and the editor hidden",
          () => {
            expect(changes).toEqual([request]);
            expect(attempts).toMatchObject([
              {
                canceled: true,
                responder: !pointerEvents,
                pointerType: pointerEvents ? "mouse" : undefined,
              },
            ]);
            expectClosed(vetoed);
            const editor = tag("editor");
            expect(editor == null ? undefined : vetoed.observedHosts?.[editor]?.shown).not.toBe(
              true,
            );
            if (editor != null) expect(vetoed.focus).not.toBe(editor);
            expect(tag("trigger")).toBe(trigger);
          },
        );
        if (issues.length === 0) {
          const opened = await clickTrigger(
            "next mouse gesture",
            pointerEvents ? [request, request] : [request],
          );
          check("a fresh mouse gesture opens once and mounts the editor", () => {
            expect(changes).toEqual([request, request]);
            expect(attempts).toMatchObject([
              { canceled: true, responder: !pointerEvents },
              { canceled: false, responder: !pointerEvents },
            ]);
            expect(find("trigger")?.props?.accessibilityState?.expanded).toBe(true);
            const editor = tag("editor");
            expect(editor).toBeDefined();
            expect(opened.observedHosts?.[editor!]).toMatchObject({ attached: true, shown: true });
            expect(tag("trigger")).toBe(trigger);
          });
        }
        expect(issues).toEqual([]);
        return;
      }
      await packet("focus before Toolbar", "focus", "before");
      const tabbed = await listKey("Tab");
      focused(tabbed, "trigger", "Tab focuses the composed trigger");
      check("Tab does not open", () => expect(changes).toEqual([]));
      if (id.endsWith("-disabled")) {
        check("the focused trigger renders disabled accessibility state", () => {
          expect(find("trigger")?.props?.accessibilityState?.disabled).toBe(true);
        });
        let current = tabbed;
        for (const key of menu
          ? (["Enter", " ", "ArrowUp", "ArrowDown"] as const)
          : (["ArrowUp", "ArrowDown", "Enter", " "] as const)) {
          if (current.focus !== trigger) {
            await packet("focus before disabled trigger", "focus", "before");
            current = await listKey("Tab", "Return to disabled trigger");
          }
          focused(current, "trigger", "disabled trigger owns focus before " + key);
          current = await listKey(key);
        }
        check("disabled trigger never activates", () => {
          expectClosed(current);
          expect(changes).toEqual([]);
        });
      } else {
        const opened = await listKey(menu ? "Enter" : "ArrowDown", "Open");
        const opening = menu ? ["click", "open:true:trigger-press"] : ["open:true:list-navigation"];
        check("one opening request and the exact trigger callback", () => {
          expect(changes).toEqual(opening);
        });
        if (id.endsWith("-veto-open")) {
          focused(opened, "trigger", "opening veto leaves the trigger focused");
          check("opening veto keeps popup hidden", () => expectClosed(opened));
        } else {
          const popup = tag("popup");
          const nativePopup = popup == null ? undefined : opened.observedHosts?.[popup];
          focused(opened, menu ? "item-1" : "item-a", "opening focuses the first item");
          check("the popup role and committed native host agree", () => {
            expect(find("popup")?.props).toMatchObject({ role: menu ? "menu" : "list" });
            expect(nativePopup).toMatchObject({
              identity: expect.any(Number),
              attached: true,
              shown: true,
            });
          });
          const nav = menu
            ? ([
                ["ArrowDown", "item-2"],
                ["ArrowDown", "item-3"],
                ["ArrowUp", "item-2"],
              ] as const)
            : ([["ArrowDown", "item-b"]] as const);
          for (const [key, item] of nav) {
            const moved = await listKey(key, `${key} to ${item}`);
            focused(moved, item, "directional focus on " + item);
            check("navigation preserves the popup and does not activate " + item, () => {
              expect(tag("popup")).toBe(popup);
              expect(popup == null ? undefined : moved.observedHosts?.[popup]).toEqual(nativePopup);
              expect(changes).toEqual(opening);
            });
          }
          const closed = await listKey(menu ? "Escape" : "Enter", "Finish");
          check("finish calls each callback in order exactly once", () => {
            expect(changes).toEqual([
              ...opening,
              ...(menu
                ? ["open:false:escape-key"]
                : ["value:b:item-press", "open:false:item-press"]),
            ]);
          });
          if (id.endsWith("-veto-close")) {
            focused(closed, menu ? "item-2" : "item-b", "close veto keeps item focus");
            check("close veto preserves the same shown popup", () => {
              expect(tag("popup")).toBe(popup);
              expect(popup == null ? undefined : closed.observedHosts?.[popup]).toEqual(
                nativePopup,
              );
            });
          } else {
            focused(closed, "trigger", "final focus returns to the original trigger");
            check("the popup is hidden and the original trigger regains native focus", () => {
              expect(tag("trigger")).toBe(trigger);
              expect(closed.focusIdentity).toBe(tabbed.focusIdentity);
              expectClosed(closed);
              expect(popup == null ? undefined : closed.observedHosts?.[popup]?.shown).not.toBe(
                true,
              );
            });
            if (id === "select-veto-value") {
              check("value veto preserves the original selected value", () => {
                expect(find("value-a")).toBeDefined();
                expect(find("value-b")).toBeUndefined();
              });
            }
          }
        }
      }
      expect(issues).toEqual([]);
      return;
    } else if (isDialogCase(id)) {
      const trigger = tag("trigger");
      check("the Dialog starts closed", () => {
        expect(trigger).toBeDefined();
        expect(find("popup")).toBeUndefined();
        expect(changes).toEqual([]);
      });
      const touch = id === "alert-arrow-touch";
      const down = await packet(
        touch ? "finger presses trigger" : "mouse presses trigger",
        touch ? "touch-down" : "mouse-down",
        "trigger",
      );
      check("pressing the trigger leaves the popup closed until the accepted activation", () => {
        expect(changes).toEqual([]);
        expect(find("popup")).toBeUndefined();
      });
      const up = await packet(
        touch ? "finger releases trigger" : "mouse releases trigger",
        touch ? "touch-up" : "mouse-up",
        "trigger",
      );
      if (!touch) {
        check("both mouse phases hit the composed trigger", () => {
          expect(down.hit).toBe(trigger);
          expect(up.hit).toBe(trigger);
          expect(
            down.events.filter(({ type }) => type === "topPointerDown").map(({ tag }) => tag),
          ).toEqual(pointerEvents ? [trigger] : []);
          expect(
            up.events.filter(({ type }) => type === "topPointerUp").map(({ tag }) => tag),
          ).toEqual(pointerEvents ? [trigger] : []);
          expect(down.mouseInput).toEqual([
            expect.objectContaining({
              action: "ACTION_DOWN",
              source: 8194,
              buttons: 1,
            }),
          ]);
          expect(up.mouseInput).toEqual([
            expect.objectContaining({
              action: "ACTION_UP",
              source: 8194,
              buttons: 0,
              downTime: down.mouseInput[0]?.downTime,
            }),
          ]);
        });
      }
      const opened = await settle("Dialog opening focus");
      const popup = tag("popup");
      if (id === "dialog-opt-out" || id === "dialog-editor") {
        if (id === "dialog-opt-out") {
          check("the mouse down focuses its original trigger before the popup takes effect", () => {
            expect(
              down.events.find((event) => event.type === "topTouchStart")?.primaryPressRoute,
            ).toBe(pointerEvents ? 2 : 1);
            expect(up.focus).toBe(trigger);
            expect(opened.focusIdentity).toBe(up.focusIdentity);
          });
        }
        const owner = id === "dialog-opt-out" ? "trigger" : "editor";
        focused(opened, owner, "the caller controls initial focus");
        check("the Dialog stays open with the caller's focus policy", () => {
          expect(opened.attachedTags).toContain(popup);
          expect(opened.attachedTags).toContain(tag("editor"));
          expect(changes).toEqual(["true:trigger-press"]);
        });
        expect(issues).toEqual([]);
        return;
      }
      focused(opened, "popup", "the stock Window focuses the Dialog popup");
      check("the same public trigger opens the portalled Dialog once", () => {
        expect(changes).toEqual(["true:trigger-press"]);
        expect(opened.attachedTags).toContain(popup);
        expect(opened.focusAncestors).not.toContain(tag("toolbar"));
        expect(opened.focusIdentity).not.toBe(0);
      });
      if (touch) {
        check("the nested editor stays unfocused on a genuine finger press", () => {
          expect(opened.attachedTags).toContain(tag("editor"));
          expect(opened.focus).not.toBe(tag("editor"));
        });
        expect(issues).toEqual([]);
        return;
      }
      const arrow = await press("ArrowRight");
      check("the same popup keeps focus through both phases of ArrowRight", () => {
        expect(arrow.down.keyInput).toMatchObject({ action: 0, source: 257, keyCode: 22 });
        expect(arrow.up.keyInput).toMatchObject({ ...arrow.down.keyInput, action: 1 });
        expect(arrow.down.before).toBe(popup);
        expect(arrow.down.stockRightCandidate).toBe(tag("last"));
        expect(tag("last")).toBeDefined();
        for (const result of [arrow.down, arrow.up, arrow.settled]) {
          expect(result.focus).toBe(popup);
          expect(result.focusIdentity).toBe(opened.focusIdentity);
          expect(result.focusTimeline.some((phase) => phase[2] === tag("last"))).toBe(false);
        }
        expect(changes).toEqual(["true:trigger-press"]);
        expect(keys).not.toContain("outer:ArrowRight");
        expect(
          (find("toolbar")?.props as { toolbarFocus?: unknown } | undefined)?.toolbarFocus,
        ).toMatchObject({ active: trigger });
      });
      expect(issues).toEqual([]);
      return;
    }
    if (id !== "242") {
      await packet("before Toolbar", "focus", "before");
      focused((await press("Tab")).settled, "first", "stock Tab enters First");
      focused((await press("ArrowRight")).settled, "trigger", "First navigates to Open");
    }
    if (id === "ordinary") {
      focused((await press("ArrowRight")).settled, "last", "ordinary Toolbar reaches Last");
    } else {
      if (id === "242") {
        const down = await packet("mouse presses Open", "mouse-down", "trigger");
        const up = await packet("mouse releases Open", "mouse-up", "trigger");
        check("Window mouse input hits the public Open host", () => {
          expect(down.hit).toBe(tag("trigger"));
          expect(up.hit).toBe(tag("trigger"));
          expect(down.mouseInput).toContainEqual(
            expect.objectContaining({ action: "ACTION_DOWN", source: 8194, buttons: 1 }),
          );
          expect(up.mouseInput).toContainEqual(
            expect.objectContaining({ action: "ACTION_UP", source: 8194, buttons: 0 }),
          );
          expect(
            down.events.find((event) => event.type === "topTouchStart")?.primaryPressRoute,
          ).toBe(pointerEvents ? 2 : 1);
        });
      } else {
        await press("Enter");
      }
      const initial = await settle("default initial focus");
      const inside = id === "210" ? "inside" : id === "242" ? "editor" : "inner-first";
      focused(initial, inside, "the Window focused the default popup child");
      check("real portal leaves the native outer Toolbar ancestry", () => {
        expect(initial.focusAncestors).toContain(tag("popup"));
        expect(initial.focusAncestors).not.toContain(tag("toolbar"));
      });
      check("the popup opens once through the public trigger", () => {
        expect(changes).toEqual(["true:trigger-press"]);
      });
      if (id === "210" || id === "242") expect(issues).toEqual([]);
      const openedHost = tag("popup");
      const originalInside = tag(inside);
      const previousKeyCount = keys.filter((key) => key.startsWith("outer:")).length;
      const priorFocusPolicy = (find("toolbar")?.props as { toolbarFocus?: unknown } | undefined)
        ?.toolbarFocus;
      if (id === "242") {
        const selection = await packet("put caret at zero", "selection-start", "editor");
        check("stock editor starts with intact text and offset zero", () => {
          expect(selection.selection).toEqual([0, 0]);
          expect(selection.text).toBe("ab");
        });
      }
      const arrow = await press("ArrowRight", "right arrow in the portal");
      const expected = id === "inner" ? "inner-last" : inside;
      focused(arrow.settled, expected, "right arrow keeps focus in the portal");
      check("the stock arrow starts at the focused native child", () => {
        expect(arrow.down.before).toBe(originalInside);
        expect(initial.focusClass).toBe(id === "242" ? "ReactEditText" : "ReactViewGroup");
        if (id === "210" || id === "242") {
          expect(arrow.down.keyInput).toMatchObject({ keyCode: 22, action: 0, source: 257 });
          expect(arrow.up.keyInput).toMatchObject({ ...arrow.down.keyInput, action: 1 });
          for (const frame of [arrow.down, arrow.up, arrow.settled]) {
            expect(frame.windowFocused).toBe(true);
            expect(frame.focus).toBe(originalInside);
            expect(frame.focusIdentity).toBe(initial.focusIdentity);
          }
        }
      });
      if (id === "210") {
        check("Android's ordinary directional search still finds the outer Last host", () => {
          expect(arrow.down.stockRightCandidate).toBe(tag("last"));
        });
      }
      check("the outer Toolbar cannot receive the popup arrow or change its active item", () => {
        expect(keys.filter((key) => key.startsWith("outer:"))).toHaveLength(previousKeyCount);
        const currentPolicy = (find("toolbar")?.props as { toolbarFocus?: unknown } | undefined)
          ?.toolbarFocus;
        expect(priorFocusPolicy).toBeDefined();
        expect(currentPolicy).toEqual(priorFocusPolicy);
        expect(arrow.down.focusTimeline.some((phase) => phase[2] === tag("last"))).toBe(false);
        expect(arrow.up.focusTimeline.some((phase) => phase[2] === tag("last"))).toBe(false);
        expect(changes).toEqual(["true:trigger-press"]);
      });
      if (genericKeys) {
        check("the stock popup key targets the committed native leaf", () => {
          expect(arrow.down.events).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                tag: originalInside,
                type: "topKeyDown",
                payload: expect.objectContaining({ key: "ArrowRight", target: originalInside }),
              }),
            ]),
          );
        });
      }
      if (id === "242") {
        check("stock caret advances to one on the same editor", () => {
          expect(arrow.settled.selection).toEqual([1, 1]);
          expect(arrow.settled.text).toBe("ab");
        });
      }
      if (id === "inner") {
        focused((await press("ArrowLeft")).settled, "inner-first", "nested Toolbar reverses");
      }
      await render(true, id === "inner");
      const retained = await settle("rerender open");
      focused(retained, inside, "same native child after rerender");
      check("popup and its child retain committed identity", () => {
        expect(tag("popup")).toBe(openedHost);
        expect(tag(inside)).toBe(originalInside);
        if (id === "242") expect(retained.selection).toEqual([1, 1]);
      });
      if (id !== "242") {
        const beforeArrow = keys.length;
        const afterRerender = await press("ArrowRight", "right arrow after rerender");
        focused(
          afterRerender.settled,
          inside,
          "rerender keeps isolation and honors the inner veto",
        );
        if (id === "inner") {
          check("the retained inner item receives the caller veto", () => {
            expect(keys.slice(beforeArrow)).toContain("inner:ArrowRight");
          });
        }
      }
      await render(false);
      const unmounted = await settle("unmount popup");
      check("popup host is removed from the Window", () => {
        expect(find("popup")).toBeUndefined();
        expect(unmounted.attachedTags).not.toContain(openedHost);
        expect(unmounted.attachedTags).not.toContain(originalInside);
      });
      await packet("return to Open", "focus", "trigger");
      focused(
        (await press("ArrowRight")).settled,
        "last",
        "the outer Toolbar resumes after unmount",
      );
    }
  } finally {
    write(`${id}-${step}-send`, { action: "done" });
    write(id + "-observations", { trace, issues, ...(isMouseVeto(id) && { attempts }) });
  }
  expect(issues).toEqual([]);
});
