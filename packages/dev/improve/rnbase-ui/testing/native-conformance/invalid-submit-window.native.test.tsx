import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

jest.setTimeout(180_000);

const fabric = createPopupWindowHarness({ viewFocus: false, imperativeEvents: false });
const { View } = require("react-native") as typeof import("react-native");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { Checkbox } =
  require("@rnbase-ui/react/checkbox") as typeof import("@rnbase-ui/react/checkbox");
const { Field } = require("@rnbase-ui/react/field") as typeof import("@rnbase-ui/react/field");
const { Fieldset } =
  require("@rnbase-ui/react/fieldset") as typeof import("@rnbase-ui/react/fieldset");
const { Form } = require("@rnbase-ui/react/form") as typeof import("@rnbase-ui/react/form");
const { NumberField } =
  require("@rnbase-ui/react/number-field") as typeof import("@rnbase-ui/react/number-field");
const { Radio } = require("@rnbase-ui/react/radio") as typeof import("@rnbase-ui/react/radio");
const { RadioGroup } =
  require("@rnbase-ui/react/radio-group") as typeof import("@rnbase-ui/react/radio-group");

const cases = [
  [
    "radios-2307",
    "<RadioGroup /> › Form › focuses the first enabled radio when all radios start disabled",
  ],
  [
    "radios-2338",
    "<RadioGroup /> › Form › validates and focuses the first radio after its ancestor fieldset is enabled",
  ],
  [
    "number-1825",
    "<NumberField /> › Form › focuses the input when the field receives an error from Form",
  ],
  ["radios-skip-disabled", "invalid submit skips a radio that remains disabled"],
  ["radios-valid", "valid submit preserves the selected value and leaves radio focus alone"],
  ["number-no-error", "the same NumberField submit without an error leaves editor focus alone"],
  [
    "form-151",
    "<Form /> › focuses the first invalid field in document order when keyed fields are reordered",
  ],
] as const;
type Scenario = (typeof cases)[number][0];
type FormProps = React.ComponentProps<typeof Form>;
type Calls = { submit: jest.Mock; values: jest.Mock; clicks: jest.Mock };

function OrderedFields({ calls }: { calls: Calls }) {
  const [order, setOrder] = React.useState(["a", "b"]);
  return (
    <View testID="surface">
      <Button testID="reorder" onClick={() => setOrder(["b", "a"])}>
        Reorder
      </Button>
      <Form onSubmit={calls.submit} onFormSubmit={calls.values}>
        <View testID="order">
          {order.map((name) => (
            <Field.Root key={name} name={name} testID={`field-${name}`}>
              <Checkbox.Root required testID={name} />
            </Field.Root>
          ))}
        </View>
        <Button testID="submit" type="submit" onClick={calls.clicks}>
          Submit
        </Button>
      </Form>
    </View>
  );
}

function Fixture({ id, calls }: { id: Scenario; calls: Calls }) {
  const [enabled, setEnabled] = React.useState(false);
  const [errors, setErrors] = React.useState<FormProps["errors"]>({});
  const number = id.startsWith("number-");
  const fieldset = id === "radios-2338";
  const submit = React.useRef<React.ComponentRef<typeof Button>>(null);
  const radios = (
    <Field.Root
      name="test"
      testID="field"
      style={({ valid }) => ({ opacity: valid === false ? 0.5 : 1 })}
    >
      <RadioGroup testID="group" name={fieldset ? undefined : "group"} required>
        <Radio.Root
          value="a"
          testID="a"
          disabled={fieldset ? undefined : !enabled || id === "radios-skip-disabled"}
        />
        <Radio.Root value="b" testID="b" disabled={fieldset ? undefined : !enabled} />
      </RadioGroup>
      {(fieldset || id === "radios-skip-disabled") && (
        <Field.Error testID="error" match="valueMissing">
          required
        </Field.Error>
      )}
    </Field.Root>
  );
  return (
    <View testID="surface">
      <Form
        errors={errors}
        onSubmit={(event) => {
          const { submitter } = event.nativeEvent as Event & { submitter?: unknown };
          calls.submit(submitter === submit.current);
          if (number) event.preventDefault();
          if (id === "number-1825") setErrors({ quantity: "server error" });
        }}
        onFormSubmit={number ? undefined : calls.values}
      >
        {number ? (
          <Field.Root
            name="quantity"
            testID="field"
            style={({ valid }) => ({ opacity: valid === false ? 0.5 : 1 })}
          >
            <NumberField.Root defaultValue={1}>
              <NumberField.Input testID="number" showSoftInputOnFocus={false} />
            </NumberField.Root>
            <Field.Error testID="error" />
          </Field.Root>
        ) : fieldset ? (
          <Fieldset.Root disabled={!enabled}>{radios}</Fieldset.Root>
        ) : (
          radios
        )}
        {!number && (
          <Button testID="enable" onClick={() => setEnabled(true)}>
            Enable
          </Button>
        )}
        <Button testID="submit" type="submit" onClick={calls.clicks} ref={submit}>
          Submit
        </Button>
      </Form>
    </View>
  );
}

