import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { View } from "react-native";
import { nativePublicHost } from "#overlay-fixture";
import { PopupTreeRegistry } from "#private-delay-tree-fixture";

describe("PopupTreeRegistry", () => {
  it("leaves a removed node out of its queries", async () => {
    await render(
      <View testID="root">
        <View testID="floating">
          <View testID="target" />
        </View>
      </View>,
    );
    const floating = screen.getByTestId("floating");
    const target = screen.getByTestId("target");
    const floatingHost = nativePublicHost(floating);
    const targetHost = nativePublicHost(target);
    // The renderer's host mock needs the same containment information Fabric obtains
    // from its native tree. Derive it from the rendered ancestry of the input host.
    if (typeof floatingHost.contains !== "function") {
      Object.defineProperty(floatingHost, "contains", {
        configurable: true,
        value(candidate: object) {
          if (candidate === floatingHost) return true;
          if (candidate !== targetHost) return false;
          for (let parent = target.parent; parent; parent = parent.parent) {
            if (parent === floating) return true;
          }
          return false;
        },
      });
    }
    const context = (element: object | null) => ({
      open: true,
      elements: { floating: element, domReference: null },
      rootStore: { context: {} },
    });
    const tree = new PopupTreeRegistry();
    const child = { id: "child", parentId: "root", context: context(floatingHost) };
    tree.addNode({ id: "root", parentId: null, context: context(null) });
    tree.addNode(child);

    expect(tree.getNode("child")).toBe(child);
    expect(tree.descendants("root")).toEqual([child]);
    expect(tree.descendantContains("root", targetHost)).toBe(true);

    tree.removeNode(child);

    expect(tree.getNode("child")).toBeUndefined();
    expect(tree.descendants("root")).toEqual([]);
    expect(tree.descendantContains("root", targetHost)).toBe(false);
  });
});
