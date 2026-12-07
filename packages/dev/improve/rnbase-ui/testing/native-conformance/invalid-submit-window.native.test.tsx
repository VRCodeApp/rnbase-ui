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

const genericKeys = process.env.RNBASE_INVALID_SUBMIT_GENERIC_KEYS === "1";
const fabric = createPopupWindowHarness({ viewFocus: genericKeys, imperativeEvents: genericKeys });
const { View, findNodeHandle } = require("react-native") as typeof import("react-native");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { Checkbox } =
  require("@rnbase-ui/react/checkbox") as typeof import("@rnbase-ui/react/checkbox");
const { Field } = require("@rnbase-ui/react/field") as typeof import("@rnbase-ui/react/field");
const { Fieldset } =
  require("@rnbase-ui/react/fieldset") as typeof import("@rnbase-ui/react/fieldset");
const { Form } = require("@rnbase-ui/react/form") as typeof import("@rnbase-ui/react/form");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { NumberField } =
  require("@rnbase-ui/react/number-field") as typeof import("@rnbase-ui/react/number-field");
const { Popover } =
  require("@rnbase-ui/react/popover") as typeof import("@rnbase-ui/react/popover");
const { Radio } = require("@rnbase-ui/react/radio") as typeof import("@rnbase-ui/react/radio");
const { RadioGroup } =
  require("@rnbase-ui/react/radio-group") as typeof import("@rnbase-ui/react/radio-group");

const { Slider } = require("@rnbase-ui/react/slider") as typeof import("@rnbase-ui/react/slider");
const cases = [
  [
    "slider-135",
    "<Slider.Thumb /> › prop: onKeyDown › forwards key events that the slider does not handle",
  ],
  ["slider-596", "<Slider.Thumb /> › prop: inputRef › can focus the input element"],
  [
    "slider-3579",
    "<Slider.Root /> › Field › prop: validate › moves focus to the range input on invalid submit",
  ],
  ["slider-disabled", "a disabled slider thumb ignores a focus request from the outside button"],
  ["slider-range", "the second inputRef focuses its own adjustable host after a click"],
  ["slider-valid", "a valid slider does not take focus on submit"],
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
    "form-96",
    "<Form /> › keeps the registration-order focus fallback stable across disconnected trees",
  ],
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
  focusIdentity?: number;
  observedHosts?: Record<number, { identity: number; attached: boolean; shown: boolean }>;
  accessibility?: Record<number, { identity: number; focused: boolean; contentInvalid: boolean }>;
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
  focusAncestors: number[];
  focusTimeline: [string, number, number][];
  childOrder?: number[];
  events: { tag: number; type: string; payload: object }[];
};

const exchange = process.env.RNBASE_INVALID_SUBMIT_EXCHANGE!;
const withhold = process.env.RNBASE_INVALID_SUBMIT_WITHHOLD_FOCUS === "1";
const surface = 1;
const portalSurfaces = [21, 11] as const;
const portalNames = ["destination-a", "destination-b"] as const;
const filter = new RegExp(process.env.RNBASE_INVALID_SUBMIT_FILTER ?? "");
const selectedCases = cases.filter(([id]) => filter.test(id));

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

beforeAll(() => write("scenarios", { ids: selectedCases.map(([id]) => id) }));
afterEach(async () => {
  await React.act(async () => {
    fabric.renderer.stopSurface(surface);
    for (const portal of portalSurfaces) {
      if (fabric.find(portal, "destination-a") || fabric.find(portal, "destination-b")) {
        fabric.renderer.stopSurface(portal);
      }
    }
  });
  fabric.reset();
});

