import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

jest.setTimeout(180_000);

const fabric = createPopupWindowHarness({ getBoundingClientRect: () => [0, 0, 120, 48] });
const { Text, View } = require("react-native") as typeof import("react-native");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { Menubar } =
  require("@rnbase-ui/react/menubar") as typeof import("@rnbase-ui/react/menubar");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
const exchange = process.env.RNBASE_MENUBAR_TAB_EXCHANGE;
const defaultFlags = process.env.RNBASE_MENUBAR_TAB_DEFAULT_FLAGS === "1";
const cancelOpen = process.env.RNBASE_MENUBAR_TAB_CANCEL_OPEN === "1";
const keepNativeEnabled = process.env.RNBASE_MENUBAR_TAB_KEEP_ENABLED === "1";
const filter = new RegExp(process.env.RNBASE_MENUBAR_TAB_FILTER ?? ".");

const arrangements = [
  ["contained", "contained triggers"],
  ["detached", "detached triggers"],
  ["multiple", "multiple contained triggers"],
] as const;
type Arrangement = (typeof arrangements)[number][0] | "disabled-first";
type MenuName = "file" | "edit" | "view";
const labels = { file: "File", edit: "Edit", view: "View" };
const names: MenuName[] = ["file", "edit", "view"];
type OpenChange = NonNullable<React.ComponentProps<typeof Menu.Root>["onOpenChange"]>;

const cases = [
  ...arrangements.map(([arrangement, name]) => ({
    id: `398-${arrangement}`,
    title: `src/menubar/Menubar.test.tsx › <Menubar /> › when using ${name} › focus behavior › focuses a menubar item without immediately opening the menu`,
    arrangement,
    neighbors: false,
    disabled: false,
  })),
  {
    id: "disabled-first",
    title:
      "src/menubar/Menubar.test.tsx › <Menubar /> › disabled state › keeps the menubar reachable when the first trigger is disabled",
    arrangement: "disabled-first" as const,
    neighbors: false,
    disabled: true,
  },
  ...arrangements.map(([arrangement, name]) => ({
    id: `round-trip-${arrangement}`,
    title: `returns to the preceding View on Shift+Tab and reenters the closed ${name} Menubar`,
    arrangement,
    neighbors: true,
    disabled: false,
  })),
  {
    id: "round-trip-disabled",
    title: "skips the disabled first trigger on forward and reverse traversal",
    arrangement: "disabled-first" as const,
    neighbors: true,
    disabled: true,
  },
  {
    id: "enabled-first",
    title: "the enabled first trigger receives the same Tab and opens on Enter",
    arrangement: "disabled-first" as const,
    neighbors: true,
    disabled: false,
  },
  {
    id: "inline",
    title: "keeps the opened menu focused without a PortalHost",
    arrangement: "contained" as const,
    neighbors: false,
    disabled: false,
  },
  {
    id: "outside-focus",
    title: "closes when native focus moves from the open trigger to an outside View",
    arrangement: "disabled-first" as const,
    neighbors: true,
    disabled: false,
  },
].filter(({ id }) => filter.test(id));

function MenuContents({ name, singleItem }: { name: MenuName; singleItem: boolean }) {
  const items = {
    file: ["Open", "Save"],
    edit: ["Copy", "Paste"],
    view: ["Zoom In", "Zoom Out"],
  }[name];
  return (
    <Menu.Portal>
      <Menu.Positioner testID={`${name}-menu`}>
        <Menu.Popup testID={`${name}-popup`}>
          {(singleItem ? items.slice(0, 1) : items).map((label, index) => (
            <Menu.Item key={label} testID={`${name}-item-${index + 1}`}>
              {label}
            </Menu.Item>
          ))}
          {!singleItem && name === "file" && (
            <Menu.SubmenuRoot>
              <Menu.SubmenuTrigger testID="share-trigger">Share</Menu.SubmenuTrigger>
              <Menu.Portal>
                <Menu.Positioner testID="share-menu">
                  <Menu.Popup>
                    <Menu.Item>Email</Menu.Item>
                    <Menu.Item>Print</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.SubmenuRoot>
          )}
          {name === "view" && (
            <Menu.SubmenuRoot>
              <Menu.SubmenuTrigger testID="layout-trigger">Layout</Menu.SubmenuTrigger>
              <Menu.Portal>
                <Menu.Positioner testID="layout-menu">
                  <Menu.Popup>
                    <Menu.RadioGroup defaultValue="single">
                      <Menu.RadioItem value="single">Single column</Menu.RadioItem>
                      <Menu.RadioItem value="two">Two columns</Menu.RadioItem>
                    </Menu.RadioGroup>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.SubmenuRoot>
          )}
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  );
}

