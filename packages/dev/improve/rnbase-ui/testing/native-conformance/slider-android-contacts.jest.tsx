import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.unmock("react-native/Libraries/Text/Text");
jest.mock("react-native/Libraries/Utilities/Platform", () =>
  jest.requireActual("react-native/Libraries/Utilities/Platform.android"),
);
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);

type Rect = [x: number, y: number, width: number, height: number];
const scene: Rect = [0, 0, 200, 100];
const controlRect: Rect = [0, 0, 100, 20];
const rects: Record<string, Rect> = {
  scene,
  slider: controlRect,
  control: controlRect,
  elsewhere: [0, 40, 200, 60],
  resize: [10, 40, 50, 20],
  "track-text": [50, 0, 30, 20],
};
const surface = 1;
const fabric = createFabricHarness({ getBoundingClientRect: (node) => rectFor(node) });
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { View, Text, Pressable } = require("react-native") as typeof import("react-native");
const { Slider } = require("@rnbase-ui/react/slider") as typeof import("@rnbase-ui/react/slider");

type Node = NonNullable<ReturnType<typeof fabric.find>>;
type Props = NonNullable<Node["props"]> & {
  onPointerMove?: unknown;
  accessibilityValue?: { now?: number };
};
const find = (id: string) => fabric.find(surface, id)!;
let rangeBounds: { min: number; max: number } | undefined;
function rectFor(node: Node): Rect {
  const id = node.props?.testID ?? "";
  const value = (node.props as Props | null)?.accessibilityValue?.now;
  if (id.startsWith("thumb-") && value !== undefined) {
    const center = rangeBounds
      ? ((value - rangeBounds.min) / (rangeBounds.max - rangeBounds.min)) * controlRect[2]
      : value;
    return [center - 5, 5, 10, 10];
  }
  return rects[id] ?? scene;
}

type Contact = [id: number, x: number, y: number];
type Touch = { identifier: number; pageX: number; target: number };
type AndroidEvent = {
  type: string;
  payload: {
    target: number;
    pointerId?: number;
    pointerType?: "touch" | "mouse" | "pen";
    button?: number;
    buttons?: number;
    pageX?: number;
    changedTouches?: Touch[];
    touches?: Touch[];
  };
};
const action = { down: 0, up: 1, move: 2, cancel: 3, more: 5, lift: 6 };
const tool = { touch: 1, pen: 2, mouse: 3 };
type Motion = keyof typeof action;
type Device = keyof typeof tool;
const contact = (x: number, id = 1, y = 10): Contact => [id, x, y];
const exchange = process.env.RNBASE_SLIDER_CONTACT_EXCHANGE!;
const realWait = setTimeout;
let request = 0;
let pointerEvents: boolean | undefined;
let active: { contacts: Contact[]; device: Device } | undefined;
const retainedNodes = new Map<number, Node>();

function write(name: string, value: object) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

function project(node: Node, nodes: Map<number, Node>): object {
  nodes.set(node.tag, node);
  const props = node.props as Props | null;
  return {
    tag: node.tag,
    name: node.name,
    rect: rectFor(node),
    move: Boolean(props?.onPointerMove) || props?.testID === "elsewhere",
    ...(node.name === "RCTText"
      ? { text: "Track", children: [] }
      : {
          children: node.children.map((child) => project(child, nodes)),
        }),
  };
}

