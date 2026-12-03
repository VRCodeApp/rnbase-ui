import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { Pressable, View } from "react-native";
import { nativePublicHost } from "#overlay-fixture";
import { PopupTreeRegistry } from "#private-delay-tree-fixture";

async function mountHosts() {
  await render(
    <View>
      <View testID="open-popup">
        <View testID="open-target" />
      </View>
      <View testID="closed-popup">
        <View testID="closed-target" />
      </View>
      <Pressable testID="trigger" />
    </View>,
  );
  const nodes = screen.getAllByTestId(/.+/);
  const nodesByHost = new Map(nodes.map((node) => [nativePublicHost(node), node]));
  // Fabric supplies contains() on a mounted host. Reconstruct that boundary from
  // the committed renderer tree for Jest refs which omit the method.
  for (const [host, node] of nodesByHost) {
    if (typeof host.contains === "function") continue;
    Object.defineProperty(host, "contains", {
      configurable: true,
      value(candidate: typeof host) {
        for (let parent = nodesByHost.get(candidate); parent; parent = parent.parent ?? undefined) {
          if (parent === node) return true;
        }
        return false;
      },
    });
  }
  return (testID: string) => nativePublicHost(screen.getByTestId(testID));
}

function context(
  open: boolean,
  floating: object | null = null,
  domReference: object | null = null,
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
    const host = await mountHosts();
    const tree = rootTree();
    const child = { id: "child", parentId: "root", context: context(true, host("open-popup")) };
    tree.addNode(child);

    expect(tree.getNode("child")).toBe(child);
    expect(tree.descendants("root")).toEqual([child]);
    expect(tree.descendantContains("root", host("open-target"))).toBe(true);

    tree.removeNode(child);

    expect(tree.getNode("child")).toBeUndefined();
    expect(tree.descendants("root")).toEqual([]);
    expect(tree.descendantContains("root", host("open-target"))).toBe(false);
  });

  it("descendantContains checks open descendants, or all of them with includeClosed", async () => {
    const host = await mountHosts();
    const tree = rootTree();
    tree.addNode({ id: "open", parentId: "root", context: context(true, host("open-popup")) });
    tree.addNode({ id: "closed", parentId: "root", context: context(false, host("closed-popup")) });

    expect(tree.descendantContains("root", host("open-target"))).toBe(true);
    expect(tree.descendantContains("root", host("closed-target"))).toBe(false);
    expect(tree.descendantContains("root", host("closed-target"), true)).toBe(true);
    expect(tree.descendantContains("open", host("open-target"))).toBe(false);
  });

  it("descendantContains checks a descendant's trigger with includeTriggers", async () => {
    const host = await mountHosts();
    const trigger = host("trigger");
    const tree = rootTree();
    tree.addNode({ id: "child", parentId: "root", context: context(true, null, trigger) });

    expect(tree.descendantContains("root", trigger)).toBe(false);
    expect(tree.descendantContains("root", trigger, false, true)).toBe(true);
  });

  it("descendantContains checks a closed descendant's trigger only with includeClosed", async () => {
    const host = await mountHosts();
    const trigger = host("trigger");
    const tree = rootTree();
    tree.addNode({ id: "child", parentId: "root", context: context(false, null, trigger) });

    expect(tree.descendantContains("root", trigger, false, true)).toBe(false);
    expect(tree.descendantContains("root", trigger, true, true)).toBe(true);
  });
});