type AndroidFrame = {
  focus: number;
  before: number;
  beforeCommands: number;
  touchMode: boolean;
  focusClass?: string;
  genericKeys: boolean;
  hit: number;
  text?: string;
  selection?: number[];
  visibleTags: number[];
  rejectedCommands: unknown[];
  focusTimeline: [string, number, number][];
  childOrder?: number[];
  events: { tag: number; type: string; payload: object }[];
};

const exchange = process.env.RNBASE_INVALID_SUBMIT_EXCHANGE!;
const withhold = process.env.RNBASE_INVALID_SUBMIT_WITHHOLD_FOCUS === "1";
const surface = 1;
const find = (id: string) => fabric.find(surface, id);

function write(name: string, value: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(value));
  renameSync(path + ".tmp", path);
}

async function read(name: string, timeout: number): Promise<AndroidFrame> {
  const path = join(exchange, name + ".json");
  const deadline = Date.now() + timeout;
  while (!existsSync(path) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return JSON.parse(readFileSync(path, "utf8"));
}

function text(node: PopupWindowNode | undefined): string {
  if (!node) return "";
  return node.props?.text ?? node.children.map(text).join("");
}

beforeAll(() => write("scenarios", { ids: cases.map(([id]) => id) }));
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

test.each(cases)("%s %s", async (id, title) => {
  const reorder = id === "form-151";
  write(id + "-plan", {
    invalidSubmitReplay: true,
    tracePopupFocus: true,
    reconcileChildOrder: reorder,
  });
  const calls = { submit: jest.fn(), values: jest.fn(), clicks: jest.fn() };
  const number = id.startsWith("number-");
  const valid = id === "radios-valid" || id === "number-no-error";
  const expectedFocus = number ? "number" : id === "radios-skip-disabled" ? "b" : "a";
  const radioIDs = ["a", "b"];
  const trace: Awaited<ReturnType<typeof exchangePacket>>[] = [];
  let index = 0;
  let nodes = new Map<number, PopupWindowNode>();
  await React.act(async () =>
    fabric.renderer.render(
      reorder ? <OrderedFields calls={calls} /> : <Fixture id={id} calls={calls} />,
      surface,
      null,
      true,
    ),
  );
  const original = Object.fromEntries(
    (number ? ["number"] : radioIDs).map((name) => [name, find(name)?.tag]),
  );

  async function exchangePacket(label: string, action?: string, target?: string) {
    const prefix = `${id}-${index++}`;
    const previous = nodes;
    nodes = new Map();
    const tree = projectPopupWindow(find("surface")!, nodes, ["skipKeyboardTab"]);
    const commands = takePopupFocusCommands(fabric);
    const suppressed = withhold && label === "submit committed";
    const tag = (name: string) => find(name)?.tag;
    const name = (id: number) =>
      nodes.get(id)?.props?.testID ?? previous.get(id)?.props?.testID ?? id;
    write(prefix + "-send", {
      tree,
      commands: suppressed
        ? commands.filter((command) => !command.name.startsWith("focus"))
        : commands,
      action,
      target: target && tag(target),
      orderHost: tag("order"),
      observeTags: tag("error") ? [tag("error")] : [],
    });
    const frame = await read(prefix + "-receive", index === 1 ? 150_000 : 45_000);
    await fabric.dispatchBatch(
      frame.events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag) ?? previous.get(tag);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    const state = {
      label,
      action,
      target,
      focus: name(frame.focus),
      beforeCommands: name(frame.beforeCommands),
      focusClass: frame.focusClass,
      touchMode: frame.touchMode,
      genericKeys: frame.genericKeys,
      focusTimeline: frame.focusTimeline.map(([phase, from, to]) => [phase, name(from), name(to)]),
      hit: name(frame.hit),
      visible: frame.visibleTags.map(name),
      childOrder: frame.childOrder?.map(name),
      value: frame.text,
      selection: frame.selection,
      suppressed,
      commands: commands.map(({ name: command, args, tag }) => ({
        command,
        tag,
        target: command === "focusMenuTarget" ? name(Number(args[0])) : name(tag),
      })),
      rejectedCommands: frame.rejectedCommands,
      error: text(find("error")),
      invalid: find("field")?.props?.opacity === 0.5,
      radios: radioIDs.flatMap((id) => find(id)?.props?.accessibilityState ?? []),
      events: frame.events.map(({ tag, type }) => [name(tag), type]),
      submitters: calls.submit.mock.calls.flat(),
      submissions: calls.values.mock.calls.map(([value]) => value),
    };
    return state;
  }

  async function packet(...args: Parameters<typeof exchangePacket>) {
    const state = await exchangePacket(...args);
    trace.push(state);
    return state;
  }

  async function click(id: string) {
    const down = await packet(id + " down", "mouse-down", id);
    const up = await packet(id + " up", "mouse-up", id);
    expect([down.hit, up.hit]).toEqual([id, id]);
    return up;
  }

  try {
    const initial = await packet("initial", "focus-from-touch", "submit");
    expect(initial.genericKeys).toBe(false);
    expect(initial.focus).toBe("submit");
    expect(initial.error).toBe("");
    if (reorder) {
      expect(initial.childOrder).toEqual(["field-a", "field-b"]);
      expect(initial.radios.map((radio) => radio.checked)).toEqual([false, false]);
      await click("reorder");
      const ordered = await packet("after keyed reorder");
      expect(ordered.childOrder).toEqual(["field-b", "field-a"]);
      expect(
        Object.fromEntries(Object.keys(original).map((name) => [name, find(name)?.tag])),
      ).toEqual(original);
      await click("submit");
      const invalid = await packet("submit committed");
      expect(invalid.rejectedCommands).toEqual([]);
      expect(invalid.childOrder).toEqual(["field-b", "field-a"]);
      expect(invalid.commands).toMatchObject([{ command: "focusMenuTarget", target: "b" }]);
      expect(invalid.focus).toBe("b");
      expect(invalid.focusTimeline).toContainEqual(["commands", invalid.beforeCommands, "b"]);
      expect(invalid.submitters).toEqual([]);
      expect(invalid.submissions).toEqual([]);

      await click("b");
      await packet("b is checked");
      await click("submit");
      const next = await packet("submit after checking b");
      expect(next.radios.map((radio) => radio.checked)).toEqual([false, true]);
      expect(next.focus).toBe("a");
      expect(next.submitters).toEqual([]);
      expect(next.submissions).toEqual([]);
      return;
    }
    expect(initial.invalid).toBe(false);
    if (!number) {
      expect(initial.radios.map((radio) => radio.disabled)).toEqual([true, true]);
      await click("enable");
      const enabled = await packet("enabled");
      expect(enabled.radios.map((radio) => Boolean(radio.disabled))).toEqual([
        id === "radios-skip-disabled",
        false,
      ]);
      expect(enabled.radios.map((radio) => radio.checked)).toEqual([false, false]);
      if (id === "radios-valid") {
        await click("b");
        const selected = await packet("radio selected");
        expect(selected.radios.map((radio) => radio.checked)).toEqual([false, true]);
      }
    }
    const release = await click("submit");
    expect(calls.clicks).toHaveBeenCalledTimes(1);
    expect(release.touchMode).toBe(true);
    expect(release.focus).not.toBe(expectedFocus);
    const result = await packet("submit committed");
    const stable = await packet("idle after submit");
    expect(stable.rejectedCommands).toEqual([]);
    expect(result.rejectedCommands).toEqual([]);
    expect(Object.fromEntries(Object.keys(original).map((id) => [id, find(id)?.tag]))).toEqual(
      original,
    );
    expect(stable.submitters).toEqual(number || valid ? [true] : []);
    expect(stable.submissions).toEqual(id === "radios-valid" ? [{ test: "b" }] : []);
    expect(stable.invalid).toBe(!valid);
    expect(stable.error).toBe(
      id === "number-1825"
        ? "server error"
        : id === "radios-2338" || id === "radios-skip-disabled"
          ? "required"
          : "",
    );
    if (stable.error) expect(stable.visible).toContain("error");
    if (valid) {
      expect(stable.focus).not.toBe(expectedFocus);
      expect(result.commands.filter((command) => command.command.startsWith("focus"))).toEqual([]);
    } else {
      expect(
        result.commands.filter((command) => command.command.startsWith("focus")),
      ).toMatchObject([{ target: expectedFocus }]);
      expect(result.beforeCommands).not.toBe(expectedFocus);
      expect(result.focus).toBe(expectedFocus);
      expect(result.focusTimeline).toContainEqual([
        "commands",
        result.beforeCommands,
        expectedFocus,
      ]);
      expect(stable.focus).toBe(expectedFocus);
      expect(stable.focusClass).toBe(number ? "ReactEditText" : "ReactViewGroup");
      if (number) expect(stable.value).toBe("1");
      else expect(stable.radios.map((radio) => radio.checked)).toEqual([false, false]);
    }
  } finally {
    write(`${id}-${index}-send`, { action: "done" });
    write(id + "-summary", { id, title, original, trace });
  }
});
