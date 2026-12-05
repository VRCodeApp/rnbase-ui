import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createPopupWindowHarness, projectPopupWindow } from "#popup-window-fabric";

jest.setTimeout(240_000);
const fabric = createPopupWindowHarness({});
const { findNodeHandle, View } = require("react-native") as typeof import("react-native");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

const cases = ["portal", "underlay", "manual", "manual-unmasked", "nonmodal"] as const;
type Route = (typeof cases)[number];
type Registration = React.RefObject<React.ComponentRef<typeof Dialog.Close> | null>;
type NodeReading = { testID: string; nodeId: string; description: string | null };
type Reading = {
  traversal: NodeReading[];
  inspection: NodeReading[];
  views: Record<
    string,
    NodeReading & {
      tag: number;
      reachable: boolean;
      importantForService: boolean;
      importance: number;
      ancestors: { tag: number; importance: number }[];
    }
  >;
};
const surface = 1;
const exchange = process.env.RNBASE_MODAL_INSIDE_EXCHANGE!;

function Scene({
  route,
  open,
  version,
  registered,
}: {
  route: Route;
  open: boolean;
  version: "a" | "b" | null;
  registered: Registration;
}) {
  const inside = version && (
    <View
      key={version}
      testID={`registered-${version}`}
      collapsable={false}
      importantForAccessibility="yes"
    >
      <Dialog.Close ref={registered} testID={`dismiss-${version}`} accessibilityLabel="Dismiss">
        Dismiss
      </Dialog.Close>
      <Button testID={`detail-${version}`} accessibilityLabel="Extra inside action">
        Extra inside action
      </Button>
    </View>
  );
  return (
    <View testID="surface">
      <Dialog.Root open={open} modal={route !== "nonmodal"}>
        <PortalHost testID="host">
          <Dialog.Trigger testID="reference" accessibilityLabel="Open">
            Open
          </Dialog.Trigger>
          <View testID="outside-wrapper" collapsable={false}>
            <Button testID="outside-button" accessibilityLabel="Dismiss">
              Outside button
            </Button>
            <Button testID="outside-second" accessibilityLabel="Another outside action">
              Another outside action
            </Button>
            <View
              testID="outside-live"
              accessible
              accessibilityLabel="Outside status"
              accessibilityLiveRegion="polite"
            />
          </View>
          {route === "underlay" && inside}
          <Dialog.Portal testID="portal">
            <Dialog.Popup testID="floating" initialFocus={false} finalFocus={false}>
              <Button testID="popup-action" accessibilityLabel="Inside popup">
                Inside popup
              </Button>
            </Dialog.Popup>
            {route === "portal" && inside}
          </Dialog.Portal>
        </PortalHost>
        {(route === "manual" || route === "manual-unmasked") && (
          <View testID="separate-branch" collapsable={false}>
            {inside}
            <View
              testID="separate-outside"
              collapsable={false}
              importantForAccessibility={
                open && route === "manual" ? "no-hide-descendants" : undefined
              }
            >
              <Button testID="separate-twin" accessibilityLabel="Dismiss">
                Unrelated dismiss
              </Button>
            </View>
          </View>
        )}
      </Dialog.Root>
    </View>
  );
}

const props = new Set([
  "testID",
  "accessible",
  "role",
  "focusable",
  "accessibilityLabel",
  "accessibilityRole",
  "importantForAccessibility",
  "accessibilityLiveRegion",
  "accessibilityState",
]);

function accessibilityProjection(tree: ReturnType<typeof projectPopupWindow>) {
  tree.props = Object.fromEntries(Object.entries(tree.props).filter(([name]) => props.has(name)));
  for (const child of tree.children) accessibilityProjection(child);
  return tree;
}

beforeAll(() => writeFileSync(join(exchange, "modal-inside-cases.json"), JSON.stringify(cases)));
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

function check(frame: Reading, reached: string[], concealed: string[]) {
  for (const id of reached) {
    expect(frame.views[id]).toMatchObject({ reachable: true, importantForService: true });
    expect(frame.traversal).toContainEqual(
      expect.objectContaining({
        testID: id,
        nodeId: frame.views[id]!.nodeId,
      }),
    );
  }
  for (const id of concealed) {
    expect(frame.views[id]).toMatchObject({ reachable: false, importantForService: false });
    expect(frame.traversal).not.toContainEqual(expect.objectContaining({ testID: id }));
    expect(frame.inspection).toContainEqual(
      expect.objectContaining({
        testID: id,
        nodeId: frame.views[id]!.nodeId,
      }),
    );
    expect(frame.views[id]!.ancestors.some(({ importance }) => importance === 4)).toBe(true);
  }
}

