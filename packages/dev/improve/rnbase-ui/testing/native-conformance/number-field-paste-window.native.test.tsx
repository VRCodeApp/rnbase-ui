import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  type PopupWindowNode,
} from "#popup-window-fabric";

jest.setTimeout(360_000);

let viewportSize: [number, number] = [0, 0];
const fabric = createPopupWindowHarness({
  getBoundingClientRect: () => [0, 0, 240, 48],
  getInnerSize: () => viewportSize,
});
const { TextInput, View } = require("react-native") as typeof import("react-native");
const { Field } = require("@rnbase-ui/react/field") as typeof import("@rnbase-ui/react/field");
const { NumberField } =
  require("@rnbase-ui/react/number-field") as typeof import("@rnbase-ui/react/number-field");

const exchange = process.env.RNBASE_NUMBER_FIELD_PASTE_EXCHANGE;
const legacy = process.env.RNBASE_NUMBER_FIELD_PASTE_LEGACY === "true";
const pointerEvents = process.env.RNBASE_NUMBER_FIELD_PASTE_POINTER_EVENTS !== "false";
const scripts = [
  ["2686-Persian", "۱۲۳"],
  ["2686-Arabic-Indic", "١٢٣"],
  ["2686-fullwidth", "１２３"],
  ["2686-Han", "一二三"],
] as const;
type WheelTrial = {
  initial: number;
  // Android's vertical axis is positive for an upward notch. Null means no change.
  motions: [verticalAxis: number, nextValue: number | null][];
  disabled?: boolean;
  readOnly?: boolean;
  optOut?: boolean;
  unfocused?: boolean;
  modifier?: "Shift" | "Control";
};
const wheelTrials: Record<string, WheelTrial | undefined> = {
  "307-wheel-reason": { initial: 4, motions: [[100, 5]] },
  "1412-wheel-disabled": { initial: 5, disabled: true, motions: [[-1, null]] },
  "1421-wheel-read-only": { initial: 5, readOnly: true, motions: [[-1, null]] },
  "1435-wheel-both-directions": {
    initial: 5,
    motions: [
      [-1, 4],
      [1, 5],
    ],
  },
  "1445-wheel-opt-out": {
    initial: 5,
    optOut: true,
    motions: [
      [-1, null],
      [5, null],
    ],
  },
  "1455-wheel-control": { initial: 5, modifier: "Control", motions: [[-1, null]] },
  "1465-wheel-unfocused": { initial: 5, unfocused: true, motions: [[-1, null]] },
  "1541-wheel-large-step": { initial: 0, modifier: "Shift", motions: [[1, 10]] },
};
const scenarios = [
  ...scripts.map(([id]) => id),
  ...Object.keys(wheelTrials),
  "1558-wheel-commit",
  "1590-wheel-maximum",
  "1612-wheel-after-paste",
  "288-scrub-after-paste",
  "2705-invalid",
  "2952-invalid",
  "2965-read-only",
  "938-read-only",
  "938-enabled",
  "938-disabled",
  "2976-at-caret",
  "2989-selection",
  "3000-caret",
  "352-composition",
  "ime-same-glyphs",
  "app-same-glyphs",
  "consecutive-sources",
  "max-length-rejected-then-key",
  "identical-paste-then-key",
  "empty-paste-then-key",
  "veto",
  "stock-outside",
].filter((id) => new RegExp(process.env.RNBASE_NUMBER_FIELD_PASTE_FILTER ?? ".").test(id));

const startingValues: Record<string, number> = {
  "1558-wheel-commit": 5,
  "1590-wheel-maximum": 5,
  "1612-wheel-after-paste": 10,
  "288-scrub-after-paste": 10,
  "2705-invalid": 12,
  "2952-invalid": 1,
  "2965-read-only": 1,
  "2976-at-caret": 123,
  "2989-selection": 123,
  "3000-caret": 123,
};

