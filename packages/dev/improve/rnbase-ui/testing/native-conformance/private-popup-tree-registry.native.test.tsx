import * as React from "react";
import { createFabricHarness, type FabricHost } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);

const fabric = createFabricHarness();
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { Pressable, View } = require("react-native") as typeof import("react-native");
const { PopupTreeRegistry } =
  require("#private-delay-tree-fixture") as typeof import("#private-delay-tree-fixture");

const surface = 1;

function commit(element: React.ReactNode) {
  return React.act(async () => fabric.renderer.render(element, surface, null, true));
}

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

async function mountHosts(generation = "current") {
  const popupRef = React.createRef<FabricHost>();
  const triggerRef = React.createRef<FabricHost>();
  await commit(
    <View>
      <React.Fragment key={generation}>
        <View nativeID="open-popup" ref={popupRef}>
          <View nativeID="open-target" />
        </View>
        <View nativeID="closed-popup">
          <View nativeID="closed-target" />
        </View>
        <Pressable nativeID="trigger" ref={triggerRef}>
          <View nativeID="trigger-target" />
        </Pressable>
      </React.Fragment>
      <View nativeID="outside" />
    </View>,
  );
  const document = fabric.renderer.getPublicInstanceFromRootTag(surface);
  function host(id: string) {
    const node = document.getElementById(id);
    if (!node) throw new Error(`Expected a Fabric host for ${id}`);
    expect(node.isConnected).toBe(true);
    expect(node.contains === Node.prototype.contains).toBe(true);
    expect(node.compareDocumentPosition === Node.prototype.compareDocumentPosition).toBe(true);
    return node;
  }
  const openPopup = host("open-popup");
  const trigger = host("trigger");
  expect(openPopup).toBe(popupRef.current);
  expect(trigger).toBe(triggerRef.current);
  return {
    openPopup,
    openTarget: host("open-target"),
    closedPopup: host("closed-popup"),
    closedTarget: host("closed-target"),
    trigger,
    triggerTarget: host("trigger-target"),
    outside: host("outside"),
  };
}

function context(
  open: boolean,
  floating: FabricHost | null = null,
  domReference: FabricHost | null = null,
) {
  return { open, elements: { floating, domReference }, rootStore: { context: {} } };
}

function rootTree() {
  const tree = new PopupTreeRegistry();
  tree.addNode({ id: "root", parentId: null, context: context(true) });
  return tree;
}

