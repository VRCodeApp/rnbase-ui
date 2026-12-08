import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  type PopupWindowNode,
} from "#popup-window-fabric";

jest.setTimeout(360_000);

const fabric = createPopupWindowHarness({});
const { Pressable, Text, View } = require("react-native") as typeof import("react-native");
const { OTPField } =
  require("@rnbase-ui/react/otp-field") as typeof import("@rnbase-ui/react/otp-field");
const { Field } = require("@rnbase-ui/react/field") as typeof import("@rnbase-ui/react/field");
const exchange = process.env.RNBASE_OTP_EDITOR_EXCHANGE;
const genericKeys = process.env.RNBASE_OTP_EDITOR_GENERIC_KEYS === "true";
const legacyBatchBridge = Boolean(process.env.RNBASE_OTP_LEGACY_BATCH_BRIDGE);
const pasteFallback = Boolean(process.env.RNBASE_OTP_PASTE_FALLBACK);
const filter = new RegExp(process.env.RNBASE_OTP_EDITOR_FILTER ?? ".");
const surface = 1;
const find = (id: string) => fabric.find(surface, id)!;
const editorProps = [
  "keyboardType",
  "onResponderGrant",
  "onSelectionChange",
  "onKeyPress",
  "textInputMode",
  "readOnlyText",
  "otpComposition",
  "otpBatchBackspace",
  "otpPaste",
  "deferReleaseFocus",
  "compositeEndpointTags",
  "compositeTabOrientation",
  "compositeTabStop",
];
const allSlots = [0, 1, 2, 3, 4, 5];
const slot = (index: number) => `slot-${index}`;
const shiftLeft = 0x41; // Android META_SHIFT_ON | META_SHIFT_LEFT_ON.
const accessibilityAction = {
  focus: 1,
  accessibilityFocus: 64,
  clearAccessibilityFocus: 128,
  paste: 32768,
  setText: 2097152,
} as const;
const keyCodes = {
  ArrowRight: 22,
  ArrowUp: 19,
  ArrowDown: 20,
  Home: 122,
  End: 123,
  Backspace: 67,
  Delete: 112,
  Tab: 61,
  Enter: 66,
  "1": 8,
  "8": 15,
  "9": 16,
} as const;
type Key = keyof typeof keyCodes;
type Editor = React.ComponentRef<typeof OTPField.Input>;
type EditorState = {
  text: string;
  selection: [number, number];
  identity: number;
  enabled: boolean;
  hasKeyListener: boolean;
  receivesContent: boolean;
  composingSpan: [number, number];
  accessibility?: {
    enabled: boolean;
    focusable: boolean;
    focused: boolean;
    accessibilityFocused: boolean;
    editable: boolean;
    name?: string;
    text?: string;
    actions: number[];
  };
};
type NativeEvent = { tag: number; type: string; payload: Record<string, unknown> };
type Android = {
  before: number;
  focus: number;
  forward: number[];
  editors: Record<number, EditorState>;
  events: NativeEvent[];
  key?: { action: number; code: number; source: number; target: number };
  contentSource?: number;
  clipboardText?: string;
  accepted?: boolean;
  connection?: boolean;
};
type Settings = {
  ids?: number[];
  initial?: string;
  controlled?: boolean;
  readOnly?: boolean;
  disabled?: boolean;
  veto?: "focus" | "blur" | "key" | "soft-key" | "value";
  vetoPress?: boolean;
  autoClear?: boolean;
  validationType?: "numeric" | "alphanumeric";
  normalizeValue?: (value: string) => string;
  coldPaste?: boolean;
  observeAccessibility?: boolean;
};

function mount(settings: Settings) {
  let setValue: React.Dispatch<React.SetStateAction<string>>;
  let setIds: React.Dispatch<React.SetStateAction<number[]>>;
  const editors = new Map<number, Editor>();
  const refCallbacks = new Map<number, React.RefCallback<Editor>>();
  const changes: [string, string][] = [];
  const completes: [string, string][] = [];
  const invalids: [string, string][] = [];
  const callbackOrder: string[] = [];
  const vetoes: string[] = [];
  const presses: { slot: number; canceled: boolean }[] = [];
  const lifecycle: [phase: string, slot?: number, target?: number][] = [];
  let clicks = 0;

  function Fixture() {
    const [value, updateValue] = React.useState(settings.initial ?? "");
    const [ids, updateIds] = React.useState(settings.ids ?? allSlots);
    setValue = updateValue;
    setIds = updateIds;
    return (
      <View testID="surface">
        <Pressable testID="before" accessibilityRole="button" onPress={() => {}}>
          <Text>Before</Text>
        </Pressable>
        <Field.Root testID="field" style={({ focused }) => ({ borderTopWidth: focused ? 2 : 0 })}>
          <OTPField.Root
            testID="otp"
            length={ids.length}
            validationType={settings.validationType}
            normalizeValue={settings.normalizeValue}
            readOnly={settings.readOnly}
            disabled={settings.disabled}
            {...(settings.controlled ? { value } : { defaultValue: settings.initial })}
            style={({ focused, readOnly, disabled }) => ({
              borderTopWidth: focused ? 2 : 0,
              ...(settings.observeAccessibility && {
                borderBottomWidth: readOnly ? 3 : 0,
                opacity: disabled ? 0.5 : 1,
              }),
            })}
            onValueChange={(next, details) => {
              if (settings.observeAccessibility) lifecycle.push(["change"]);
              callbackOrder.push("change");
              changes.push([next, details.reason]);
              if (settings.veto === "value") details.cancel();
              else if (settings.controlled) updateValue(next);
            }}
            onValueComplete={(next, details) => {
              if (settings.observeAccessibility) lifecycle.push(["complete"]);
              callbackOrder.push("complete");
              completes.push([next, details.reason]);
              if (settings.autoClear) setTimeout(() => updateValue(""), 300);
            }}
            onValueInvalid={(next, details) => {
              if (settings.observeAccessibility) lifecycle.push(["invalid"]);
              callbackOrder.push("invalid");
              invalids.push([next, details.reason]);
            }}
          >
            {ids.map((id) => {
              // An external update changes each public callback ref while preserving keyed hosts.
              const ref: React.RefCallback<Editor> = (editor) => {
                if (editor) editors.set(id, editor);
                else editors.delete(id);
              };
              refCallbacks.set(id, ref);
              return (
                <OTPField.Input
                  key={id}
                  ref={ref}
                  testID={slot(id)}
                  showSoftInputOnFocus={false}
                  accessibilityLabel={
                    settings.observeAccessibility && settings.initial
                      ? `Digit ${id + 1}`
                      : undefined
                  }
                  onFocus={(event) => {
                    if (settings.observeAccessibility)
                      lifecycle.push(["focus", id, event.nativeEvent.target]);
                    if (settings.veto === "focus") {
                      vetoes.push("focus");
                      event.preventDefault();
                    }
                  }}
                  onBlur={(event) => {
                    if (settings.observeAccessibility)
                      lifecycle.push(["blur", id, event.nativeEvent.target]);
                    if (settings.veto === "blur") {
                      vetoes.push("blur");
                      event.preventDefault();
                    }
                  }}
                  onKeyDown={(event) => {
                    if (settings.veto === "key" && event.nativeEvent.key === "Backspace") {
                      vetoes.push("Backspace");
                      event.preventDefault();
                    }
                  }}
                  onKeyPress={
                    settings.veto === "soft-key"
                      ? (event) => {
                          if (event.nativeEvent.key === "Backspace") {
                            vetoes.push("soft Backspace");
                            event.preventBaseUIHandler();
                          }
                        }
                      : undefined
                  }
                  onPressIn={(event) => {
                    if (settings.vetoPress) event.preventDefault();
                    presses.push({ slot: id, canceled: event.isDefaultPrevented() });
                  }}
                />
              );
            })}
          </OTPField.Root>
        </Field.Root>
        <Pressable
          testID="next"
          accessibilityRole="button"
          onPress={() => {
            clicks++;
            if (settings.controlled) updateValue("");
          }}
        >
          <Text>{settings.controlled ? "Clear" : "Next"}</Text>
        </Pressable>
      </View>
    );
  }

  return {
    Fixture,
    editors,
    refCallbacks,
    changes,
    completes,
    invalids,
    callbackOrder,
    vetoes,
    presses,
    lifecycle,
    clicks: () => clicks,
    async setValue(value: string, ids?: number[]) {
      const warn = console.warn;
      const expectedWarning =
        ids &&
        jest.spyOn(console, "warn").mockImplementation((message, ...args) => {
          if (!String(message).includes("<OTPField.Root> `length` must match"))
            warn(message, ...args);
        });
      try {
        await React.act(async () => {
          setValue(value);
          if (ids) setIds(ids);
        });
      } finally {
        expectedWarning?.mockRestore();
      }
    },
  };
}

