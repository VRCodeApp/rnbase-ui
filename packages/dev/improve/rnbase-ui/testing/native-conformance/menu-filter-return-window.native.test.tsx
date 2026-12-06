import * as React from "react";
import type { Menu as MenuTypes } from "@rnbase-ui/react/menu";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

import { derivePopupYogaLayout, popupYogaStyles } from "#popup-yoga-fixture";

const hoverBounds = new Map<number, [number, number, number, number]>();
const fabric = createPopupWindowHarness({
  viewFocus: false,
  imperativeEvents: false,
  getBoundingClientRect: (node) => hoverBounds.get(node.tag) ?? [0, 0, 0, 0],
});
const { NativeModules, TextInput, View } = require("react-native") as typeof import("react-native");
let mouseStart: Frame["events"][number] | undefined;
let mouseEnd: Frame["events"][number] | undefined;
type MouseIdentity = [surface: number, target: number, pointer: number, timestamp: number];
function sameContact(
  event: Frame["events"][number] | undefined,
  [surface, target, pointer, timestamp]: MouseIdentity,
) {
  return (
    event?.payload.targetSurface === surface &&
    event.payload.target === target &&
    event.payload.identifier === pointer &&
    event.payload.timestamp === timestamp
  );
}
const menuDragBridge = process.env.RNBASE_MENU_FILTER_RETURN_LEGACY_MOUSE !== "true";
Object.defineProperty(NativeModules, "RnbaseMouseModifiers", {
  get: () => ({
    getPrimaryPressRoute(...identity: MouseIdentity) {
      return sameContact(mouseStart, identity) ? (mouseStart?.primaryPressRoute ?? 0) : 0;
    },
    ...(menuDragBridge && {
      beginMenuMouseDrag(...identity: MouseIdentity) {
        return sameContact(mouseStart, identity) && mouseStart?.menuDrag === true;
      },
      getMenuMouseReleasePath(...identity: MouseIdentity) {
        return sameContact(mouseEnd, identity) ? (mouseEnd?.menuReleasePath ?? []) : [];
      },
    }),
  }),
});
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { returnCases } = require("#menu-filter-tail-catalog") as {
  returnCases: { id: string; kind: string; open?: string; close: string }[];
};
const exchange = process.env.RNBASE_MENU_FILTER_RETURN_EXCHANGE!;
const generic = process.env.RNBASE_MENU_FILTER_RETURN_GENERIC_KEYS === "true";
const pointers = process.env.RNBASE_MENU_FILTER_RETURN_POINTER !== "false";
const find = (id: string) => fabric.find(1, id);
const tag = (id: string) => find(id)?.tag;
const wallTime = Date.now;
type Frame = {
  focus: number;
  focusIdentity?: number;
  genericKeys: boolean;
  hit: number;
  hoverInput?: { source: number; tool: number; action: number; buttons: number };
  tapInput?: {
    action: number;
    source: number;
    tool: number;
    buttons: number;
    downTime: number;
    eventTime: number;
  };
  text?: string;
  nodes?: {
    tag: number;
    bounds: [number, number, number, number];
    viewClass: string;
    ignoredAncestor: boolean;
    important: number;
    shown: boolean;
    checked: boolean;
  }[];
  editorConnection?: { accepted: boolean };
  visible: number[];
  inputKey?: { keyCode: number; action: number; shift: boolean; ctrl: boolean; source: number };
  events: {
    tag: number;
    type: string;
    payload: Record<string, unknown>;
    projectedInitialText?: boolean;
    primaryPressRoute?: number;
    menuDrag?: boolean;
    menuReleasePath?: number[];
  }[];
};