type Range = [number, number];
type Event = { tag: number; type: string; payload: Record<string, unknown> };
type Frame = {
  focus: number;
  editorClass: string;
  editorIdentity: number;
  viewportSize: [number, number];
  handled: boolean;
  contentMimeTypes: string[] | null;
  text: string;
  selection: Range;
  activityKeys: [action: number, code: number, source: number, handled: boolean][];
  events: Event[];
};
type Options = {
  text?: string;
  selection?: Range;
  code?: number;
  target?: string;
  verticalAxis?: number;
  deltaX?: number;
  modifier?: WheelTrial["modifier"];
};

function write(name: string, value: unknown) {
  const file = join(exchange!, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}

async function read(name: string, timeout: number): Promise<Frame> {
  const file = join(exchange!, name + ".json");
  const deadline = Date.now() + timeout;
  while (!existsSync(file) && Date.now() < deadline) {
    await React.act(async () => new Promise((resolve) => setTimeout(resolve, 10)));
  }
  if (!existsSync(file)) throw new Error(`Android did not respond to ${name}`);
  return JSON.parse(readFileSync(file, "utf8"));
}

const surface = 1;
const find = (id: string) => fabric.find(surface, id)!;
const commandsToProject = new Set(["focus", "blur", "setTextAndSelection", "focusReadOnlyInput"]);

beforeAll(() => {
  if (exchange) {
    write("scenarios", {
      ids: scenarios,
      pointerEvents,
    });
  }
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

(exchange ? test : test.skip).each(scenarios)("%s through the Android editor", async (id) => {
  const script = scripts.find(([scenario]) => id === scenario)?.[1];
  const outside = id === "stock-outside";
  const editorRef = React.createRef<React.ComponentRef<typeof TextInput>>();
  const wheelTrial = wheelTrials[id];
  const readOnly = id === "2965-read-only" || Boolean(wheelTrial?.readOnly);
  const wheelCase = id.includes("-wheel-");
  const initial =
    id === "352-composition" ? null : (wheelTrial?.initial ?? startingValues[id] ?? 0);
  const initialText = initial === null ? "" : String(initial);
  const changes: [number | null, string][] = [];
  const commits: [number | null, string][] = [];
  const consumerChanges: { text: string; eventCount: number }[] = [];
  const attempts: Frame[] = [];
  const fieldFocusEvents: string[] = [];
  const renderedValues: (number | null)[] = [];
  let renderedValue: number | null = initial;
  const paste = legacy || readOnly || outside ? "input-change" : "input-paste";
  let step = 0;
  let nodes = new Map<number, PopupWindowNode>();
  let editorTag: number;

  async function packet(action: string, options: Options = {}) {
    const prefix = id + "-" + step++;
    const previous = nodes;
    nodes = new Map();
    const tree = projectPopupWindow(
      find("surface"),
      nodes,
      [
        "maxLength",
        "keyboardType",
        "onSelectionChange",
        "textInputMode",
        "readOnlyText",
        "numberFieldPaste",
      ],
      ["RnbaseNumberFieldWheel"],
    );
    const commands = fabric.dispatchCommand.mock.calls
      .filter(([node, name]) => nodes.has(node.tag) && commandsToProject.has(name))
      .map(([node, name, args]) => ({ tag: node.tag, name, args }));
    fabric.dispatchCommand.mockClear();
    editorTag = find(outside ? "stock" : "input").tag;
    write(prefix + "-send", {
      tree,
      commands,
      action,
      ...options,
      input: editorTag,
      target: options.target ? find(options.target).tag : undefined,
    });
    const frame = await read(prefix + "-receive", step === 1 ? 300_000 : 45_000);
    viewportSize = frame.viewportSize;
    attempts.push(frame);
    await fabric.dispatchBatch(
      frame.events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag) ?? previous.get(tag);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    renderedValues.push(renderedValue);
    return frame;
  }

  function expectEdit(frame: Frame, text: string, clipboard: boolean) {
    const edits = frame.events.filter(
      (event) => event.type === "topChange" && event.tag === editorTag,
    );
    expect(edits).toEqual([
      expect.objectContaining({ payload: expect.objectContaining({ text }) }),
    ]);
    const markers = frame.events.filter((event) => event.type === "topNumberFieldPaste");
    if (clipboard && !legacy && !outside) {
      expect(markers).toEqual([
        {
          type: "topNumberFieldPaste",
          tag: editorTag,
          payload: expect.objectContaining({
            target: editorTag,
            complete: false,
            eventCount: expect.any(Number),
          }),
        },
        {
          type: "topNumberFieldPaste",
          tag: editorTag,
          payload: expect.objectContaining({
            target: editorTag,
            complete: true,
            eventCount: edits[0].payload.eventCount,
          }),
        },
      ]);
      expect(frame.events.indexOf(markers[0])).toBeLessThan(frame.events.indexOf(edits[0]));
      expect(frame.events.indexOf(edits[0])).toBeLessThan(frame.events.indexOf(markers[1]));
    } else {
      expect(markers).toEqual([]);
    }
  }

  async function typeFour() {
    const down = await packet("key-down", { code: 11 });
    await packet("key-up");
    expect(down.activityKeys).toEqual([[0, 11, 257, true]]);
    return down;
  }

  async function checkFieldFocus() {
    const locked = id === "938-read-only";
    const disabled = id === "938-disabled";
    await React.act(async () =>
      fabric.renderer.render(
        <View testID="surface">
          <View testID="outside" focusable />
          <Field.Root>
            <NumberField.Root
              readOnly={locked}
              disabled={disabled}
              onValueChange={(value, details) => changes.push([value, details.reason])}
            >
              <NumberField.Input
                testID="input"
                ref={editorRef}
                onFocus={() => fieldFocusEvents.push("focus")}
                onBlur={() => fieldFocusEvents.push("blur")}
                style={({ focused }) => ({ opacity: focused ? 1 : 0.75 })}
              />
            </NumberField.Root>
          </Field.Root>
        </View>,
        surface,
        null,
        true,
      ),
    );
    const input = find("input").tag;
    const initial = await packet("focus", { target: "outside" });
    const opacity = () => (find("input").props as { opacity?: number }).opacity;
    expect(initial.focus).toBe(find("outside").tag);
    expect(opacity()).toBe(0.75);
    const openingEvents = fieldFocusEvents.length;
    const sinceSetup = () => fieldFocusEvents.slice(openingEvents);

    await React.act(async () => editorRef.current!.focus());
    await packet("");
    const focused = await packet("");
    expect(focused.editorIdentity).toBe(initial.editorIdentity);
    expect(focused.editorClass).toBe("ReactEditText");
    expect(focused.focus).toBe(disabled ? find("outside").tag : input);
    expect(sinceSetup()).toEqual(disabled ? [] : ["focus"]);
    expect(opacity()).toBe(disabled ? 0.75 : 1);
    if (!disabled) {
      await React.act(async () => editorRef.current!.blur());
      await packet("");
      expect((await packet("")).focus).not.toBe(input);
      expect(sinceSetup()).toEqual(["focus", "blur"]);
      expect(opacity()).toBe(0.75);
    }

    await packet("mouse-down", { target: "input" });
    const up = await packet("mouse-up");
    if (!disabled) {
      expect(up.events).toContainEqual(
        expect.objectContaining({ tag: input, type: "topTouchEnd" }),
      );
    }
    const clicked = await packet("");
    expect(clicked.editorIdentity).toBe(initial.editorIdentity);
    if (disabled) {
      expect(clicked.focus).not.toBe(input);
      expect(sinceSetup()).toEqual([]);
    } else {
      expect(clicked.focus).toBe(input);
      expect(sinceSetup()).toEqual(["focus", "blur", "focus"]);
    }
    expect(opacity()).toBe(disabled ? 0.75 : 1);
    await packet("key-down", { code: 11 });
    await packet("key-up");
    const afterKey = await packet("");
    expect(afterKey.text).toBe(locked || disabled ? "" : "4");
    expect(changes).toEqual(locked || disabled ? [] : [[4, "input-change"]]);
  }

  try {
    if (id.startsWith("938-")) {
      await checkFieldFocus();
      return;
    }
    await React.act(async () =>
      fabric.renderer.render(
        <View testID="surface">
          <View testID="outside" focusable />
          <TextInput testID="stock" defaultValue="0" />
          <NumberField.Root
            defaultValue={initial ?? undefined}
            allowWheelScrub={wheelCase && !wheelTrial?.optOut}
            disabled={wheelTrial?.disabled}
            largeStep={wheelTrial?.modifier === "Shift" ? 10 : undefined}
            max={id === "1590-wheel-maximum" ? 5 : undefined}
            readOnly={readOnly}
            render={(props, state) => {
              renderedValue = state.value;
              return <View {...props} />;
            }}
            onValueChange={(value, details) => {
              changes.push([value, details.reason]);
              if (id === "veto" && value === 123) details.cancel();
            }}
            onValueCommitted={(value, details) => commits.push([value, details.reason])}
          >
            <NumberField.Input
              testID="input"
              ref={editorRef}
              maxLength={id === "max-length-rejected-then-key" ? 1 : undefined}
              onChange={({ nativeEvent: { text, eventCount } }) =>
                consumerChanges.push({ text, eventCount })
              }
            />
            {id === "288-scrub-after-paste" && (
              <NumberField.ScrubArea testID="scrub">
                <NumberField.ScrubAreaCursor />
              </NumberField.ScrubArea>
            )}
          </NumberField.Root>
        </View>,
        surface,
        null,
        true,
      ),
    );

    const editor = outside ? "stock" : "input";
    if (readOnly) await React.act(async () => editorRef.current!.focus());
    const focusTarget = wheelTrial?.disabled || wheelTrial?.unfocused ? "outside" : editor;
    const focused = await packet(readOnly ? "" : "focus", { target: focusTarget });
    expect(focused).toMatchObject({
      focus: find(focusTarget).tag,
      editorClass: "ReactEditText",
      text: initialText,
    });

    if (id === "288-scrub-after-paste") {
      const originalEditor = focused.editorIdentity;
      expect(await packet("select-all")).toMatchObject({ text: "10", selection: [0, 2] });
      expectEdit(await packet("paste", { text: "20" }), "20", true);
      expect(await packet("")).toMatchObject({ editorIdentity: originalEditor, text: "20" });
      expect(changes).toEqual([[20, paste]]);
      expect(renderedValue).toBe(20);

      const down = await packet("mouse-down", { target: "scrub" });
      const scrub = find("scrub").tag;
      const start = down.events.find(({ tag, type }) => tag === scrub && type === "topTouchStart");
      expect(start?.payload.pageX).toEqual(expect.any(Number));
      const move = await packet("mouse-move", { deltaX: 2 });
      expect(move.events).toContainEqual(
        expect.objectContaining({
          tag: scrub,
          type: "topTouchMove",
          payload: expect.objectContaining({
            pageX: Number(start!.payload.pageX) + 2,
            pageY: start!.payload.pageY,
          }),
        }),
      );
      const moves = move.events.filter(({ type }) => type === "topPointerMove");
      expect(moves).toEqual(
        pointerEvents
          ? [
              expect.objectContaining({
                tag: scrub,
                payload: expect.objectContaining({ pointerType: "mouse", buttons: 1 }),
              }),
            ]
          : [],
      );
      expect(await packet("")).toMatchObject({ editorIdentity: originalEditor, text: "22" });
      expect(changes).toEqual([
        [20, paste],
        [22, "scrub"],
      ]);
      expect(renderedValue).toBe(22);
      await packet("mouse-up");
      expect(commits).toEqual([[22, "scrub"]]);
      return;
    }

    if (wheelTrial) {
      const expectedChanges: [number, string][] = [];
      let display = initialText;
      for (const [verticalAxis, nextValue] of wheelTrial.motions) {
        const motion = await packet("wheel", { verticalAxis, modifier: wheelTrial.modifier });
        const registrations = [...nodes.values()].filter(
          (node) => node.name === "RnbaseNumberFieldWheel",
        );
        expect(registrations.map((node) => node.props)).toEqual(
          wheelTrial.disabled || wheelTrial.readOnly || wheelTrial.optOut
            ? []
            : [expect.objectContaining({ inputTag: editorTag! })],
        );
        const events = motion.events.filter(({ type }) => type === "topNumberFieldWheel");
        if (nextValue === null) {
          expect(motion.handled).toBe(false);
          expect(events).toEqual([]);
        } else {
          expect(motion.handled).toBe(true);
          expect(events.map(({ payload }) => payload)).toEqual([
            expect.objectContaining({
              inputTag: editorTag!,
              deltaY: -verticalAxis,
              direction: Math.sign(verticalAxis),
              shiftKey: wheelTrial.modifier === "Shift",
              defaultPrevented: true,
            }),
          ]);
          expectedChanges.push([nextValue, "wheel"]);
          display = String(nextValue);
        }
        expect(await packet("")).toMatchObject({ text: display, focus: find(focusTarget).tag });
        expect(changes).toEqual(expectedChanges);
        expect(commits).toEqual(expectedChanges);
      }
      return;
    }
    if (wheelCase) {
      const turnWheel = async (verticalAxis: number) => {
        const result = await packet("wheel", { verticalAxis });
        expect(result).toMatchObject({ handled: true, focus: editorTag! });
        expect(result.events.filter(({ type }) => type === "topNumberFieldWheel")).toEqual([
          expect.objectContaining({
            payload: expect.objectContaining({
              inputTag: editorTag!,
              direction: verticalAxis,
              deltaY: -verticalAxis,
            }),
          }),
        ]);
        return packet("");
      };
      if (id === "1612-wheel-after-paste") {
        expect(await packet("select-all")).toMatchObject({ selection: [0, 2] });
        expectEdit(await packet("paste", { text: "20" }), "20", true);
        expect(await packet("")).toMatchObject({ text: "20", focus: editorTag! });
        expect(changes).toEqual([[20, paste]]);
        expect(await turnWheel(1)).toMatchObject({ text: "21", focus: editorTag! });
        expect(changes).toEqual([
          [20, paste],
          [21, "wheel"],
        ]);
        expect(commits).toEqual([[21, "wheel"]]);
      } else if (id === "1590-wheel-maximum") {
        expect(await turnWheel(1)).toMatchObject({ text: "5" });
        expect(changes).toEqual([]);
        expect(commits).toEqual([]);
      } else {
        expect(await turnWheel(-1)).toMatchObject({ text: "4" });
        expect(changes).toEqual([[4, "wheel"]]);
        expect(commits).toEqual(changes);
        expect(await turnWheel(1)).toMatchObject({ text: "5" });
        expect(changes).toEqual([
          [4, "wheel"],
          [5, "wheel"],
        ]);
        expect(commits).toEqual(changes);
        await packet("focus", { target: "outside" });
        expect(commits).toEqual([
          [4, "wheel"],
          [5, "wheel"],
        ]);
      }
      return;
    }

    if (id === "352-composition") {
      await packet("composing", { text: "n" });
      await packet("composing", { text: "ni" });
      await packet("finish-composing");
      expect(changes).toEqual([]);
      expect(commits).toEqual([]);
      await packet("select-all");
      expectEdit(await packet("ime", { text: "一" }), "一", false);
      expect(changes).toEqual([[1, "input-change"]]);
      expect(commits).toEqual([]);
      await packet("focus", { target: "outside" });
      expect(commits).toEqual([[1, "input-blur"]]);
      return;
    }

    const range: Range =
      id === "2976-at-caret"
        ? [3, 3]
        : id === "2989-selection" || id === "3000-caret"
          ? [1, 2]
          : id === "max-length-rejected-then-key" || id === "empty-paste-then-key"
            ? [1, 1]
            : [0, initialText.length];
    const selected = await packet(
      range[0] === 0 && range[1] === initialText.length ? "select-all" : "select",
      { selection: range },
    );
    expect(selected).toMatchObject({ text: initialText, focus: editorTag!, selection: range });

    if (id.endsWith("then-key")) {
      const result = await packet("paste", {
        text: id === "empty-paste-then-key" ? "" : id === "identical-paste-then-key" ? "0" : "4",
      });
      expect(result).toMatchObject({ handled: true, text: "0" });
      expect(
        result.events.filter(({ type }) => type === "topNumberFieldPaste" || type === "topChange"),
      ).toEqual([]);
      expect(changes).toEqual([]);
      await packet("select-all");
      expectEdit(await typeFour(), "4", false);
      expect(await packet("")).toMatchObject({ text: "4", selection: [1, 1] });
      expect(changes).toEqual([[4, "input-change"]]);
      return;
    }

    const action =
      id === "ime-same-glyphs" ? "ime" : id === "app-same-glyphs" ? "app-content" : "paste";
    const invalid = id.endsWith("invalid");
    const input = invalid
      ? "abc"
      : id === "2976-at-caret"
        ? "5"
        : /^29(65|89)|^3000/.test(id)
          ? "9"
          : (script ?? "۱۲۳");
    const expected = id === "2976-at-caret" ? "1235" : /^(2989|3000)/.test(id) ? "193" : input;
    const received = await packet(action, { text: input });
    const settled = await packet("");

    if (readOnly) {
      expect(settled).toMatchObject({ text: "1", focus: editorTag! });
      expect(changes).toEqual([]);
      expect(
        received.events.filter(
          ({ type }) => type === "topNumberFieldPaste" || type === "topChange",
        ),
      ).toEqual([]);
    } else {
      expect(received).toMatchObject({ handled: true, text: expected, focus: editorTag! });
      expect(settled).toMatchObject({
        text: invalid ? initialText : expected,
        focus: editorTag!,
        ...(!invalid && { selection: [range[0] + input.length, range[0] + input.length] }),
      });
      expect(changes).toEqual(
        invalid || outside
          ? []
          : [
              [
                expected === input ? 123 : Number(expected),
                action === "paste" ? paste : "input-change",
              ],
            ],
      );
      expect(renderedValue).toBe(
        invalid || outside || id === "veto" ? initial : expected === input ? 123 : Number(expected),
      );
      expectEdit(received, expected, action === "paste");
      expect(consumerChanges).toEqual(
        outside
          ? []
          : [
              {
                text: expected,
                eventCount: received.events.find(({ type }) => type === "topChange")?.payload
                  .eventCount,
              },
            ],
      );
    }
    expect(commits).toEqual([]);

    if (id === "veto" || id === "consecutive-sources") {
      await packet("select-all");
      expectEdit(await typeFour(), "4", false);
      expect(changes).toEqual([
        [123, paste],
        [4, "input-change"],
      ]);
      expect(renderedValue).toBe(4);
    }
    if (id === "veto") {
      await packet("focus", { target: "outside" });
      expect(commits).toEqual([[4, "input-blur"]]);
    }
  } finally {
    write(id + "-" + step + "-send", { action: "done" });
    write(id + "-trace", {
      id,
      legacy,
      changes,
      commits,
      consumerChanges,
      renderedValues,
      attempts,
      ...(id.startsWith("938-") && { fieldFocusEvents }),
    });
  }
});