function MenubarFixture({
  arrangement,
  disabled,
  neighbors,
  onOpenChange,
  inline,
  openByDefault,
}: {
  arrangement: Arrangement;
  disabled: boolean;
  neighbors: boolean;
  onOpenChange: OpenChange;
  inline: boolean;
  openByDefault: boolean;
}) {
  const [handle] = React.useState(() => Menu.createHandle<MenuName>());
  const singleItem = arrangement === "disabled-first";
  const detached = arrangement === "detached";
  const dynamic = detached || arrangement === "multiple";
  const menuNames = singleItem ? names.slice(0, 2) : names;
  const triggers = menuNames.map((name) => {
    const trigger = (
      <Menu.Trigger
        key={name}
        handle={detached ? handle : undefined}
        payload={dynamic ? name : undefined}
        testID={`${name}-trigger`}
        disabled={name === "file" && disabled}
      >
        <Text>{labels[name]}</Text>
      </Menu.Trigger>
    );
    return dynamic ? (
      trigger
    ) : (
      <Menu.Root
        key={name}
        onOpenChange={onOpenChange}
        defaultOpen={openByDefault && name === "file"}
      >
        {trigger}
        <MenuContents name={name} singleItem={singleItem} />
      </Menu.Root>
    );
  });
  const Host = inline ? React.Fragment : PortalHost;
  return (
    <View testID="surface">
      <Host>
        {neighbors && <View testID="before" focusable />}
        <Menubar
          testID="horizontal-list"
          style={{ display: "flex" }}
          modal={openByDefault ? false : undefined}
        >
          {arrangement === "multiple" ? (
            <Menu.Root<MenuName> onOpenChange={onOpenChange}>
              {({ payload }) => (
                <>
                  {triggers}
                  {payload && <MenuContents name={payload} singleItem={false} />}
                </>
              )}
            </Menu.Root>
          ) : (
            triggers
          )}
        </Menubar>
        {detached && (
          <Menu.Root handle={handle} onOpenChange={onOpenChange}>
            {({ payload }) => payload && <MenuContents name={payload} singleItem={false} />}
          </Menu.Root>
        )}
        {neighbors && <View testID="after" focusable />}
      </Host>
    </View>
  );
}

type Frame = {
  before: number;
  focus: number;
  focusClass: string | null;
  focusIdentity: number;
  genericKeys: boolean;
  imperativeFocus: boolean;
  imperativeEvents: boolean;
  windowFocused: boolean;
  keyInput?: {
    action: number;
    keyCode: number;
    source: number;
    metaState: number;
    downTime: number;
  };
  targetEnabled?: boolean;
  targetFocusable?: boolean;
  targetShown?: boolean;
  visibleTags: number[];
  events: { tag: number; type: string; payload: object }[];
  rejectedCommands: unknown[];
};

