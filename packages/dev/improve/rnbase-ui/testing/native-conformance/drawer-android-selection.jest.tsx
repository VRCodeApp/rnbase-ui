import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as React from "react";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";
import type { GestureResponderEvent } from "react-native";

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
const { Platform, StyleSheet, Text, View } =
  require("react-native") as typeof import("react-native");

const surface = 1;
const paragraph = "alpha bravo charlie delta\necho foxtrot golf hotel\nindia juliet kilo lima";
const ids = ["viewport", "popup", "content", "paragraph", "surface"] as const;
type ID = (typeof ids)[number];
type Touch = { type: string; payload: { target: number; targetSurface: number } };
type Layout = { x: number; y: number; width: number; height: number };
type NativeTrials = {
  layouts: Record<ID, Layout>;
  setup: Touch[];
  hold: Touch[];
  handle: Touch[];
  pan: Touch[];
};

const find = (id: ID) => fabric.find(surface, id)!;
const changes = jest.fn();
const start = jest.fn((event: GestureResponderEvent) => ({
  target: event.nativeEvent.target,
  prevented: event.isDefaultPrevented(),
}));
const popupStates: { y: number; swiping: boolean }[] = [];
const backdropStates: { swiping: boolean; progress: number }[] = [];
let trials: NativeTrials;

async function dispatch({ type, payload }: Touch) {
  expect(payload.targetSurface).toBe(surface);
  const id = ids.find((candidate) => find(candidate).tag === payload.target);
  if (!id) throw new Error(`No committed host for Android touch tag ${payload.target}`);
  await fabric.dispatch(surface, id, type, payload);
}

function lastPopupState() {
  return popupStates.at(-1);
}

beforeAll(async () => {
  expect(Platform.OS).toBe("android");
  const run = process.env.DRAWER_SELECTION_RUN!;
  expect(require.resolve("@rnbase-ui/react/drawer")).toContain(join(run, "node_modules"));
  expect(require.resolve("@rnbase-ui/utils/clamp")).toContain(join(run, "node_modules"));
  await React.act(async () => {
    fabric.renderer.render(
      <PortalHost>
        <Drawer.Root open swipeDirection="down" onOpenChange={changes}>
          <Drawer.Portal>
            <Drawer.Backdrop
              render={(props, state) => {
                backdropStates.push({
                  swiping: "data-swiping" in props && props["data-swiping"] !== undefined,
                  progress: state.swipeProgress,
                });
                return <View {...(props as React.ComponentProps<typeof View>)} />;
              }}
            />
            <Drawer.Viewport testID="viewport" onTouchStart={start}>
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
      </PortalHost>,
      surface,
      null,
      true,
    );
  });

  const hosts = Object.fromEntries(
    ids.map((id) => {
      const node = find(id);
      return [
        id,
        {
          tag: node.tag,
          name: node.name,
          parent: ids.find((parent) =>
            find(parent).children.some((child) => child.tag === node.tag),
          ),
        },
      ];
    }),
  );
  expect(hosts).toMatchObject({
    popup: { parent: "viewport" },
    content: { parent: "popup" },
    paragraph: { parent: "content" },
    surface: { parent: "content" },
  });
  const text = find("paragraph");
  const textProps = text.props as { selectable?: boolean } | null;
  expect(text.children.map((child) => child.props?.text)).toEqual([paragraph]);
  const contract = {
    surface,
    hosts,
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
    { stdio: "inherit", timeout: 100_000 },
  );
  trials = JSON.parse(readFileSync(trialsPath, "utf8")) as NativeTrials;

  for (const id of ["viewport", "popup"] as const) {
    await fabric.dispatch(surface, id, "topLayout", { layout: trials.layouts[id] });
  }
  for (const touch of trials.setup) await dispatch(touch);
});

beforeEach(() => {
  expect(lastPopupState()).toEqual({ y: 0, swiping: false });
  changes.mockClear();
  start.mockClear();
  fabric.setIsJSResponder.mockClear();
  fabric.dispatchCommand.mockClear();
});

afterAll(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

it("delivers the held touch through Drawer with the Android selection intact", async () => {
  expect(trials.hold.map(({ type }) => type)).toEqual(["topTouchStart", "topTouchEnd"]);
  for (const touch of trials.hold) {
    await dispatch(touch);
    expect(lastPopupState()).toEqual({ y: 0, swiping: false });
  }
  expect(start).toHaveBeenCalledTimes(1);
  expect(start.mock.results[0]?.value).toEqual({ target: find("surface").tag, prevented: false });
  expect(fabric.setIsJSResponder).not.toHaveBeenCalled();
  expect(fabric.dispatchCommand).not.toHaveBeenCalled();
  expect(changes).not.toHaveBeenCalled();
});

it("keeps the host stationary while the native handle owns the drag", async () => {
  for (const touch of trials.handle) await dispatch(touch);
  expect(trials.handle).toEqual([]);
  expect(start).not.toHaveBeenCalled();
  expect(lastPopupState()).toEqual({ y: 0, swiping: false });
  expect(backdropStates.at(-1)).toEqual({ swiping: false, progress: 0 });
  expect(fabric.setIsJSResponder).not.toHaveBeenCalled();
  expect(changes).not.toHaveBeenCalled();
});

it("claims the matching application surface and moves Drawer on a downward drag", async () => {
  expect(trials.pan.map(({ type }) => type)).toEqual([
    "topTouchStart",
    "topTouchMove",
    "topTouchMove",
    "topTouchEnd",
  ]);
  for (const touch of trials.pan.slice(0, -1)) await dispatch(touch);
  expect(fabric.setIsJSResponder.mock.calls.map(([node, claim]) => [node.tag, claim])).toEqual([
    [find("viewport").tag, true],
  ]);
  expect(lastPopupState()).toEqual({ y: expect.any(Number), swiping: true });
  expect(lastPopupState()!.y).toBeGreaterThan(20);
  expect(backdropStates.at(-1)).toEqual({ swiping: true, progress: expect.any(Number) });
  expect(backdropStates.at(-1)!.progress).toBeGreaterThan(0);
  await dispatch(trials.pan.at(-1)!);
  expect(lastPopupState()).toEqual({ y: 0, swiping: false });
  expect(changes).not.toHaveBeenCalled();
});