function write(name: string, value: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function read(name: string): Promise<Frame> {
  const path = join(exchange, name + ".json");
  const deadline = wallTime() + 120_000;
  while (!existsSync(path) && wallTime() < deadline) await wait(10);
  return JSON.parse(readFileSync(path, "utf8"));
}

function MenuWithFilteredSubmenu() {
  return (
    <View testID="surface">
      <PortalHost>
        <Menu.Root defaultOpen>
          <Menu.Trigger testID="trigger" style={{ height: 36 }}>
            Actions
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner style={{ left: 12, top: 68, width: 152 }}>
              <Menu.Popup testID="outer-popup">
                <Menu.Item testID="rename" style={{ height: 30 }}>
                  Rename
                </Menu.Item>
                <Menu.FilterProvider>
                  <Menu.SubmenuRoot>
                    <Menu.SubmenuTrigger testID="more" delay={0} style={{ height: 30 }}>
                      Move to folder
                    </Menu.SubmenuTrigger>
                    <Menu.Portal>
                      <Menu.Positioner style={{ left: 184, top: 68, width: 184 }}>
                        <Menu.Popup>
                          <Menu.Input
                            testID="child"
                            aria-label="Filter folders"
                            showSoftInputOnFocus={false}
                            style={({ highlighted }) => ({
                              height: 36,
                              width: highlighted ? 152 : 164,
                            })}
                          />
                          <Menu.List>
                            <Menu.Item testID="action" style={{ height: 32 }}>
                              Documents
                            </Menu.Item>
                            <Menu.Item testID="downloads" style={{ height: 32 }}>
                              Downloads
                            </Menu.Item>
                          </Menu.List>
                        </Menu.Popup>
                      </Menu.Positioner>
                    </Menu.Portal>
                  </Menu.SubmenuRoot>
                </Menu.FilterProvider>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </PortalHost>
    </View>
  );
}

function HoverOwnershipMenu({
  onChildChange,
}: {
  onChildChange: NonNullable<MenuTypes.SubmenuRoot.Props["onOpenChange"]>;
}) {
  return (
    <View testID="surface">
      <PortalHost>
        <Menu.FilterProvider>
          <Menu.Root>
            <Menu.Trigger testID="trigger" style={{ width: 180, height: 36 }}>
              Actions
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner sideOffset={8} style={{ left: 12, top: 44, width: 160 }}>
                <Menu.Popup testID="outer-popup">
                  <Menu.Input
                    testID="parent"
                    aria-label="Filter actions"
                    style={{ height: 36 }}
                    showSoftInputOnFocus={false}
                  />
                  <Menu.List>
                    <Menu.Item testID="rename" style={{ height: 32 }}>
                      Rename
                    </Menu.Item>
                    <Menu.Item testID="duplicate" style={{ height: 32 }}>
                      Duplicate
                    </Menu.Item>
                    <Menu.FilterProvider>
                      <Menu.SubmenuRoot onOpenChange={onChildChange}>
                        <Menu.SubmenuTrigger testID="more" delay={0} style={{ height: 32 }}>
                          Share
                        </Menu.SubmenuTrigger>
                        <Menu.Portal>
                          <Menu.Positioner
                            side="right"
                            sideOffset={4}
                            style={{ left: 176, top: 144, width: 152 }}
                          >
                            <Menu.Popup testID="child-popup">
                              <Menu.Input
                                testID="child"
                                aria-label="Filter sharing options"
                                style={{ height: 36 }}
                                showSoftInputOnFocus={false}
                              />
                              <Menu.List>
                                <Menu.Item testID="action" style={{ height: 32 }}>
                                  Email
                                </Menu.Item>
                              </Menu.List>
                            </Menu.Popup>
                          </Menu.Positioner>
                        </Menu.Portal>
                      </Menu.SubmenuRoot>
                    </Menu.FilterProvider>
                  </Menu.List>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </Menu.FilterProvider>
      </PortalHost>
    </View>
  );
}

function IndependentMenu({
  parentInput,
  onParentChange,
  onChildChange,
}: {
  parentInput: React.RefObject<React.ComponentRef<typeof Menu.Input> | null>;
  onParentChange: NonNullable<MenuTypes.Root.Props["onOpenChange"]>;
  onChildChange: NonNullable<MenuTypes.Root.Props["onOpenChange"]>;
}) {
  return (
    <View testID="surface">
      <PortalHost>
        <Menu.FilterProvider>
          <Menu.Root open onOpenChange={onParentChange}>
            <Menu.Trigger testID="trigger">Parent</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Input
                    ref={parentInput}
                    testID="parent"
                    aria-label="Filter parent"
                    showSoftInputOnFocus={false}
                  />
                  <Menu.List>
                    <Menu.Item testID="rename">Parent action</Menu.Item>
                  </Menu.List>
                  <Menu.Root defaultOpen onOpenChange={onChildChange}>
                    <Menu.Trigger testID="independent">Independent</Menu.Trigger>
                    <Menu.Portal>
                      <Menu.Positioner>
                        <Menu.Popup>
                          <Menu.Item testID="action">Independent action</Menu.Item>
                        </Menu.Popup>
                      </Menu.Positioner>
                    </Menu.Portal>
                  </Menu.Root>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </Menu.FilterProvider>
      </PortalHost>
    </View>
  );
}

function OpeningMenu({
  touch,
  hoverOpening,
  onOpenChange,
}: {
  touch: boolean;
  hoverOpening: boolean;
  onOpenChange: NonNullable<MenuTypes.Root.Props["onOpenChange"]>;
}) {
  const outside = <TextInput testID="next" style={{ height: 36 }} showSoftInputOnFocus={false} />;
  return (
    <View testID="surface">
      <PortalHost>
        <Menu.FilterProvider>
          <Menu.Root onOpenChange={onOpenChange}>
            {touch && outside}
            <Menu.Trigger testID="trigger" openOnHover={hoverOpening} style={{ height: 36 }}>
              Actions
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner style={{ left: 12, top: 96, width: 216 }}>
                <Menu.Popup>
                  <Menu.Input
                    testID="parent"
                    aria-label="Filter actions"
                    style={{ height: 36 }}
                    showSoftInputOnFocus={false}
                  />
                  <Menu.List testID="list">
                    <Menu.Item testID="rename">Rename</Menu.Item>
                  </Menu.List>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </Menu.FilterProvider>
        {!touch && outside}
      </PortalHost>
    </View>
  );
}

beforeAll(() =>
  write("scenarios", {
    pointerEvents: pointers,
    observeMousePress: true,
    ids: returnCases.map(({ id }) => id),
    imperativeFocus: false,
  }),
);
beforeEach(() =>
  jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] }),
);
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(1));
  hoverBounds.clear();
  fabric.reset();
  jest.useRealTimers();
});

