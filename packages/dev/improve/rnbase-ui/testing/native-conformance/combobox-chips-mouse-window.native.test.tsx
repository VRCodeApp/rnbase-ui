import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

jest.setTimeout(330_000);

type Bounds = Record<number, [number, number, number, number]>;
let bounds: Bounds = {};
const fabric = createPopupWindowHarness({
  getBoundingClientRect: ({ tag }) => bounds[tag] ?? [0, 0, 0, 0],
});
const { Text, TextInput, View } = require("react-native") as typeof import("react-native");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

const exchange = process.env.RNBASE_COMBOBOX_CHIPS_MOUSE_EXCHANGE!;
const surface = 1;
const find = (id: string) => fabric.find(surface, id);
const cases = [
  { id: "chips-96", target: "chips", veto: true },
  { id: "chips-134", target: "chip", veto: true },
  { id: "chip-cancel", target: "chip", veto: true, cancel: true },
  { id: "chips-allow", target: "chips", veto: false },
  { id: "chip-allow", target: "chip", veto: false },
  { id: "input-allow", target: "input", veto: false },
  { id: "chip-remove", target: "remove", veto: false },
] as const;
type PointerCallback = NonNullable<React.ComponentProps<typeof Combobox.Chips>["onPointerDown"]>;
type PointerEvent = Parameters<PointerCallback>[0];
type NativeEvent = {
  tag: number;
  type: string;
  projectedInitialText?: boolean;
  payload: Record<string, unknown>;
};
type Frame = {
  focus: number;
  beforeCommands: number;
  beforeInput: number;
  hit: number;
  heldTarget: number;
  listVisible: boolean;
  bounds: Bounds;
  events: NativeEvent[];
};

function write(name: string, value: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function settle(ms = 30) {
  await React.act(async () => new Promise((resolve) => setTimeout(resolve, ms)));
}

async function read(name: string, timeout: number): Promise<Frame> {
  const path = join(exchange, name + ".json");
  const deadline = Date.now() + timeout;
  while (!existsSync(path) && Date.now() < deadline) await settle(10);
  if (!existsSync(path)) throw new Error(`Android did not respond to ${name}`);
  return JSON.parse(readFileSync(path, "utf8"));
}

beforeAll(() => write("scenarios", { ids: cases.map(({ id }) => id) }));
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  bounds = {};
});

