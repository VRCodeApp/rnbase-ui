import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

const exchange = process.env.RNBASE_RADIO_GROUP_FIELD_EXCHANGE!;
const imperative = process.env.RNBASE_RADIO_GROUP_FIELD_IMPERATIVE !== "0";
const fabric = createPopupWindowHarness({ viewFocus: imperative, imperativeEvents: imperative });
const { View } = require("react-native") as typeof import("react-native");
const { RadioGroup } =
  require("@rnbase-ui/react/radio-group") as typeof import("@rnbase-ui/react/radio-group");
const { Radio } = require("@rnbase-ui/react/radio") as typeof import("@rnbase-ui/react/radio");
const { Field } = require("@rnbase-ui/react/field") as typeof import("@rnbase-ui/react/field");
const surface = 1;
const cases = ["1196", "1254", "1272", "1307", "1356"] as const;
type Frame = {
  focus: number;
  focusIdentity: number;
  beforeInput: number;
  events: { tag: number; type: string; payload: Record<string, unknown> }[];
  nodes: { tag: number; className: string; focused: boolean; enabled: boolean }[];
};

function write(name: string, value: unknown) {
  const file = join(exchange, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}

beforeAll(() => write("scenarios", { ids: cases, imperativeFocus: imperative }));
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

it.each(cases)(
  "RadioGroup Field line %s",
  async (id) => {
    const first = React.createRef<React.ComponentRef<typeof Radio.Root>>();
    const second = React.createRef<React.ComponentRef<typeof Radio.Root>>();
    const host = (name: string) => fabric.find(surface, name);
    let index = 0;
    let previous = new Map<number, PopupWindowNode>();

    async function render(disabled = false, firstMounted = true) {
      await React.act(async () =>
        fabric.renderer.render(
          <View testID="tree" collapsable={false}>
            <View testID="before" focusable />
            <Field.Root
              render={(props, state) => (
                <View {...props} testID={state.focused ? "field-focused" : "field-idle"} />
              )}
            >
              <RadioGroup testID="group">
                {firstMounted && (
                  <Radio.Root
                    key="first"
                    testID="first"
                    ref={first}
                    value="a"
                    disabled={disabled}
                  />
                )}
                <Radio.Root key="second" testID="second" ref={second} value="b" />
              </RadioGroup>
            </Field.Root>
            <View testID="after" focusable />
          </View>,
          surface,
          null,
          true,
        ),
      );
    }

    async function packet(action = "", options: object = {}) {
      const nodes = new Map<number, PopupWindowNode>();
      const tree = projectPopupWindow(
        host("tree")!,
        nodes,
        [
          "choiceActivation",
          "focusDisabledRadio",
          "skipKeyboardTab",
          "targetTag",
          "targetDisabled",
        ],
        ["RnbaseDisabledFocusRegistration"],
      );
      const name = id + "-" + index++;
      write(name + "-send", {
        tree,
        commands: takePopupFocusCommands(fabric, ["focusTarget", "blurRadioTarget"]),
        action,
        ...options,
        traceFocusIdentity: true,
        inspect: [host("first")?.tag, host("second")?.tag].filter(Boolean),
      });
      const file = join(exchange, name + "-receive.json");
      const deadline = Date.now() + 90_000;
      while (!existsSync(file) && Date.now() < deadline) await wait(10);
      const frame: Frame = JSON.parse(readFileSync(file, "utf8"));
      for (const event of frame.events) {
        const node = nodes.get(event.tag) ?? previous.get(event.tag);
        if (node) await fabric.dispatchNode(node, event.type, event.payload);
      }
      previous = nodes;
      return frame;
    }

    async function focus(ref: typeof first) {
      await React.act(async () => ref.current!.focus());
      await packet();
      return packet();
    }
    function expectFocus(frame: Frame, name: "first" | "second", fieldFocused: boolean) {
      const tag = host(name)!.tag;
      expect(frame.focus).toBe(tag);
      expect(frame.nodes.find((node) => node.tag === tag)).toMatchObject({
        className: "android.widget.RadioButton",
        focused: true,
        enabled: fieldFocused,
      });
      expect(host(fieldFocused ? "field-focused" : "field-idle")).toBeDefined();
    }

    try {
      await render(id === "1254");
      expect(host("group")!.name).toBe("RnbaseRadioGroup");
      await packet("focus", { target: host("before")!.tag });
      if (id === "1254") {
        await packet("key-down", { key: "Tab" });
        const tabbed = await packet("key-up", { key: "Tab" });
        expectFocus(tabbed, "second", true);
        await packet("focus", { target: host("before")!.tag });
      }
      const firstHost = first.current;
      const initial = await focus(first);
      expectFocus(initial, "first", id !== "1254");
      if (id === "1254") return;

      if (id === "1196") {
        const sibling = await focus(second);
        expectFocus(sibling, "second", true);
        await render(false, false);
        const afterRemoval = await packet();
        expect(first.current).toBeNull();
        expectFocus(afterRemoval, "second", true);
        expect(afterRemoval.focusIdentity).toBe(sibling.focusIdentity);
        return;
      }
      await render(true);
      // Field must release its focused state before Android delivers any blur from this commit.
      expect(host("field-idle")).toBeDefined();
      const disabled = await packet();
      expect(host("field-idle")).toBeDefined();
      expect(first.current).toBe(firstHost);
      if (id === "1272") {
        await React.act(async () => first.current!.blur());
        const blurred = await packet();
        expect(blurred.focus).not.toBe(host("first")!.tag);
        expect(blurred.events).toContainEqual(
          expect.objectContaining({ tag: host("first")!.tag, type: "topBlur" }),
        );
        const restored = await focus(first);
        expectFocus(restored, "first", false);
        expect(restored.focusIdentity).toBe(initial.focusIdentity);
      } else if (id === "1307") {
        expectFocus(disabled, "first", false);
        await render(false);
        expect(host("field-focused")).toBeDefined();
        const enabled = await packet();
        expect(enabled.events.filter((event) => event.type === "topFocus")).toHaveLength(0);
        expectFocus(enabled, "first", true);
        expect(enabled.focusIdentity).toBe(initial.focusIdentity);
      } else {
        expectFocus(disabled, "first", false);
        const down = await packet("key-down", { key: "ArrowDown" });
        expect(down.beforeInput).toBe(host("first")!.tag);
        await packet("key-up", { key: "ArrowDown" });
        expectFocus(await packet(), "second", true);
      }
    } finally {
      write(id + "-" + index + "-send", { action: "done" });
    }
  },
  150_000,
);
