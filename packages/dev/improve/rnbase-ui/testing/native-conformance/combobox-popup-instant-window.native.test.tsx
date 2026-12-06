import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import type { FabricHost } from "@-/dev.improve.rnbase-ui.testing.native";
import type { Combobox as ComboboxTypes } from "@rnbase-ui/react/combobox";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

jest.setTimeout(240_000);

const pointerEvents = process.env.RNBASE_COMBOBOX_POPUP_INSTANT_POINTER_EVENTS !== "false";
const imperativeFocus = process.env.RNBASE_COMBOBOX_POPUP_INSTANT_IMPERATIVE_FOCUS !== "false";
const fabric = createPopupWindowHarness({
  viewFocus: imperativeFocus,
  imperativeEvents: imperativeFocus,
  getBoundingClientRect: () => [24, 48, 144, 48],
});
const { Animated, NativeModules, View, Text, Pressable } =
  require("react-native") as typeof import("react-native");
let mouseRelease: Frame["events"][number] | undefined;
const legacyMouse = process.env.RNBASE_COMBOBOX_POPUP_INSTANT_LEGACY_MOUSE === "1";
Object.defineProperty(NativeModules, "RnbaseMouseModifiers", {
  configurable: true,
  value: legacyMouse
    ? {}
    : {
        isPrimaryResponderClick: (...identity: number[]) => {
          if (!mouseRelease?.primaryResponderClick) return false;
          const { targetSurface, target, identifier, timestamp } = mouseRelease.payload;
          return [targetSurface, target, identifier, timestamp].every(
            (value, i) => value === identity[i],
          );
        },
      },
});
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { comboboxPopupInstantWindowCases } = require("#selection-collections") as {
  comboboxPopupInstantWindowCases: Record<string, string>;
};

const exchange = process.env.RNBASE_COMBOBOX_POPUP_INSTANT_EXCHANGE!;
const filter = new RegExp(process.env.RNBASE_COMBOBOX_POPUP_INSTANT_FILTER ?? ".");
const surface = 1;
const duration = 10_000;
const find = (id: string) => fabric.find(surface, id);
const wallTime = Date.now;
const profiles = ["linked", "generic"] as const;
const trials = profiles.flatMap((profile) =>
  Object.entries(comboboxPopupInstantWindowCases)
    .map(([scene, title]) => ({ id: `${profile}-${scene}`, scene, profile, title }))
    .filter(({ id }) => filter.test(id)),
);

type Trial = (typeof trials)[number];
type Instant = ComboboxTypes.Popup.State["instant"];
type State = Pick<ComboboxTypes.Popup.State, "open" | "instant" | "transitionStatus">;
type Part = "popup" | "positioner";
type Phase =
  | ""
  | "focus"
  | "mouse-down"
  | "mouse-up"
  | "key-down"
  | "key-up"
  | "compose-text"
  | "finish-composition";
type NativeHost = { identity: number; shown: boolean; alpha: number };
type Frame = {
  focus: number;
  beforeInput: number;
  hit: number;
  genericKeys: boolean;
  text: string;
  composingSpan: [number, number];
  inputKey?: { keyCode: number; action: number; downTime: number; source: number };
  observedHosts: Record<number, NativeHost>;
  events: {
    tag: number;
    type: string;
    projectedInitialText?: boolean;
    primaryResponderClick?: boolean;
    payload: Record<string, unknown>;
  }[];
};

function write(name: string, value: unknown) {
  const file = join(exchange, name + ".json");
  writeFileSync(file + ".tmp", JSON.stringify(value));
  renameSync(file + ".tmp", file);
}

async function read(name: string) {
  const file = join(exchange, name + ".json");
  const deadline = wallTime() + 120_000;
  while (!existsSync(file) && wallTime() < deadline) await wait(10);
  return JSON.parse(readFileSync(file, "utf8")) as Frame;
}

beforeAll(() =>
  write("scenarios", {
    ids: trials.map(({ id }) => id),
    pointerEvents,
    imperativeFocus,
    observeMousePress: trials.some(({ scene }) => scene === "122" || scene === "item-finger"),
    genericKeys: Object.fromEntries(trials.map(({ id, profile }) => [id, profile === "generic"])),
  }),
);
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  jest.useRealTimers();
});