test.each(cases)("$id", async (scenario) => {
  const { id, target, veto } = scenario;
  const cancel = "cancel" in scenario;
  const remove = target === "remove";
  const pointer = jest.fn();
  const clicks = jest.fn();
  const opens = jest.fn();
  const changes = jest.fn();
  function down(host: string, event: PointerEvent) {
    const before = event.baseUIHandlerPrevented === true;
    if (veto && host === target) event.preventBaseUIHandler();
    pointer(host, event.nativeEvent, before, event.baseUIHandlerPrevented === true, event);
  }
  await React.act(async () =>
    fabric.renderer.render(
      <View testID="surface">
        <PortalHost>
          <TextInput testID="outside" showSoftInputOnFocus={false} />
          <Combobox.Root
            items={["apple", "banana"]}
            multiple
            defaultValue={["apple"]}
            onOpenChange={opens}
            onValueChange={changes}
          >
            <Combobox.Chips
              testID="chips"
              style={{ paddingBottom: 160 }}
              onPointerDown={(event) => down("chips", event)}
              onClick={(event) => clicks(event.nativeEvent)}
            >
              <Combobox.Chip testID="chip" onPointerDown={(event) => down("chip", event)}>
                <Text>apple</Text>
                {remove && (
                  <Combobox.ChipRemove testID="remove">
                    <Text>Remove</Text>
                  </Combobox.ChipRemove>
                )}
              </Combobox.Chip>
              <Combobox.Input testID="input" showSoftInputOnFocus={false} />
            </Combobox.Chips>
            <Combobox.Portal>
              <Combobox.Positioner>
                <Combobox.Popup testID="popup">
                  <Combobox.List testID="list">
                    <Combobox.Item value="apple">
                      <Text>apple</Text>
                    </Combobox.Item>
                    <Combobox.Item value="banana">
                      <Text>banana</Text>
                    </Combobox.Item>
                  </Combobox.List>
                </Combobox.Popup>
              </Combobox.Positioner>
            </Combobox.Portal>
          </Combobox.Root>
        </PortalHost>
      </View>,
      surface,
      null,
      true,
    ),
  );
  await settle();
  const input = find("input")!.tag;
  const outside = find("outside")!.tag;
  const targetTag = find(target)!.tag;
  const trace: unknown[] = [];
  let index = 0;

  async function packet(action = "", target?: number) {
    const nodes = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(find("surface")!, nodes, [
      "paddingBottom",
      "onPointerCancel",
      "onPointerCancelCapture",
    ]);
    const commands = takePopupFocusCommands(fabric, ["setTextAndSelection"]);
    const name = `${id}-${index++}`;
    write(name + "-send", {
      action,
      target,
      input,
      list: find("list")?.tag,
      traceMouse: true,
      tree,
      commands,
    });
    const frame = await read(name + "-receive", index === 1 ? 300_000 : 45_000);
    bounds = frame.bounds;
    await fabric.dispatchBatch(
      frame.events.flatMap(({ tag, type, payload, projectedInitialText }) => {
        const node = nodes.get(tag);
        return node && !projectedInitialText ? [{ node, type, payload }] : [];
      }),
    );
    await settle();
    const result = {
      action,
      frame,
      commands,
      renderedList: Boolean(find("list")),
      pointers: pointer.mock.calls.map(([host, native, before, after]) => ({
        host,
        native,
        before,
        after,
      })),
      clicks: clicks.mock.calls.map(([native]) => native),
      changes: changes.mock.calls.map(([value]) => value),
      opens: opens.mock.calls.map(([open, details]) => ({
        open,
        reason: details.reason,
        event: details.event,
        fromDown: pointer.mock.calls.some(([, native]) => details.event === native),
      })),
    };
    trace.push(result);
    return result;
  }

  const initial = await packet("focus", outside);
  const start = await packet("mouse-down", targetTag);
  const held = await packet("mouse-move");
  const released = await packet(cancel ? "mouse-cancel" : "mouse-up");
  const settled = await packet();
  write(`${id}-${index}-send`, { action: "done" });
  write(`${id}-trace`, trace);

  expect(initial.frame.focus).toBe(outside);
  expect(initial.renderedList).toBe(false);
  expect(start.frame.heldTarget).toBe(targetTag);
  expect(held.frame.heldTarget).toBe(targetTag);
  expect(released.frame.heldTarget).toBe(-1);
  for (const phase of [start, held, released]) expect(phase.frame.hit).toBe(targetTag);
  expect(start.frame.events.filter(({ type }) => type === "topPointerDown")).toMatchObject([
    { tag: targetTag, payload: { pointerType: "mouse", button: 0, buttons: 1, isPrimary: true } },
  ]);
  expect(start.pointers.map(({ host, before, after }) => ({ host, before, after }))).toEqual(
    target === "chip" || remove
      ? [
          { host: "chip", before: false, after: veto },
          { host: "chips", before: veto, after: veto },
        ]
      : [{ host: "chips", before: false, after: veto }],
  );
  if (target === "chip" || remove) {
    expect(start.pointers[0]!.native).toBe(start.pointers[1]!.native);
    expect(pointer.mock.calls[0]![4]).toBe(pointer.mock.calls[1]![4]);
  }
  expect(settled.pointers).toEqual(start.pointers);
  expect(
    released.frame.events
      .map(({ type }) => type)
      .filter((type) => /^(topTouch(?:End|Cancel)|topPointer(?:Up|Cancel)|topClick)$/.test(type)),
  ).toEqual(
    cancel ? ["topTouchCancel", "topPointerCancel"] : ["topTouchEnd", "topPointerUp", "topClick"],
  );
  if (target !== "input" && !remove) {
    expect(start.clicks).toEqual([]);
    expect(held.clicks).toEqual([]);
    expect(released.clicks).toHaveLength(cancel ? 0 : 1);
    expect(settled.clicks).toEqual(released.clicks);
  }
  if (remove) {
    expect(start.changes).toEqual([]);
    expect(held.changes).toEqual([]);
    expect(held.frame.focus).not.toBe(input);
    expect(settled.changes).toEqual([[]]);
    expect(settled.frame.focus).toBe(input);
    for (const phase of [start, held, released, settled]) {
      expect(phase.opens).toEqual([]);
      expect(phase.frame.listVisible).toBe(false);
    }
    return;
  }
  for (const phase of [start, held, released, settled]) {
    expect(phase.changes).toEqual([]);
    expect(phase.renderedList).toBe(!veto);
    expect(phase.opens).toEqual(
      veto
        ? []
        : [
            expect.objectContaining({
              open: true,
              reason: "input-press",
              fromDown: target !== "input",
            }),
          ],
    );
  }
  if (veto) {
    for (const phase of [start, held, released, settled]) {
      expect(phase.frame.focus).toBe(outside);
      expect(phase.frame.listVisible).toBe(false);
      expect(phase.commands.some(({ tag, name }) => tag === input && name === "focus")).toBe(false);
    }
  } else {
    if (target !== "input") expect(held.frame.focus).toBe(input);
    expect(held.frame.listVisible).toBe(true);
    expect(settled.frame.focus).toBe(input);
    expect(settled.frame.listVisible).toBe(true);
  }
});