function write(name: string, data: unknown) {
  const file = join(exchange!, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(data));
  renameSync(file + ".tmp", file);
}

async function run(
  id: string,
  title: string,
  settings: Settings,
  check: (fixture: Awaited<ReturnType<typeof start>>) => Promise<void>,
) {
  const fixture = await start(id, settings);
  try {
    await check(fixture);
  } finally {
    fixture.finish(title);
  }
}

async function start(id: string, settings: Settings) {
  const mountData = mount(settings);
  const { Fixture, editors, changes, completes, vetoes } = mountData;
  let step = 0;
  const observedEditors = new Set<number>();
  const evidence: unknown[] = [];
  await React.act(async () => fabric.renderer.render(<Fixture />, surface, null, true));

  async function packet(
    action: string,
    extras: {
      target?: number;
      key?: Key;
      modifiers?: number;
      text?: string;
      caret?: number;
      observeContent?: boolean;
      operation?: number;
    } = {},
  ): Promise<Android> {
    const prefix = `${id}-${step++}`;
    const nodes = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(find("surface"), nodes, [
      ...(settings.coldPaste ? editorProps.filter((prop) => prop !== "otpPaste") : editorProps),
      ...(settings.observeAccessibility ? ["accessibilityLabel"] : []),
    ]);
    for (const { name, tag } of nodes.values()) {
      if (name === "AndroidTextInput") observedEditors.add(tag);
    }
    const commands = fabric.dispatchCommand.mock.calls
      .filter(([, name]) =>
        ["focus", "blur", "setTextAndSelection", "focusReadOnlyInput"].includes(name),
      )
      .map(([node, name, args]) => ({ tag: node.tag, name, args }));
    fabric.dispatchCommand.mockClear();
    write(prefix + "-send", {
      action,
      ...extras,
      commands,
      tree,
      editors: [...observedEditors],
      observeAccessibility: settings.observeAccessibility,
    });
    const file = join(exchange!, prefix + "-receive.json");
    const deadline = Date.now() + (step === 1 ? 300_000 : 45_000);
    while (!existsSync(file) && Date.now() < deadline) await wait(10);
    if (!existsSync(file)) throw new Error(`Android did not respond to ${prefix}`);
    const reply = JSON.parse(readFileSync(file, "utf8")) as Android;
    await fabric.dispatchBatch(
      reply.events.flatMap(({ tag, type, payload }) => {
        const node = nodes.get(tag);
        return node ? [{ node, type, payload }] : [];
      }),
    );
    evidence.push({
      action,
      ...extras,
      commands,
      reply,
      changes: changes.slice(),
      completes: completes.slice(),
      invalids: mountData.invalids.slice(),
      callbackOrder: mountData.callbackOrder.slice(),
      vetoes: vetoes.slice(),
      presses: mountData.presses.slice(),
      ...focusedState(),
      ...(settings.observeAccessibility && {
        publicState: publicState(),
        lifecycle: mountData.lifecycle.slice(),
      }),
    });
    return reply;
  }

  const tag = (id: number | string) => find(typeof id === "number" ? slot(id) : id).tag;
  const focusedState = () => ({
    otpFocused: find("otp").props?.borderTopWidth === 2,
    fieldFocused: find("field").props?.borderTopWidth === 2,
  });
  const publicState = () => ({
    ...focusedState(),
    readOnly: find("otp").props?.borderBottomWidth === 3,
    disabled: find("otp").props?.opacity === 0.5,
  });
  const settle = async () => {
    await packet("settle");
    return packet("settle");
  };
  return {
    ...mountData,
    tag,
    packet,
    focusedState,
    publicState,
    settle,
    accessibility(operation: keyof typeof accessibilityAction, id = 0, text?: string) {
      return packet("probe-accessibility", {
        target: tag(id),
        operation: accessibilityAction[operation],
        text,
      });
    },
    async mouse(phase: "down" | "up", id: number) {
      const reply = await packet(`mouse-${phase}`, { target: tag(id) });
      expect(reply.events).toContainEqual(
        expect.objectContaining({
          tag: tag(id),
          type: phase === "down" ? "topPointerDown" : "topPointerUp",
          payload: expect.objectContaining({ pointerType: "mouse", button: 0 }),
        }),
      );
      return { reply, settled: await settle() };
    },
    async focus(id: number | string, viaRef = false) {
      if (typeof id === "number" && viaRef) {
        await React.act(async () => editors.get(id)!.focus());
      } else {
        await packet("focus", { target: tag(id) });
      }
      return settle();
    },
    async key(key: Key, from: number | string, modifiers = 0, observeContent = false) {
      const down = await packet("down", { key, modifiers, observeContent });
      const up = await packet("up", { key, observeContent });
      const settled = await settle();
      expect(down.key).toEqual({ action: 0, code: keyCodes[key], source: 257, target: tag(from) });
      expect(up.key).toMatchObject({ action: 1, code: keyCodes[key], source: 257 });
      return { down, up, settled };
    },
    expectFocus(reply: Android, id: number | string, selection?: [number, number]) {
      expect(reply.focus).toBe(tag(id));
      if (selection) expect(reply.editors[tag(id)]!.selection).toEqual(selection);
    },
    expectValues(reply: Android, values: string, ids = settings.ids ?? allSlots) {
      expect(Object.keys(reply.editors)).toHaveLength(ids.length);
      expect(ids.map((id) => reply.editors[tag(id)]!.text)).toEqual(
        ids.map((_, index) => values[index] ?? ""),
      );
    },
    expectTabStop(reply: Android, id: number) {
      expect(reply.forward.filter((tag) => reply.editors[tag])).toEqual([tag(id)]);
    },
    finish(title: string) {
      write(`${id}-${step}-send`, { action: "done" });
      write(`${id}-summary`, { id, title, genericKeys, evidence });
    },
  };
}

const input = "<OTPField.Input />";
const root = "<OTPField.Root />";
const external = `${root} › interactions › external value changes`;
const focusState = `${root} › [data-focused] without a blur event`;
const composingTitle = `${input} › ignores keyboard commands while a composition is buffered`;
type WindowCase = [string, string, Settings, Parameters<typeof run>[3]];
type OtpWindow = Awaited<ReturnType<typeof start>>;
const androidCompositionSlots: Settings = { ids: [0, 1, 2], validationType: "alphanumeric" };