async function motion(
  phase: Motion,
  contacts: Contact[],
  {
    device = "touch",
    index = 0,
    canceled = false,
  }: {
    device?: Device;
    index?: number;
    canceled?: boolean;
  } = {},
) {
  const step = request++;
  const nodes = new Map<number, Node>();
  const tree = project(find("scene"), nodes);
  const started = pointerEvents;
  pointerEvents = undefined;
  const buttons = device === "mouse" && phase !== "up" && phase !== "cancel" ? 1 : 0;
  write("request-" + step, {
    tree,
    pointerEvents: started,
    contacts,
    index,
    canceled,
    buttons,
    tool: tool[device],
    action: action[phase],
  });
  const path = join(exchange, `response-${step}.json`);
  const deadline = Date.now() + (step === 0 ? 300_000 : 30_000);
  while (!existsSync(path)) {
    if (Date.now() > deadline) throw new Error(`No Android result for ${phase} at step ${step}`);
    await new Promise<void>((resolve) => realWait(resolve, 10));
  }
  const { hit, events } = JSON.parse(readFileSync(path, "utf8")) as {
    hit: number;
    events: AndroidEvent[];
  };
  const frames = events.map(({ type, payload }) => {
    const node = nodes.get(payload.target) ?? retainedNodes.get(payload.target);
    if (!node) throw new Error(`No Fabric host for ${type} tag ${payload.target}`);
    return { node, type, payload };
  });
  for (const [tag, node] of nodes) retainedNodes.set(tag, node);
  const stillDown = phase === "lift" ? contacts.filter((_, i) => i !== index) : contacts;
  if (phase === "cancel" || phase === "up") active = undefined;
  else if (phase === "down" || active) active = { contacts: stillDown, device };
  await fabric.dispatchBatch(frames);
  return { request: step, hit: nodes.get(hit)?.props?.testID, hitTag: hit, events };
}

async function layout(id: string) {
  const node = find(id);
  const [x, y, width, height] = rectFor(node);
  await fabric.dispatchNode(node, "topLayout", { layout: { x, y, width, height } });
}

async function mount(
  enabled: boolean,
  {
    resize,
    child,
    noThumb = false,
    outOfRange = false,
    initialValue = 20,
    controlled = false,
    step,
    onPointerDown,
  }: {
    resize?: "shrink" | "grow";
    child?: boolean;
    noThumb?: boolean;
    outOfRange?: boolean;
    initialValue?: number;
    controlled?: boolean;
    step?: number;
    onPointerDown?: React.ComponentProps<typeof Slider.Control>["onPointerDown"];
  } = {},
) {
  const change = jest.fn();
  const commit = jest.fn();
  const start = outOfRange ? [19, 41] : resize === "shrink" ? [10, 20, 30] : [10, 20];
  const end = resize === "shrink" ? [10, 20] : [10, 20, 30];
  function Fixture({ disabled }: { disabled: boolean }) {
    const [range, setRange] = React.useState(start);
    const [single, setSingle] = React.useState(initialValue);
    return (
      <View testID="scene">
        <Slider.Root<number | number[]>
          testID="slider"
          disabled={disabled}
          defaultValue={resize || outOfRange || controlled ? undefined : initialValue}
          value={resize || outOfRange ? range : controlled ? single : undefined}
          step={step}
          min={rangeBounds?.min}
          max={rangeBounds?.max}
          onValueChange={(value, details) => {
            change(value, details);
            if (resize === "grow") setRange(value as number[]);
            if (controlled) setSingle(value as number);
          }}
          onValueCommitted={commit}
        >
          <Slider.Control
            testID="control"
            onPointerDown={onPointerDown}
            style={({ dragging }) => ({ opacity: dragging ? 0.5 : 1 })}
          >
            {child && <Text testID="track-text">Track</Text>}
            {!noThumb &&
              (resize || outOfRange ? range : [20]).map((_, index) => (
                <Slider.Thumb
                  key={index}
                  index={index}
                  testID={`thumb-${index}`}
                  style={{ width: 10, height: 10 }}
                />
              ))}
          </Slider.Control>
        </Slider.Root>
        <View testID="elsewhere">
          {resize && (
            <Pressable
              testID="resize"
              accessibilityRole="button"
              accessibilityLabel={resize}
              onPress={() => setRange((values) => (values.length === start.length ? end : start))}
            />
          )}
        </View>
      </View>
    );
  }
  rangeBounds = outOfRange ? { min: 20, max: 40 } : undefined;
  pointerEvents = enabled;
  const render = (disabled: boolean) =>
    React.act(async () =>
      fabric.renderer.render(<Fixture disabled={disabled} />, surface, null, true),
    );
  const thumbs = () =>
    find("control").children.filter((node) => node.props?.testID?.startsWith("thumb-"));
  const measureThumbs = async () => {
    for (const thumb of thumbs()) await layout(thumb.props!.testID!);
  };
  await render(false);
  await layout("control");
  await measureThumbs();
  return {
    change,
    commit,
    dragging: () => find("control").props?.opacity === 0.5,
    values: () => thumbs().map((node) => (node.props as Props).accessibilityValue?.now),
    tags: () => thumbs().map((node) => node.tag),
    disable: render,
    resize: async () => {
      // The source clicks programmatically to avoid ending the held drag.
      await fabric.dispatch(surface, "resize", "topClick");
      await measureThumbs();
    },
  };
}

