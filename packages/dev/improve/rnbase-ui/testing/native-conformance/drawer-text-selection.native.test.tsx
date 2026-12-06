import { deepStrictEqual } from "node:assert";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as React from "react";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";
import type { GestureResponderEvent, PointerEvent } from "react-native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.unmock("react-native/Libraries/Text/Text");
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);
jest.mock("react-native/Libraries/Utilities/Platform", () =>
  jest.requireActual("react-native/Libraries/Utilities/Platform.android"),
);

const fabric = createFabricHarness();
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { Drawer } = require("@rnbase-ui/react/drawer") as typeof import("@rnbase-ui/react/drawer");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Platform, StyleSheet, Text, View, TurboModuleRegistry } =
  require("react-native") as typeof import("react-native");

// The initial JVM run compiles the fixture and starts Robolectric before any gesture is checked.
const androidSetupTimeout = 5 * 60_000;
const run = process.env.DRAWER_SELECTION_RUN;
const surface = 1;
const paragraph = "alpha bravo charlie delta\necho foxtrot golf hotel\nindia juliet kilo lima";
const ids = [
  "portal-host",
  "portal",
  "viewport",
  "popup",
  "content",
  "paragraph",
  "surface",
  "outside-paragraph",
  "outside-surface",
] as const;
type ID = (typeof ids)[number];
type TransportEvent = {
  type: string;
  payload: {
    target: number;
    targetSurface?: number;
    pageY: number;
    pointerType?: string;
    isPrimary?: boolean;
    button?: number;
    buttons?: number;
  };
};
type Layout = { x: number; y: number; width: number; height: number };
type Range = { owner: number; focused: boolean; start: number; end: number; selected: string };
type TouchTrial = { before: Range; settled: Range; events: TransportEvent[] };
type Hold = TouchTrial & { down: Range; held: Range };
type SelectionPhase = { range: Range; events: TransportEvent[] };
type MouseDrag = {
  target: number;
  before: Range;
  phases: SelectionPhase[];
  settled: Range;
};
type MouseClick = { down: Range; settled: Range; events: TransportEvent[] };
type MouseTrials = {
  selectInside: TransportEvent[];
  inside: MouseDrag;
  clearInside: MouseClick;
  selectOutside: TransportEvent[];
  outside: MouseDrag;
  outsideControl: MouseDrag;
  clearOutside: MouseClick;
};
type NativeTrials = {
  runId: string;
  surface: number;
  tags: Record<string, { tag: number; parentTag: number }>;
  layouts: Record<ID, Layout>;
  setup: TransportEvent[];
  hold: Hold;
  clearedHold: Hold;
  paragraphDrag: SelectionPhase[];
  outsideParagraphDrag: SelectionPhase[];
  handle: TouchTrial & {
    moved: Range;
    endLine: number;
    windowActions: number[];
    windowY: number[];
  };
  pan: TouchTrial;
  clearedPan: TouchTrial;
  protectedTouches: number[][];
  mouse?: Record<"default" | "pointerEnabled", MouseTrials>;
};

const find = (id: ID) => fabric.find(surface, id)!;
const changes = jest.fn();
const start = jest.fn((event: GestureResponderEvent) => ({
  target: event.nativeEvent.target,
  prevented: event.isDefaultPrevented(),
}));
const move = jest.fn();
const end = jest.fn();
const pointer = jest.fn(({ nativeEvent }: PointerEvent) => ({
  target: "target" in nativeEvent ? nativeEvent.target : undefined,
  pointerType: nativeEvent.pointerType,
  isPrimary: nativeEvent.isPrimary,
  button: nativeEvent.button,
  buttons: nativeEvent.buttons,
}));
const outsidePointerMove = jest.fn();
const popupStates: { y: number; swiping: boolean }[] = [];
const backdropStates: { swiping: boolean; progress: number }[] = [];
let trials: NativeTrials;

async function dispatch({ type, payload }: TransportEvent) {
  if (type.startsWith("topTouch")) expect(payload.targetSurface).toBe(surface);
  const id = ids.find((candidate) => find(candidate).tag === payload.target);
  if (!id) throw new Error(`No committed host for Android event tag ${payload.target}`);
  await fabric.dispatch(surface, id, type, payload);
}