test.each(trials)("$profile › $title", async ({ id, scene, profile, title }: Trial) => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
  const controlled = ["341", "444", "456", "469"].includes(scene);
  const retained = ["245", "444", "469", "composing"].includes(scene);
  const defaultOpen = scene === "245" || scene === "composing";
  const keyboardOpen = ["298", "444", "456", "469", "space"].includes(scene);
  const states: Record<Part, State[]> = { popup: [], positioner: [] };
  const opens: { open: boolean; reason: string; key?: string; pointerType?: string }[] = [];
  const values: { value: string | null; reason: string }[] = [];
  const highlighted: (string | undefined)[] = [];
  const endings: boolean[] = [];
  const explicitReturn = scene === "166" || scene === "veto-return";
  const itemModality = scene === "122" || scene === "item-finger";
  const finalFocusCalls: string[] = [];
  const finalRef = React.createRef<React.ComponentRef<typeof Pressable>>();
  const trace: unknown[] = [];
  const opacity = new Animated.Value(1);
  const actionsRef = React.createRef<ComboboxTypes.Root.Actions>();
  const refs = { popup: React.createRef<FabricHost>(), positioner: React.createRef<FabricHost>() };
  let propOpen!: (open: boolean) => void;
  let step = 0;
  let previousDownTime = 0;
  let observed: Partial<Record<Part, number>> = {};

  function Fade({ host, ending }: { host: React.ComponentProps<typeof View>; ending: boolean }) {
    React.useEffect(() => {
      opacity.setValue(1);
      if (!ending) return undefined;
      const animation = Animated.timing(opacity, { toValue: 0, duration, useNativeDriver: false });
      animation.start(({ finished }) => {
        endings.push(finished);
        if (finished) actionsRef.current!.unmount();
      });
      return () => animation.stop();
    }, [ending]);
    return <Animated.View {...host} style={[host.style, { opacity }]} />;
  }

  function FinalFocusFixture() {
    return (
      <View testID="surface">
        <PortalHost>
          {explicitReturn && (
            <Pressable ref={finalRef} testID="external" role="button">
              <Text>final focus</Text>
            </Pressable>
          )}
          <Combobox.Root<string>
            defaultOpen={explicitReturn}
            onOpenChange={(open, details) => {
              if (scene === "veto-return" && !open && opens.length === 0) details.cancel();
              opens.push({ open, reason: details.reason });
            }}
            onValueChange={(value, details) => values.push({ value, reason: details.reason })}
          >
            <Combobox.Input testID="input" />
            <Combobox.Portal>
              <Combobox.Positioner testID="positioner">
                <Combobox.Popup
                  testID="popup"
                  finalFocus={
                    explicitReturn
                      ? finalRef
                      : (type) => {
                          finalFocusCalls.push(type);
                          return false;
                        }
                  }
                >
                  <Combobox.List>
                    <Combobox.Item value="a" testID="a">
                      a
                    </Combobox.Item>
                    {itemModality && (
                      <Combobox.Item value="b" testID="b">
                        b
                      </Combobox.Item>
                    )}
                  </Combobox.List>
                </Combobox.Popup>
              </Combobox.Positioner>
            </Combobox.Portal>
          </Combobox.Root>
        </PortalHost>
      </View>
    );
  }

  function App() {
    const [open, setOpen] = React.useState(defaultOpen);
    propOpen = setOpen;
    return (
      <View testID="surface">
        {scene === "341" && (
          <Pressable testID="external" onPress={() => setOpen(true)}>
            <Text>Open externally</Text>
          </Pressable>
        )}
        <PortalHost>
          <Combobox.Root<string>
            items={controlled || defaultOpen ? ["Apple"] : ["Apple", "Banana"]}
            {...(controlled ? { open } : { defaultOpen })}
            actionsRef={actionsRef}
            onOpenChange={(next, details) => {
              const event = details.event as Event & { key?: string; pointerType?: string };
              opens.push({
                open: next,
                reason: details.reason,
                key: event.key,
                pointerType: event.pointerType,
              });
              if (!next && retained) details.preventUnmountOnClose();
              if (controlled) setOpen(next);
            }}
            onValueChange={(value, details) => values.push({ value, reason: details.reason })}
            onItemHighlighted={(value) => highlighted.push(value ?? undefined)}
          >
            <Combobox.Input testID="input" showSoftInputOnFocus={false} />
            {!defaultOpen && scene !== "341" && (
              <Combobox.Trigger testID="trigger">Open</Combobox.Trigger>
            )}
            <Combobox.Portal keepMounted={scene === "456"}>
              <Combobox.Positioner
                testID="positioner"
                ref={refs.positioner}
                style={({ open: positionerOpen, instant }) => {
                  states.positioner.push({
                    open: positionerOpen,
                    instant,
                    transitionStatus: undefined,
                  });
                  return undefined;
                }}
              >
                <Combobox.Popup
                  testID="popup"
                  ref={refs.popup}
                  style={({ open: popupOpen, instant, transitionStatus }) => {
                    states.popup.push({ open: popupOpen, instant, transitionStatus });
                    return undefined;
                  }}
                  render={
                    retained
                      ? (host, state) => (
                          <Fade host={host} ending={state.transitionStatus === "ending"} />
                        )
                      : undefined
                  }
                >
                  <Combobox.List>
                    {(value: string) => (
                      <Combobox.Item key={value} value={value} testID={value}>
                        {value}
                      </Combobox.Item>
                    )}
                  </Combobox.List>
                </Combobox.Popup>
              </Combobox.Positioner>
            </Combobox.Portal>
          </Combobox.Root>
        </PortalHost>
      </View>
    );
  }

  const commit = (open: boolean) => React.act(async () => propOpen(open));
  const tick = (ms: number) => React.act(async () => jest.advanceTimersByTimeAsync(ms));
  const current = () => ({ popup: states.popup.at(-1), positioner: states.positioner.at(-1) });
  const marks = () => ({ popup: states.popup.length, positioner: states.positioner.length });
  const parts = ["popup", "positioner"] as const;
  function expectState(open: boolean, instant: Instant, start?: ReturnType<typeof marks>) {
    for (const part of parts) {
      const state = start
        ? states[part].slice(start[part]).find((sample) => sample.open === open)
        : current()[part];
      expect({ part, ...state }).toMatchObject({ part, open, instant });
    }
  }

  async function packet(
    action: Phase = "",
    options: { target?: string; key?: string; text?: string; finger?: boolean } = {},
  ) {
    const name = `${id}-${step++}`;
    const nodes = new Map<number, PopupWindowNode>();
    const tree = projectPopupWindow(find("surface")!, nodes, [
      "opacity",
      "comboboxArrowBindings",
      "comboboxTabBindings",
      "comboboxTabAnchor",
    ]);
    observed = {
      popup: find("popup")?.tag ?? observed.popup,
      positioner: find("positioner")?.tag ?? observed.positioner,
    };
    const commands = takePopupFocusCommands(fabric, [
      "setTextAndSelection",
      "focusTarget",
      "activateButton",
    ]);
    write(name + "-send", {
      tree,
      commands,
      action,
      key: options.key,
      text: options.text,
      target: options.target && find(options.target)?.tag,
      input: find("input")?.tag,
      observeHosts: Object.values(observed).filter((tag) => tag !== undefined),
      traceComposition: scene === "composing",
      traceInputKey: true,
      probePrimaryClick: itemModality,
      finger: options.finger,
      freshKeyClock: true,
    });
    const frame = await read(name + "-receive");
    mouseRelease = frame.events.find(({ type }) => type === "topTouchEnd");
    await fabric.dispatchBatch(
      frame.events.flatMap(({ tag, type, payload, projectedInitialText }) => {
        const node = nodes.get(tag);
        return node && !projectedInitialText ? [{ node, type, payload }] : [];
      }),
    );
    await tick(48);
    trace.push({
      action,
      options,
      observed,
      frame,
      states: current(),
      opens: opens.slice(),
      values: values.slice(),
    });
    expect(frame.genericKeys).toBe(profile === "generic");
    return frame;
  }

  async function mouse(target: string) {
    const tag = find(target)!.tag;
    expect((await packet("mouse-down", { target })).hit).toBe(tag);
    expect((await packet("mouse-up", { target })).hit).toBe(tag);
  }

  async function key(key: string, code: number, owner?: string) {
    const down = await packet("key-down", { key });
    if (owner) expect(down.beforeInput).toBe(find(owner)?.tag);
    expect(down.inputKey).toMatchObject({
      keyCode: code,
      action: 0,
      source: 257,
      downTime: expect.any(Number),
    });
    expect(down.inputKey!.downTime).toBeGreaterThan(previousDownTime);
    previousDownTime = down.inputKey!.downTime;
    const up = await packet("key-up");
    expect(up.inputKey).toMatchObject({ keyCode: code, action: 1, downTime: previousDownTime });
    return [down, up];
  }

  try {
    if (itemModality || explicitReturn) {
      await React.act(async () =>
        fabric.renderer.render(<FinalFocusFixture />, surface, null, true),
      );
      const mounted = await packet();
      if (explicitReturn) {
        const destination = find("external")!.tag;
        const popup = find("popup")!.tag;
        expect(mounted.observedHosts[popup]?.shown).toBe(true);
        expect(mounted.focus).not.toBe(destination);
        if (scene === "veto-return") {
          await key("Escape", 111);
          const vetoed = await packet();
          expect(vetoed.focus).toBe(mounted.focus);
          expect(find("popup")?.tag).toBe(popup);
          expect(opens).toEqual([{ open: false, reason: "escape-key" }]);
        }
        await key("Escape", 111);
        const settled = await packet();
        expect(opens).toHaveLength(scene === "veto-return" ? 2 : 1);
        expect(opens.at(-1)).toEqual({ open: false, reason: "escape-key" });
        expect(find("popup")).toBeFalsy();
        expect(settled.focus).toBe(destination);
      } else {
        expect(find("popup")).toBeFalsy();
        await mouse("input");
        expect((await packet()).observedHosts[find("popup")!.tag]?.shown).toBe(true);
        const finger = scene === "item-finger";
        const tag = find("a")!.tag;
        const down = await packet("mouse-down", { target: "a", finger });
        const release = await packet("mouse-up", { target: "a", finger });
        expect(down.hit).toBe(tag);
        expect(release.hit).toBe(tag);
        if (!pointerEvents) {
          expect(
            release.events.find(({ type }) => type === "topTouchEnd")?.primaryResponderClick,
          ).toBe(!finger);
        }
        await packet();
        expect(find("popup")).toBeFalsy();
        const pressType = finger || (legacyMouse && !pointerEvents) ? "touch" : "mouse";
        expect(finalFocusCalls).toEqual([pressType]);
        expect(values).toEqual([{ value: "a", reason: "item-press" }]);
        expect((await packet("focus", { target: "input" })).focus).toBe(find("input")!.tag);
        await key("ArrowDown", 20, "input");
        expect((await packet()).observedHosts[find("popup")!.tag]?.shown).toBe(true);
        await key("ArrowDown", 20, "input");
        await key("Enter", 66, "input");
        await packet();
        expect(find("popup")).toBeFalsy();
        expect(finalFocusCalls).toEqual([pressType, "keyboard"]);
        expect(values).toEqual([
          { value: "a", reason: "item-press" },
          { value: "b", reason: "item-press" },
        ]);
      }
      return;
    }
    await React.act(async () => fabric.renderer.render(<App />, surface, null, true));
    await packet();
    const opening = marks();
    if (defaultOpen) {
      expect((await packet("focus", { target: "input" })).focus).toBe(find("input")?.tag);
    } else if (keyboardOpen) {
      expect((await packet("focus", { target: "trigger" })).focus).toBe(find("trigger")?.tag);
      await key(scene === "space" ? " " : "Enter", scene === "space" ? 62 : 66, "trigger");
      // Space requests linked activation on release. Feed its click back before projecting the popup.
      await packet();
    } else {
      await mouse("input");
      expect(opens).toMatchObject([{ open: true, reason: "input-press" }]);
    }
    const opened = await packet();
    if (keyboardOpen) {
      expect(opens).toMatchObject([
        { open: true, reason: "trigger-press", key: scene === "space" ? " " : "Enter" },
      ]);
      expectState(true, "click", opening);
    }
    expectState(true, keyboardOpen ? "click" : undefined);
    const initial = { popup: refs.popup.current!, positioner: refs.positioner.current! };
    const tags = { popup: find("popup")!.tag, positioner: find("positioner")!.tag };
    for (const part of parts) {
      expect(initial[part].isConnected).toBe(true);
      expect(opened.observedHosts[tags[part]]).toMatchObject({
        shown: true,
        identity: expect.any(Number),
      });
    }
    if (scene === "298" || scene === "space") return;

    if (scene === "311") {
      await key("ArrowDown", 20, "input");
      expect(highlighted.at(-1)).toBe("Apple");
      expectState(true, undefined);
    }
    if (scene === "composing") {
      const marked = await packet("compose-text", { text: "a" });
      expect(marked.composingSpan).toEqual([0, 1]);
      const frames = await key("Escape", 111, "input");
      expect(frames.every((frame) => frame.focus === find("input")!.tag)).toBe(true);
      expect(opens).toEqual([]);
      expectState(true, undefined);
      expect(refs.popup.current).toBe(initial.popup);
      const finished = await packet("finish-composition");
      expect(finished.composingSpan).toEqual([-1, -1]);
    }

    const closing = marks();
    if (scene === "456") {
      await commit(false);
    } else if (scene === "326") {
      await mouse("Apple");
    } else if (scene === "311") {
      await key("Enter", 66, "input");
    } else {
      expect(opened.focus).toBe(find("input")?.tag);
      await key("Escape", 111, "input");
    }
    const closingInstant =
      scene === "311" ? "click" : scene === "326" || scene === "456" ? undefined : "dismiss";
    expectState(false, closingInstant, closing);
    const closed = await packet();
    if (scene === "456") {
      expect(opens).toHaveLength(1);
      expect(states.popup.slice(closing.popup)).toContainEqual({
        open: false,
        instant: undefined,
        transitionStatus: "ending",
      });
      for (const part of parts) {
        expect(refs[part].current).toBe(initial[part]);
        expect(closed.observedHosts[tags[part]]).toMatchObject({
          identity: opened.observedHosts[tags[part]].identity,
          shown: false,
        });
      }
      return;
    }
    expect(opens.at(-1)).toMatchObject({
      open: false,
      reason: scene === "311" || scene === "326" ? "item-press" : "escape-key",
    });
    expect(opens.filter(({ open }) => !open)).toHaveLength(1);
    if (scene === "311" || scene === "326") {
      expect(values).toEqual([{ value: "Apple", reason: "item-press" }]);
      expect(closed.text).toBe("Apple");
    }
    if (!retained) {
      for (const part of parts) {
        expect(closed.observedHosts[tags[part]]).toBeUndefined();
        expect(initial[part].isConnected).toBe(false);
      }
      if (scene === "341") {
        const reopening = marks();
        await mouse("external");
        expectState(true, undefined, reopening);
        expectState(true, undefined);
        const reopened = await packet();
        expect(opens).toHaveLength(2);
        for (const part of parts) {
          const tag = find(part)!.tag;
          expect(refs[part].current).not.toBe(initial[part]);
          expect(tag).not.toBe(tags[part]);
          expect(reopened.observedHosts[tag]?.shown).toBe(true);
        }
      }
      return;
    }
    await tick(duration / 2);
    const mid = await packet();
    expectState(false, "dismiss");
    expect(current().popup?.transitionStatus).toBe("ending");
    for (const part of parts) {
      expect(refs[part].current).toBe(initial[part]);
      expect(mid.observedHosts[tags[part]]).toMatchObject({
        identity: opened.observedHosts[tags[part]].identity,
        shown: true,
      });
    }
    expect(mid.observedHosts[tags.popup].alpha).toBeGreaterThan(0);
    expect(mid.observedHosts[tags.popup].alpha).toBeLessThan(1);
    expect(endings).toEqual([]);
    if (scene === "469") {
      const reopening = marks();
      await commit(true);
      const reopened = await packet();
      expectState(true, undefined, reopening);
      expectState(true, undefined);
      expect(endings).toEqual([false]);
      for (const part of parts) {
        expect(refs[part].current).toBe(initial[part]);
        expect(reopened.observedHosts[tags[part]].identity).toBe(
          opened.observedHosts[tags[part]].identity,
        );
      }
    }
    await tick(duration);
    const settled = await packet();
    if (scene === "469") expect(settled.observedHosts[tags.popup]?.alpha).toBe(1);
    for (const part of parts) {
      if (scene === "469") expect(settled.observedHosts[tags[part]]?.shown).toBe(true);
      else expect(settled.observedHosts[tags[part]]).toBeUndefined();
    }
    expect(endings).toEqual([scene !== "469"]);
  } finally {
    write(`${id}-${step}-send`, { action: "done" });
    write(`${id}-summary`, {
      title,
      states,
      opens,
      values,
      highlighted,
      endings,
      finalFocusCalls,
      trace,
    });
  }
});