function touches(events: AndroidEvent[], type: string, changed: number[], down: number[]) {
  const matches = events.filter((event) => event.type === `topTouch${type}`);
  expect(matches).toHaveLength(changed.length);
  for (const { payload } of matches) {
    expect(payload.changedTouches?.map(({ identifier }) => identifier)).toEqual(changed);
    expect(payload.touches?.map(({ identifier }) => identifier)).toEqual(down);
  }
  return matches;
}

function pointer(events: AndroidEvent[], phase: string, device: Device, id: number) {
  const matches = events.filter(({ type }) => type === `topPointer${phase}`);
  expect(matches).toHaveLength(1);
  expect(matches[0].payload).toMatchObject({ pointerType: device, pointerId: id });
  return matches[0].payload;
}

type SliderFixture = Awaited<ReturnType<typeof mount>>;
type ContactPhase = "down" | "up" | "cancel";

function contactTrace(enabled: boolean, slider: SliderFixture, trace: object[]) {
  return async (label: string, phase: ContactPhase, sample: Contact, device: Device) => {
    const valuesBefore = slider.values();
    const frame = await motion(phase, [sample], { device });
    trace.push({
      label,
      phase,
      device,
      contact: sample,
      ...frame,
      valuesBefore,
      valuesAfter: slider.values(),
      dragging: slider.dragging(),
      changes: slider.change.mock.calls.map(([value, { reason }]) => ({ value, reason })),
      commits: slider.commit.mock.calls.map(([value, { reason, event }]) => ({
        value,
        reason,
        source: "pointerId" in event ? event.pointerType : "responder",
        contact: "pointerId" in event ? event.pointerId : event.identifier,
      })),
    });
    const touchPhase = { down: "Start", up: "End", cancel: "Cancel" }[phase];
    const pointerPhase = { down: "Down", up: "Up", cancel: "Cancel" }[phase];
    const id = sample[0];
    const [touch] = touches(frame.events, touchPhase, [id], phase === "down" ? [id] : []);
    if (enabled) {
      const event = pointer(frame.events, pointerPhase, device, id);
      expect(frame.events.indexOf(touch)).toBeLessThan(
        frame.events.findIndex(({ type }) => type === `topPointer${pointerPhase}`),
      );
      if (phase === "down" && device === "pen") {
        expect(event).toMatchObject({ button: -1, buttons: 0 });
      }
    } else {
      expect(frame.events.some(({ type }) => type.startsWith("topPointer"))).toBe(false);
    }
    if (phase === "down") expect(touch.payload.target).toBe(frame.hitTag);
    return frame;
  };
}

async function clearSurface() {
  if (active) await motion("cancel", active.contacts, { device: active.device });
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  retainedNodes.clear();
  rangeBounds = undefined;
}

afterEach(clearSurface);
afterAll(() => write("request-" + request, { done: true }));