test.each(returnCases)(
  "$id",
  async ({ id, kind, open, close }) => {
    const opening = kind.startsWith("method-");
    const retainedExit = kind === "forward-mouse";
    const clickFilter = kind === "click-filter";
    const clickVeto = kind === "click-veto";
    const pointer = retainedExit || clickFilter || clickVeto;
    const auxiliary = kind === "forward-auxiliary";
    const customClear = kind === "forward-clear-render";
    const clearOptIn = kind === "forward-clear-opt-in" || customClear;
    const clear = kind === "forward-clear" || clearOptIn;
    const scopedModal = kind === "forward-modal" || clear;
    const scopedTraversal = scopedModal || kind === "forward-nonmodal";
    const forwardRoot = kind === "forward-root" || auxiliary;
    const forwardChild = kind === "forward-submenu" || pointer;
    const externalTab =
      scopedTraversal || forwardRoot || kind === "forward-submenu" || retainedExit;
    const independent = kind.startsWith("independent-");
    const linkActivation = kind.startsWith("link-");
    const itemDown = kind === "item-down";
    const drag = kind.startsWith("drag-");
    const checkboxChange = jest.fn();
    const linkClick = jest.fn<void, Parameters<NonNullable<MenuTypes.LinkItem.Props["onClick"]>>>(
      (event) => event.preventDefault(),
    );
    const itemClick = jest.fn();
    const inputBlur = jest.fn();
    const submenuInput = kind.startsWith("submenu-");
    const hoverOwnership = kind.startsWith("hover-ownership-");
    const measured =
      hoverOwnership ||
      submenuInput ||
      drag ||
      linkActivation ||
      itemDown ||
      independent ||
      opening ||
      externalTab ||
      forwardChild;
    const filtered = kind === "filtered" || forwardChild;
    const Wrapper = filtered ? Menu.FilterProvider : React.Fragment;
    const rootChanges: [boolean, string][] = [];
    const callerKeys: string[] = [];
    const childChanges: [boolean, string][] = [];
    const trace: unknown[] = [];
    const rootActions = React.createRef<MenuTypes.Root.Actions>();
    const childActions = React.createRef<MenuTypes.Root.Actions>();
    function retainExit(details: MenuTypes.Root.ChangeEventDetails, actions: typeof rootActions) {
      if (!retainedExit) return;
      details.preventUnmountOnClose();
      setTimeout(() => actions.current?.unmount(), 50);
    }
    const parts = [
      "trigger",
      "independent",
      "outer-popup",
      "downloads",
      "checkbox",
      "parent",
      "child",
      "more",
      "action",
      "rename",
      "next",
      "list",
      "duplicate",
      "auxiliary",
      "link",
      "delete",
      "clear",
    ];
    const observed = new Map<string, number>();
    let previous = new Map<number, PopupWindowNode>();
    let index = 0;

    async function packet(
      action = "",
      fields: {
        key?: string;
        keyModifiers?: number;
        text?: string;
        target?: number;
        finger?: boolean;
        mouse?: boolean;
        point?: [number, number];
        elapsed?: number;
      } = {},
    ) {
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(
        find("surface")!,
        nodes,
        measured ? [...popupYogaStyles, "skipKeyboardTab"] : [],
      );
      for (const part of parts) {
        const target = tag(part);
        if (target != null) observed.set(part, target);
      }
      const commands = takePopupFocusCommands(fabric, [
        "setTextAndSelection",
        "focusMenuTabTarget",
      ]);
      const prefix = id + "-" + index++;
      write(prefix + "-send", {
        tree,
        ...(measured && {
          window: [400, 720],
          frames: derivePopupYogaLayout(
            process.env.RNBASE_MENU_FILTER_RETURN_YOGA!,
            tree,
            [400, 720],
          ),
          inspect: hoverOwnership ? [...nodes.keys()] : [...observed.values()],
        }),
        commands,
        action,
        ...fields,
        input:
          (kind === "forward" || externalTab) && action === "text"
            ? tag("next")
            : (tag("child") ?? tag("parent")),
        freshKeyClock: true,
        traceInputKey: true,
        traceFocusIdentity: true,
        probeInputConnection: true,
        probeMenuDrag: menuDragBridge,
        coalesceTextChanges: true,
        observeVisible: [...observed.values()],
      });
      const frame = await read(prefix + "-receive");
      if (hoverOwnership) {
        hoverBounds.clear();
        for (const node of frame.nodes ?? []) hoverBounds.set(node.tag, node.bounds);
      }
      mouseStart = frame.events.find(({ type }) => type === "topTouchStart");
      mouseEnd = frame.events.find(({ type }) => type === "topTouchEnd");
      await fabric.dispatchBatch(
        frame.events.flatMap(({ tag: target, type, payload, projectedInitialText }) => {
          const node = nodes.get(target) ?? previous.get(target);
          return node && !projectedInitialText ? [{ node, type, payload }] : [];
        }),
      );
      previous = nodes;
      await React.act(async () => jest.advanceTimersByTime(17));
      trace.push({
        action,
        fields,
        commands,
        frame,
        tags: Object.fromEntries(observed),
        rootChanges: [...rootChanges],
        childChanges: [...childChanges],
        callerKeys: [...callerKeys],
      });
      return frame;
    }

    async function settle() {
      await packet();
      await packet();
      return packet();
    }
    const keyCodes: Record<string, number> = {
      ArrowUp: 19,
      ArrowDown: 20,
      ArrowRight: 22,
      ArrowLeft: 21,
      Tab: 61,
      Enter: 66,
      Escape: 111,
    };
    async function press(chord: string) {
      const shift = chord === "Shift+Tab";
      const key = shift ? "Tab" : chord;
      const down = await packet("key-down", { key, keyModifiers: shift ? 1 : 0 });
      if (retainedExit && key === "Tab") {
        expect(down.focus).toBe(tag("next"));
        expect(rootChanges.at(-1)).toEqual([false, "focus-out"]);
        expect(tag("parent")).toBeDefined();
      }
      const up = await packet("key-up");
      if (kind === "veto" || kind === "key-veto") {
        expect(down.focus).toBe(tag("parent"));
        expect(up.focus).toBe(tag("parent"));
      }
      expect(down.inputKey).toMatchObject({
        keyCode: keyCodes[key],
        shift,
        source: 257,
        action: 0,
      });
      expect(up.inputKey).toMatchObject({ keyCode: keyCodes[key], shift, source: 257, action: 1 });
      return settle();
    }

    async function click(id: string) {
      const target = tag(id);
      expect(target).toEqual(expect.any(Number));
      const down = await packet("mouse-down", { target });
      const openedOnDown =
        pointers || (menuDragBridge && down.events.some((event) => event.menuDrag));
      const up = await packet("mouse-up", { target });
      expect(down.hit).toBe(target);
      expect(down.events.find(({ type }) => type === "topTouchStart")?.primaryPressRoute).toBe(
        pointers ? 2 : 1,
      );
      if (clickFilter && openedOnDown && id === "trigger") {
        // The modal backdrop mounts over Actions before the mouse button is released.
        expect(previous.get(up.hit)?.props).toMatchObject({ accessible: false });
        expect(rootChanges).toEqual([[true, "trigger-press"]]);
      } else {
        expect(up.hit).toBe(target);
      }
      return settle();
    }
    try {
      if (hoverOwnership) {
        await React.act(async () =>
          fabric.renderer.render(
            <HoverOwnershipMenu
              onChildChange={(next, details) => childChanges.push([next, details.reason])}
            />,
            1,
            null,
            true,
          ),
        );
        await settle();
        await click("trigger");
        const parent = tag("parent");
        expect(parent).toEqual(expect.any(Number));
        expect(tag("child")).toBeUndefined();
        async function hover(id: string) {
          const target = tag(id);
          expect(target).toEqual(expect.any(Number));
          const frame = await packet("mouse-hover", { target });
          expect(frame.hit).toBe(target);
          expect(frame.events.some(({ type }) => type.startsWith("topPointer"))).toBe(pointers);
          return settle();
        }
        const entered = await hover("more");
        if (!pointers) {
          expect(tag("child")).toBeUndefined();
          expect(childChanges).toEqual([]);
          expect(entered.visible).toContain(parent);
          return;
        }
        const child = tag("child");
        expect(child).toEqual(expect.any(Number));
        expect(entered.visible).toContain(child);
        const shareBounds = hoverBounds.get(tag("more")!);
        const inputBounds = hoverBounds.get(child!);
        if (!shareBounds || !inputBounds) throw new Error("Missing Share or submenu input bounds");
        const shareRight = shareBounds[0] + shareBounds[2];
        expect(inputBounds[0] - shareRight).toBe(4);
        const between = await packet("mouse-hover-point", {
          point: [(shareRight + inputBounds[0]) / 2, shareBounds[1] + shareBounds[3] / 2],
        });
        expect(between.hoverInput).toMatchObject({ source: 8194, tool: 3, action: 7, buttons: 0 });
        expect([tag("more"), child]).not.toContain(between.hit);
        expect(tag("child")).toBe(child);
        const edited = await hover("child");
        expect(edited).toMatchObject({ focus: child, editorConnection: { accepted: true } });
        expect(edited.focusIdentity).toEqual(expect.any(Number));
        if (kind === "hover-ownership-query") {
          await packet("text", { text: "em" });
          expect(await settle()).toMatchObject({
            focus: child,
            text: "em",
            focusIdentity: edited.focusIdentity,
          });
        }
        if (kind === "hover-ownership-popup") {
          expect((await hover("action")).visible).toContain(child);
        }
        await hover(kind === "hover-ownership-popup" ? "duplicate" : "rename");
        await React.act(async () => jest.advanceTimersByTime(600));
        const closed = await settle();
        expect(closed.visible).toContain(parent);
        expect(closed.visible).not.toContain(child);
        expect(tag("child")).toBeUndefined();
        expect(childChanges.map(([open]) => open)).toEqual([true, false]);
        if (kind === "hover-ownership-query") {
          const reopened = await hover("more");
          expect(tag("child")).toEqual(expect.any(Number));
          expect(reopened.visible).toContain(tag("child"));
          expect((await hover("child")).text).toBe("");
          expect(childChanges.map(([open]) => open)).toEqual([true, false, true]);
        }
        return;
      }
      if (submenuInput) {
        await React.act(async () =>
          fabric.renderer.render(<MenuWithFilteredSubmenu />, 1, null, true),
        );
        const outer = await settle();
        expect(outer.focus).toBe(tag("outer-popup"));
        expect((await press("ArrowDown")).focus).toBe(tag("rename"));
        expect((await press("ArrowDown")).focus).toBe(tag("more"));
        const opened = await press("ArrowRight");
        expect(opened.focusIdentity).toEqual(expect.any(Number));
        const input = tag("child");
        const documents = tag("action");
        expect(input).toEqual(expect.any(Number));
        expect(documents).toEqual(expect.any(Number));
        const documentId = find("action")?.props?.nativeID;
        expect(documentId).toEqual(expect.any(String));
        function expectHighlight(frame: Frame, active: string | undefined, highlighted: boolean) {
          const editor = find("child")?.handle as
            | { stateNode: { canonical: { currentProps: React.AriaAttributes } } }
            | undefined;
          expect(editor?.stateNode.canonical.currentProps["aria-activedescendant"]).toBe(active);
          expect(frame).toMatchObject({
            focus: input,
            focusIdentity: opened.focusIdentity,
            editorConnection: { accepted: true },
          });
          expect(frame.nodes?.find((node) => node.tag === input)?.bounds[2]).toBe(
            highlighted ? 152 : 164,
          );
        }
        expectHighlight(opened, documentId, false);
        const itemHover = await packet("mouse-hover", { target: documents });
        expect(itemHover.hit).toBe(documents);
        expect(itemHover.events.some(({ type }) => type === "topPointerEnter")).toBe(pointers);
        expectHighlight(await settle(), documentId, pointers);
        const editorHover = await packet("mouse-hover", { target: input });
        expect(editorHover.hit).toBe(input);
        if (!pointers) {
          expectHighlight(await settle(), documentId, false);
          return;
        }
        expectHighlight(await settle(), undefined, true);
        expectHighlight(await press("ArrowDown"), documentId, false);
        expectHighlight(await press("ArrowUp"), undefined, true);
        return;
      }
      if (independent) {
        const veto = kind === "independent-veto";
        const redirect = kind === "independent-redirect";
        const parentInput = React.createRef<React.ComponentRef<typeof Menu.Input>>();
        await React.act(async () =>
          fabric.renderer.render(
            <IndependentMenu
              parentInput={parentInput}
              onParentChange={(next, details) => rootChanges.push([next, details.reason])}
              onChildChange={(next, details) => {
                childChanges.push([next, details.reason]);
                if (!next && veto) details.cancel();
                if (!next && redirect) parentInput.current?.focus();
              }}
            />,
            1,
            null,
            true,
          ),
        );
        await settle();
        const trigger = tag("independent");
        const action = tag("action");
        expect(trigger).toEqual(expect.any(Number));
        expect(action).toEqual(expect.any(Number));
        const focused = await packet("focus-from-touch", { target: action });
        expect(focused.focus).toBe(action);
        const result = await press(close);
        expect(childChanges).toEqual([[false, "focus-out"]]);
        expect(rootChanges).toEqual([]);
        expect(result.visible).toContain(tag("parent"));
        expect(result.visible).toContain(tag("rename"));
        expect(tag("independent")).toBe(trigger);
        if (veto) {
          expect(result.visible).toContain(action);
          expect(result).toMatchObject({ focus: action, focusIdentity: focused.focusIdentity });
        } else {
          expect(result.visible).not.toContain(action);
          expect(tag("action")).toBeUndefined();
          expect(result.focus).toBe(redirect ? tag("parent") : trigger);
        }
        return;
      }
      if (opening) {
        const touch = kind === "method-touch";
        const hoverOpening = kind.startsWith("method-hover");
        await React.act(async () =>
          fabric.renderer.render(
            <OpeningMenu
              touch={touch}
              hoverOpening={hoverOpening}
              onOpenChange={(next, details) => rootChanges.push([next, details.reason])}
            />,
            1,
            null,
            true,
          ),
        );
        const before = await settle();
        const target = tag("trigger")!;
        const after = tag("next")!;
        expect(before.visible).toContain(after);
        expect(tag("parent")).toBeUndefined();
        if (touch) {
          const down = await packet("mouse-down", { target, finger: true });
          expect(down.hit).toBe(target);
          expect(down.events.find(({ type }) => type === "topTouchStart")?.primaryPressRoute).toBe(
            0,
          );
          expect(rootChanges).toEqual([]);
          const released = await packet("mouse-up", { target });
          expect(released.events.some(({ type }) => type === "topTouchEnd")).toBe(true);
        } else if (hoverOpening) {
          const hover = await packet("mouse-hover", { target });
          expect(hover.hit).toBe(target);
          expect(hover.events.some(({ type }) => type === "topPointerEnter")).toBe(pointers);
          await React.act(async () => jest.advanceTimersByTime(500));
          if (!pointers) {
            expect(rootChanges).toEqual([]);
            expect(tag("parent")).toBeUndefined();
            return;
          }
        } else {
          const clicked = await packet("accessibility-click", { target });
          expect(clicked.events.map(({ type }) => type)).toContain("topClick");
          expect(
            clicked.events.some(
              ({ type }) => type.startsWith("topPointer") || type.startsWith("topTouch"),
            ),
          ).toBe(false);
        }
        const opened = await settle();
        expect(rootChanges).toEqual([[true, hoverOpening ? "trigger-hover" : "trigger-press"]]);
        expect(tag("parent")).toEqual(expect.any(Number));
        expect(opened.visible).toContain(tag("parent"));
        expect(opened.visible).toContain(tag("rename"));
        if (hoverOpening || touch) expect(opened.focus).not.toBe(tag("parent"));
        const field = opened.nodes?.find((node) => node.tag === after);
        expect(field).toMatchObject({ ignoredAncestor: false, shown: true });
        expect([2, 4]).not.toContain(field?.important);
        return;
      }
      await React.act(async () =>
        fabric.renderer.render(
          <View testID="surface">
            <PortalHost>
              {externalTab && forwardChild && (
                <TextInput testID="before" style={{ height: 36 }} showSoftInputOnFocus={false} />
              )}
              <Menu.FilterProvider defaultValue={clear ? "re" : undefined}>
                <Menu.Root
                  defaultOpen={!pointer && !drag}
                  highlightItemOnHover={drag ? false : undefined}
                  actionsRef={rootActions}
                  modal={(externalTab && !scopedModal) || clickVeto ? false : undefined}
                  onOpenChange={(next, details) => {
                    rootChanges.push([next, details.reason]);
                    if (kind === "drag-veto" && rootChanges.length === 1) details.cancel();
                    if (!next) retainExit(details, rootActions);
                    if (!next && kind === "veto") details.cancel();
                  }}
                >
                  <Menu.Trigger testID="trigger" style={measured ? { height: 36 } : undefined}>
                    Actions
                  </Menu.Trigger>
                  <Menu.Portal>
                    <Menu.Positioner
                      style={measured ? { width: 216, top: 112, left: 12 } : undefined}
                    >
                      <Menu.Popup style={measured ? { width: 216 } : undefined}>
                        <Menu.Input
                          testID="parent"
                          style={measured ? { height: 36 } : undefined}
                          aria-label="Filter actions"
                          onBlur={itemDown || drag ? inputBlur : undefined}
                          onKeyDown={(event) => {
                            callerKeys.push(event.nativeEvent.key);
                            if (kind === "link-veto" && event.nativeEvent.key === "Enter")
                              event.preventBaseUIHandler();
                            if (kind === "key-veto" && event.nativeEvent.key === "Tab")
                              event.preventBaseUIHandler();
                          }}
                          showSoftInputOnFocus={false}
                        />
                        {clear && (
                          <Menu.Clear
                            testID="clear"
                            aria-label="Clear query"
                            {...(clearOptIn &&
                              !customClear && { tabIndex: 0, "aria-hidden": false })}
                            {...(customClear && {
                              render: (props) => (
                                <View
                                  {...(props as React.ComponentProps<typeof View>)}
                                  focusable
                                  importantForAccessibility="yes"
                                />
                              ),
                            })}
                            style={{ height: 24 }}
                          />
                        )}
                        {kind === "forward" && (
                          <TextInput testID="next" showSoftInputOnFocus={false} />
                        )}
                        {auxiliary && (
                          <TextInput
                            testID="auxiliary"
                            style={{ height: 36 }}
                            showSoftInputOnFocus={false}
                          />
                        )}
                        <Menu.List testID="list" style={forwardRoot ? { height: 1 } : undefined}>
                          {open && (
                            <Wrapper>
                              <Menu.SubmenuRoot
                                actionsRef={childActions}
                                onOpenChange={(next, details) => {
                                  childChanges.push([next, details.reason]);
                                  if (clickVeto && next && childChanges.length === 1)
                                    details.cancel();
                                  if (!next) retainExit(details, childActions);
                                }}
                              >
                                <Menu.SubmenuTrigger
                                  testID="more"
                                  style={forwardChild ? { height: 30 } : undefined}
                                  openOnHover={forwardChild && !pointer ? undefined : false}
                                >
                                  {forwardChild ? "Share" : "More"}
                                </Menu.SubmenuTrigger>
                                <Menu.Portal>
                                  <Menu.Positioner
                                    style={
                                      forwardChild ? { width: 152, left: 228, top: 112 } : undefined
                                    }
                                  >
                                    <Menu.Popup style={forwardChild ? { width: 152 } : undefined}>
                                      {filtered ? (
                                        <>
                                          <Menu.Input
                                            testID="child"
                                            aria-label={
                                              forwardChild
                                                ? "Filter sharing options"
                                                : "Filter child actions"
                                            }
                                            style={forwardChild ? { height: 36 } : undefined}
                                            showSoftInputOnFocus={false}
                                          />
                                          <Menu.List>
                                            <Menu.Item testID="action">
                                              {forwardChild ? "Email" : "Child action"}
                                            </Menu.Item>
                                            {clickFilter && (
                                              <Menu.Item testID="link">Link</Menu.Item>
                                            )}
                                          </Menu.List>
                                        </>
                                      ) : (
                                        <Menu.Item testID="action">Child action</Menu.Item>
                                      )}
                                    </Menu.Popup>
                                  </Menu.Positioner>
                                </Menu.Portal>
                              </Menu.SubmenuRoot>
                            </Wrapper>
                          )}
                          {linkActivation && (
                            <Menu.LinkItem testID="link" href="#docs" onClick={linkClick}>
                              Docs
                            </Menu.LinkItem>
                          )}
                          {!forwardChild && !linkActivation && (
                            <Menu.Item
                              testID="rename"
                              onClick={itemDown ? itemClick : undefined}
                              style={
                                forwardRoot ? { height: 10 } : itemDown ? { height: 36 } : undefined
                              }
                            >
                              {drag ? "One" : "Rename"}
                            </Menu.Item>
                          )}
                          {drag && (
                            <Menu.CheckboxItem
                              testID="checkbox"
                              onCheckedChange={checkboxChange}
                              style={{ height: 36 }}
                            >
                              Two
                            </Menu.CheckboxItem>
                          )}
                          {(clickFilter || clear) && <Menu.Item testID="delete">Delete</Menu.Item>}
                          {forwardRoot && (
                            <Menu.Item testID="duplicate" style={{ height: 10 }}>
                              Duplicate
                            </Menu.Item>
                          )}
                        </Menu.List>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.Root>
              </Menu.FilterProvider>
              {externalTab && (
                <TextInput testID="next" style={{ height: 36 }} showSoftInputOnFocus={false} />
              )}
            </PortalHost>
          </View>,
          1,
          null,
          true,
        ),
      );
      let mounted = await settle();
      if (drag) {
        jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
        function center(frame: Frame, id: string): [number, number] {
          const bounds = frame.nodes?.find((node) => node.tag === tag(id))?.bounds;
          if (!bounds) throw new Error("Missing Android bounds for " + id);
          const [x, y, width, height] = bounds;
          expect(width).toBeGreaterThan(0);
          expect(height).toBeGreaterThan(0);
          return [x + width / 2, y + height / 2];
        }
        const origin = center(mounted, "trigger");
        if (kind === "drag-veto") {
          await packet("tap-down", { point: origin, mouse: true });
          expect(rootChanges).toEqual([[true, "trigger-press"]]);
          expect(tag("parent")).toBeUndefined();
          await packet("tap-up", { point: origin, mouse: true });
          await settle();
          expect(rootChanges).toHaveLength(1);
          expect(tag("parent")).toBeUndefined();
        }
        const started = Date.now();
        const down = await packet("tap-down", { point: origin, mouse: true });
        expect(down.hit).toBe(tag("trigger"));
        expect(down.tapInput).toMatchObject({ source: 8194, tool: 3, buttons: 1, action: 0 });
        const held = await settle();
        if (kind === "drag-legacy") {
          expect(rootChanges).toEqual([]);
          expect(tag("parent")).toBeUndefined();
          await packet("tap-up", { point: origin, mouse: true });
          const clicked = await settle();
          expect(rootChanges).toEqual([[true, "trigger-press"]]);
          expect(clicked).toMatchObject({
            focus: tag("parent"),
            editorConnection: { accepted: true },
          });
          expect(checkboxChange).not.toHaveBeenCalled();
          return;
        }
        const expectedRequests = kind === "drag-veto" ? 2 : 1;
        expect(rootChanges).toEqual(
          Array.from({ length: expectedRequests }, () => [true, "trigger-press"]),
        );
        const input = tag("parent");
        const checkbox = tag("checkbox");
        expect(input).toEqual(expect.any(Number));
        expect(held).toMatchObject({ focus: input, editorConnection: { accepted: true } });
        expect(held.nodes?.find((node) => node.tag === checkbox)?.checked).toBe(false);
        const destination = kind === "drag-other" ? "parent" : "checkbox";
        const point = center(held, destination);
        await React.act(async () => jest.advanceTimersByTime(150 - (Date.now() - started)));
        const moved = await packet("tap-move", { point, mouse: true, elapsed: 150 });
        expect(moved.hit).toBe(tag(destination));
        expect(moved.tapInput).toMatchObject({
          action: 2,
          buttons: 1,
          downTime: down.tapInput!.downTime,
        });
        const elapsed = kind === "drag-early" ? 199 : 200;
        const cancel = kind === "drag-cancel";
        await React.act(async () => jest.advanceTimersByTime(elapsed - (Date.now() - started)));
        const up = await packet(cancel ? "tap-cancel" : "tap-up", { point, mouse: true, elapsed });
        expect(up.hit).toBe(tag(destination));
        expect(up.tapInput).toMatchObject({
          action: cancel ? 3 : 1,
          buttons: 0,
          downTime: down.tapInput!.downTime,
        });
        expect(up.tapInput!.eventTime - down.tapInput!.eventTime).toBe(elapsed);
        const result = await settle();
        const changed = kind === "drag-checkbox" || kind === "drag-veto";
        expect(checkboxChange.mock.calls.map(([checked]) => checked)).toEqual(
          changed ? [true] : [],
        );
        expect(result.nodes?.find((node) => node.tag === checkbox)?.checked).toBe(changed);
        expect(result).toMatchObject({
          focus: input,
          focusIdentity: held.focusIdentity,
          editorConnection: { accepted: true },
        });
        expect(rootChanges).toHaveLength(expectedRequests);
        expect(inputBlur).not.toHaveBeenCalled();
        return;
      }
      if (pointer) mounted = await click("trigger");
      const parent = tag("parent")!;
      const trigger = tag("trigger")!;
      expect(mounted).toMatchObject({
        genericKeys: generic,
        focus: parent,
        editorConnection: { accepted: true },
      });
      expect(mounted.focusIdentity).toEqual(expect.any(Number));
      if (linkActivation) {
        const highlight = kind !== "link-no-highlight";
        if (highlight) await press("ArrowDown");
        const metaShift = kind === "link-meta-shift";
        const ctrl = kind !== "link-plain" && !metaShift;
        const modifiers = metaShift ? 65536 | 1 : ctrl ? 4096 : 0;
        const down = await packet("key-down", { key: "Enter", keyModifiers: modifiers });
        expect(down.inputKey).toMatchObject({ action: 0, keyCode: 66, source: 257, ctrl });
        const up = await packet("key-up");
        expect(up.inputKey).toMatchObject({ action: 1, keyCode: 66, ctrl });
        await settle();
        const activated = highlight && kind !== "link-veto";
        expect(linkClick).toHaveBeenCalledTimes(activated ? 1 : 0);
        if (activated)
          expect(linkClick).toHaveBeenCalledWith(
            expect.objectContaining({ ctrlKey: ctrl, metaKey: metaShift, shiftKey: metaShift }),
          );
        if (highlight) expect(callerKeys.filter((key) => key === "Enter")).toEqual(["Enter"]);
        return;
      }
      if (itemDown) {
        const target = tag("rename");
        inputBlur.mockClear();
        const down = await packet("mouse-down", { target });
        expect(down.hit).toBe(target);
        expect(down.events.find(({ type }) => type === "topTouchStart")?.primaryPressRoute).toBe(
          pointers ? 2 : 1,
        );
        const held = await settle();
        expect(held).toMatchObject({
          focus: parent,
          focusIdentity: mounted.focusIdentity,
          editorConnection: { accepted: true },
        });
        expect(rootChanges).toEqual([]);
        expect(inputBlur).not.toHaveBeenCalled();
        expect(itemClick).not.toHaveBeenCalled();
        await packet("mouse-up", { target });
        await settle();
        expect(itemClick).toHaveBeenCalledTimes(1);
        return;
      }
      if (scopedTraversal) {
        const outside = mounted.nodes?.find((node) => node.tag === tag("next"));
        expect(outside).toMatchObject({ ignoredAncestor: false, shown: true });
        expect(outside?.important).not.toBe(2);
        expect(outside?.important).not.toBe(4);
        if (clear) {
          expect(mounted.text).toBe("re");
          expect(mounted.visible).toContain(tag("clear"));
          expect(mounted.visible).toContain(tag("rename"));
        }
      }
      if (forwardRoot) {
        for (const [id, height] of [
          ["list", 1],
          ["rename", 10],
          ["duplicate", 10],
        ] as const)
          expect(mounted.nodes?.find((node) => node.tag === tag(id))?.bounds[3]).toBe(height);
      }
      if (open) {
        if (!pointer) await press("ArrowDown");
        if (clickVeto) {
          await click("more");
          expect(childChanges).toEqual([[true, "trigger-press"]]);
          expect(tag("child")).toBeUndefined();
        }
        const opened = pointer ? await click("more") : await press(open);
        const child = tag(filtered ? "child" : "action");
        expect(child).toEqual(expect.any(Number));
        expect(opened.focus).toBe(child);
        expect(opened.visible).toContain(tag("action"));
        if (filtered) expect(opened.editorConnection?.accepted).toBe(true);
      }
      if (clickFilter || clickVeto) {
        expect(childChanges).toEqual(
          clickVeto
            ? [
                [true, "trigger-press"],
                [true, "trigger-press"],
              ]
            : [[true, "trigger-press"]],
        );
        if (clickVeto) {
          await click("more");
          expect(childChanges.at(-1)).toEqual([false, "trigger-press"]);
          expect(childChanges).toHaveLength(3);
          expect(tag("child")).toBeUndefined();
        } else {
          const child = tag("child");
          const link = tag("link");
          expect(link).toEqual(expect.any(Number));
          for (const character of "em") await packet("text", { text: character });
          const edited = await settle();
          expect(edited).toMatchObject({
            focus: child,
            text: "em",
            editorConnection: { accepted: true },
          });
          expect(edited.visible).not.toContain(link);
          for (const item of ["action", "more", "delete"])
            expect(edited.visible).toContain(tag(item));
        }
        return;
      }
      if (auxiliary || clearOptIn) {
        expect((await press("Tab")).focus).toBe(tag(clearOptIn ? "clear" : "auxiliary"));
        expect(rootChanges).toEqual([]);
      }
      const closed = await press(close);
      if (externalTab) {
        expect(closed.focus).toBe(tag("next"));
        if (scopedTraversal) expect(rootChanges).toEqual([[false, "focus-out"]]);
        expect(closed.visible).not.toContain(parent);
        expect(tag("parent")).toBeUndefined();
        if (forwardChild) expect(tag("child")).toBeUndefined();
        const after = await packet("text", { text: "x" });
        expect(after).toMatchObject({
          focus: tag("next"),
          text: "x",
          editorConnection: { accepted: true },
        });
        return;
      }
      if (kind === "forward") {
        expect(closed.focus).toBe(tag("next"));
        const next = await packet("text", { text: "x" });
        expect(next).toMatchObject({
          focus: tag("next"),
          text: "x",
          editorConnection: { accepted: true },
        });
        expect(rootChanges).toEqual([]);
        return;
      }
      if (kind === "root") {
        expect(rootChanges).toEqual([[false, "focus-out"]]);
        expect(closed.visible).not.toContain(parent);
        expect(closed.focus).toBe(trigger);
        return;
      }
      if (open) {
        expect(closed.visible).not.toContain(observed.get("action"));
        expect(tag("action")).toBeUndefined();
      } else {
        expect(rootChanges).toEqual(kind === "veto" ? [[false, "focus-out"]] : []);
        expect(callerKeys).toEqual(["Tab"]);
        expect(find("trigger")?.props?.accessibilityState?.expanded).toBe(true);
      }
      expect(closed).toMatchObject({
        focus: parent,
        focusIdentity: mounted.focusIdentity,
        editorConnection: { accepted: true },
      });
      const text = open ? "ren" : "r";
      for (const character of text) await packet("text", { text: character });
      const edited = await settle();
      expect(edited.text).toBe(text);
      expect(find("parent")?.props?.text).toBe(text);
      expect(edited.visible).toContain(tag("rename"));
    } finally {
      write(id + "-" + index + "-send", { action: "done" });
      write(id + "-trace", trace);
    }
  },
  300_000,
);
