import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createPopupWindowHarness, projectPopupWindow } from "#popup-window-fabric";
import type { FloatingPortal as PrivatePortal } from "#private-floating-portal";

jest.setTimeout(240_000);
const fabric = createPopupWindowHarness({});
const { findNodeHandle, View } = require("react-native") as typeof import("react-native");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");
const { FloatingFocusManager, useFloatingRootStore } =
  require("#popup-focus-dismiss-fixture") as typeof import("#popup-focus-dismiss-fixture");
const { useDialogRootContext } = jest.requireActual<{
  useDialogRootContext: () => ReturnType<typeof useFloatingRootStore>;
}>("../../../../../../npm/@rnbase-ui/react/dist/native/dialog/root/DialogRootContext.js");
type ViewRef = React.ComponentRef<typeof View>;
type PortalProps = React.ComponentProps<typeof PrivatePortal> & {
  render?: (props: React.ComponentProps<typeof View>) => React.ReactElement;
};
const { FloatingPortal } = require("#private-floating-portal") as {
  FloatingPortal: React.ComponentType<PortalProps>;
};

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
const baseline = process.env.RNBASE_MODAL_INSIDE_BASELINE === "1";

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

beforeAll(() => {
  writeFileSync(
    join(exchange, "modal-inside-cases.json"),
    JSON.stringify([...cases, "scoped", "combobox"]),
  );
});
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
    const view = frame.views[id]!;
    expect(view.importance === 4 || view.ancestors.some(({ importance }) => importance === 4)).toBe(
      true,
    );
  }
}

type Frame = { name: string; tree: ReturnType<typeof projectPopupWindow> };

function captureTree() {
  return accessibilityProjection(
    projectPopupWindow(fabric.find(surface, "surface")!, new Map(), [
      "accessibilityLabel",
      "accessibilityLiveRegion",
    ]),
  );
}