const readOnlyFocusCases: WindowCase[] = [
  [
    "root-769",
    `${root} › prop: readOnly › tracks focus state when a readonly slot receives focus`,
    { readOnly: true, observeAccessibility: true },
    async (f) => {
      const outside = await f.focus("before");
      const first = f.tag(0);
      const callbacksBefore = f.lifecycle.length;
      f.expectFocus(outside, "before");
      expect(f.publicState()).toEqual({
        otpFocused: false,
        fieldFocused: false,
        readOnly: true,
        disabled: false,
      });

      const entered = await f.focus(0, true);
      f.expectFocus(entered, 0, [0, 0]);
      f.expectValues(entered, "");
      expect(entered.editors[first]).toMatchObject({
        identity: outside.editors[first]!.identity,
        enabled: true,
        hasKeyListener: false,
        accessibility: { enabled: true, focusable: true, focused: true, editable: false },
      });
      expect(f.publicState()).toMatchObject({
        otpFocused: true,
        fieldFocused: true,
        readOnly: true,
      });
      expect(f.lifecycle.slice(callbacksBefore)).toEqual([["focus", 0, first]]);

      const exited = (await f.key("Tab", 0)).settled;
      f.expectFocus(exited, "next");
      f.expectValues(exited, "");
      expect(exited.editors[first]!.accessibility?.focused).toBe(false);
      expect(f.publicState()).toEqual({
        otpFocused: false,
        fieldFocused: false,
        readOnly: true,
        disabled: false,
      });
      expect(f.lifecycle.slice(callbacksBefore)).toEqual([
        ["focus", 0, first],
        ["blur", 0, first],
      ]);

      const announced = await f.accessibility("accessibilityFocus");
      expect(announced.accepted).toBe(true);
      expect(announced.editors[first]!.accessibility?.accessibilityFocused).toBe(true);
      f.expectFocus(announced, "next");
      expect(f.publicState()).toMatchObject({ otpFocused: false, fieldFocused: false });
      expect(f.lifecycle.slice(callbacksBefore)).toEqual([
        ["focus", 0, first],
        ["blur", 0, first],
      ]);
      const cleared = await f.accessibility("clearAccessibilityFocus");
      expect(cleared.accepted).toBe(true);
      expect(cleared.editors[first]!.accessibility?.accessibilityFocused).toBe(false);
    },
  ],
  [
    "root-769-readonly-editing",
    "A filled read-only OTP slot accepts accessibility input focus and rejects editing",
    { initial: "123456", readOnly: true, observeAccessibility: true },
    async (f) => {
      const start = await f.focus("before");
      const first = f.tag(0);
      const callbacksBefore = f.lifecycle.length;
      expect(start.editors[first]!.accessibility).toMatchObject({
        name: "Digit 1",
        text: "1",
        enabled: true,
        focused: false,
        editable: false,
      });
      expect(start.editors[first]!.accessibility?.actions).toContain(accessibilityAction.focus);
      expect(start.editors[first]!.accessibility?.actions).not.toContain(
        accessibilityAction.setText,
      );
      expect(start.editors[first]!.accessibility?.actions).not.toContain(accessibilityAction.paste);
      expect((await f.accessibility("focus")).accepted).toBe(true);
      f.expectFocus(await f.settle(), 0, [0, 1]);
      expect(f.publicState()).toMatchObject({
        otpFocused: true,
        fieldFocused: true,
        readOnly: true,
      });
      const setText = await f.accessibility("setText", 0, "9");
      const paste = await f.accessibility("paste");
      const ime = await f.packet("probe-input-connection", { text: "9" });
      expect(setText.accepted).toBe(false);
      expect(paste.accepted).toBe(false);
      expect(ime).toMatchObject({ connection: false, accepted: false });
      for (const probe of [setText, paste, ime, (await f.key("9", 0)).down]) {
        f.expectFocus(probe, 0);
        f.expectValues(probe, "123456");
        expect(probe.events.some(({ type }) => type === "topChange")).toBe(false);
      }
      const exited = (await f.key("Tab", 0)).settled;
      f.expectFocus(exited, "next");
      f.expectValues(exited, "123456");
      expect(exited.editors[first]).toMatchObject({
        identity: start.editors[first]!.identity,
        accessibility: { name: "Digit 1", focused: false, editable: false },
      });
      expect(f.publicState()).toMatchObject({ otpFocused: false, fieldFocused: false });
      expect(f.lifecycle.slice(callbacksBefore)).toEqual([
        ["focus", 0, first],
        ["blur", 0, first],
      ]);
    },
  ],
  [
    "root-769-enabled",
    "An enabled OTP editor accepts the same accessibility focus and edit actions",
    { initial: "1", observeAccessibility: true },
    async (f) => {
      const start = await f.focus("before");
      const first = f.tag(0);
      expect(start.editors[first]!.accessibility).toMatchObject({
        name: "Digit 1",
        text: "1",
        enabled: true,
        focusable: true,
        editable: true,
      });
      expect(start.editors[first]!.accessibility?.actions).toContain(accessibilityAction.setText);
      expect((await f.accessibility("focus")).accepted).toBe(true);
      f.expectFocus(await f.settle(), 0, [0, 1]);
      expect(f.publicState()).toEqual({
        otpFocused: true,
        fieldFocused: true,
        readOnly: false,
        disabled: false,
      });
      const edit = await f.accessibility("setText", 0, "9");
      expect(edit.accepted).toBe(true);
      expect(edit.events).toContainEqual(
        expect.objectContaining({
          type: "topChange",
          tag: first,
          payload: expect.objectContaining({ text: "9" }),
        }),
      );
      const settled = await f.settle();
      f.expectValues(settled, "9");
      f.expectFocus(settled, 1, [0, 0]);
      expect(f.changes).toEqual([["9", "input-change"]]);
      expect(f.lifecycle).toEqual([
        ["focus", 0, first],
        ["change"],
        ["blur", 0, first],
        ["focus", 1, f.tag(1)],
      ]);
      f.expectFocus((await f.key("Tab", 1)).settled, "next");
      expect(f.lifecycle.at(-1)).toEqual(["blur", 1, f.tag(1)]);
      expect(f.publicState()).toMatchObject({ otpFocused: false, fieldFocused: false });
    },
  ],
  [
    "root-769-disabled",
    "A disabled OTP editor rejects accessibility input focus and leaves focus outside",
    { initial: "123456", disabled: true, observeAccessibility: true },
    async (f) => {
      const start = await f.focus("before");
      const first = f.tag(0);
      expect(start.editors[first]).toMatchObject({
        enabled: false,
        accessibility: { name: "Digit 1", enabled: false, focused: false },
      });
      f.expectFocus(await f.focus(0, true), "before");
      const refused = await f.accessibility("focus");
      expect(refused.accepted).toBe(false);
      f.expectFocus(refused, "before");
      const edited = await f.accessibility("setText", 0, "9");
      expect(edited.accepted).toBe(false);
      f.expectValues(edited, "123456");
      expect(edited.events.some(({ type }) => type === "topChange")).toBe(false);
      const exited = (await f.key("Tab", "before")).settled;
      f.expectFocus(exited, "next");
      f.expectValues(exited, "123456");
      expect(f.publicState()).toEqual({
        otpFocused: false,
        fieldFocused: false,
        readOnly: false,
        disabled: true,
      });
      expect(f.lifecycle).toEqual([]);
    },
  ],
];

async function assertFirstMarkedChange(f: OtpWindow) {
  const before = await f.focus(0);
  const editor = f.tag(0);
  const marked = await f.packet("ime-compose", { text: "a" });
  const settled = await f.settle();
  f.expectValues(marked, "a");
  f.expectFocus(marked, 0, [1, 1]);
  expect(marked.editors[editor]!.identity).toBe(before.editors[editor]!.identity);
  expect(marked.editors[editor]!.composingSpan).toEqual([0, 1]);
  const phaseIndex = marked.events.findIndex(({ type }) => type === "topOtpComposition");
  const changeIndex = marked.events.findIndex(({ type }) => type === "topChange");
  expect(phaseIndex).toBeGreaterThanOrEqual(0);
  expect(changeIndex).toBeGreaterThan(phaseIndex);
  expect(marked.events[phaseIndex]!.payload).toMatchObject({ phase: "start", focusedTag: editor });
  expect(marked.events[changeIndex]).toMatchObject({
    tag: editor,
    payload: { text: "a", selection: { start: 1, end: 1 } },
  });
  expect(marked.events[changeIndex]!.payload).not.toHaveProperty("isComposing");
  expect(f.changes).toEqual([]);
  f.expectValues(settled, "a");
  f.expectFocus(settled, 0, [1, 1]);
  expect(settled.editors[editor]!.composingSpan).toEqual([0, 1]);
  return editor;
}

