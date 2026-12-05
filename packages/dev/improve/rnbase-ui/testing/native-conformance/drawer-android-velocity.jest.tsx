import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";
import type { GestureResponderEvent, ViewProps } from "react-native";
import originals from "#drawer-velocity-cases";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/Utilities/Platform", () =>
  jest.requireActual("react-native/Libraries/Utilities/Platform.android"),
);
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);
jest.mock(
  "../../../../../../npm/@rnbase-ui/react/dist/native/drawer/viewport/useNativeDrawerPan.native.js",
  () => {
    const actual = jest.requireActual(
      "../../../../../../npm/@rnbase-ui/react/dist/native/drawer/viewport/useNativeDrawerPan.native.js",
    );
    return {
      ...actual,
      useNativeDrawerPan(options: { onRelease: (details: Release) => void }) {
        return actual.useNativeDrawerPan({
          ...options,
          onRelease(details: Release) {
            releases.push(details);
            options.onRelease(details);
          },
        });
      },
    };
  },
);

type Release = {
  distance: number;
  velocity: number;
  releaseVelocity: number;
  attributed: boolean;
  event: GestureResponderEvent;
};
const releases: Release[] = [];
const fabric = createFabricHarness({ getBoundingClientRect: rectFor });
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { Drawer } = require("@rnbase-ui/react/drawer") as typeof import("@rnbase-ui/react/drawer");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { View, StyleSheet, Platform } = require("react-native") as typeof import("react-native");

type Node = NonNullable<ReturnType<typeof fabric.find>>;
type OpenChange = NonNullable<React.ComponentProps<typeof Drawer.Root>["onOpenChange"]>;
type Rect = [x: number, y: number, width: number, height: number];
const surface = 1;
const find = (id: string) => fabric.find(surface, id)!;

function rectFor(node: Node): Rect {
  return node.props?.testID === "popup" ? [0, 0, 360, 480] : [0, 0, 390, 640];
}

function project(node: Node, nodes: Map<number, Node>): object {
  nodes.set(node.tag, node);
  return {
    tag: node.tag,
    name: node.name,
    rect: rectFor(node),
    move: false,
    children: node.children.map((child) => project(child, nodes)),
  };
}

const action = { down: 0, up: 1, move: 2, cancel: 3 };
const eventType = {
  down: "topTouchStart",
  up: "topTouchEnd",
  move: "topTouchMove",
  cancel: "topTouchCancel",
};
type Phase = keyof typeof action;
type Trial = {
  title: string;
  line?: number;
  direction?: string;
  moves: number[][];
  release: number[];
  cancel?: boolean;
  latest?: number;
  average?: number;
  dismiss: boolean;
};
type Contact = {
  identifier: number;
  target: number;
  timestamp: number;
  pageX: number;
  pageY: number;
};
type Frame = {
  hit: number;
  eventTime: number;
  events: { type: string; payload: Contact & { changedTouches: Contact[]; touches: Contact[] } }[];
};

const exchange = process.env.RNBASE_DRAWER_VELOCITY_EXCHANGE!;
const observations: object[] = [];
let request = 0;

function write(name: string, value: object) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function motion(
  phase: Phase,
  horizontal: boolean,
  [eventTime, primary, cross = 0]: number[],
) {
  const step = request++;
  const nodes = new Map<number, Node>();
  const tree = project(find("scene"), nodes);
  const pageX = 40 + (horizontal ? primary : cross);
  const pageY = 40 + (horizontal ? cross : primary);
  // Send the original mouse position and time through Android's default touch responder.
  write("request-" + step, {
    tree,
    ...(phase === "down" && { pointerEvents: false }),
    eventTime,
    contacts: [[1, pageX, pageY]],
    buttons: phase === "down" || phase === "move" ? 1 : 0,
    tool: 3,
    action: action[phase],
  });
  const path = join(exchange, `response-${step}.json`);
  const deadline = Date.now() + (step === 0 ? 300_000 : 30_000);
  while (!existsSync(path)) {
    if (Date.now() > deadline) throw new Error(`No Android result for ${phase} at ${eventTime}`);
    await new Promise<void>((resolve) => setTimeout(resolve, 10));
  }
  const response = JSON.parse(readFileSync(path, "utf8")) as Frame;
  const popup = find("popup");
  expect(response.eventTime).toBe(eventTime);
  expect(response.hit).toBe(popup.tag);
  expect(response.events.map(({ type }) => type)).toEqual([eventType[phase]]);
  const [{ type, payload }] = response.events;
  expect(payload.changedTouches).toHaveLength(1);
  const [point] = payload.changedTouches;
  expect(point).toMatchObject({ identifier: 1, target: popup.tag, timestamp: eventTime });
  expect(point.pageX).toBeCloseTo(pageX, 4);
  expect(point.pageY).toBeCloseTo(pageY, 4);
  await fabric.dispatchNode(popup, type, payload);
  return point;
}

beforeAll(() => {
  expect(Platform.OS).toBe("android");
  expect(require.resolve("@rnbase-ui/react/drawer")).toContain(join(exchange, "node_modules"));
});

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  releases.length = 0;
});

afterAll(() => {
  write("observations", observations);
  write("request-" + request, { done: true });
});