function write(name: string, value: unknown) {
  const path = join(exchange!, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function read(name: string): Promise<Frame> {
  const path = join(exchange!, name + ".json");
  const deadline = Date.now() + 120_000;
  while (!existsSync(path) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return JSON.parse(readFileSync(path, "utf8"));
}

beforeAll(() => {
  if (exchange) write("scenarios", { ids: cases.map(({ id }) => id) });
});

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

(exchange ? test : test.skip).each(cases)(
  "$title",
  async ({ id, title, arrangement, disabled, neighbors }) => {
    const changed = jest.fn<ReturnType<OpenChange>, Parameters<OpenChange>>();
    const onOpenChange: OpenChange = (open, details) => {
      changed(open, details);
      if (cancelOpen && id.startsWith("398-") && open) details.cancel();
    };
    write(id + "-plan", {
      initialFocusReplay: true,
      tracePopupFocus: true,
      keepDisclosureTriggerEnabled: keepNativeEnabled && disabled,
    });
    await React.act(async () => {
      fabric.renderer.render(
        <MenubarFixture
          {...{ arrangement, disabled, neighbors, onOpenChange }}
          inline={id === "inline"}
          openByDefault={id === "outside-focus"}
        />,
        surface,
        null,
        true,
      );
    });

    type Snapshot = Frame & {
      label: string;
      observedFocus: string | number;
      renderedMenus: MenuName[];
      visibleMenus: MenuName[];
      openChanges: [boolean, string][];
    };
    const trace: Snapshot[] = [];
    let step = 0;
    const menuHosts = () =>
      names.flatMap((name) => {
        const host = find(`${name}-menu`);
        return host ? [[name, host.tag] as const] : [];
      });
    async function dispatch(label: string, action?: string, target?: string, key?: string) {
      const packet = `${id}-${step++}`;
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(find("surface")!, nodes);
      const observed = menuHosts();
      write(packet + "-send", {
        tree,
        commands: takePopupFocusCommands(fabric),
        action,
        target: target && find(target)!.tag,
        key,
        ...(keepNativeEnabled && disabled && { trigger: find("file-trigger")!.tag }),
        observeTags: observed.map(([, tag]) => tag),
      });
      const reading = await read(packet + "-receive");
      await fabric.dispatchBatch(
        reading.events.flatMap(({ tag, type, payload }) => {
          const node = nodes.get(tag);
          return node ? [{ node, type, payload }] : [];
        }),
      );
      const frame: Snapshot = {
        ...reading,
        label,
        observedFocus: nodes.get(reading.focus)?.props?.testID ?? reading.focus,
        renderedMenus: menuHosts().map(([name]) => name),
        visibleMenus: observed
          .filter(([, tag]) => reading.visibleTags.includes(tag))
          .map(([name]) => name),
        openChanges: changed.mock.calls.map(([open, details]) => [open, details.reason]),
      };
      trace.push(frame);
      return frame;
    }
    function closed(frame: Snapshot) {
      expect(frame).toMatchObject({ visibleMenus: [], renderedMenus: [], openChanges: [] });
    }
    async function keyPair(key: string, code: number) {
      const down = await dispatch(`${key} down`, "key-down", undefined, key);
      const up = await dispatch(`${key} up`, "key-up");
      const modifier = key === "Shift+Tab" ? 1 : 0;
      expect(down.keyInput).toMatchObject({
        keyCode: code,
        action: 0,
        source: 257,
        metaState: modifier,
      });
      expect(up.keyInput).toMatchObject({
        keyCode: code,
        action: 1,
        source: 257,
        metaState: modifier,
        downTime: down.keyInput?.downTime,
      });
      return { down, up };
    }
    async function settle(label: string) {
      await React.act(async () => new Promise((resolve) => setTimeout(resolve, 55)));
      return dispatch(label);
    }

    function verifyWindow() {
      expect(trace.flatMap(({ rejectedCommands }) => rejectedCommands)).toEqual([]);
      expect(
        trace.every(
          (frame) =>
            frame.windowFocused &&
            frame.genericKeys === !defaultFlags &&
            frame.imperativeFocus === !defaultFlags &&
            frame.imperativeEvents === !defaultFlags,
        ),
      ).toBe(true);
    }

    try {
      const file = await dispatch("mounted File trigger", undefined, "file-trigger");
      const edit = await dispatch("mounted Edit trigger", undefined, "edit-trigger");
      expect(file.targetShown).toBe(true);
      expect(find("file-trigger")!.props).toMatchObject({
        accessibilityState: { disabled },
        focusable: !disabled,
      });
      expect(edit).toMatchObject({ targetShown: true, targetEnabled: true, targetFocusable: true });
      expect(find("edit-trigger")!.props).toMatchObject({ focusable: true });
      if (id === "outside-focus") {
        const opened = await dispatch(
          "focus File trigger while its menu is open",
          "focus-from-touch",
          "file-trigger",
        );
        expect(opened).toMatchObject({
          observedFocus: "file-trigger",
          renderedMenus: ["file"],
          visibleMenus: ["file"],
        });
        const moved = await dispatch("focus moves to the following View", "focus", "after");
        expect(moved.observedFocus).toBe("after");
        const settled = await settle("File closes after outside focus");
        expect(settled).toMatchObject({
          observedFocus: "after",
          focusIdentity: moved.focusIdentity,
          renderedMenus: [],
          visibleMenus: [],
        });
        expect(settled.openChanges.filter(([open]) => !open)).toEqual([[false, "focus-out"]]);
        verifyWindow();
        return;
      }
      const before = neighbors ? await dispatch("focus preceding View", "focus", "before") : edit;
      expect(before.observedFocus).toBe(neighbors ? "before" : -1);
      closed(before);
      const next = disabled ? "edit-trigger" : "file-trigger";
      async function tabTo(key: string, target: string) {
        const { down, up } = await keyPair(key, 61);
        expect(down.events).toContainEqual(
          expect.objectContaining({ tag: find(target)!.tag, type: "topFocus" }),
        );
        for (const frame of [down, up]) {
          expect(frame).toMatchObject({ observedFocus: target, focusClass: "ReactViewGroup" });
          closed(frame);
        }
        expect(up.focusIdentity).toBe(down.focusIdentity);
        expect(up.focusIdentity).not.toBe(0);
        return up;
      }
      const entered = await tabTo("Tab", next);
      expect(file.targetEnabled).toBe(!disabled);
      if (neighbors) {
        const reverse = await tabTo("Shift+Tab", "before");
        expect(reverse.focusIdentity).toBe(before.focusIdentity);
        const reentered = await tabTo("Tab", next);
        expect(reentered.focusIdentity).toBe(entered.focusIdentity);
      }
      if (id === "round-trip-disabled") {
        await tabTo("Tab", "after");
        await tabTo("Shift+Tab", next);
      }
      if (id.startsWith("398-") || id === "enabled-first" || id === "inline") {
        closed(await settle("after the closed-focus delay"));
        const { down, up } = await keyPair("Enter", 66);
        expect(down.openChanges).toEqual([]);
        expect(down.observedFocus).toBe(next);
        expect(up.events.filter(({ type }) => type === "topClick")).toEqual([
          expect.objectContaining({ tag: find(next)!.tag }),
        ]);
        const opened = await dispatch("mounted File menu after Enter");
        const settled = await settle("File stays open after focus transfer");
        expect(opened).toMatchObject({
          observedFocus: "file-item-1",
          renderedMenus: ["file"],
          visibleMenus: ["file"],
          openChanges: [[true, "trigger-press"]],
        });
        expect(settled).toMatchObject({
          observedFocus: "file-item-1",
          focusIdentity: opened.focusIdentity,
          renderedMenus: ["file"],
          visibleMenus: ["file"],
          openChanges: [[true, "trigger-press"]],
        });
      } else {
        closed(await dispatch("closed Menubar after traversal"));
      }
      verifyWindow();
    } finally {
      write(id + "-summary", { id, title, arrangement, trace });
      write(`${id}-${step}-send`, { action: "done" });
    }
  },
);
