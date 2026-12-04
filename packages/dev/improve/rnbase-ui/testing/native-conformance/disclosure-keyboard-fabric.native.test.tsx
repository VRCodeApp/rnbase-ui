import * as React from "react";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ViewProps } from "react-native";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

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

const fabric = createFabricHarness();
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { View, Pressable } = require("react-native") as typeof import("react-native");
const { Accordion } =
  require("@rnbase-ui/react/accordion") as typeof import("@rnbase-ui/react/accordion");
const { Collapsible } =
  require("@rnbase-ui/react/collapsible") as typeof import("@rnbase-ui/react/collapsible");
const surface = 1;
const node = (id: string) => fabric.find(surface, id)!;
type Node = ReturnType<typeof node>;
type ViewTree = {
  tag: number;
  props: Pick<
    ViewProps,
    | "importantForAccessibility"
    | "accessible"
    | "focusable"
    | "role"
    | "accessibilityState"
    | "testID"
  >;
  children: ViewTree[];
};
function viewTree(host: Node): ViewTree {
  expect(host.name).toBe("RCTView");
  const { importantForAccessibility, accessible, focusable, role, accessibilityState, testID } =
    (host.props ?? {}) as ViewProps;
  return {
    tag: host.tag,
    props: { importantForAccessibility, accessible, focusable, role, accessibilityState, testID },
    children: host.children.map(viewTree),
  };
}

type Click = { type: string; target: number; payload: object };
type KeyTrial = { key: string; focus: number; down: Click[]; up: Click[] };
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

it.each(["accordion", "accordion-view", "collapsible", "disabled"])(
  "routes the stock Android activation click to the %s disclosure or the next button",
  async (route) => {
    const change = jest.fn();
    const after = jest.fn();
    const disabled = route === "disabled";
    await React.act(async () =>
      fabric.renderer.render(
        <View testID="surface">
          <Pressable testID="before" onPress={jest.fn()} />
          {route.startsWith("accordion") ? (
            <Accordion.Root>
              <Accordion.Item onOpenChange={change}>
                <Accordion.Header testID="header">
                  <Accordion.Trigger
                    testID="trigger"
                    nativeButton={route === "accordion"}
                    render={route === "accordion-view" ? <View /> : undefined}
                  />
                </Accordion.Header>
                <Accordion.Panel testID="panel" />
              </Accordion.Item>
            </Accordion.Root>
          ) : (
            <Collapsible.Root disabled={disabled} onOpenChange={change}>
              <Collapsible.Trigger testID="trigger" />
              <Collapsible.Panel testID="panel" />
            </Collapsible.Root>
          )}
          <Pressable testID="after" onPress={after} />
        </View>,
        surface,
        null,
        true,
      ),
    );
    const destination = disabled ? "after" : "trigger";
    const target = node(destination).tag;
    const tree = viewTree(node("surface"));
    const exchange = process.env.RNBASE_DISCLOSURE_EXCHANGE;
    let trials: KeyTrial[] | undefined;
    if (exchange) {
      const treeFile = join(exchange, route + "-tree.json");
      if (process.env.RNBASE_DISCLOSURE_PHASE === "verify") {
        expect(JSON.parse(readFileSync(treeFile, "utf8"))).toEqual(
          JSON.parse(JSON.stringify(tree)),
        );
        trials = JSON.parse(readFileSync(join(exchange, route + "-events.json"), "utf8"));
        expect(trials?.map((trial) => trial.key)).toEqual(["Enter", "Enter", "Space", "Space"]);
      } else {
        writeFileSync(treeFile, JSON.stringify(tree));
      }
    }
    async function dispatch(events: Click[]) {
      for (const event of events) {
        expect(event.target).toBe(target);
        expect(event.type).toBe("topClick");
        await fabric.dispatch(surface, destination, event.type, event.payload);
      }
    }
    const values: boolean[] = [];
    function check(count: number) {
      const open = !disabled && count % 2 === 1;
      expect(node("trigger").props).toHaveProperty("accessibilityState.expanded", open);
      expect(Boolean(node("panel"))).toBe(open);
      expect(change.mock.calls.map(([value]) => value)).toEqual(values);
      expect(after).toHaveBeenCalledTimes(disabled ? count : 0);
    }
    check(0);
    for (let i = 0; i < 4; i++) {
      const trial = trials?.[i];
      if (trial) {
        expect(trial.focus).toBe(target);
        await dispatch(trial.down);
        check(i);
      }
      if (!disabled) values.push(i % 2 === 0);
      await dispatch(trial ? trial.up : [{ type: "topClick", target, payload: {} }]);
      check(i + 1);
    }
  },
);