describe("PopupTreeRegistry", () => {
  it("leaves a removed node out of its queries", async () => {
    const { openPopup, openTarget, outside } = await mountHosts();
    expect(openTarget.parentNode).toBe(openPopup);
    expect(openPopup.compareDocumentPosition(openTarget)).toBe(
      Node.DOCUMENT_POSITION_CONTAINED_BY | Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(openPopup.contains(openTarget)).toBe(true);
    expect(openPopup.contains(outside)).toBe(false);

    const tree = rootTree();
    const child = { id: "child", parentId: "root", context: context(true, openPopup) };
    tree.addNode(child);

    expect(tree.getNode("child")).toBe(child);
    expect(tree.descendants("root")).toEqual([child]);
    expect(tree.descendantContains("root", openTarget)).toBe(true);
    expect(tree.descendantContains("root", outside)).toBe(false);

    tree.removeNode(child);

    expect(tree.getNode("child")).toBeUndefined();
    expect(tree.descendants("root")).toEqual([]);
    expect(tree.descendantContains("root", openTarget)).toBe(false);
    expect(openPopup.contains(openTarget)).toBe(true);
  });

  it("descendantContains checks open descendants, or all of them with includeClosed", async () => {
    const { openPopup, openTarget, closedPopup, closedTarget } = await mountHosts();
    expect(closedPopup.contains(closedTarget)).toBe(true);
    expect(openPopup.contains(closedTarget)).toBe(false);
    const tree = rootTree();
    tree.addNode({ id: "open", parentId: "root", context: context(true, openPopup) });
    tree.addNode({ id: "closed", parentId: "root", context: context(false, closedPopup) });

    expect(tree.descendantContains("root", openTarget)).toBe(true);
    expect(tree.descendantContains("root", closedTarget)).toBe(false);
    expect(tree.descendantContains("root", closedTarget, true)).toBe(true);
    expect(tree.descendantContains("open", openTarget)).toBe(false);
  });

  it("descendantContains checks a descendant's trigger with includeTriggers", async () => {
    const { trigger, triggerTarget } = await mountHosts();
    const tree = rootTree();
    tree.addNode({ id: "child", parentId: "root", context: context(true, null, trigger) });

    expect(tree.descendantContains("root", trigger, false, true)).toBe(true);
    expect(triggerTarget.parentNode).toBe(trigger);
    expect(trigger.contains(triggerTarget)).toBe(true);
    expect(tree.descendantContains("root", triggerTarget)).toBe(false);
    expect(tree.descendantContains("root", triggerTarget, false, true)).toBe(true);

    await commit(null);
    expect(trigger.isConnected).toBe(false);
    expect(trigger.contains(trigger)).toBe(true);
    expect(tree.descendantContains("root", trigger)).toBe(false);
    expect(tree.descendantContains("root", trigger, false, true)).toBe(true);
  });

  it("descendantContains checks a closed descendant's trigger only with includeClosed", async () => {
    const { trigger, triggerTarget } = await mountHosts();
    const tree = rootTree();
    tree.addNode({ id: "child", parentId: "root", context: context(false, null, trigger) });

    expect(tree.descendantContains("root", trigger, true, true)).toBe(true);
    expect(triggerTarget.parentNode).toBe(trigger);
    expect(trigger.contains(triggerTarget)).toBe(true);
    expect(tree.descendantContains("root", triggerTarget, false, true)).toBe(false);
    expect(tree.descendantContains("root", triggerTarget, true, true)).toBe(true);

    await commit(null);
    expect(trigger.isConnected).toBe(false);
    expect(trigger.contains(trigger)).toBe(true);
    expect(tree.descendantContains("root", trigger, false, true)).toBe(false);
    expect(tree.descendantContains("root", trigger, true, true)).toBe(true);
  });

  it("uses current Fabric ancestry when popup and trigger refs are retargeted", async () => {
    const before = await mountHosts();
    const tree = rootTree();
    const child = {
      id: "child",
      parentId: "root",
      context: context(true, before.openPopup, before.trigger),
    };
    tree.addNode(child);
    expect(tree.descendantContains("root", before.openTarget)).toBe(true);
    expect(tree.descendantContains("root", before.triggerTarget, false, true)).toBe(true);

    const after = await mountHosts("replacement");
    expect(after.outside).toBe(before.outside);
    for (const node of [
      before.openPopup,
      before.openTarget,
      before.trigger,
      before.triggerTarget,
    ]) {
      expect(node.isConnected).toBe(false);
    }
    expect(before.openPopup.compareDocumentPosition(before.openTarget)).toBe(
      Node.DOCUMENT_POSITION_DISCONNECTED,
    );
    expect(before.openPopup.contains(before.openTarget)).toBe(false);
    expect(tree.descendantContains("root", before.openTarget)).toBe(false);
    expect(tree.descendantContains("root", before.triggerTarget, false, true)).toBe(false);
    expect(tree.descendantContains("root", after.openTarget)).toBe(false);
    expect(tree.descendantContains("root", after.triggerTarget, false, true)).toBe(false);

    child.context = context(true, after.openPopup, after.trigger);
    expect(tree.getNode("child")).toBe(child);
    expect(tree.descendantContains("root", after.openTarget)).toBe(true);
    expect(tree.descendantContains("root", after.triggerTarget, false, true)).toBe(true);
    expect(tree.descendantContains("root", before.openTarget)).toBe(false);
    expect(tree.descendantContains("root", before.triggerTarget, false, true)).toBe(false);
  });
});
