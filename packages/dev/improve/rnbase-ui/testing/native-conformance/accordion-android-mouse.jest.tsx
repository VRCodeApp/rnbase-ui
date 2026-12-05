import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";
import type { ViewProps } from "react-native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/Text/Text");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/Utilities/Platform", () =>
  jest.requireActual("react-native/Libraries/Utilities/Platform.android"),
);
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);

const fabric = createFabricHarness({ getBoundingClientRect: rect });
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { View, Platform } = require("react-native") as typeof import("react-native");
const { Accordion } =
  require("@rnbase-ui/react/accordion") as typeof import("@rnbase-ui/react/accordion");

const directory = process.env.RNBASE_ACCORDION_MOUSE_EXCHANGE!;
const surface = 1;
const find = (id: string) => fabric.find(surface, id)!;
type Node = NonNullable<ReturnType<typeof find>>;
type Pointer = Parameters<NonNullable<ViewProps["onPointerUp"]>>[0];
type TriggerProps = React.ComponentProps<typeof Accordion.Trigger>;
type RootProps = React.ComponentProps<typeof Accordion.Root<number>>;
type ItemProps = React.ComponentProps<typeof Accordion.Item>;
type Payload = {
  target: number;
  timestamp: number;
  pointerType?: string;
  pointerId?: number;
  isPrimary?: boolean;
  identifier?: number;
  button?: number;
  buttons?: number;
};
type Frame = { hit: number; eventTime: number; events: { type: string; payload: Payload }[] };
let request = 0;

function rect(node: Node): [number, number, number, number] {
  if (node.props?.testID === "trigger") return [40, 40, 160, 64];
  if (node.props?.testID === "outside") return [250, 40, 100, 64];
  // Keep the label in the trigger, clear of the mouse coordinates used to hit
  // the button itself. The browser test dispatches directly on the button.
  if (node.name === "RCTText") return [45, 45, 80, 16];
  if (node.props?.testID === "panel") return [40, 140, 160, 64];
  return [0, 0, 390, 640];
}

function project(node: Node, nodes: Map<number, Node>): object {
  nodes.set(node.tag, node);
  return {
    name: node.name,
    tag: node.tag,
    rect: rect(node),
    move: false,
    ...(node.name === "RCTText" && {
      text: node.children.map((child) => child.props?.text).join(""),
    }),
    children: node.name === "RCTText" ? [] : node.children.map((child) => project(child, nodes)),
  };
}