function lastPopupState() {
  return popupStates.at(-1);
}

// The ordinary renderer replays the single-contact Android samples with the
// tags allocated by this Fabric mount. The live gate measures the native range
// and module answers again on each run.
function readRecordedTrials() {
  const raw = readFileSync(
    join(__dirname, "android-drawer-text-selection", "regular-text-touch.json"),
    "utf8",
  );
  const recorded = JSON.parse(raw).trials as NativeTrials;
  const tags = new Map(ids.map((id) => [recorded.tags[id]!.tag, find(id).tag]));
  function currentTag(recordedTag: number) {
    const tag = tags.get(recordedTag);
    if (tag === undefined) throw new Error(`Unknown recorded Drawer tag ${recordedTag}`);
    return tag;
  }
  const rebound = JSON.parse(raw, (key, value) => {
    if (key === "target" || key === "owner") return currentTag(value);
    if (value?.contact) {
      const { type, contact } = value;
      return {
        type,
        payload: {
          ...contact,
          changedTouches: [contact],
          touches: type === "topTouchEnd" ? [] : [contact],
        },
      };
    }
    return value;
  }).trials as NativeTrials;
  for (const key of rebound.protectedTouches) {
    key[0] = currentTag(key[0]!);
    key[2] = currentTag(key[2]!);
  }
  return rebound;
}