describe("<Slider.Root />", () => {
  it("should not break when initial value is out of range", async () => {
    const slider = await mount(false, { outOfRange: true });
    expect(slider.values()).toEqual([20, 40]);
    const tags = slider.tags();
    expect(new Set(tags).size).toBe(2);

    const observed = [];
    for (const [x, index, value] of [
      [99, 1, [20, 24]],
      [1, 0, [24, 40]],
    ] as const) {
      slider.change.mockClear();
      slider.commit.mockClear();
      const start = await motion("down", [contact(x, 1, 2)]);
      expect(start.hit).toBe("control");
      touches(start.events, "Start", [1], [1]);
      await motion("move", [contact(20, 1, 2)]);
      expect(slider.change).toHaveBeenLastCalledWith(
        value,
        expect.objectContaining({ reason: "drag", activeThumbIndex: index }),
      );
      await motion("up", [contact(20, 1, 2)]);
      expect(slider.commit).toHaveBeenCalledTimes(1);
      expect(slider.commit).toHaveBeenLastCalledWith(value, expect.anything());
      expect(slider.tags()).toEqual(tags);
      expect(slider.values()).toEqual([20, 40]);
      observed.push({ x, index, hit: start.hit, value: slider.change.mock.lastCall?.[0] });
    }
    write("out-of-range", { tags, measuredTrack: controlRect, initial: slider.values(), observed });
  });

  describe("prop: onValueCommitted", () => {
    it.each(["touch", "pen"] as const)("commits a %s track tap", async (device) => {
      for (const enabled of [false, true]) {
        const slider = await mount(enabled, { initialValue: 0, controlled: true });
        const trace: object[] = [];
        const send = contactTrace(enabled, slider, trace);
        try {
          const press = await send("track press", "down", contact(50), device);
          expect(press.hit).toBe("control");
          expect(slider.change.mock.calls.map(([value]) => value)).toEqual([50]);
          expect(slider.values()).toEqual([50]);
          expect(slider.commit).not.toHaveBeenCalled();
          await send("track release", "up", contact(50), device);
          expect(slider.change.mock.calls.map(([value]) => value)).toEqual([50]);
          expect(slider.commit.mock.calls).toEqual([
            [50, expect.objectContaining({ reason: "track-press" })],
          ]);
          expect(slider.dragging()).toBe(false);
        } finally {
          write(`866-${device}-${enabled}`, { enabled, trace });
          await clearSurface();
        }
      }
    });

    it.each(["mouse", "pen", "touch"] as const)(
      "handles a touch press normally after a cancelled %s gesture",
      async (device) => {
        for (const enabled of [false, true]) {
          const prevented: number[] = [];
          let prevent = false;
          const slider = await mount(enabled, {
            initialValue: 0,
            onPointerDown(event) {
              if (!prevent) return;
              event.preventDefault();
              if (event.defaultPrevented) prevented.push(event.nativeEvent.pointerId);
            },
          });
          const trace: object[] = [];
          const send = contactTrace(enabled, slider, trace);
          try {
            const press = await send("first press", "down", contact(50, 1), device);
            expect(press.hit).toBe("control");
            expect(slider.change.mock.calls.map(([value]) => value)).toEqual([50]);
            expect(slider.commit).not.toHaveBeenCalled();
            await send("first cancel", "cancel", contact(50, 1), device);
            expect(slider.dragging()).toBe(false);
            expect(slider.values()).toEqual([50]);
            expect(slider.commit.mock.calls.map(([value]) => value)).toEqual([50]);
            slider.commit.mockClear();

            prevent = true;
            const fresh = await send("fresh finger down", "down", contact(30, 2), "touch");
            expect(fresh.hit).toBe("control");
            expect(prevented).toEqual(enabled ? [2] : []);
            expect(slider.change.mock.calls.map(([value]) => value)).toEqual([50, 30]);
            expect(slider.commit).not.toHaveBeenCalled();
            await send("fresh finger up", "up", contact(30, 2), "touch");
            expect(slider.change.mock.calls.map(([value]) => value)).toEqual([50, 30]);
            expect(slider.commit.mock.calls).toEqual([
              [30, expect.objectContaining({ reason: "track-press" })],
            ]);
            expect(slider.values()).toEqual([30]);
            expect(slider.dragging()).toBe(false);
          } finally {
            write(`990-${device}-${enabled}`, { enabled, prevented, trace });
            await clearSurface();
          }
        }
      },
    );

    it.each(["touch", "pen"] as const)(
      "does not change the value on a %s tap on the thumb",
      async (device) => {
        for (const enabled of [false, true]) {
          const slider = await mount(enabled, { initialValue: 100, step: 3 });
          const trace: object[] = [];
          const send = contactTrace(enabled, slider, trace);
          try {
            const tag = slider.tags()[0];
            // Android's hit bounds exclude x=100. The adjacent pixel still hits the thumb at 100.
            const insideEndpoint = contact(controlRect[2] - 1);
            const press = await send("thumb press", "down", insideEndpoint, device);
            expect(press.hitTag).toBe(tag);
            expect(slider.change).not.toHaveBeenCalled();
            await send("thumb release", "up", insideEndpoint, device);
            expect(slider.change).not.toHaveBeenCalled();
            expect(slider.commit).not.toHaveBeenCalled();
            expect(slider.values()).toEqual([100]);

            const track = await send("next track press", "down", contact(30, 2), "touch");
            expect(track.hit).toBe("control");
            await send("next track release", "up", contact(30, 2), "touch");
            expect(slider.change.mock.calls.map(([value]) => value)).toEqual([30]);
            expect(slider.commit.mock.calls.map(([value]) => value)).toEqual([30]);
            expect(slider.values()).toEqual([30]);
          } finally {
            write(`1061-${device}-${enabled}`, { enabled, trace });
            await clearSurface();
          }
        }
      },
    );
  });
});