function write(name: string, value: object) {
  const path = join(directory, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function motion(
  phase: "down" | "up",
  id: "trigger" | "outside",
  pointerEvents: boolean,
  afterEvent?: (type: string, payload: Payload) => void,
) {
  const step = request++;
  const nodes = new Map<number, Node>();
  const target = find(id);
  const eventTime = 1000 + step * 40;
  write("request-" + step, {
    tree: project(find("scene"), nodes),
    ...(phase === "down" && { pointerEvents, fabricTransport: true }),
    action: phase === "down" ? 0 : 1,
    tool: 3,
    buttons: phase === "down" ? 1 : 0,
    contacts: [[0, id === "trigger" ? 150 : 280, 80]],
    eventTime,
  });
  const path = join(directory, `response-${step}.json`);
  const deadline = Date.now() + (step === 0 ? 300_000 : 30_000);
  while (!existsSync(path)) {
    if (Date.now() > deadline) throw new Error(`No Android ${phase} for ${id} at ${eventTime}`);
    await new Promise<void>((resolve) => setTimeout(resolve, 10));
  }
  const frame = JSON.parse(readFileSync(path, "utf8")) as Frame;
  expect(frame).toMatchObject({ hit: target.tag, eventTime });
  const touch = phase === "down" ? "topTouchStart" : "topTouchEnd";
  expect(frame.events.map(({ type }) => type)).toEqual(
    !pointerEvents
      ? [touch]
      : phase === "down"
        ? [touch, "topPointerDown"]
        : [touch, "topPointerUp", "topClick"],
  );
  for (const { type, payload } of frame.events) {
    expect(payload).toMatchObject({ target: target.tag, timestamp: eventTime });
    if (type === touch) expect(payload.identifier).toBe(0);
    else
      expect(payload).toMatchObject({
        pointerId: 0,
        pointerType: "mouse",
        isPrimary: type !== "topClick",
        button: 0,
        buttons: phase === "down" ? 1 : 0,
      });
    await fabric.dispatchNode(nodes.get(payload.target)!, type, payload);
    afterEvent?.(type, payload);
  }
}

beforeAll(() => {
  expect(Platform.OS).toBe("android");
  expect(require.resolve("@rnbase-ui/react/accordion")).toContain(join(directory, "node_modules"));
});

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

afterAll(() => write("request-" + request, { done: true }));

type SceneProps = {
  root?: RootProps;
  item?: Partial<ItemProps>;
  trigger?: TriggerProps;
  onStockClick?: ViewProps["onClickCapture"];
  onOutsideUp?: ViewProps["onPointerUp"];
  update?: boolean;
};

function Scene({ root, item, trigger, onStockClick, onOutsideUp, update }: SceneProps) {
  const [value, setValue] = React.useState(root?.value ?? []);
  return (
    <View testID="scene" onClickCapture={onStockClick}>
      <Accordion.Root
        {...root}
        {...(update && {
          value,
          onValueChange(next, details) {
            root?.onValueChange?.(next, details);
            if (!details.isCanceled) setValue(next);
          },
        })}
      >
        <Accordion.Item value={0} {...item}>
          <Accordion.Header>
            <Accordion.Trigger testID="trigger" {...trigger}>
              Trigger 1
            </Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Panel testID="panel">Panel contents 1</Accordion.Panel>
        </Accordion.Item>
      </Accordion.Root>
      <View testID="outside" onPointerUp={onOutsideUp} />
    </View>
  );
}

async function mount(props: SceneProps) {
  await React.act(async () => fabric.renderer.render(<Scene {...props} />, surface, null, true));
}

function expanded(open: boolean) {
  expect(find("trigger").props).toHaveProperty("accessibilityState.expanded", open);
  if (open) expect(find("panel")?.props).toHaveProperty("role", "region");
  else expect(find("panel")).toBeUndefined();
}

describe("<Accordion.Root />", () => {
  it.each(["release veto", "ordinary release", "click veto", "default Android transport"] as const)(
    "allows onMouseUp to call preventBaseUIHandler on the trigger (%s)",
    async (mode) => {
      const delivery: string[] = [];
      const press = jest.fn<void, Parameters<NonNullable<TriggerProps["onPress"]>>>(() => {
        delivery.push("press");
      });
      const click = jest.fn<void, Parameters<NonNullable<TriggerProps["onClick"]>>>((event) => {
        delivery.push("click");
        if (mode === "click veto") event.preventBaseUIHandler();
      });
      const onOpenChange = jest.fn();
      const onValueChange = jest.fn();
      const stockClick = jest.fn<void, Parameters<NonNullable<ViewProps["onClickCapture"]>>>(
        (event) => {
          delivery.push("stock click capture");
          expect(event.nativeEvent).toMatchObject({ pointerType: "mouse", button: 0, buttons: 0 });
        },
      );
      const release = jest.fn<void, Parameters<NonNullable<TriggerProps["onPointerUp"]>>>(
        (event) => {
          delivery.push("pointer up");
          expect(event.target).toBe(event.currentTarget);
          expect(event.nativeEvent).toMatchObject({
            target: find("trigger").tag,
            pointerType: "mouse",
            button: 0,
            buttons: 0,
          });
          expect(typeof event.preventBaseUIHandler).toBe("function");
          if (mode === "release veto") event.preventBaseUIHandler();
          expect(Boolean(event.baseUIHandlerPrevented)).toBe(mode === "release veto");
        },
      );
      const enabled = mode !== "default Android transport";
      const open = mode !== "click veto";
      await mount({
        trigger: { onPointerUp: release, onPress: press, onClick: click },
        root: { onValueChange },
        item: { onOpenChange },
        onStockClick: stockClick,
      });
      expanded(false);
      await motion("down", "trigger", enabled);
      expect(delivery).toEqual([]);
      expect(onOpenChange).not.toHaveBeenCalled();
      expect(onValueChange).not.toHaveBeenCalled();
      expanded(false);
      await motion("up", "trigger", enabled, (type, payload) => {
        if (type === "topTouchEnd") {
          expect(delivery).toEqual(["press", "click"]);
          expect(press.mock.calls[0][0]).toBe(click.mock.calls[0][0]);
          expect(press.mock.calls[0][0].nativeEvent).toMatchObject(payload);
          expect(onOpenChange).toHaveBeenCalledTimes(open ? 1 : 0);
          expect(onValueChange).toHaveBeenCalledTimes(open ? 1 : 0);
          expanded(open);
        } else if (type === "topPointerUp") {
          expect(delivery).toEqual(["press", "click", "pointer up"]);
          expect(release.mock.calls[0][0].nativeEvent).toMatchObject(payload);
        } else {
          expect(delivery).toEqual(["press", "click", "pointer up", "stock click capture"]);
          expect(stockClick.mock.calls[0][0].nativeEvent).toMatchObject(payload);
        }
      });
      expect(press).toHaveBeenCalledTimes(1);
      expect(click).toHaveBeenCalledTimes(1);
      expect(release).toHaveBeenCalledTimes(enabled ? 1 : 0);
      expect(stockClick).toHaveBeenCalledTimes(enabled ? 1 : 0);
      expect(onOpenChange).toHaveBeenCalledTimes(open ? 1 : 0);
      expect(onValueChange).toHaveBeenCalledTimes(open ? 1 : 0);
      if (open) {
        expect(onOpenChange).toHaveBeenCalledWith(true, expect.anything());
        expect(onValueChange).toHaveBeenCalledWith([0], expect.anything());
      }
      expanded(open);
    },
  );

  it("delivers the same release to a bare stock View without the Base UI helper", async () => {
    const outside = jest.fn((event: Pointer) => {
      expect(event.target).toBe(event.currentTarget);
      expect(event.nativeEvent).toMatchObject({
        target: find("outside").tag,
        pointerType: "mouse",
      });
      expect(event).not.toHaveProperty("preventBaseUIHandler");
    });
    const trigger = jest.fn();
    const onValueChange = jest.fn();
    await mount({
      trigger: { onPointerUp: trigger, onClick: trigger, onPress: trigger },
      onOutsideUp: outside,
      root: { onValueChange },
    });
    await motion("down", "outside", true);
    expect(outside).not.toHaveBeenCalled();
    await motion("up", "outside", true);
    expect(outside).toHaveBeenCalledTimes(1);
    expect(trigger).not.toHaveBeenCalled();
    expect(onValueChange).not.toHaveBeenCalled();
    expanded(false);
  });

  describe("BaseUIChangeEventDetails", () => {
    it.each([
      [
        595,
        "onOpenChange cancel() prevents opening while uncontrolled",
        "item",
        false,
        false,
        false,
      ],
      [
        625,
        "onValueChange cancel() prevents opening while uncontrolled",
        "root",
        false,
        false,
        false,
      ],
      [
        650,
        "onValueChange cancel() prevents closing while uncontrolled",
        "root",
        true,
        false,
        false,
      ],
      [
        676,
        "onOpenChange cancel() prevents onValueChange while controlled",
        "item",
        false,
        true,
        false,
      ],
      [706, "onValueChange cancel() prevents opening while controlled", "root", false, true, false],
      [744, "onValueChange cancel() prevents opening while multiple", "root", false, false, true],
      [769, "onValueChange cancel() prevents closing while multiple", "root", true, false, true],
    ] as const)("%s %s", async (_line, _title, owner, initiallyOpen, controlled, multiple) => {
      for (const veto of [true, false]) {
        await React.act(async () => fabric.renderer.stopSurface(surface));
        fabric.reset();
        const onOpenChange = jest.fn<void, Parameters<NonNullable<ItemProps["onOpenChange"]>>>(
          (_, details) => {
            if (veto && owner === "item") details.cancel();
          },
        );
        const onValueChange = jest.fn<void, Parameters<NonNullable<RootProps["onValueChange"]>>>(
          (_, details) => {
            if (veto && owner === "root") details.cancel();
          },
        );
        const start = initiallyOpen ? [0] : [];
        await mount({
          root: {
            ...(controlled ? { value: start } : { defaultValue: start }),
            multiple,
            onValueChange,
          },
          item: { onOpenChange },
          update: controlled && owner === "root",
        });
        expanded(initiallyOpen);
        await motion("down", "trigger", true);
        expect(onOpenChange).not.toHaveBeenCalled();
        expect(onValueChange).not.toHaveBeenCalled();
        expanded(initiallyOpen);
        await motion("up", "trigger", true);
        const fixedValue = controlled && owner === "item";
        expanded(veto || fixedValue ? initiallyOpen : !initiallyOpen);
        expect(onOpenChange).toHaveBeenCalledTimes(1);
        expect(onOpenChange.mock.calls[0][0]).toBe(!initiallyOpen);
        const count = veto && owner === "item" ? 0 : 1;
        expect(onValueChange).toHaveBeenCalledTimes(count);
        if (count) expect(onValueChange.mock.calls[0][0]).toEqual(initiallyOpen ? [] : [0]);
      }
    });
  });
});
