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

const cases = [
  {
    id: "disabled-first",
    title:
      "src/menubar/Menubar.test.tsx › <Menubar /> › disabled state › keeps the menubar reachable when the first trigger is disabled",
    disabled: true,
  },
  {
    id: "enabled-first",
    title: "the enabled first trigger receives the same Tab",
    disabled: false,
  },
] as const;

type Frame = {
  focus: number;
  focusClass: string | null;
  genericKeys: boolean;
  targetShown?: boolean;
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

(exchange ? test : test.skip).each(cases)("$title", async ({ id, title, disabled }) => {
  const changed = jest.fn();
  write(id + "-plan", { initialFocusReplay: true });
  await React.act(async () => {
    fabric.renderer.render(
      <View testID="surface">
        <PortalHost>
          <View testID="before" focusable />
          <Menubar testID="horizontal-list">
            <Menu.Root onOpenChange={changed}>
              <Menu.Trigger testID="file" disabled={disabled}>
                <Text>File</Text>
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup testID="file-popup">
                    <Menu.Item>Open</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
            <Menu.Root onOpenChange={changed}>
              <Menu.Trigger testID="edit">
                <Text>Edit</Text>
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup testID="edit-popup">
                    <Menu.Item>Copy</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </Menubar>
          <View testID="after" focusable />
        </PortalHost>
      </View>,
      surface,
      null,
      true,
    );
  });

  const trace: Frame[] = [];
  let step = 0;
  async function dispatch(action?: string, target?: string, key?: string) {
    const packet = `${id}-${step++}`;
    const nodes = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(find("surface")!, nodes);
    write(packet + "-send", {
      tree,
      commands: takePopupFocusCommands(fabric),
      action,
      target: target && find(target)!.tag,
      key,
    });
    const reading = await read(packet + "-receive");
    trace.push(reading);
    await fabric.dispatchBatch(
      reading.events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    return reading;
  }

  try {
    const file = await dispatch(undefined, "file");
    const edit = await dispatch(undefined, "edit");
    const before = await dispatch("focus", "before");
    const down = await dispatch("key-down", undefined, "Tab");
    const up = await dispatch("key-up");
    const next = find(disabled ? "edit" : "file")!;
    expect(file.targetShown).toBe(true);
    expect(find("file")!.props).toMatchObject({
      accessibilityState: { disabled },
      focusable: !disabled,
    });
    expect(edit.targetShown).toBe(true);
    expect(find("edit")!.props).toMatchObject({ focusable: true });
    expect(before.focus).toBe(find("before")!.tag);
    expect(down.events).toContainEqual(
      expect.objectContaining({ tag: next.tag, type: "topFocus" }),
    );
    expect(up.focus).toBe(next.tag);
    expect(up.focusClass).toBe("ReactViewGroup");
    expect(trace.flatMap(({ rejectedCommands }) => rejectedCommands)).toEqual([]);
    expect(changed).not.toHaveBeenCalled();
    expect(find("file-popup")).toBeUndefined();
    expect(find("edit-popup")).toBeUndefined();
  } finally {
    write(id + "-summary", { id, title, trace });
    write(`${id}-${step}-send`, { action: "done" });
  }
});