test.each(selectedCases)("%s %s", async (id, title) => {
  const slider = id.startsWith("slider-");
  const disconnected = id === "form-96";
  const reorder = id === "form-151";
  const find = (name: string) =>
    fabric.find(surface, name) ??
    (disconnected
      ? portalSurfaces.map((portal) => fabric.find(portal, name)).find(Boolean)
      : undefined);
  write(id + "-plan", {
    invalidSubmitReplay: true,
    tracePopupFocus: true,
    reconcileChildOrder: reorder || disconnected,
  });
  const calls = { submit: jest.fn(), values: jest.fn(), clicks: jest.fn() };
  const number = id.startsWith("number-");
  const valid = id === "radios-valid" || id === "number-no-error";
  const expectedFocus = number ? "number" : id === "radios-skip-disabled" ? "b" : "a";
  const radioIDs = ["a", "b"];
  const trace: Awaited<ReturnType<typeof exchangePacket>>[] = [];
  let portalTags: (number | undefined)[] = [];
  let positions: number[] = [];
  let index = 0;
  let nodes = new Map<number, PopupWindowNode>();
  let original: Record<string, number | undefined> = {};

  async function exchangePacket(label: string, action?: string, target?: string, key?: string) {
    const prefix = `${id}-${index++}`;
    const previous = nodes;
    nodes = new Map();
    const source = projectPopupWindow(
      find("surface")!,
      nodes,
      slider
        ? ["skipKeyboardTab", "sliderThumb", "sliderContactFocus", "accessibilityValue"]
        : ["skipKeyboardTab", "textInputMode", "editorContentInvalid"],
      slider ? ["RnbaseSliderControl"] : [],
    );
    const tree = disconnected
      ? {
          tag: 0x7fffff00,
          name: "RCTView",
          props: {},
          // The Activity shares one window for focus. Keep the three Fabric trees separate,
          // with B's physical destination ahead of A's registration in the mounted layout.
          children: [
            ...[...portalNames].reverse().map((id) => projectPopupWindow(find(id)!, nodes)),
            source,
          ],
        }
      : source;
    const commands = takePopupFocusCommands(fabric, slider ? ["focusSliderThumb"] : []);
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
      key,
      target: target && tag(target),
      observeAccessibility: number ? [tag("number")] : undefined,
      observeHosts: slider && tag("thumb") != null ? [tag("thumb")] : undefined,
      orderHost: disconnected ? tree.tag : tag("order"),
      observeTags: disconnected
        ? [...portalTags, original.a, original.b]
        : tag("error")
          ? [tag("error")]
          : [],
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
      focusAncestors: frame.focusAncestors.map(name),
      beforeCommands: name(frame.beforeCommands),
      focusClass: frame.focusClass,
      ...(number && { editor: frame.accessibility?.[tag("number")!] }),
      ...(slider && {
        focusIdentity: frame.focusIdentity,
        thumb: frame.observedHosts?.[tag("thumb")!],
      }),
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
    if (slider) {
      const thumb = React.createRef<React.ComponentRef<typeof View>>();
      const forwarded = React.createRef<React.ComponentRef<typeof Slider.Thumb>>();
      const onKeyDown = jest.fn();
      const onChange = jest.fn();
      const submit = id === "slider-3579" || id === "slider-valid";
      const disabled = id === "slider-disabled";
      const range = id === "slider-range";
      const control = (
        <Slider.Root
          defaultValue={range ? [20, 50] : 50}
          onValueChange={onChange}
          disabled={disabled}
        >
          <Slider.Control testID="control">
            {range && <Slider.Thumb index={0} testID="first" />}
            <Slider.Thumb
              index={range ? 1 : undefined}
              ref={forwarded}
              inputRef={thumb}
              testID="thumb"
              onKeyDown={onKeyDown}
            />
          </Slider.Control>
        </Slider.Root>
      );
      await React.act(async () =>
        fabric.renderer.render(
          <View testID="surface">
            {submit ? (
              <Form onSubmit={() => calls.submit(true)} onFormSubmit={calls.values}>
                <Field.Root name="amount" validate={() => (id === "slider-3579" ? "error" : null)}>
                  {control}
                  <Field.Error testID="error" />
                </Field.Root>
                <Button type="submit" testID="submit" onClick={calls.clicks}>
                  Submit
                </Button>
              </Form>
            ) : (
              <>
                {control}
                <Button
                  testID="request"
                  onClick={() => {
                    calls.clicks();
                    thumb.current?.focus();
                  }}
                >
                  Focus thumb
                </Button>
              </>
            )}
          </View>,
          surface,
          null,
          true,
        ),
      );
      const handle = thumb.current;
      expect(handle).toBe(forwarded.current);
      expect(findNodeHandle(handle)).toBe(find("thumb")?.tag);
      original = { thumb: find("thumb")?.tag };
      const initial = await packet("before request");
      expect(initial.thumb).toMatchObject({
        identity: expect.any(Number),
        attached: true,
        shown: true,
      });
      expect(initial.focus).not.toBe("thumb");
      if (id === "slider-135") {
        await React.act(async () => forwarded.current!.focus());
      } else {
        await click(submit ? "submit" : "request");
        expect(calls.clicks).toHaveBeenCalledTimes(1);
      }
      const result = await packet("submit committed");
      const stable = await packet("after focus request");
      expect(result.rejectedCommands).toEqual([]);
      expect(thumb.current).toBe(handle);
      expect(find("thumb")?.props).toMatchObject({ accessibilityValue: { now: 50 } });
      if (id === "slider-valid" || disabled) {
        expect(stable.focus).not.toBe("thumb");
        if (submit) expect(calls.values).toHaveBeenCalledWith({ amount: 50 }, expect.anything());
      } else {
        expect(stable.focus).toBe("thumb");
        expect(stable.focusIdentity).toBe(initial.thumb?.identity);
        expect(result.events).toContainEqual(["thumb", "topFocus"]);
        expect(result.focusClass).toBe("ReactViewGroup");
        expect(result.commands.filter(({ command }) => command.startsWith("focus"))).toHaveLength(
          1,
        );
        if (range) {
          expect(find("first")?.props).toMatchObject({ accessibilityValue: { now: 20 } });
          expect(result.events).not.toContainEqual(["first", "topFocus"]);
        }
        if (submit) {
          expect(stable.error).toBe("error");
          expect(calls.submit).not.toHaveBeenCalled();
          expect(calls.values).not.toHaveBeenCalled();
        } else if (id === "slider-135") {
          await packet("Enter down", "key-down", undefined, "Enter");
          expect(onKeyDown).toHaveBeenCalledTimes(1);
          expect(onKeyDown.mock.lastCall?.[0].nativeEvent.key).toBe("Enter");
          await packet("Enter up", "key-up", undefined, "Enter");
          expect(onKeyDown).toHaveBeenCalledTimes(1);
        }
      }
      expect(onChange).not.toHaveBeenCalled();
      return;
    }
    if (disconnected) {
      const destinations = portalNames.map(() =>
        React.createRef<React.ComponentRef<typeof PortalHost>>(),
      );
      const controls = radioIDs.map(() =>
        React.createRef<React.ComponentRef<typeof Checkbox.Root>>(),
      );
      const submit = React.createRef<React.ComponentRef<typeof Button>>();
      await React.act(async () => {
        for (const index of [1, 0]) {
          fabric.renderer.render(
            <PortalHost ref={destinations[index]} testID={portalNames[index]} />,
            portalSurfaces[index]!,
            null,
            true,
          );
        }
      });
      const fields = (count: number) => (
        <View testID="surface">
          <Form
            onSubmit={(event) => {
              const { submitter } = event.nativeEvent as Event & { submitter?: unknown };
              calls.submit(submitter === submit.current);
            }}
            onFormSubmit={calls.values}
          >
            {radioIDs.slice(0, count).map((name, index) => (
              <Popover.Root key={name} open>
                <Popover.Portal container={destinations[index]}>
                  <Field.Root name={name}>
                    <Checkbox.Root ref={controls[index]} required testID={name} />
                  </Field.Root>
                </Popover.Portal>
              </Popover.Root>
            ))}
            <Button ref={submit} type="submit" testID="submit">
              Submit
            </Button>
          </Form>
        </View>
      );
      await React.act(async () => fabric.renderer.render(fields(1), surface, null, true));
      expect(controls[0]!.current).not.toBeNull();
      expect(controls[1]!.current).toBeNull();
      const firstTag = find("a")?.tag;
      await React.act(async () => fabric.renderer.render(fields(2), surface, null, true));
      expect(fabric.find(portalSurfaces[0], "a")?.tag).toBe(firstTag);
      expect(fabric.find(portalSurfaces[1], "b")).toBeDefined();
      expect(fabric.find(portalSurfaces[0], "b")).toBeUndefined();
      expect(fabric.find(portalSurfaces[1], "a")).toBeUndefined();
      expect(fabric.find(surface, "a")).toBeUndefined();
      expect(fabric.find(surface, "b")).toBeUndefined();
      const a = controls[0]!.current!;
      const b = controls[1]!.current!;
      expect([a.isConnected, b.isConnected]).toEqual([true, true]);
      positions = [a.compareDocumentPosition(b), b.compareDocumentPosition(a)];
      expect(positions.map((value) => value & Node.DOCUMENT_POSITION_DISCONNECTED)).toEqual([1, 1]);
      portalTags = portalNames.map((id) => find(id)?.tag);
    } else {
      await React.act(async () =>
        fabric.renderer.render(
          reorder ? <OrderedFields calls={calls} /> : <Fixture id={id} calls={calls} />,
          surface,
          null,
          true,
        ),
      );
    }
    original = Object.fromEntries(
      (number ? ["number"] : radioIDs).map((name) => [name, find(name)?.tag]),
    );
    const initial = await packet("initial", "focus-from-touch", "submit");
    expect(initial.genericKeys).toBe(genericKeys);
    expect(initial.focus).toBe("submit");
    expect(initial.error).toBe("");
    if (disconnected) {
      expect(initial.visible).toEqual([...portalNames, ...radioIDs]);
      expect(initial.childOrder).toEqual(["destination-b", "destination-a", "surface"]);
      await click("submit");
      const first = await packet("first invalid submit");
      await click("a");
      const checked = await packet("a checked once");
      await click("a");
      const unchecked = await packet("a unchecked again");
      await click("submit");
      const repeat = await packet("invalid submit after toggling a twice");
      await click("a");
      await click("submit");
      const next = await packet("invalid submit after checking a");
      await click("b");
      await click("submit");
      const valid = await packet("valid submit after checking both");

      expect(Object.fromEntries(radioIDs.map((name) => [name, find(name)?.tag]))).toEqual(original);
      expect(portalNames.map((name) => find(name)?.tag)).toEqual(portalTags);
      expect(checked.radios.map((radio) => radio.checked)).toEqual([true, false]);
      expect(unchecked.radios.map((radio) => radio.checked)).toEqual([false, false]);
      expect(next.radios.map((radio) => radio.checked)).toEqual([true, false]);
      expect([first.focus, repeat.focus, next.focus]).toEqual(["a", "a", "b"]);
      for (const [state, target, destination] of [
        [first, "a", "destination-a"],
        [repeat, "a", "destination-a"],
        [next, "b", "destination-b"],
      ] as const) {
        expect(state.visible).toEqual([...portalNames, ...radioIDs]);
        expect(
          state.focusAncestors.filter(
            (name) => name === "destination-a" || name === "destination-b",
          ),
        ).toEqual([destination]);
        expect(state.focusAncestors).not.toContain("surface");
        expect(state.focusClass).toBe("ReactViewGroup");
        expect(state.beforeCommands).not.toBe(target);
        expect(state.focusTimeline).toContainEqual(["commands", state.beforeCommands, target]);
        expect(state.events).toContainEqual([target, "topFocus"]);
        expect(state.rejectedCommands).toEqual([]);
        expect(state.submitters).toEqual([]);
        expect(state.submissions).toEqual([]);
      }
      expect(valid.radios.map((radio) => radio.checked)).toEqual([true, true]);
      expect(valid.commands.filter((command) => command.command.startsWith("focus"))).toEqual([]);
      expect(valid.submitters).toEqual([true]);
      expect(valid.submissions).toEqual([{ a: true, b: true }]);
      expect(calls.submit).toHaveBeenCalledTimes(1);
      return;
    }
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
    if (number) expect(initial.editor?.contentInvalid).toBe(false);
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
    if (number) {
      expect(stable.editor).toMatchObject({
        identity: initial.editor?.identity,
        contentInvalid: !valid,
        focused: !valid,
      });
    }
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
    write(id + "-summary", {
      id,
      title,
      original,
      ...(disconnected && { portalTags, positions }),
      trace,
    });
  }
});