const controls: Trial[] = [
  {
    title: "retains the moving sample at the 80ms expiry boundary",
    moves: [
      [1008, 20],
      [1016, 40],
      [1024, 60],
      [1032, 80],
      [1040, 80.5],
    ],
    release: [1112, 80.5],
    latest: 2.5,
    dismiss: true,
  },
  {
    title: "preserves a recent vertical flick through cross-axis jitter",
    moves: [
      [1008, 15],
      [1016, 30],
      [1024, 30.5, 4],
    ],
    release: [1032, 30.5, 4],
    latest: 1.875,
    dismiss: true,
  },
  {
    title: "preserves a recent horizontal flick through cross-axis jitter",
    direction: "right",
    moves: [
      [1008, 15],
      [1016, 30],
      [1024, 30.5, 4],
    ],
    release: [1032, 30.5, 4],
    latest: 1.875,
    dismiss: true,
  },
  {
    title: "rejects cross-axis motion on the horizontal drawer",
    direction: "right",
    moves: [
      [1008, 0, 20],
      [1016, 3, 40],
    ],
    release: [1024, 3, 40],
    dismiss: false,
  },
  {
    title: "keeps a horizontal release below the duration floor threshold open",
    direction: "right",
    moves: [
      [1005, 0],
      [1010, 24],
    ],
    release: [1015, 24],
    latest: 4.8,
    average: 0.48,
    dismiss: false,
  },
  {
    title: "dismisses a horizontal release at the duration floor threshold",
    direction: "right",
    moves: [
      [1005, 0],
      [1010, 25],
    ],
    release: [1015, 25],
    latest: 5,
    average: 0.5,
    dismiss: true,
  },
  {
    title: "clears a fast claimed swipe on Android cancellation",
    moves: [
      [1008, 20],
      [1016, 40],
      [1024, 60],
      [1032, 80],
      [1040, 80.5],
    ],
    release: [1048, 80.5],
    cancel: true,
    dismiss: false,
  },
];

describe("useSwipeDismiss", () => {
  it.each<Trial>([...originals, ...controls])("$title", async (trial) => {
    const { direction, moves, release, cancel = false, latest, average, dismiss } = trial;
    const horizontal = direction === "right";
    const openChange = jest.fn<void, Parameters<OpenChange>>();
    const snapChange = jest.fn();
    const move = jest.fn();
    const states: { open: boolean; swiping: boolean; distance: number }[] = [];
    await React.act(async () =>
      fabric.renderer.render(
        <View testID="scene">
          <PortalHost>
            <Drawer.Root
              defaultOpen
              modal={false}
              swipeDirection={horizontal ? "right" : "down"}
              snapPoints={horizontal ? undefined : ["480px"]}
              onOpenChange={openChange}
              onSnapPointChange={snapChange}
            >
              <Drawer.Portal keepMounted>
                <Drawer.Viewport testID="viewport">
                  <Drawer.Popup
                    testID="popup"
                    initialFocus={false}
                    finalFocus={false}
                    onTouchMove={({ nativeEvent }) => move(nativeEvent.timestamp)}
                    render={(props, state) => {
                      const transform = StyleSheet.flatten((props as ViewProps).style)?.transform;
                      const axis = horizontal ? "translateX" : "translateY";
                      const translation = Array.isArray(transform)
                        ? transform.find((entry) => axis in entry)
                        : undefined;
                      states.push({
                        open: state.open,
                        swiping: state.swiping,
                        distance: translation
                          ? Number((translation as Record<string, unknown>)[axis])
                          : 0,
                      });
                      return <View {...(props as ViewProps)} />;
                    }}
                  />
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.Root>
          </PortalHost>
        </View>,
        surface,
        null,
        true,
      ),
    );
    for (const id of ["viewport", "popup"]) {
      const [x, y, width, height] = rectFor(find(id));
      await fabric.dispatch(surface, id, "topLayout", { layout: { x, y, width, height } });
    }
    await motion("down", horizontal, [1000, 0]);
    for (const sample of moves) await motion("move", horizontal, sample);
    const during = states.at(-1);
    const point = await motion(cancel ? "cancel" : "up", horizontal, release);
    const after = states.at(-1);
    const details = releases.at(-1);
    const openRequests = openChange.mock.calls.map(([open, event]) => [open, event.reason]);
    const snapRequests = snapChange.mock.calls.map(([value, event]) => [value, event.reason]);
    observations.push({
      line: trial.line,
      title: trial.title,
      moveTimes: move.mock.calls.flat(),
      release: point,
      velocity: details && {
        distance: details.distance,
        average: details.velocity,
        latest: details.releaseVelocity,
      },
      during,
      after,
      openRequests,
      snapRequests,
    });

    expect(move.mock.calls.flat()).toEqual(moves.map(([time]) => time));
    expect(during?.swiping).toBe(latest !== undefined || cancel);
    expect(after?.swiping).toBe(false);
    expect(after?.open).toBe(!dismiss);
    expect(openRequests).toEqual(dismiss ? [[false, "swipe"]] : []);
    expect(snapRequests).toEqual(
      horizontal || latest === undefined
        ? []
        : dismiss
          ? [
              [null, "swipe"],
              ["480px", "swipe"],
            ]
          : [["480px", "swipe"]],
    );
    if (dismiss) expect(openChange.mock.calls[0][1].event).toMatchObject({ timestamp: release[0] });
    else expect(after?.distance).toBe(0);

    if (latest !== undefined) {
      expect(releases).toHaveLength(1);
      expect(details?.distance).toBeCloseTo(release[1], 4);
      expect(details?.attributed).toBe(true);
      expect(details?.event.nativeEvent).toMatchObject({ timestamp: release[0] });
      expect(details?.releaseVelocity).toBeCloseTo(latest, 4);
      if (average !== undefined) expect(details?.velocity).toBeCloseTo(average, 4);
    } else {
      expect(releases).toHaveLength(0);
    }
  });
});