const androidMarkedCases: WindowCase[] = [
  ...(["finish", "replace", "cancel"] as const).map((outcome): WindowCase => [
    `input-android-23-${outcome}`,
    `The first stock Android mark has the same public draft before ${outcome}`,
    androidCompositionSlots,
    async (f) => {
      const editor = await assertFirstMarkedChange(f);
      if (outcome === "cancel") {
        const canceled = await f.packet("focus", { target: f.tag("next") });
        expect(canceled.events).toContainEqual(
          expect.objectContaining({
            type: "topOtpComposition",
            payload: expect.objectContaining({ phase: "cancel", focusedTag: editor }),
          }),
        );
        const settled = await f.settle();
        f.expectValues(settled, "");
        f.expectFocus(settled, "next");
        expect(f.changes).toEqual([]);
        return;
      }
      const text = outcome === "replace" ? "b" : "a";
      if (outcome === "replace") {
        const revised = await f.packet("ime-compose", { text });
        f.expectValues(revised, "b");
        f.expectFocus(revised, 0, [1, 1]);
        expect(revised.editors[editor]!.composingSpan).toEqual([0, 1]);
        expect(f.changes).toEqual([]);
      }
      const finished = await f.packet("ime-finish");
      expect(finished.editors[editor]!.composingSpan).toEqual([-1, -1]);
      expect(finished.events).toContainEqual(
        expect.objectContaining({
          type: "topOtpComposition",
          payload: expect.objectContaining({ phase: "finish", text, focusedTag: editor }),
        }),
      );
      expect(finished.events.some(({ type }) => type === "topChange")).toBe(false);
      const settled = await f.settle();
      f.expectValues(settled, text);
      f.expectFocus(settled, 1, [0, 0]);
      expect(f.changes).toEqual([[text, "input-change"]]);
      const repeated = await f.packet("ime-finish");
      expect(
        repeated.events.some(({ type }) => type === "topOtpComposition" || type === "topChange"),
      ).toBe(false);
      expect(f.changes).toEqual([[text, "input-change"]]);
    },
  ]),
  [
    "input-android-23-ordinary",
    "An unmarked Android IME commit of the same character advances immediately",
    androidCompositionSlots,
    async (f) => {
      await f.focus(0);
      const edit = await f.packet("text", { text: "a" });
      expect(edit.editors[f.tag(0)]!.composingSpan).toEqual([-1, -1]);
      expect(edit.events).toContainEqual(
        expect.objectContaining({
          tag: f.tag(0),
          type: "topChange",
          payload: expect.objectContaining({ text: "a", selection: { start: 1, end: 1 } }),
        }),
      );
      expect(edit.events.some(({ type }) => type === "topOtpComposition")).toBe(false);
      expect(f.changes).toEqual([["a", "input-change"]]);
      const settled = await f.settle();
      f.expectValues(settled, "a");
      f.expectFocus(settled, 1, [0, 0]);
    },
  ],
  [
    "input-android-23-paste",
    "The stock clipboard action for the same character advances with input-paste",
    androidCompositionSlots,
    async (f) => {
      await f.focus(0);
      const settled = await paste(f, "a");
      f.expectValues(settled, "a");
      f.expectFocus(settled, 1, [0, 0]);
      expect(f.changes).toEqual([["a", pasteReason]]);
    },
  ],
  [
    "input-174",
    `${input} › commits an IME composition once on compositionend instead of per intermediate change`,
    { validationType: "alphanumeric" },
    async (f) => {
      await f.focus(0);
      const editor = f.tag(0);
      for (const text of ["d", "dd", "ddd"]) {
        const draft = await f.packet("ime-compose", { text });
        const settled = await f.settle();
        expect(draft.editors[editor]!.composingSpan).toEqual([0, text.length]);
        expect(settled.editors[editor]!.text).toBe(text);
        expect(
          Object.values(settled.editors).filter(({ text: value }) => value !== ""),
        ).toHaveLength(1);
        f.expectFocus(settled, 0);
        expect(f.changes).toEqual([]);
      }
      const finished = await f.packet("ime-finish");
      expect(finished.editors[editor]!.composingSpan).toEqual([-1, -1]);
      const settled = await f.settle();
      f.expectValues(settled, "ddd");
      f.expectFocus(settled, 3, [0, 0]);
      expect(f.changes).toEqual([["ddd", "input-change"]]);
    },
  ],
];
const rootValue = `${root} › value handling`;
const pasteReason = pasteFallback ? "input-change" : "input-paste";

function expectPasteEvent(reply: Android, editor: number, text: string) {
  const edits = reply.events.filter(({ type }) => type === "topOtpPaste" || type === "topChange");
  expect(edits).toEqual([
    expect.objectContaining(
      pasteFallback
        ? { tag: editor, type: "topChange" }
        : { type: "topOtpPaste", payload: expect.objectContaining({ focusedTag: editor, text }) },
    ),
  ]);
}

async function paste(f: OtpWindow, text: string, from = 0) {
  await f.packet("clipboard", { text });
  const reply = await f.packet("paste-menu", { observeContent: pasteFallback });
  if (pasteFallback) expect(reply.contentSource).toBe(1); // ContentInfo.SOURCE_CLIPBOARD
  expectPasteEvent(reply, f.tag(from), text);
  return f.settle();
}

