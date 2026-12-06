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
const { Checkbox } =
  require("@rnbase-ui/react/checkbox") as typeof import("@rnbase-ui/react/checkbox");
const surface = 1;
const checkboxCases = ["checkbox-1477", "checkbox-1477-unfocused"] as const;
const tabCases = ["group-233", "group-255", "radio-277"] as const;
const cases = ["1196", "1254", "1272", "1307", "1356"] as const;
type Frame = {
  focus: number;
  focusIdentity: number;
  beforeInput: number;
  events: { tag: number; type: string; payload: Record<string, unknown> }[];
  forwardCandidates?: number[];
  backwardCandidates?: number[];
  nodes: { tag: number; className: string; focused: boolean; enabled: boolean; checked: boolean }[];
};

function write(name: string, value: unknown) {
  const file = join(exchange, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}

const host = (name: string) => fabric.find(surface, name);
function radioWindow(id: string) {
  let index = 0;
  let previous = new Map<number, PopupWindowNode>();
  async function packet(action = "", options: object = {}) {
    const nodes = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(
      host("tree")!,
      nodes,
      ["choiceActivation", "focusDisabledRadio", "skipKeyboardTab", "targetTag", "targetDisabled"],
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

  function done() {
    write(id + "-" + index + "-send", { action: "done" });
  }
  return { packet, done };
}

beforeAll(() =>
  write("scenarios", {
    ids: [...cases, ...tabCases, ...checkboxCases],
    imperativeFocus: imperative,
  }),
);
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

it.each(cases)(
  "RadioGroup Field line %s",
  async (id) => {
    const first = React.createRef<React.ComponentRef<typeof Radio.Root>>();
    const second = React.createRef<React.ComponentRef<typeof Radio.Root>>();
    const { packet, done } = radioWindow(id);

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
      done();
    }
  },
  150_000,
);

it.each(tabCases)(
  "Radio tab traversal %s",
  async (id) => {
    const { packet, done } = radioWindow(id);
    const onValueChange = jest.fn();
    const checked = id === "radio-277",
      override = id === "group-255";
    try {
      await React.act(async () =>
        fabric.renderer.render(
          <View testID="tree" collapsable={false}>
            <View testID="lead" focusable />
            <View testID="before" focusable />
            <RadioGroup
              testID="group"
              disabled={!checked}
              defaultValue={checked ? "a" : undefined}
              onValueChange={onValueChange}
            >
              <Radio.Root
                testID="first"
                value="a"
                disabled={checked}
                tabIndex={override ? 0 : undefined}
              />
              {!override && <Radio.Root testID="second" value="b" />}
            </RadioGroup>
            <View testID="after" focusable />
          </View>,
          surface,
          null,
          true,
        ),
      );
      expect(host("group")!.name).toBe("RnbaseRadioGroup");
      const candidates = await packet("", { radioTabGroup: host("group")!.tag });
      const expectedStops = id === "group-233" ? [] : [host("first")!.tag];
      expect(candidates.forwardCandidates).toEqual(expectedStops);
      expect(candidates.backwardCandidates).toEqual(expectedStops);
      expect(candidates.nodes.map((node) => [node.checked, node.enabled])).toEqual(
        override
          ? [[false, false]]
          : [
              [checked, false],
              [false, checked],
            ],
      );
      async function key(key: string, shift = false) {
        const args = { key, keyModifiers: shift ? 1 : 0 };
        await packet("key-down", args);
        return packet("key-up", args);
      }
      const start = await packet("focus", { target: host("lead")!.tag });
      expect(start.focus).toBe(host("lead")!.tag);
      const before = await key("Tab");
      expect(before.focus).toBe(host("before")!.tag);
      const entered = await key("Tab");
      if (id === "group-233") {
        expect(entered.focus).toBe(host("after")!.tag);
        expect((await key("Tab", true)).focus).toBe(host("before")!.tag);
      } else {
        const first = host("first")!.tag;
        expect(entered.focus).toBe(first);
        expect(entered.nodes.find((n) => n.tag === first)).toMatchObject({
          enabled: false,
          focused: true,
          className: "android.widget.RadioButton",
        });
        for (const activation of [" ", "Enter"]) {
          expect((await key(activation)).focus).toBe(first);
        }
        expect((await key("Tab")).focus).toBe(host("after")!.tag);
        const reverse = await key("Tab", true);
        expect(reverse.focus).toBe(first);
        expect(reverse.focusIdentity).toBe(entered.focusIdentity);
        expect((await key("Tab", true)).focus).toBe(host("before")!.tag);
      }
      expect(onValueChange).not.toHaveBeenCalled();
    } finally {
      done();
    }
  },
  150_000,
);

it.each(checkboxCases)(
  "Checkbox Field mount focus %s",
  async (id) => {
    const { packet, done } = radioWindow(id);
    const effects: string[] = [];
    const refs: React.ComponentRef<typeof Checkbox.Root>[] = [];
    function FocusOnMount() {
      const ref = React.useRef<React.ComponentRef<typeof Checkbox.Root>>(null);
      React.useEffect(() => {
        effects.push("setup");
        refs.push(ref.current!);
        if (id === "checkbox-1477") ref.current!.focus();
        return () => {
          effects.push("cleanup");
        };
      }, []);
      return (
        <Field.Root testID="field">
          <Checkbox.Root ref={ref} testID="first" />
        </Field.Root>
      );
    }
    try {
      await React.act(async () =>
        fabric.renderer.render(
          <React.StrictMode>
            <View testID="tree" collapsable={false}>
              <FocusOnMount />
            </View>
          </React.StrictMode>,
          surface,
          null,
          true,
        ),
      );
      expect(effects).toEqual(["setup", "cleanup", "setup"]);
      expect(refs[0]).toBeTruthy();
      expect(refs[1]).toBe(refs[0]);
      const checkbox = host("first")!.tag;
      const mounted = await packet();
      const settled = await packet();
      const requested = id === "checkbox-1477";
      expect(settled.nodes.find(({ tag }) => tag === checkbox)).toMatchObject({
        className: "android.widget.CheckBox",
        focused: requested,
        checked: false,
      });
      expect(settled.focus).toBe(requested ? checkbox : -1);
      expect(settled.focusIdentity).toBe(mounted.focusIdentity);
      const focusedEvents = mounted.events.filter(
        ({ tag, type }) => tag === checkbox && type === "topFocus",
      );
      expect(focusedEvents).toHaveLength(requested ? 1 : 0);
      const handle = host("field")!.handle as {
        stateNode: { canonical: { currentProps: Record<string, unknown> } };
      };
      expect(handle.stateNode.canonical.currentProps["data-focused"]).toBe(
        requested ? "" : undefined,
      );
    } finally {
      done();
    }
  },
  150_000,
);