describe("<Slider.Control />", () => {
  describe("cancelled gestures", () => {
    it.each(["touchEnd", "touchCancel"])(
      "ignores %s from another finger during a touch drag",
      async (end) => {
        for (const enabled of [false, true]) {
          const slider = await mount(enabled);
          await motion("down", [contact(40)]);
          await motion("move", [contact(70)]);
          const rival = contact(90, 2, 50);
          const second = await motion("more", [contact(70), rival], { index: 1 });
          expect(second.hit).toBe("elsewhere");
          touches(second.events, "Start", [2], [1, 2]);
          if (enabled) pointer(second.events, "Down", "touch", 2);
          const lifted = await motion("lift", [contact(70), rival], {
            index: 1,
            canceled: end === "touchCancel",
          });
          touches(lifted.events, "End", [2], [1]);
          if (enabled) {
            expect(pointer(lifted.events, "Up", "touch", 2).target).toBe(find("elsewhere").tag);
          }
          expect(slider.commit).not.toHaveBeenCalled();
          expect(slider.dragging()).toBe(true);
          expect(slider.values()).toEqual([70]);
          await motion("move", [contact(80)]);
          expect(slider.change).toHaveBeenLastCalledWith(
            80,
            expect.objectContaining({ reason: "drag", activeThumbIndex: 0 }),
          );
          const cancelled = await motion("cancel", [contact(80)]);
          touches(cancelled.events, "Cancel", [1], []);
          expect(slider.commit.mock.calls).toEqual([
            [80, expect.objectContaining({ reason: "drag" })],
          ]);
          expect(slider.dragging()).toBe(false);
          await clearSurface();
        }
      },
    );

    async function cancelPointer(device: "mouse" | "pen", afterDisable: boolean) {
      for (const enabled of [false, true]) {
        const slider = await mount(enabled);
        if (afterDisable) {
          await motion("down", [contact(40)]);
          await slider.disable(true);
          expect(find("thumb-0").props?.accessibilityState?.disabled).toBe(true);
          await motion("cancel", [contact(40)]);
          expect(slider.commit).not.toHaveBeenCalled();
          expect(slider.values()).toEqual([40]);
          await slider.disable(false);
          expect(find("thumb-0").props?.accessibilityState?.disabled).toBe(false);
        }
        const start = afterDisable ? 50 : 40;
        const down = await motion("down", [contact(start, 7)], { device });
        touches(down.events, "Start", [7], [7]);
        if (enabled) {
          expect(pointer(down.events, "Down", device, 7).buttons).toBe(device === "mouse" ? 1 : 0);
        }
        await motion("move", [contact(70, 7)], { device });
        expect(slider.dragging()).toBe(true);
        expect(slider.values()).toEqual([70]);
        const cancelled = await motion("cancel", [contact(70, 7)], { device });
        touches(cancelled.events, "Cancel", [7], []);
        if (enabled) expect(pointer(cancelled.events, "Cancel", device, 7).pageX).toBe(0);
        expect(slider.commit.mock.calls).toEqual([
          [
            70,
            expect.objectContaining({
              reason: "drag",
              event: enabled
                ? expect.objectContaining({ pointerId: 7, pointerType: device })
                : expect.objectContaining({ identifier: 7 }),
            }),
          ],
        ]);
        expect(slider.dragging()).toBe(false);
        slider.change.mockClear();
        const outside = contact(90, 7, 50);
        if (!afterDisable)
          expect((await motion("down", [outside], { device })).hit).toBe("elsewhere");
        await motion("move", [outside], { device });
        await motion("up", [outside], { device });
        expect(slider.change).not.toHaveBeenCalled();
        expect(slider.commit).toHaveBeenCalledTimes(1);
        await clearSurface();
      }
    }

    it.each(["mouse", "pen"] as const)(
      "ends a cancelled %s drag after disabling and re-enabling during a touch drag",
      (device) => cancelPointer(device, true),
      360_000,
    );
    it.each(["mouse", "pen"] as const)(
      "commits and ends a %s drag on pointercancel",
      (device) => cancelPointer(device, false),
      360_000,
    );

    it("keeps a touch drag going after pointercancel and commits and ends it on touchcancel", async () => {
      const slider = await mount(true);
      await motion("down", [contact(40)]);
      await motion("move", [contact(70)]);
      const cancelled = await motion("cancel", [contact(70)]);
      const phases = cancelled.events.map(({ type }) => type);
      expect(phases.indexOf("topTouchCancel")).toBeLessThan(phases.indexOf("topPointerCancel"));
      pointer(cancelled.events, "Cancel", "touch", 1);
      expect(slider.commit.mock.calls).toEqual([
        [
          70,
          expect.objectContaining({
            reason: "drag",
            event: expect.objectContaining({ identifier: 1 }),
          }),
        ],
      ]);
      expect(slider.dragging()).toBe(false);
      slider.change.mockClear();
      const outside = contact(90, 2, 50);
      await motion("down", [outside]);
      await motion("move", [outside]);
      await motion("up", [outside]);
      expect(slider.change).not.toHaveBeenCalled();
      expect(slider.commit).toHaveBeenCalledTimes(1);
    });
  });

  it("commits when the owner lifts without handing the slider to the other finger", async () => {
    const slider = await mount(true);
    await motion("down", [contact(40)]);
    await motion("move", [contact(70)]);
    await motion("more", [contact(70), contact(90, 2, 50)], { index: 1 });
    const batch = await motion("move", [contact(70), contact(95, 2, 50)]);
    touches(batch.events, "Move", [1, 2], [1, 2]);
    expect(slider.change.mock.calls.map(([value]) => value)).toEqual([40, 70]);

    const ownerLift = await motion("lift", [contact(70), contact(95, 2, 50)]);
    touches(ownerLift.events, "End", [1], [2]);
    expect(slider.commit.mock.calls).toEqual([[70, expect.objectContaining({ reason: "drag" })]]);
    expect(slider.dragging()).toBe(false);
    await motion("move", [contact(25, 2)]);
    await motion("up", [contact(25, 2)]);
    expect(slider.change.mock.calls.map(([value]) => value)).toEqual([40, 70]);
    expect(slider.commit).toHaveBeenCalledTimes(1);
    expect(slider.values()).toEqual([70]);
  });

  it("handles touch interactions that originate on a text node", async () => {
    const slider = await mount(true, { child: true });
    const start = await motion("down", [contact(60)]);
    expect(start.hit).toBe("track-text");
    expect(touches(start.events, "Start", [1], [1])[0].payload.target).toBe(find("track-text").tag);
    expect(slider.change.mock.calls).toEqual([
      [60, expect.objectContaining({ activeThumbIndex: 0, reason: "track-press" })],
    ]);
    await motion("up", [contact(60)]);
    expect(slider.commit).toHaveBeenCalledTimes(1);
  });

  it("ignores touch interactions when no thumbs are composed", async () => {
    const slider = await mount(true, { noThumb: true });
    await motion("down", [contact(60)]);
    await motion("move", [contact(80)]);
    await motion("up", [contact(80)]);
    expect(slider.values()).toEqual([]);
    expect(slider.change).not.toHaveBeenCalled();
    expect(slider.commit).not.toHaveBeenCalled();
  });

  it("does not resurrect a removed thumb value when the range shrinks mid-drag", async () => {
    const slider = await mount(true, { resize: "shrink" });
    const tags = slider.tags();
    const down = await motion("down", [contact(30, 7)], { device: "mouse" });
    expect(pointer(down.events, "Down", "mouse", 7).target).toBe(tags[2]);
    await motion("move", [contact(50, 7)], { device: "mouse" });
    expect(slider.change.mock.calls).toEqual([
      [
        [10, 20, 50],
        expect.objectContaining({
          reason: "drag",
          activeThumbIndex: 2,
        }),
      ],
    ]);
    await slider.resize();
    expect(slider.tags()).toEqual(tags.slice(0, 2));
    expect(slider.values()).toEqual([10, 20]);
    slider.change.mockClear();
    await motion("move", [contact(50, 7)], { device: "mouse" });
    await motion("up", [contact(50, 7)], { device: "mouse" });
    expect(slider.change).not.toHaveBeenCalled();
    expect(slider.commit).not.toHaveBeenCalled();
    expect(slider.dragging()).toBe(false);
  });

  it("does not commit a stale value when the range shrinks mid-drag and the pressed thumb stays valid", async () => {
    const slider = await mount(true, { resize: "shrink" });
    const tags = slider.tags();
    const down = await motion("down", [contact(20, 7)], { device: "mouse" });
    expect(pointer(down.events, "Down", "mouse", 7).target).toBe(tags[1]);
    await motion("move", [contact(40, 7)], { device: "mouse" });
    expect(slider.change.mock.lastCall?.[0]).toHaveLength(3);
    await slider.resize();
    expect(slider.tags()).toEqual(tags.slice(0, 2));
    expect(slider.values()).toEqual([10, 20]);
    slider.change.mockClear();
    await motion("up", [contact(40, 7)], { device: "mouse" });
    expect(slider.change).not.toHaveBeenCalled();
    expect(slider.commit).not.toHaveBeenCalled();
    expect(slider.dragging()).toBe(false);
  });

  it("clears cached interaction state when the controlled range grows mid-drag", async () => {
    const slider = await mount(true, { resize: "grow" });
    const tags = slider.tags();
    const down = await motion("down", [contact(20, 7)], { device: "mouse" });
    expect(pointer(down.events, "Down", "mouse", 7).target).toBe(tags[1]);
    await motion("move", [contact(40, 7)], { device: "mouse" });
    expect(slider.values()).toEqual([10, 40]);
    await slider.resize();
    expect(slider.tags().slice(0, 2)).toEqual(tags);
    expect(slider.values()).toEqual([10, 20, 30]);
    slider.change.mockClear();
    await motion("up", [contact(40, 7)], { device: "mouse" });
    expect(slider.commit).not.toHaveBeenCalled();
    const next = await motion("down", [contact(30, 7)], { device: "mouse" });
    expect(pointer(next.events, "Down", "mouse", 7).target).toBe(slider.tags()[2]);
    await motion("move", [contact(80, 7)], { device: "mouse" });
    await motion("up", [contact(80, 7)], { device: "mouse" });
    expect(slider.change.mock.calls).toEqual([
      [
        [10, 20, 80],
        expect.objectContaining({
          reason: "drag",
          activeThumbIndex: 2,
        }),
      ],
    ]);
    expect(slider.values()).toEqual([10, 20, 80]);
    expect(slider.commit.mock.calls).toEqual([
      [[10, 20, 80], expect.objectContaining({ reason: "drag" })],
    ]);
    expect(slider.dragging()).toBe(false);
  });

  it("discards the held value when a removed thumb is replaced before release", async () => {
    const slider = await mount(true, { resize: "shrink" });
    const tags = slider.tags();
    const original = await motion("down", [contact(30, 7)], { device: "mouse" });
    expect(original.hit).toBe("thumb-2");
    await motion("move", [contact(50, 7)], { device: "mouse" });
    expect(slider.change.mock.lastCall?.[0]).toEqual([10, 20, 50]);
    await slider.resize();
    expect(slider.tags()).toEqual(tags.slice(0, 2));
    await slider.resize();
    expect(slider.values()).toEqual([10, 20, 30]);
    expect(slider.tags().slice(0, 2)).toEqual(tags.slice(0, 2));
    expect(slider.tags()[2]).not.toBe(tags[2]);
    slider.change.mockClear();
    await motion("up", [contact(50, 7)], { device: "mouse" });
    expect(slider.change).not.toHaveBeenCalled();
    expect(slider.commit).not.toHaveBeenCalled();
    expect(slider.dragging()).toBe(false);
  });
});