it.each(cases)("Android modal accessibility traverses the %s topology", async (route) => {
  const registered: Registration = React.createRef<React.ComponentRef<typeof Dialog.Close>>();
  const capture = async (name: string, open: boolean, version: "a" | "b" | null = "a") => {
    await React.act(async () =>
      fabric.renderer.render(
        <Scene route={route} open={open} version={version} registered={registered} />,
        surface,
        null,
        true,
      ),
    );
    if (name === "restored") {
      await React.act(async () => {
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
      });
    }
    if (
      version &&
      ((route === "portal" && open) || route === "underlay" || route.startsWith("manual"))
    ) {
      const dismiss = fabric.find(surface, `dismiss-${version}`);
      expect(dismiss).toBeDefined();
      expect(findNodeHandle(registered.current)).toBe(dismiss?.tag);
    } else {
      expect(registered.current).toBeNull();
    }
    const tree = accessibilityProjection(
      projectPopupWindow(fabric.find(surface, "surface")!, new Map(), [
        "accessibilityLabel",
        "accessibilityLiveRegion",
      ]),
    );
    return { name, tree };
  };
  const frames = [await capture("closed", false), await capture("open", true)];
  if (route === "portal" || route === "manual") {
    frames.push(await capture("removed", true, null), await capture("replaced", true, "b"));
  }
  frames.push(
    await capture("restored", false, route === "portal" || route === "manual" ? "b" : "a"),
  );
  const input = join(exchange, `${route}-tree.json`);
  writeFileSync(`${input}.tmp`, JSON.stringify(frames));
  renameSync(`${input}.tmp`, input);
  const output = join(exchange, `${route}-nodes.json`);
  const deadline = Date.now() + 180_000;
  while (!existsSync(output) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  const { closed, open, removed, replaced, restored } = JSON.parse(
    readFileSync(output, "utf8"),
  ) as Record<string, Reading>;
  const outside = [
    "reference",
    "outside-wrapper",
    "outside-button",
    "outside-second",
    "outside-live",
  ];
  const popup = ["floating", "popup-action"];
  const insideA = ["registered-a", "dismiss-a", "detail-a"];
  const insideB = ["registered-b", "dismiss-b", "detail-b"];
  check(closed!, outside, []);
  check(restored!, outside, []);
  for (const id of outside) expect(restored!.views[id]!.nodeId).toBe(closed!.views[id]!.nodeId);
  for (const id of popup) expect(restored!.views[id]).toBeUndefined();
  if (route === "nonmodal") {
    check(open!, [...popup, ...outside], []);
    return;
  }
  if (route === "underlay") {
    check(closed!, insideA, []);
    check(open!, popup, [...outside, ...insideA]);
    check(restored!, insideA, []);
    for (const id of insideA) {
      expect(open!.views[id]!.nodeId).toBe(closed!.views[id]!.nodeId);
      expect(restored!.views[id]!.nodeId).toBe(closed!.views[id]!.nodeId);
    }
    return;
  }
  if (route === "manual-unmasked") {
    check(open!, [...popup, ...insideA, "separate-twin"], outside);
    return;
  }
  const hidden = route === "manual" ? [...outside, "separate-twin"] : outside;
  check(open!, [...popup, ...insideA], hidden);
  check(removed!, popup, hidden);
  check(replaced!, [...popup, ...insideB], hidden);
  const oldIds = insideA.map((id) => open!.views[id]!.nodeId);
  for (const id of insideA) {
    expect(removed!.views[id]).toBeUndefined();
    expect(replaced!.views[id]).toBeUndefined();
  }
  for (const id of insideB) expect(oldIds).not.toContain(replaced!.views[id]!.nodeId);
  for (const id of popup) {
    expect(removed!.views[id]!.nodeId).toBe(open!.views[id]!.nodeId);
    expect(replaced!.views[id]!.nodeId).toBe(open!.views[id]!.nodeId);
  }
  expect(open!.views["dismiss-a"]!.description).toBe(open!.views["outside-button"]!.description);
  if (route === "manual") {
    check(restored!, [...insideB, "separate-twin"], []);
    for (const id of insideB) expect(restored!.views[id]!.nodeId).toBe(replaced!.views[id]!.nodeId);
  } else {
    for (const id of insideB) expect(restored!.views[id]).toBeUndefined();
  }
});