const pasteCases: WindowCase[] = [
  [
    "paste-input-618-enabled",
    "An editable OTP slot accepts the same clipboard text at the second slot",
    { initial: "1234" },
    async (f) => {
      const focused = await f.focus(1, true);
      f.expectFocus(focused, 1, [0, 1]);
      const settled = await paste(f, "99", 1);
      f.expectValues(settled, "1994");
      expect(f.changes).toEqual([["1994", pasteReason]]);
    },
  ],
  [
    "paste-input-618",
    `${input} › blocks paste from changing the value in readonly mode`,
    { initial: "1234", readOnly: true },
    async (f) => {
      const focused = await f.focus(1, true);
      f.expectFocus(focused, 1, [0, 1]);
      expect((await f.packet("clipboard", { text: "99" })).clipboardText).toBe("99");
      const reply = await f.packet("paste-menu");
      const settled = await f.settle();
      for (const frame of [reply, settled]) {
        f.expectFocus(frame, 1);
        f.expectValues(frame, "1234");
        expect(frame.editors[f.tag(1)]!.identity).toBe(focused.editors[f.tag(1)]!.identity);
        expect(
          frame.events.some(({ type }) => type === "topChange" || type === "topOtpPaste"),
        ).toBe(false);
      }
      expect(f.changes).toEqual([]);
      expect(f.completes).toEqual([]);
      expect(f.invalids).toEqual([]);
    },
  ],
  [
    "paste-231",
    `${rootValue} › prop: normalizeValue › composes built-in validation and custom normalization for pasted values`,
    { validationType: "alphanumeric", normalizeValue: (text) => text.toUpperCase() },
    async (f) => {
      await f.focus(0);
      f.expectValues(await paste(f, "ab-12 cd!"), "AB12CD");
      expect(f.changes).toEqual([["AB12CD", pasteReason]]);
    },
  ],
  ...(
    [
      [
        391,
        "fires `input-paste` when pasted text is normalized before the OTP value updates",
        "12a34",
        "1234",
      ],
      [
        405,
        "fires `input-paste` when custom normalization removes characters after built-in validation",
        "1209",
        "120",
      ],
    ] as const
  ).map(([line, title, text, value]): WindowCase => [
    `paste-${line}`,
    `${rootValue} › prop: onValueInvalid › ${title}`,
    line === 405
      ? { validationType: "numeric", normalizeValue: (next) => next.replace(/[^0-3]/g, "") }
      : {},
    async (f) => {
      await f.focus(0);
      f.expectValues(await paste(f, text), value);
      expect(f.invalids).toEqual([[text, pasteReason]]);
      expect(f.changes).toEqual([[value, pasteReason]]);
      expect(f.callbackOrder).toEqual(["invalid", "change"]);
    },
  ]),
  [
    "paste-440",
    `${rootValue} › prop: onValueComplete › ${"fires `input-paste` when pasting completes the OTP"}`,
    {},
    async (f) => {
      const focused = await f.focus(0);
      expect(focused.editors[f.tag(0)]!.receivesContent).toBe(!pasteFallback);
      const settled = await paste(f, "123456");
      f.expectValues(settled, "123456");
      f.expectFocus(settled, 5, [0, 1]);
      expect(f.completes).toEqual([["123456", pasteReason]]);
    },
  ],
  [
    "paste-453",
    `${rootValue} › prop: onValueComplete › ${"fires `input-paste` when a complete paste replaces a complete OTP"}`,
    {},
    async (f) => {
      for (const text of ["123456", "654321", "654321"]) {
        await f.focus(0);
        f.expectValues(await paste(f, text), text);
      }
      expect(f.changes).toEqual([
        ["123456", pasteReason],
        ["654321", pasteReason],
      ]);
      expect(f.completes).toEqual(
        pasteFallback
          ? [["123456", pasteReason]]
          : [
              ["123456", pasteReason],
              ["654321", pasteReason],
              ["654321", pasteReason],
            ],
      );
    },
  ],
  [
    "paste-472",
    `${rootValue} › prop: onValueComplete › ${"fires `input-paste` when pasting into a middle slot completes the OTP"}`,
    { initial: "12" },
    async (f) => {
      await f.focus(2);
      f.expectValues(await paste(f, "3456", 2), "123456");
      expect(f.completes).toEqual([["123456", pasteReason]]);
    },
  ],
  [
    "paste-490",
    `${rootValue} › prop: onValueComplete › does not fire when a completion-making paste is canceled`,
    { veto: "value" },
    async (f) => {
      await f.focus(0);
      const settled = await paste(f, "123456");
      f.expectValues(settled, "");
      f.expectFocus(settled, 0, [0, 0]);
      expect(f.changes).toEqual([["123456", pasteReason]]);
      expect(f.completes).toEqual([]);
    },
  ],
  [
    "paste-829",
    `${root} › interactions › pasting › fills consecutive slots when pasting a code`,
    {},
    async (f) => {
      await f.focus(0);
      f.expectValues(await paste(f, "123456"), "123456");
      expect(f.changes).toEqual([["123456", pasteReason]]);
    },
  ],
  [
    "paste-input-794",
    `${input} › keeps focus in place when paste is canceled`,
    { veto: "value" },
    async (f) => {
      await f.focus(0);
      const settled = await paste(f, "1234");
      f.expectValues(settled, "");
      f.expectFocus(settled, 0, [0, 0]);
      expect(f.changes).toEqual([["1234", pasteReason]]);
    },
  ],
  [
    "paste-input-815",
    `${input} › replaces values from the middle when pasting into a later slot`,
    { initial: "123456" },
    async (f) => {
      await f.focus(2);
      // A clipboard value replaces OTP slots even when the editor caret is after its digit.
      if (!pasteFallback) await f.packet("selection", { target: f.tag(2), caret: 1 });
      const settled = await paste(f, "99", 2);
      f.expectValues(settled, "129956");
      f.expectFocus(settled, 4, [0, 1]);
    },
  ],
  [
    "paste-control-shortcut",
    "Ctrl+V in the stock window shortcut callback invokes the Android clipboard action",
    {},
    async (f) => {
      await f.focus(0);
      await f.packet("clipboard", { text: "123456" });
      const reply = await f.packet("paste-shortcut", { observeContent: pasteFallback });
      if (pasteFallback) expect(reply.contentSource).toBe(1);
      expectPasteEvent(reply, f.tag(0), "123456");
      f.expectValues(await f.settle(), "123456");
      expect(f.changes).toEqual([["123456", pasteReason]]);
    },
  ],
  ...(["text", "accessibility-text", "native-text", "receive-app"] as const).map(
    (action): WindowCase => [
      `paste-control-${action}`,
      `A ${action} operation with the same clipboard text reports input-change`,
      {},
      async (f) => {
        await f.focus(0);
        await f.packet("clipboard", { text: "123456" });
        const edit = await f.packet(action, { text: "123456", observeContent: pasteFallback });
        if (pasteFallback) expect(edit.contentSource).toBe(action === "receive-app" ? 0 : -1);
        expect(edit.events.filter(({ type }) => type === "topOtpPaste")).toEqual([]);
        expect(edit.events).toContainEqual(
          expect.objectContaining({
            tag: f.tag(0),
            type: "topChange",
            payload: expect.objectContaining({ text: "123456" }),
          }),
        );
        f.expectValues(await f.settle(), "123456");
        expect(f.changes).toEqual([["123456", "input-change"]]);
        expect(f.completes).toEqual([["123456", "input-change"]]);
      },
    ],
  ),
  [
    "paste-control-typing",
    "A real key types one digit and keeps the input-change reason",
    {},
    async (f) => {
      await f.focus(0);
      await f.packet("clipboard", { text: "1" });
      const { down, settled } = await f.key("1", 0, 0, pasteFallback);
      if (pasteFallback) expect(down.contentSource).toBe(-1);
      f.expectValues(settled, "1");
      expect(f.changes).toEqual([["1", "input-change"]]);
    },
  ],
  [
    "paste-control-controlled",
    "A controlled value update generates no editor callback",
    { controlled: true },
    async (f) => {
      await f.focus(0);
      await f.packet("clipboard", { text: "123456" });
      await f.setValue("123456");
      f.expectValues(await f.settle(), "123456");
      expect(f.callbackOrder).toEqual([]);
    },
  ],
  [
    "paste-control-cold",
    "A stock editor without a paste registration keeps its native change path",
    { coldPaste: true },
    async (f) => {
      const focused = await f.focus(0);
      expect(focused.editors[f.tag(0)]!.receivesContent).toBe(false);
      await f.packet("clipboard", { text: "123456" });
      const reply = await f.packet("paste-menu", { observeContent: true });
      expect(reply.contentSource).toBe(1);
      expect(reply.events).toContainEqual(
        expect.objectContaining({ tag: f.tag(0), type: "topChange" }),
      );
      expect(reply.events.some(({ type }) => type === "topOtpPaste")).toBe(false);
      f.expectValues(await f.settle(), "123456");
      expect(f.changes).toEqual([["123456", "input-change"]]);
    },
  ],
  [
    "paste-control-filled-cancel",
    "A canceled paste preserves a filled editor's caret and identity",
    { initial: "123456", veto: "value" },
    async (f) => {
      const focused = await f.focus(2);
      await f.packet("selection", { target: f.tag(2), caret: 1 });
      const reply = await paste(f, "99", 2);
      f.expectValues(reply, "123456");
      f.expectFocus(reply, 2, [1, 1]);
      expect(reply.editors[f.tag(2)]!.identity).toBe(focused.editors[f.tag(2)]!.identity);
      expect(f.changes).toEqual([[pasteFallback ? "123996" : "129956", pasteReason]]);
      expect(f.completes).toEqual([]);
    },
  ],
  [
    "paste-control-marked",
    "An active stock composing span keeps the existing clipboard handling",
    { initial: "12", validationType: "alphanumeric" },
    async (f) => {
      await f.focus(2);
      const mark = await f.packet("ime-compose", { text: "a" });
      expect(mark.editors[f.tag(2)]!.composingSpan).toEqual([0, 1]);
      await f.packet("clipboard", { text: "99" });
      const reply = await f.packet("paste-menu", { observeContent: pasteFallback });
      if (pasteFallback) expect(reply.contentSource).toBe(1);
      expect(reply.events.some(({ type }) => type === "topOtpPaste")).toBe(false);
      expect(f.changes.every(([, reason]) => reason !== "input-paste")).toBe(true);
      await f.settle();
    },
  ],
];