beforeAll(async () => {
  expect(Platform.OS).toBe("android");
  let watchedTag: number | undefined;
  const nativeGet = TurboModuleRegistry.get;
  const selection = {
    watchPopup(tag: number, watch: boolean) {
      watchedTag = watch ? tag : undefined;
      return true;
    },
    ownsTouch(...key: number[]) {
      return (
        key[0] === watchedTag &&
        trials.protectedTouches.some(
          (sample) => sample.length === key.length && sample.every((n, i) => n === key[i]),
        )
      );
    },
  };
  jest
    .spyOn(TurboModuleRegistry, "get")
    .mockImplementation((name) =>
      name === "RnbaseDrawerTextSelection" ? (selection as never) : nativeGet(name),
    );
  if (run) {
    expect(require.resolve("@rnbase-ui/react/drawer")).toContain(join(run, "node_modules"));
    expect(require.resolve("@rnbase-ui/utils/clamp")).toContain(join(run, "node_modules"));
  }
  await React.act(async () => {
    fabric.renderer.render(
      <>
        <PortalHost testID="portal-host">
          <Drawer.Root open swipeDirection="down" onOpenChange={changes}>
            <Drawer.Portal testID="portal">
              <Drawer.Backdrop
                render={(props, state) => {
                  backdropStates.push({
                    swiping: "data-swiping" in props && props["data-swiping"] !== undefined,
                    progress: state.swipeProgress,
                  });
                  return <View {...(props as React.ComponentProps<typeof View>)} />;
                }}
              />
              <Drawer.Viewport
                testID="viewport"
                onTouchStart={start}
                onTouchMove={move}
                onTouchEnd={end}
                onPointerDown={pointer}
                onPointerMove={pointer}
                onPointerUp={pointer}
              >
                <Drawer.Popup
                  testID="popup"
                  initialFocus={false}
                  render={(props, state) => {
                    const transform = StyleSheet.flatten(
                      props.style as React.ComponentProps<typeof View>["style"],
                    )?.transform;
                    const dy = Array.isArray(transform)
                      ? transform.find((entry) => "translateY" in entry)?.translateY
                      : undefined;
                    popupStates.push({ y: Number(dy ?? 0), swiping: state.swiping });
                    return <View {...(props as React.ComponentProps<typeof View>)} />;
                  }}
                >
                  <Drawer.Content testID="content">
                    <Text testID="paragraph" selectable>
                      {paragraph}
                    </Text>
                    <View testID="surface" />
                  </Drawer.Content>
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.Root>
        </PortalHost>
        <Text testID="outside-paragraph" selectable>
          {paragraph}
        </Text>
        <View testID="outside-surface" onPointerMove={outsidePointerMove} />
      </>,
      surface,
      null,
      true,
    );
  });

  const idsByTag = new Map(ids.map((id) => [find(id).tag, id]));
  type MountedHost = {
    id: string;
    tag: number;
    name: string;
    pointerEvents: unknown;
    onPointerMove: boolean;
    parent?: string;
  };
  // Keep the actual host ancestry between the portal destination and its viewport.
  function capture(node: ReturnType<typeof find>, parent?: string): MountedHost[] {
    const knownId = idsByTag.get(node.tag);
    const id = knownId ?? String(node.tag);
    const children: MountedHost[] = node.children.flatMap((child) => capture(child, id));
    if (!knownId && children.length === 0) return [];
    return [
      {
        id,
        tag: node.tag,
        name: node.name,
        pointerEvents:
          node.props && "pointerEvents" in node.props ? node.props.pointerEvents : undefined,
        onPointerMove:
          node.props != null && "onPointerMove" in node.props && node.props.onPointerMove != null,
        parent,
      },
      ...children,
    ];
  }
  const hosts = [
    ...capture(find("portal-host")),
    ...capture(find("outside-paragraph")),
    ...capture(find("outside-surface")),
  ];
  const hostsById = Object.fromEntries(hosts.map((host) => [host.id, host]));
  expect(hostsById).toMatchObject({
    viewport: { parent: "portal" },
    popup: { parent: "viewport" },
    content: { parent: "popup" },
    paragraph: { parent: "content" },
    surface: { parent: "content" },
  });
  const text = find("paragraph");
  const textProps = text.props as { selectable?: boolean } | null;
  expect(text.children.map((child) => child.props?.text)).toEqual([paragraph]);
  const outsideText = find("outside-paragraph");
  expect(outsideText.props).toHaveProperty("selectable", true);
  expect(outsideText.children.map((child) => child.props?.text)).toEqual([paragraph]);
  expect(textProps?.selectable).toBe(true);
  expect(watchedTag).toBe(find("popup").tag);
  if (!run) {
    trials = readRecordedTrials();
  } else {
    const contract = {
      runId: process.env.DRAWER_SELECTION_RUN_ID!,
      surface,
      hosts,
      watchedTag,
      text: text.children[0]!.props!.text,
      selectable: textProps?.selectable,
    };
    const hostsPath = join(run, "hosts.json");
    const trialsPath = join(run, "trials.json");
    writeFileSync(hostsPath, JSON.stringify(contract));
    const gradleProperties = {
      ...(JSON.parse(process.env.DRAWER_SELECTION_GRADLE_ARGS!) as Record<string, string>),
      buildDirectory: join(run, "build"),
      hosts: hostsPath,
      trials: trialsPath,
    };
    execFileSync(
      process.env.GRADLE || "gradle",
      [
        "--offline",
        "--project-dir",
        join(__dirname, "android-drawer-text-selection"),
        "--project-cache-dir",
        join(run, "gradle-cache"),
        "test",
        ...Object.entries(gradleProperties).map(([key, value]) => `-P${key}=${value}`),
      ],
      { stdio: "inherit", timeout: androidSetupTimeout },
    );
    trials = JSON.parse(readFileSync(trialsPath, "utf8")) as NativeTrials;
    expect(contract.runId).toBeTruthy();
    expect(trials.runId).toBe(contract.runId);
    expect(trials.surface).toBe(surface);
    expect(trials.tags).toEqual(
      Object.fromEntries(
        hosts.map(({ id, tag, parent }) => [
          id,
          { tag, parentTag: parent ? hostsById[parent]!.tag : surface },
        ]),
      ),
    );
  }
  for (const id of ["viewport", "popup"] as const) {
    await fabric.dispatch(surface, id, "topLayout", { layout: trials.layouts[id] });
  }
  for (const touch of trials.setup) await dispatch(touch);
}, androidSetupTimeout + 30_000);