async function readTraversal(route: string, frames: Frame[]) {
  const input = join(exchange, `${route}-tree.json`);
  writeFileSync(`${input}.tmp`, JSON.stringify(frames));
  renameSync(`${input}.tmp`, input);
  const output = join(exchange, `${route}-nodes.json`);
  const deadline = Date.now() + 180_000;
  while (!existsSync(output) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return JSON.parse(readFileSync(output, "utf8")) as Record<string, Reading>;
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
    return { name, tree: captureTree() };
  };
  const frames = [await capture("closed", false), await capture("open", true)];
  if (route === "portal" || route === "manual") {
    frames.push(await capture("removed", true, null), await capture("replaced", true, "b"));
  }
  frames.push(
    await capture("restored", false, route === "portal" || route === "manual" ? "b" : "a"),
  );
  const { closed, open, removed, replaced, restored } = await readTraversal(route, frames);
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

const targetNames = [
  "a",
  "b",
  "child",
  "underlay",
  "locked",
  "custom",
  "other-host",
  "older-modal",
  "stale",
] as const;
type Target = (typeof targetNames)[number];
type Targets = Record<Target, React.RefObject<ViewRef | null>>;
type ScopedState = {
  open?: boolean;
  stacked?: boolean;
  disabled?: boolean;
  omitA?: boolean;
  targets?: Target[];
};

function DialogFocusManager({
  disabled,
  getInsideElements,
  children,
}: Pick<
  React.ComponentProps<typeof FloatingFocusManager>,
  "disabled" | "getInsideElements" | "children"
>) {
  return (
    <FloatingFocusManager
      store={useDialogRootContext()}
      disabled={disabled}
      getInsideElements={getInsideElements}
      initialFocus={false}
      returnFocus={false}
    >
      {children}
    </FloatingFocusManager>
  );
}

function ScopedScene({
  refs,
  open = true,
  stacked = false,
  disabled = false,
  omitA = false,
  targets = [],
}: ScopedState & { refs: Targets }) {
  const foreign = useFloatingRootStore({ open });
  return (
    <PortalHost testID="surface">
      <View testID="scoped-underlay">
        <Button ref={refs.underlay} testID="underlay-target" accessibilityLabel="Dismiss">
          Unrelated underlay action
        </Button>
        <Button testID="underlay-peer">Outside peer</Button>
        <PortalHost>
          <FloatingPortal ref={refs["other-host"]} testID="other-host-entry">
            <Button testID="other-host-action">Action in a different host</Button>
          </FloatingPortal>
        </PortalHost>
      </View>
      {!omitA && (
        <FloatingPortal ref={refs.a} testID="entry-a">
          <Button ref={refs.child} testID="action-a" accessibilityLabel="Dismiss">
            Dismiss A
          </Button>
          <View
            testID="status-a"
            accessible
            accessibilityLabel="Inside status"
            accessibilityLiveRegion="polite"
          />
          <View importantForAccessibility="no-hide-descendants">
            <Button testID="hidden-child">Consumer hidden child</Button>
          </View>
        </FloatingPortal>
      )}
      <FloatingPortal ref={refs.b} testID="entry-b">
        <Button testID="action-b" accessibilityLabel="Dismiss">
          Dismiss B
        </Button>
      </FloatingPortal>
      <FloatingPortal ref={refs.locked} importantForAccessibility="no-hide-descendants">
        <Button testID="locked-action">Consumer hidden branch</Button>
      </FloatingPortal>
      <FloatingPortal
        ref={refs.custom}
        render={(props) => (
          <View>
            <View {...props} />
            <Button testID="custom-peer">Peer created by custom render</Button>
          </View>
        )}
      >
        <Button testID="custom-action">Custom action</Button>
      </FloatingPortal>
      {open && (
        <Dialog.Root open>
          <Dialog.Portal ref={refs["older-modal"]} testID="owner-portal">
            <DialogFocusManager
              disabled={disabled}
              getInsideElements={() => targets.map((target) => refs[target].current)}
            >
              <Button testID="owner-action">Owner action</Button>
              <FloatingFocusManager
                store={foreign}
                getInsideElements={() => [refs.b.current]}
                initialFocus={false}
                returnFocus={false}
              >
                <View />
              </FloatingFocusManager>
            </DialogFocusManager>
          </Dialog.Portal>
        </Dialog.Root>
      )}
      {stacked && (
        <Dialog.Root open>
          <Dialog.Portal>
            <DialogFocusManager
              getInsideElements={() => [refs.b.current, refs["older-modal"].current]}
            >
              <Button testID="later-owner-action">Later owner action</Button>
            </DialogFocusManager>
          </Dialog.Portal>
        </Dialog.Root>
      )}
    </PortalHost>
  );
}

it("Android modal verifies exact same-host portal entry registrations and ownership changes", async () => {
  const refs = Object.fromEntries(
    targetNames.map((name) => [name, React.createRef<ViewRef>()]),
  ) as Targets;
  const frames: Frame[] = [];
  const capture = async (name: string, state: ScopedState) => {
    await React.act(async () =>
      fabric.renderer.render(<ScopedScene refs={refs} {...state} />, surface, null, true),
    );
    for (const [ref, id] of [
      ["a", "entry-a"],
      ["b", "entry-b"],
      ["child", "action-a"],
      ["underlay", "underlay-target"],
      ["other-host", "other-host-entry"],
      ["older-modal", "owner-portal"],
    ] as const) {
      expect(findNodeHandle(refs[ref].current) ?? null).toBe(fabric.find(surface, id)?.tag ?? null);
    }
    frames.push({ name, tree: captureTree() });
  };
  await capture("closed", { open: false });
  refs.stale.current = refs.a.current;
  await capture("masked", {});
  await capture("add", { targets: ["a"] });
  await capture("move", { targets: ["b"] });
  await capture("both", { targets: ["a", "b"] });
  await capture("remove", {});
  await capture("descendant", { targets: ["child"] });
  await capture("foreign", { targets: ["underlay", "custom", "locked", "other-host"] });
  await capture("disabled", { disabled: true, targets: ["a"] });
  await capture("stacked", { stacked: true, targets: ["a"] });
  await capture("revealed", { targets: ["a"] });
  await capture("detached", { omitA: true, targets: ["a", "stale"] });
  // A newly mounted portal is the last slot. Close before reinserting the early entry.
  await capture("reinserted", { open: false });
  await capture("stale", { targets: ["stale"] });
  await capture("replacement", { targets: ["a"] });
  await capture("restored", { open: false });

  const framesByName = await readTraversal("scoped", frames);
  const outside = [
    "scoped-underlay",
    "underlay-target",
    "underlay-peer",
    "other-host-entry",
    "other-host-action",
  ];
  const shared = ["custom-action", "custom-peer"];
  const alwaysHidden = ["hidden-child", "locked-action"];
  const areaA = ["entry-a", "action-a", "status-a"];
  const areaB = ["entry-b", "action-b"];
  for (const { name } of frames) {
    const frame = framesByName[name]!;
    const inactive = name === "closed" || name === "reinserted" || name === "restored";
    const a = !baseline && ["add", "both", "revealed", "replacement"].includes(name);
    const b = !baseline && ["move", "both", "stacked"].includes(name);
    const reached = inactive ? [...outside, ...shared] : [];
    const hidden = [...alwaysHidden, ...(inactive ? [] : [...outside, ...shared])];
    if (!inactive) (name === "stacked" ? hidden : reached).push("owner-portal", "owner-action");
    if (name === "stacked") reached.push("later-owner-action");
    if (name === "detached") {
      for (const id of [...areaA, "hidden-child"]) expect(frame.views[id]).toBeUndefined();
      hidden.splice(hidden.indexOf("hidden-child"), 1);
    } else {
      (a || inactive ? reached : hidden).push(...areaA);
    }
    (b || inactive ? reached : hidden).push(...areaB);
    check(frame, reached, hidden);
  }
  const id = (frame: string, view: string) => framesByName[frame]!.views[view]!.nodeId;
  for (const name of ["masked", "add", "move", "both", "remove", "revealed", "restored"]) {
    for (const view of [...outside, ...areaB]) expect(id(name, view)).toBe(id("closed", view));
  }
  for (const name of ["masked", "add", "move", "both", "remove", "stacked", "revealed"]) {
    for (const view of areaA) expect(id(name, view)).toBe(id("closed", view));
    expect(id(name, "owner-action")).toBe(id("masked", "owner-action"));
  }
  for (const view of areaA) {
    expect(id("stale", view)).not.toBe(id("closed", view));
    expect(id("replacement", view)).toBe(id("stale", view));
    expect(id("restored", view)).toBe(id("stale", view));
  }
  expect(id("add", "action-a")).not.toBe(id("move", "action-b"));
  expect(framesByName.add!.views["action-a"]!.description).toBe(
    framesByName.move!.views["action-b"]!.description,
  );
  expect(framesByName.restored!.views["owner-action"]).toBeUndefined();
  expect(framesByName.revealed!.views["later-owner-action"]).toBeUndefined();
});

function ComboboxScene({ open, internal }: { open: boolean; internal: boolean }) {
  const input = (
    <View testID="combo-editor" collapsable={false}>
      <Combobox.Input testID="combo-input" />
    </View>
  );
  return (
    <PortalHost testID="surface">
      <Button testID="combo-peer" accessibilityLabel="Dismiss">
        Unrelated dismiss
      </Button>
      <Combobox.Root open={open} modal items={["a"]}>
        <Combobox.Trigger testID="combo-trigger" />
        {!internal && input}
        <Combobox.Portal testID="combo-portal">
          <Combobox.Positioner>
            {internal && input}
            <Combobox.Popup testID="combo-popup" initialFocus={false} finalFocus={false}>
              <Combobox.List>
                {(item) => (
                  <Combobox.Item key={item} value={item}>
                    {item}
                  </Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    </PortalHost>
  );
}

it("Android modal preserves both public Combobox dismiss controls in both editor placements", async () => {
  const frames: Frame[] = [];
  for (const internal of [false, true]) {
    for (const open of [false, true, false]) {
      const name = `${internal ? "inside" : "outside"}-${open ? "open" : frames.length % 3 === 0 ? "closed" : "restored"}`;
      await React.act(async () =>
        fabric.renderer.render(
          <ComboboxScene key={String(internal)} open={open} internal={internal} />,
          surface,
          null,
          true,
        ),
      );
      if (!open) {
        await React.act(async () => {
          await new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          );
        });
      }
      const tree = captureTree();
      const dismissTags: number[] = [];
      function markDismiss(node: Frame["tree"], ancestors: unknown[]) {
        if (node.props.accessibilityLabel === "Dismiss" && !node.props.testID) {
          node.props.testID = ancestors.includes("combo-editor")
            ? "combo-dismiss-start"
            : "combo-dismiss-end";
          dismissTags.push(node.tag);
        }
        for (const child of node.children) markDismiss(child, [...ancestors, node.props.testID]);
      }
      markDismiss(tree, []);
      expect(new Set(dismissTags).size).toBe(open ? 2 : 0);
      frames.push({ name, tree });
    }
  }
  const results = await readTraversal("combobox", frames);
  const outside = ["combo-peer", "combo-trigger"];
  const dismiss = ["combo-dismiss-start", "combo-dismiss-end"];
  for (const editor of ["outside", "inside"]) {
    const open = results[`${editor}-open`]!;
    check(
      open,
      ["combo-popup", "combo-input", ...dismiss, ...(editor === "outside" ? ["combo-peer"] : [])],
      editor === "inside" ? outside : ["combo-trigger"],
    );
    expect(open.views["combo-trigger"]!.importance).toBe(editor === "outside" ? 4 : 1);
    for (const view of [...dismiss, "combo-peer"]) {
      expect(open.views[view]!.description).toBe("Dismiss");
    }
    expect(new Set([...dismiss, "combo-peer"].map((view) => open.views[view]!.nodeId)).size).toBe(
      3,
    );
    const restored = results[`${editor}-restored`]!;
    check(restored, outside, []);
    for (const id of outside) {
      expect(restored.views[id]!.nodeId).toBe(results[`${editor}-closed`]!.views[id]!.nodeId);
    }
    for (const id of dismiss) expect(restored.views[id]).toBeUndefined();
  }
});