function expectBackspace(reply: Android, tag: number) {
  expect(reply.events).toContainEqual(
    expect.objectContaining({
      type: "topKeyPress",
      tag,
      payload: expect.objectContaining({ key: "Backspace" }),
    }),
  );
}

async function markThirdEditor(f: Awaited<ReturnType<typeof start>>) {
  const focused = await f.focus(2);
  const editor = f.tag(2);
  const marked = await f.packet("ime-compose", { text: "a" });
  f.expectValues(marked, "12a");
  f.expectFocus(marked, 2, [1, 1]);
  expect(marked.editors[editor]!.identity).toBe(focused.editors[editor]!.identity);
  expect(marked.editors[editor]!.composingSpan).toEqual([0, 1]);
  expect(marked.events).toContainEqual(
    expect.objectContaining({
      type: "topOtpComposition",
      payload: expect.objectContaining({ focusedTag: editor, phase: "start" }),
    }),
  );
  expect(f.changes).toEqual([]);
  return editor;
}

const composingCases: WindowCase[] = [
  ...(["together", "split"] as const).map((batch): WindowCase => [
    `input-235-${batch}`,
    `${composingTitle} (Android ${batch} batch)`,
    { initial: "12", validationType: "alphanumeric" },
    async (f) => {
      const editor = await markThirdEditor(f);
      const erased = await f.packet(`ime-erase-${batch}`);
      expect(erased.editors[editor]!.composingSpan).toEqual([-1, -1]);
      f.expectValues(erased, "12");
      f.expectFocus(erased, 2);
      expect(erased.events).toContainEqual(
        expect.objectContaining({
          type: "topOtpComposition",
          payload: expect.objectContaining({ focusedTag: editor, phase: "finish", text: "" }),
        }),
      );
      expect(f.changes).toEqual([]);
      const keyFrame = batch === "split" ? await f.packet("ime-end") : erased;
      expectBackspace(keyFrame, editor);
      if (batch === "split") {
        expect(erased.events.some(({ type }) => type === "topKeyPress")).toBe(false);
        expect(keyFrame.events.some(({ type }) => type === "topOtpComposition")).toBe(false);
      }
      const marker = keyFrame.events.find(({ type }) => type === "topOtpBatchBackspace");
      if (legacyBatchBridge) {
        expect(marker).toBeUndefined();
        if (batch === "split") {
          expect(f.changes).toEqual([["1", "keyboard"]]);
          return;
        }
      }
      expect(f.changes).toEqual([]);
      if (!legacyBatchBridge && batch === "split") {
        const key = keyFrame.events.find(({ type }) => type === "topKeyPress");
        expect(marker?.payload).toMatchObject({
          focusedTag: editor,
          marked: true,
          timeStamp: key?.payload.timeStamp,
        });
        expect(keyFrame.events.indexOf(marker!)).toBeLessThan(keyFrame.events.indexOf(key!));
      }
      const settled = await f.settle();
      f.expectValues(settled, "12");
      f.expectFocus(settled, 2);
      expectBackspace(await f.packet("ime-delete"), editor);
      const ordinary = await f.settle();
      expect(f.changes).toEqual([["1", "keyboard"]]);
      f.expectValues(ordinary, "1");
      f.expectFocus(ordinary, 1);
    },
  ]),
  ...(["replacement", "new-batch-key", "inside-batch", "veto", "soft-veto"] as const).map(
    (variant): WindowCase => [
      `input-235-${variant}`,
      `Android OTP composition keeps independent Backspace available (${variant})`,
      {
        initial: "12",
        validationType: "alphanumeric",
        ...(variant === "veto" && { veto: "key" }),
        ...(variant === "soft-veto" && { veto: "soft-key" }),
      },
      async (f) => {
        const editor = await markThirdEditor(f);
        await f.packet(variant === "replacement" ? "ime-replace" : "ime-erase-split");
        expect(f.changes).toEqual([]);
        if (variant === "inside-batch") {
          expectBackspace(await f.packet("ime-delete"), editor);
          expect(f.changes).toEqual([["1", "keyboard"]]);
          expectBackspace(await f.packet("ime-end"), editor);
        } else if (variant === "new-batch-key") {
          // The new no-op commit supersedes the queued key from the empty mark.
          const queued = await f.packet("ime-empty-commit");
          expect(
            queued.events.some(({ type }) => type === "topChange" || type === "topKeyPress"),
          ).toBe(false);
          expectBackspace(await f.packet("ime-end"), editor);
        } else {
          const batch = await f.packet("ime-end");
          expect(batch.events.some(({ type }) => type === "topKeyPress")).toBe(
            variant !== "replacement",
          );
          expect(f.changes).toEqual([]);
          if (variant === "veto") await f.key("Backspace", 2);
          else expectBackspace(await f.packet("ime-delete"), editor);
        }
        const settled = await f.settle();
        if (variant === "veto" || variant === "soft-veto") {
          expect(f.vetoes).toEqual(
            variant === "veto" ? ["Backspace"] : ["soft Backspace", "soft Backspace"],
          );
          expect(f.changes).toEqual([]);
          f.expectValues(settled, "12");
          f.expectFocus(settled, 2);
        } else {
          expect(f.changes).toEqual([["1", "keyboard"]]);
          f.expectValues(settled, "1");
          f.expectFocus(settled, 1);
        }
      },
    ],
  ),
  ...(["finish", "cancel"] as const).map((outcome): WindowCase => [
    `input-235-${outcome}`,
    `Android OTP mark ${outcome} uses its own stock composition phase`,
    { initial: "12", validationType: "alphanumeric" },
    async (f) => {
      await markThirdEditor(f);
      const ending =
        outcome === "finish"
          ? await f.packet("ime-finish")
          : await f.packet("focus", { target: f.tag("next") });
      expect(ending.events).toContainEqual(
        expect.objectContaining({
          type: "topOtpComposition",
          payload: expect.objectContaining({
            phase: outcome,
            text: outcome === "finish" ? "a" : "",
          }),
        }),
      );
      const settled = await f.settle();
      f.expectFocus(settled, outcome === "finish" ? 3 : "next");
      f.expectValues(settled, outcome === "finish" ? "12a" : "12");
      expect(f.changes).toEqual(outcome === "finish" ? [["12a", "input-change"]] : []);
    },
  ]),
];
const cases: [string, string, Settings, Parameters<typeof run>[3]][] = [
  ...composingCases,
  [
    "input-93",
    `${input} › redirects focus to the first empty slot when a later empty slot is focused`,
    { initial: "12" },
    async (f) => {
      const direct = await f.focus(4, true);
      f.expectFocus(direct, 2, [0, 0]);
      f.expectValues(direct, "12");
      expect(f.focusedState()).toEqual({ otpFocused: true, fieldFocused: true });
      expect(f.changes).toEqual([]);
    },
  ],
  [
    "input-298",
    `${input} › selects the slot value on mousedown`,
    { initial: "1" },
    async (f) => {
      const seeded = await f.packet("selection", { target: f.tag(0), caret: 1 });
      expect(seeded.editors[f.tag(0)]!.selection).toEqual([1, 1]);
      const down = await f.mouse("down", 0);
      const up = await f.mouse("up", 0);
      expect(down.settled.focus).not.toBe(f.tag(0));
      // The press handler focuses the editor after the release, not Android itself.
      expect(up.reply.focus).toBe(-1);
      f.expectFocus(up.settled, 0, [0, 1]);
      expect(down.settled.editors[f.tag(0)]!.selection).toEqual([0, 1]);
      f.expectValues(up.settled, "1");
      expect(f.changes).toEqual([]);
    },
  ],
  [
    "control-populated-repress",
    "pressing the focused populated editor reselects a collapsed caret",
    { initial: "1" },
    async (f) => {
      f.expectFocus(await f.focus(0), 0, [0, 1]);
      await f.packet("selection", { target: f.tag(0), caret: 1 });
      const down = await f.mouse("down", 0);
      const up = await f.mouse("up", 0);
      f.expectFocus(down.settled, 0, [0, 1]);
      f.expectFocus(up.reply, 0, [1, 1]);
      f.expectFocus(up.settled, 0, [0, 1]);
      f.expectValues(up.settled, "1");
      expect(f.changes).toEqual([]);
    },
  ],
  [
    "control-populated-veto",
    "a vetoed press on the focused populated editor keeps a collapsed caret",
    { initial: "1", vetoPress: true },
    async (f) => {
      f.expectFocus(await f.focus(0), 0, [0, 1]);
      const seeded = await f.packet("selection", { target: f.tag(0), caret: 1 });
      f.expectFocus(seeded, 0, [1, 1]);
      const down = await f.mouse("down", 0);
      const up = await f.mouse("up", 0);
      f.expectFocus(down.settled, 0, [1, 1]);
      f.expectFocus(up.settled, 0, [1, 1]);
      expect(f.presses).toEqual([{ slot: 0, canceled: true }]);
      expect(f.changes).toEqual([]);
    },
  ],
  [
    "input-309",
    `${input} › allows a composed mousedown handler to prevent focus`,
    { ids: [0, 1], vetoPress: true },
    async (f) => {
      await f.settle();
      const down = await f.mouse("down", 0);
      const up = await f.mouse("up", 0);
      expect(down.reply.focus).toBe(-1);
      expect(down.settled.focus).toBe(-1);
      for (const checkpoint of [down.reply, down.settled, up.reply, up.settled])
        expect(checkpoint.events.some(({ type }) => type === "topFocus")).toBe(false);
      expect(up.reply.focus).toBe(-1);
      expect(up.settled.focus).toBe(-1);
      expect(f.presses).toEqual([{ slot: 0, canceled: true }]);
      f.expectValues(up.settled, "", [0, 1]);
      expect(f.changes).toEqual([]);
    },
  ],
  ...([false, true] as const).map((vetoPress): (typeof cases)[number] => [
    vetoPress ? "control-late-veto" : "control-late-press",
    "pressing a later empty slot with a " + (vetoPress ? "vetoed" : "regular") + " press-in",
    { initial: "1", ids: [0, 1, 2], vetoPress },
    async (f) => {
      f.expectFocus(await f.focus(0), 0, [0, 1]);
      const down = await f.mouse("down", 2);
      const up = await f.mouse("up", 2);
      f.expectFocus(down.settled, vetoPress ? 0 : 1);
      const topFocus = expect.objectContaining({ tag: f.tag(2), type: "topFocus" });
      f.expectFocus(up.reply, vetoPress ? 0 : 1);
      expect(up.reply.events).not.toContainEqual(topFocus);
      // An accepted release focuses the pressed slot, which OTP then redirects.
      if (vetoPress) expect(up.settled.events).not.toContainEqual(topFocus);
      f.expectFocus(up.settled, vetoPress ? 0 : 1);
      expect(f.presses).toEqual([{ slot: 2, canceled: vetoPress }]);
      f.expectValues(up.settled, "1", [0, 1, 2]);
      expect(f.changes).toEqual([]);
    },
  ]),
  [
    "input-548",
    `${input} › keeps arrow and home/end navigation working in readonly mode`,
    { initial: "1234", readOnly: true },
    async (f) => {
      const initial = await f.focus(1, true);
      f.expectFocus(initial, 1, [0, 1]);
      expect(initial.editors[f.tag(1)]).toMatchObject({ enabled: true, hasKeyListener: false });
      for (const [key, from, to] of [
        ["ArrowRight", 1, 2],
        ["Home", 2, 0],
        ["End", 0, 4],
        ["ArrowUp", 4, 0],
        ["ArrowDown", 0, 4],
      ] as const) {
        const { down, settled } = await f.key(key, from);
        expect(down.events).toContainEqual(
          expect.objectContaining({
            type: "topHardwareKey",
            payload: expect.objectContaining({ key, focusedTag: f.tag(from) }),
          }),
        );
        f.expectFocus(settled, to, [0, to === 4 ? 0 : 1]);
        f.expectValues(settled, "1234");
      }
      expect(f.changes).toEqual([]);
    },
  ],
  [
    "input-600",
    `${input} › blocks Delete and Backspace from changing the value in readonly mode`,
    { initial: "1234", readOnly: true },
    async (f) => {
      f.expectFocus(await f.focus(1, true), 1, [0, 1]);
      for (const key of ["Delete", "Backspace"] as const) {
        const { down, up, settled } = await f.key(key, 1);
        expect(down.events).toContainEqual(
          expect.objectContaining({
            type: "topHardwareKey",
            payload: expect.objectContaining({ key, focusedTag: f.tag(1) }),
          }),
        );
        for (const phase of [down, up, settled]) {
          f.expectFocus(phase, 1, [0, 1]);
          f.expectValues(phase, "1234");
          expect(phase.events.some(({ type }) => type === "topChange")).toBe(false);
        }
      }
      expect(f.changes).toEqual([]);
    },
  ],
  [
    "input-672",
    `${input} › allows tabbing out of the field from the active slot`,
    {},
    async (f) => {
      f.expectFocus(await f.focus(0), 0, [0, 0]);
      const typed = await f.key("1", 0);
      expect(typed.down.events).toContainEqual(
        expect.objectContaining({
          tag: f.tag(0),
          type: "topChange",
          payload: expect.objectContaining({ text: "1" }),
        }),
      );
      f.expectValues(typed.settled, "1");
      f.expectFocus(typed.settled, 1, [0, 0]);
      const exit = await f.key("Tab", 1);
      f.expectFocus(exit.down, "next");
      f.expectFocus(exit.settled, "next");
      f.expectTabStop(typed.settled, 1);
      f.expectFocus((await f.key("Tab", "next", shiftLeft)).settled, 1);
      f.expectFocus((await f.key("Tab", 1, shiftLeft)).settled, "before");
    },
  ],
  ...(["cleared", "shortened"] as const).map((name): (typeof cases)[number] => [
    `root-845-${name}`,
    `${external} › moves focus to the first empty slot when a controlled value is ${name} while focused`,
    { initial: "111111", controlled: true },
    async (f) => {
      const value = name === "cleared" ? "" : "12";
      const initial = await f.focus(5);
      f.expectFocus(initial, 5, [0, 1]);
      const previousEditors = new Map(f.editors);
      const previousCallbacks = new Map(f.refCallbacks);
      await f.setValue(value);
      const settled = await f.settle();
      for (const id of allSlots) {
        expect(f.refCallbacks.get(id)).not.toBe(previousCallbacks.get(id));
        expect(f.editors.get(id)).toBe(previousEditors.get(id));
        expect(settled.editors[f.tag(id)]!.identity).toBe(initial.editors[f.tag(id)]!.identity);
      }
      f.expectFocus(settled, value.length, [0, 0]);
      f.expectValues(settled, value);
      f.expectFocus((await f.key("Tab", value.length)).settled, "next");
      f.expectTabStop(settled, value.length);
      expect(f.changes).toEqual([]);
    },
  ]),
  [
    "root-872",
    `${external} › keeps focus on the tab stop when leading slots unmount as the value is cleared`,
    { initial: "123456", controlled: true },
    async (f) => {
      const initial = await f.focus(5);
      f.expectFocus(initial, 5, [0, 1]);
      const retained = [3, 4, 5];
      const oldRefs = [...f.editors];
      const oldCallbacks = retained.map((index) => f.refCallbacks.get(index));
      await f.setValue("", retained);
      const settled = await f.settle();
      expect([...f.editors.keys()].sort((left, right) => left - right)).toEqual(retained);
      for (const [index, previous] of oldRefs) {
        if (index >= 3) expect(f.editors.get(index)).toBe(previous);
        else expect(f.editors.has(index)).toBe(false);
      }
      retained.forEach((index, offset) => {
        expect(f.refCallbacks.get(index)).not.toBe(oldCallbacks[offset]);
        expect(settled.editors[f.tag(index)]!.identity).toBe(
          initial.editors[f.tag(index)]!.identity,
        );
      });
      f.expectFocus(settled, 3, [0, 0]);
      f.expectValues(settled, "", retained);
      f.expectFocus((await f.key("Tab", 3)).settled, "next");
      f.expectTabStop(settled, 3);
      expect(f.changes).toEqual([]);
    },
  ],
  [
    "root-957",
    `${external} › accepts typing and Backspace after a controlled clear while focused`,
    { controlled: true, autoClear: true },
    async (f) => {
      jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
      try {
        f.expectFocus(await f.focus(0), 0, [0, 0]);
        const replaced = await f.packet("text", { text: "111111" });
        expect(replaced.events).toContainEqual(
          expect.objectContaining({
            tag: f.tag(0),
            type: "topChange",
            payload: expect.objectContaining({ text: "111111" }),
          }),
        );
        const completed = await f.settle();
        f.expectFocus(completed, 5, [0, 1]);
        f.expectValues(completed, "111111");
        expect(f.completes).toEqual([["111111", "input-change"]]);
        await React.act(async () => {
          jest.advanceTimersByTime(300);
        });
        const cleared = await f.settle();
        f.expectValues(cleared, "");
        f.expectFocus(cleared, 0, [0, 0]);
        f.expectFocus((await f.key("9", 0)).settled, 1);
        const typed = (await f.key("8", 1)).settled;
        f.expectValues(typed, "98");
        f.expectFocus(typed, 2, [0, 0]);
        const firstBackspace = (await f.key("Backspace", 2)).settled;
        f.expectFocus(firstBackspace, 1, [0, 0]);
        f.expectValues(firstBackspace, "9");
        const secondBackspace = (await f.key("Backspace", 1)).settled;
        f.expectValues(secondBackspace, "");
        f.expectFocus(secondBackspace, 0, [0, 0]);
        expect(f.changes).toEqual([
          ["111111", "input-change"],
          ["9", "input-change"],
          ["98", "input-change"],
          ["9", "keyboard"],
          ["", "keyboard"],
        ]);
      } finally {
        jest.useRealTimers();
      }
    },
  ],
  [
    "root-1742",
    `${focusState} › is kept when a previously focused slot unmounts after focus moves to a sibling`,
    { ids: [0, 1, 2], initial: "1" },
    async (f) => {
      f.expectFocus(await f.focus(0), 0, [0, 1]);
      const sibling = await f.focus(1);
      f.expectFocus(sibling, 1, [0, 0]);
      expect(f.focusedState()).toEqual({ otpFocused: true, fieldFocused: true });
      const ref = f.editors.get(1);
      const first = f.tag(0);
      await f.setValue("1", [1, 2]);
      const retained = await f.settle();
      f.expectFocus(retained, 1);
      expect(f.editors.get(1)).toBe(ref);
      expect(retained.editors[f.tag(1)]!.identity).toBe(sibling.editors[f.tag(1)]!.identity);
      expect(retained.editors[first]).toBeUndefined();
      f.expectValues(retained, "1", [1, 2]);
      expect(f.focusedState()).toEqual({ otpFocused: true, fieldFocused: true });
      f.expectFocus(await f.focus("next"), "next");
      expect(f.focusedState()).toEqual({ otpFocused: false, fieldFocused: false });
    },
  ],
  [
    "root-912",
    `${external} › keeps focus on a slot that is still reachable after a controlled value shrinks`,
    { initial: "111111", controlled: true },
    async (f) => {
      const initial = await f.focus(1);
      await f.setValue("111");
      const retained = await f.settle();
      f.expectFocus(retained, 1, [0, 1]);
      expect(retained.editors[f.tag(1)]!.identity).toBe(initial.editors[f.tag(1)]!.identity);
      f.expectValues(retained, "111");
    },
  ],
  [
    "root-929",
    `${external} › does not move focus into the field when the value is cleared while focus is outside`,
    { initial: "111111", controlled: true },
    async (f) => {
      f.expectFocus(await f.focus(5), 5);
      f.expectFocus(await f.focus("next"), "next");
      const { settled } = await f.key("Enter", "next");
      expect(f.clicks()).toBe(1);
      f.expectValues(settled, "");
      f.expectFocus(settled, "next");
    },
  ],
  [
    "input-739",
    `${input} › keeps focus in place when backspace is canceled`,
    { initial: "1234", veto: "value" },
    async (f) => {
      f.expectFocus(await f.focus(1), 1, [0, 1]);
      const { settled } = await f.key("Backspace", 1);
      f.expectValues(settled, "1234");
      f.expectFocus(settled, 1, [0, 1]);
      expect(f.changes).toEqual([["134", "keyboard"]]);
    },
  ],
  [
    "input-761",
    `${input} › deletes the current character with Delete without moving focus`,
    { initial: "1234" },
    async (f) => {
      f.expectFocus(await f.focus(1), 1, [0, 1]);
      const { settled } = await f.key("Delete", 1);
      f.expectValues(settled, "134");
      f.expectFocus(settled, 1, [0, 1]);
      expect(f.changes).toEqual([["134", "keyboard"]]);
    },
  ],
  [
    "input-327",
    `${input} › allows a composed focus handler to prevent internal focus state`,
    { ids: [0], veto: "focus" },
    async (f) => {
      f.expectFocus(await f.focus(0, true), 0, [0, 0]);
      expect(f.vetoes).toEqual(["focus"]);
      expect(f.focusedState()).toEqual({ otpFocused: false, fieldFocused: false });
    },
  ],
  [
    "input-349",
    `${input} › allows a composed blur handler to preserve internal focus state`,
    { ids: [0], veto: "blur" },
    async (f) => {
      f.expectFocus(await f.focus(0, true), 0, [0, 0]);
      expect(f.focusedState()).toEqual({ otpFocused: true, fieldFocused: true });
      f.expectFocus(await f.focus("next"), "next");
      expect(f.vetoes).toEqual(["blur"]);
      expect(f.focusedState()).toEqual({ otpFocused: true, fieldFocused: true });
    },
  ],
  [
    "disabled",
    "disabled editors are skipped and retain their code",
    { initial: "1234", disabled: true },
    async (f) => {
      f.expectFocus(await f.focus("before"), "before");
      const { settled } = await f.key("Tab", "before");
      f.expectFocus(settled, "next");
      f.expectFocus(await f.focus(1, true), "next");
      f.expectValues(settled, "1234");
      expect(Object.values(settled.editors).every(({ enabled }) => !enabled)).toBe(true);
      expect(f.changes).toEqual([]);
    },
  ],
  [
    "keydown-veto",
    "a composed Backspace veto retains the selected value and focus",
    { initial: "1234", veto: "key" },
    async (f) => {
      f.expectFocus(await f.focus(1), 1, [0, 1]);
      const { settled } = await f.key("Backspace", 1);
      f.expectFocus(settled, 1, [0, 1]);
      f.expectValues(settled, "1234");
      expect(f.vetoes).toEqual(["Backspace"]);
      expect(f.changes).toEqual([]);
    },
  ],
];

const selected = [...cases, ...pasteCases, ...androidMarkedCases, ...readOnlyFocusCases].filter(
  ([id]) => filter.test(id),
);
beforeAll(() => {
  if (exchange) write("scenarios", { ids: selected.map(([id]) => id) });
});
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

for (const [id, title, settings, check] of selected) {
  (exchange ? test : test.skip)(title, async () => run(id, title, settings, check));
}