beforeEach(() => {
  expect(lastPopupState()).toEqual({ y: 0, swiping: false });
  changes.mockClear();
  start.mockClear();
  move.mockClear();
  end.mockClear();
  pointer.mockClear();
  outsidePointerMove.mockClear();
  fabric.setIsJSResponder.mockClear();
  fabric.dispatchCommand.mockClear();
});

afterAll(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

function assertHeldSelection(hold: Hold) {
  const expected = wordSelection("paragraph");
  deepStrictEqual(hold.before, expected, "pre-contact stock Text range");
  deepStrictEqual(hold.down, expected, "DOWN stock Text range");
  deepStrictEqual(hold.held, expected, "held stock Text range");
  deepStrictEqual(hold.settled, expected, "released stock Text range");
}

function assertNoAppTouches({ events }: TouchTrial) {
  deepStrictEqual(events, [], "application touch events during handle drag");
}

function assertStationaryDrawer() {
  expect(lastPopupState()).toEqual({ y: 0, swiping: false });
  expect(backdropStates.at(-1)).toEqual({ swiping: false, progress: 0 });
  expect(fabric.setIsJSResponder).not.toHaveBeenCalled();
  expect(fabric.dispatchCommand).not.toHaveBeenCalled();
  expect(changes).not.toHaveBeenCalled();
}

describe("<Drawer.Viewport />", () => {
  it("does not clear text selection on touch swipe start", async () => {
    const { hold } = trials;
    const paragraphTag = find("paragraph").tag;
    expect(() => assertHeldSelection(trials.clearedHold)).toThrow("held stock Text range");
    assertHeldSelection(hold);
    expect(hold.events.map(({ type }) => type)).toEqual(["topTouchStart", "topTouchEnd"]);
    for (const touch of hold.events) {
      expect(touch.payload.target).toBe(find("surface").tag);
      await dispatch(touch);
      assertStationaryDrawer();
      expect(find("paragraph").tag).toBe(paragraphTag);
      expect(find("paragraph").props).toHaveProperty("selectable", true);
    }
    expect(start).toHaveBeenCalledTimes(1);
    expect(start.mock.results[0]?.value).toEqual({ target: find("surface").tag, prevented: false });
    expect(move).not.toHaveBeenCalled();
    expect(end).toHaveBeenCalledTimes(1);
  });

  it("does not start swiping when adjusting regular text selection handles", async () => {
    const { handle } = trials;
    assertNoAppTouches(handle);
    expect(handle.before).toEqual(wordSelection("paragraph"));
    expect(handle.windowActions).toEqual([0, 2, 2, 2, 2, 1]); // DOWN, four MOVEs, UP
    expect(handle.endLine).toBe(1);
    expect(handle.moved).toEqual({
      ...handle.before,
      end: 43,
      selected: paragraph.slice(6, 43),
    });
    expect(handle.settled).toEqual(handle.moved);
    for (const callback of [start, move, end]) expect(callback).not.toHaveBeenCalled();
    assertStationaryDrawer();
    // Android's separate handle window emits no React touch. Replay the equally
    // long drag on the app surface while the original paragraph still owns a range.
    expect(trials.pan.before).toEqual(handle.settled);
    expect(trials.pan.settled).toEqual(handle.settled);
    for (const event of trials.pan.events) {
      await dispatch(event);
      assertStationaryDrawer();
    }
    expect(move).toHaveBeenCalledTimes(2);
    if (!run) {
      await checkLongPressDrag();
      await checkClearedDrag();
    }
  });
});

async function checkClearedDrag() {
  const { clearedPan: pan, handle } = trials;
  expect(pan.before.start).toBe(pan.before.end);
  expect(pan.before.selected).toBe("");
  expect(pan.settled).toEqual(pan.before);
  expect(() => assertNoAppTouches(pan)).toThrow("application touch events during handle drag");
  expect(pan.events.map(({ type }) => type)).toEqual([
    "topTouchStart",
    "topTouchMove",
    "topTouchMove",
    "topTouchEnd",
  ]);
  const startY = pan.events[0]!.payload.pageY;
  const handleY = handle.windowY.map((y) => y - handle.windowY[0]!);
  expect(handleY).toEqual([0, 10, 20, 30, 40, 40]);
  expect(pan.events.map(({ payload }) => payload.pageY - startY)).toEqual([
    handleY[0],
    handleY[2],
    handleY[4],
    handleY[5],
  ]);
  for (const touch of pan.events.slice(0, -1)) await dispatch(touch);
  expect(fabric.setIsJSResponder.mock.calls.map(([node, claim]) => [node.tag, claim])).toEqual([
    [find("viewport").tag, true],
  ]);
  expect(lastPopupState()).toEqual({ y: expect.any(Number), swiping: true });
  expect(lastPopupState()!.y).toBeGreaterThan(20);
  expect(backdropStates.at(-1)).toEqual({ swiping: true, progress: expect.any(Number) });
  expect(backdropStates.at(-1)!.progress).toBeGreaterThan(0);
  const dragging = { popup: lastPopupState(), backdrop: backdropStates.at(-1) };
  await dispatch(pan.events.at(-1)!);
  expect(lastPopupState()).toEqual({ y: 0, swiping: false });
  expect(backdropStates.at(-1)).toEqual({ swiping: false, progress: 0 });
  expect(changes).not.toHaveBeenCalled();
  if (run)
    writeFileSync(
      join(run, "surface-control.json"),
      JSON.stringify({ runId: trials.runId, dragging }),
    );
}

async function checkLongPressDrag() {
  for (const [owner, phases] of [
    ["outside-paragraph", trials.outsideParagraphDrag],
    ["paragraph", trials.paragraphDrag],
  ] as const) {
    const samples = phases.flatMap((phase) => phase.events);
    expect(samples.map((e) => e.type)).toEqual([
      "topTouchStart",
      "topTouchMove",
      "topTouchMove",
      "topTouchMove",
      "topTouchEnd",
    ]);
    for (const { range, events } of phases) {
      expect(range).toEqual(wordSelection(owner));
      for (const event of events) {
        expect(event.payload.target).toEqual(find(owner).tag);
        await dispatch(event);
        assertStationaryDrawer();
      }
    }
  }
}

const mousePhases = ["topTouchStart", "topTouchMove", "topTouchMove", "topTouchEnd"];
const pointerPhases = ["topPointerDown", "topPointerMove", "topPointerMove", "topPointerUp"];
const mouseButtons = [
  [0, 1],
  [-1, 1],
  [-1, 1],
  [0, 0],
];

function wordSelection(owner: "paragraph" | "outside-paragraph"): Range {
  return { owner: find(owner).tag, focused: true, start: 6, end: 11, selected: "bravo" };
}

async function replayMouseDrag(
  trial: MouseDrag,
  owner: "paragraph" | "outside-paragraph",
  target: "popup" | "outside-surface",
  pointerEnabled: boolean,
) {
  const selection = wordSelection(owner);
  const targetTag = find(target).tag;
  expect(trial.target).toBe(targetTag);
  expect(trial.before).toEqual(selection);
  expect(trial.phases).toHaveLength(4);
  const startY = trial.phases[0]!.events[0]!.payload.pageY;
  for (const [index, { range, events }] of trial.phases.entries()) {
    expect(range).toEqual(selection);
    expect(events.map(({ type }) => type)).toEqual(
      pointerEnabled
        ? [mousePhases[index], pointerPhases[index], ...(index === 3 ? ["topClick"] : [])]
        : [mousePhases[index]],
    );
    const [touch, pointerEvent] = events;
    expect(touch!.payload).toMatchObject({
      target: targetTag,
      pageY: startY + [0, 20, 40, 40][index]!,
    });
    expect(touch!.payload).not.toHaveProperty("pointerType");
    if (pointerEvent) {
      expect(pointerEvent.payload).toMatchObject({
        target: targetTag,
        pointerType: "mouse",
        isPrimary: true,
        button: mouseButtons[index]![0],
        buttons: mouseButtons[index]![1],
      });
    }
    for (const event of events) await dispatch(event);
    const y = target === "popup" && index > 0 && index < 3 ? index * 20 : 0;
    expect(lastPopupState()).toEqual({ y, swiping: y !== 0 });
    expect(backdropStates.at(-1)).toEqual({
      swiping: y !== 0,
      progress: y === 0 ? 0 : expect.any(Number),
    });
    if (y !== 0) expect(backdropStates.at(-1)!.progress).toBeGreaterThan(0);
  }
  expect(trial.settled).toEqual(selection);
  expect(changes).not.toHaveBeenCalled();
  expect(fabric.dispatchCommand).not.toHaveBeenCalled();
}

if (run) {
  it(
    "claims the matching application surface and moves Drawer on a downward drag",
    checkClearedDrag,
  );
  it("leaves a continuing long press on selectable Text with the paragraph", checkLongPressDrag);
  it("rejects a held contact that clears the same stock Text range", () => {
    const { hold, clearedHold } = trials;
    expect(
      clearedHold.events.map(({ type, payload }) => [type, payload.target, payload.pageY]),
    ).toEqual(hold.events.map(({ type, payload }) => [type, payload.target, payload.pageY]));
    expect(clearedHold.held).toMatchObject({ owner: find("paragraph").tag, selected: "" });
    expect(clearedHold.held.start).toBe(clearedHold.held.end);
    expect(() => assertHeldSelection(clearedHold)).toThrow("held stock Text range");
  });

  it.each([
    ["default", "inside", "paragraph"],
    ["default", "outside", "outside-paragraph"],
    ["pointerEnabled", "inside", "paragraph"],
    ["pointerEnabled", "outside", "outside-paragraph"],
  ] as const)(
    "%s Android mouse contact on Popup retains the %s Text range",
    async (mode, trial, owner) => {
      const enabled = mode === "pointerEnabled";
      await replayMouseDrag(trials.mouse![mode][trial], owner, "popup", enabled);
      expect(start).toHaveBeenCalledTimes(1);
      expect(start.mock.results[0]?.value).toEqual({ target: find("popup").tag, prevented: false });
      expect(move).toHaveBeenCalledTimes(2);
      expect(end).toHaveBeenCalledTimes(1);
      expect(
        fabric.setIsJSResponder.mock.calls.filter(([, claim]) => claim).map(([node]) => node.tag),
      ).toEqual([find("viewport").tag]);
      expect(pointer.mock.results.map(({ value }) => value)).toEqual(
        enabled
          ? mouseButtons.map(([button, buttons]) => ({
              target: find("popup").tag,
              pointerType: "mouse",
              isPrimary: true,
              button,
              buttons,
            }))
          : [],
      );
    },
  );

  it.each(["default", "pointerEnabled"] as const)(
    "%s Android mouse selects and clears on Text and bypasses Drawer on the outside surface",
    async (mode) => {
      const mouse = trials.mouse![mode];
      for (const [owner, select, clear] of [
        ["paragraph", mouse.selectInside, mouse.clearInside],
        ["outside-paragraph", mouse.selectOutside, mouse.clearOutside],
      ] as const) {
        expect(
          select.filter(({ type }) => type.startsWith("topTouch")).map(({ type }) => type),
        ).toEqual(mousePhases);
        expect(clear.down).toEqual(wordSelection(owner));
        expect(clear.settled).toEqual({
          owner: find(owner).tag,
          focused: true,
          start: 2,
          end: 2,
          selected: "",
        });
        for (const event of [...select, ...clear.events]) {
          expect(event.payload.target).toBe(find(owner).tag);
          await dispatch(event);
          expect(lastPopupState()).toEqual({ y: 0, swiping: false });
        }
      }
      for (const callback of [start, move, end, pointer]) callback.mockClear();
      await replayMouseDrag(
        mouse.outsideControl,
        "outside-paragraph",
        "outside-surface",
        mode === "pointerEnabled",
      );
      for (const callback of [start, move, end, pointer]) expect(callback).not.toHaveBeenCalled();
      expect(outsidePointerMove).toHaveBeenCalledTimes(mode === "pointerEnabled" ? 2 : 0);
      expect(fabric.setIsJSResponder).not.toHaveBeenCalled();
    },
  );
}
