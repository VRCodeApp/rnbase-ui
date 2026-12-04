import * as React from "react";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";
import { dispatchMousePhase, mouse } from "#android-choice-mouse";

jest.unmock("react-native/Libraries/Components/TextInput/TextInput");
jest.unmock("react-native/Libraries/Text/Text");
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
const { NumberField } =
  require("@rnbase-ui/react/number-field") as typeof import("@rnbase-ui/react/number-field");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const surface = 1;
const inputText = () => fabric.find(surface, "input")?.props?.text;

async function dispatch(type: "topPointerDown" | "topPointerUp") {
  const phase = mouse.enabled.find((sample) => sample.type === type)!;
  await dispatchMousePhase(fabric, surface, "stepper", phase);
}

async function edit(text: string) {
  const target = fabric.find(surface, "input")!.tag;
  await fabric.dispatch(surface, "input", "topFocus", { target });
  await fabric.dispatch(surface, "input", "topChange", { target, text, eventCount: 1 });
  expect(inputText()).toBe(text);
}

const steppers = [
  {
    name: "NumberField.Increment",
    Stepper: NumberField.Increment,
    step: 1,
    reason: "increment-press",
  },
  {
    name: "NumberField.Decrement",
    Stepper: NumberField.Decrement,
    step: -1,
    reason: "decrement-press",
  },
];

beforeEach(() => jest.useFakeTimers());
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  jest.useRealTimers();
});

describe("useNumberFieldStepperButton", () => {
  describe.each(steppers)("<$name />", ({ Stepper, step, reason }) => {
    async function mount(props: React.ComponentProps<typeof NumberField.Root> = {}) {
      await React.act(async () =>
        fabric.renderer.render(
          <NumberField.Root defaultValue={0} {...props}>
            <Stepper testID="stepper" />
            <NumberField.Input testID="input" />
          </NumberField.Root>,
          surface,
          null,
          true,
        ),
      );
    }

    describe("dirty input", () => {
      it("steps when input is dirty but not blurred (pointerdown)", async () => {
        await mount();
        await edit("100");
        await dispatch("topPointerDown");
        expect(inputText()).toBe(String(100 + step));
      });
    });

    describe("press and hold", () => {
      it("steps continuously when holding pointerdown", async () => {
        const commit = jest.fn();
        await mount({ onValueCommitted: commit });
        await dispatch("topPointerDown");
        expect(inputText()).toBe(String(step));
        await React.act(async () => jest.advanceTimersByTime(400));
        for (const count of [2, 3, 4]) {
          await React.act(async () => jest.advanceTimersByTime(60));
          expect(inputText()).toBe(String(count * step));
        }
        expect(commit).not.toHaveBeenCalled();
        await dispatch("topPointerUp");
        await React.act(async () => jest.advanceTimersByTime(60));
        expect(inputText()).toBe(String(4 * step));
        expect(commit.mock.calls.map(([value]) => value)).toEqual([4 * step]);
      });

      it("does not step twice with pointerdown and click", async () => {
        const change = jest.fn();
        const commit = jest.fn();
        await mount({ onValueChange: change, onValueCommitted: commit });
        for (const phase of mouse.enabled) {
          await dispatchMousePhase(fabric, surface, "stepper", phase);
        }
        expect(inputText()).toBe(String(step));
        expect(change.mock.calls.map(([value]) => value)).toEqual([step]);
        expect(commit.mock.calls.map(([value]) => value)).toEqual([step]);
      });

      it("only commits a vetoed mouse press on its matching release", async () => {
        const commit = jest.fn();
        const change = jest.fn((_value, details) => details.cancel());
        await mount({ defaultValue: 12, onValueChange: change, onValueCommitted: commit });
        const down = mouse.enabled.find((phase) => phase.type === "topPointerDown")!;
        const up = mouse.enabled.find((phase) => phase.type === "topPointerUp")!;
        await dispatch("topPointerDown");
        await fabric.dispatch(surface, "stepper", "topPointerUp", {
          ...up.payload,
          pointerId: up.payload.pointerId! + 1,
        });
        expect(commit).not.toHaveBeenCalled();
        await fabric.dispatch(surface, "stepper", "topPointerCancel", down.payload);
        await dispatch("topPointerUp");
        expect(commit).not.toHaveBeenCalled();

        // The stock Android stream ends its touch contact before pointer-up and click.
        for (const phase of mouse.enabled) {
          await dispatchMousePhase(fabric, surface, "stepper", phase);
        }
        expect(change.mock.calls.map(([value]) => value)).toEqual([12 + step, 12 + step]);
        expect(commit.mock.calls.map(([value]) => value)).toEqual([12]);
        expect(inputText()).toBe("12");
      });

      it("does not commit a stale value when the first hold tick is canceled after dirty input", async () => {
        const commit = jest.fn();
        const attempted = jest.fn();
        let veto = false;
        function Controlled() {
          const [value, setValue] = React.useState<number | null>(0);
          return (
            <NumberField.Root
              value={value}
              onValueCommitted={commit}
              onValueChange={(next, details) => {
                attempted(next);
                if (veto) {
                  veto = false;
                  details.cancel();
                } else {
                  setValue(next);
                }
              }}
            >
              <NumberField.Input testID="input" />
              <Stepper testID="stepper" />
              <Button testID="external" onClick={() => setValue(10)}>
                External
              </Button>
            </NumberField.Root>
          );
        }
        await React.act(async () => fabric.renderer.render(<Controlled />, surface, null, true));
        await fabric.dispatch(surface, "stepper", "topClick");
        expect(commit.mock.calls.map(([value]) => value)).toEqual([step]);
        await fabric.dispatch(surface, "external", "topClick");
        expect(inputText()).toBe("10");
        await edit("-");
        veto = true;
        attempted.mockClear();
        await dispatch("topPointerDown");
        expect(attempted.mock.calls).toEqual([[10 + step]]);
        expect(commit).toHaveBeenCalledTimes(1);
        await dispatch("topPointerUp");
        expect(commit.mock.calls.map(([value]) => value)).toEqual([step, 10]);
        expect(commit.mock.lastCall![1].reason).toBe(reason);
      });
    });
  });
});

type Modifier = "shift" | "alt" | "plain";
type ModifierKey = "shiftUp" | "altUp" | "altDown";
const modifierEvents = require(
  process.env.RNBASE_STEPPER_POINTER_EVENTS ??
    "./android-drawer-text-selection/number-field-modified-pointer.json",
) as Record<Modifier | ModifierKey, { type: string; payload: Record<string, unknown> }>;

async function checkModifiedPresses(
  Stepper: typeof NumberField.Increment,
  props: React.ComponentProps<typeof NumberField.Root>,
  sequence: Array<[Modifier, number] | ModifierKey>,
) {
  const change = jest.fn();
  const commit = jest.fn();
  const onFieldKey = jest.fn();
  const onEditorKey = jest.fn();
  await React.act(async () =>
    fabric.renderer.render(
      <NumberField.Root
        testID="field"
        {...props}
        onValueChange={change}
        onValueCommitted={commit}
        onKeyDown={onFieldKey}
      >
        <NumberField.Input testID="input" onKeyUp={onEditorKey} />
        <Stepper testID="stepper" />
      </NumberField.Root>,
      surface,
      null,
      true,
    ),
  );
  const expectedValues = [];
  for (const action of sequence) {
    if (typeof action === "string") {
      const host = action === "altDown" ? "field" : "input";
      const { type, payload } = modifierEvents[action];
      await fabric.dispatch(surface, host, type, {
        ...payload,
        target: fabric.find(surface, host)!.tag,
      });
      expect(action === "altDown" ? onFieldKey : onEditorKey).toHaveBeenCalledTimes(1);
      continue;
    }
    const [modifier, expected] = action;
    expectedValues.push(expected);
    const { type, payload } = modifierEvents[modifier];
    await fabric.dispatch(surface, "stepper", type, {
      ...payload,
      target: fabric.find(surface, "stepper")!.tag,
    });
    expect(inputText()).toBe(expected.toLocaleString());
    await dispatch("topPointerUp");
  }
  expect(change.mock.calls.map(([value]) => value)).toEqual(expectedValues);
  expect(commit.mock.calls.map(([value]) => value)).toEqual(expectedValues);
}

describe("<NumberField />", () => {
  describe("prop: largeStep", () => {
    it("should increment the value by the default `largeStep` prop of 10 while holding the shift key", () =>
      checkModifiedPresses(NumberField.Increment, { defaultValue: 5 }, [["shift", 15]]));
    it("should decrement the value by the default `largeStep` prop of 10 while holding the shift key", () =>
      checkModifiedPresses(NumberField.Decrement, { defaultValue: 6 }, [["shift", -4]]));
    it("should use explicit `largeStep` value if provided while holding the shift key", () =>
      checkModifiedPresses(NumberField.Increment, { defaultValue: 5, largeStep: 5 }, [
        ["shift", 10],
      ]));
    it("should not use the `largeStep` prop if no longer holding the shift key", () =>
      checkModifiedPresses(NumberField.Increment, { defaultValue: 5, largeStep: 5 }, [
        ["shift", 10],
        "shiftUp",
        ["shift", 15],
        ["plain", 16],
      ]));
  });
  describe("prop: smallStep", () => {
    it("should increment the value by the default `smallStep` prop of 0.1 while holding the alt key", () =>
      checkModifiedPresses(NumberField.Increment, { defaultValue: 5 }, [["alt", 5.1]]));
    it("should decrement the value by the default `smallStep` prop of 0.1 while holding the alt key", () =>
      checkModifiedPresses(NumberField.Decrement, { defaultValue: 6 }, [["alt", 5.9]]));
    it("should use explicit `smallStep` value if provided while holding the alt key", () =>
      checkModifiedPresses(NumberField.Increment, { defaultValue: 5, smallStep: 0.5 }, [
        "altDown",
        ["alt", 5.5],
      ]));
    it("should not use the `smallStep` prop if no longer holding the alt key", () =>
      checkModifiedPresses(NumberField.Increment, { defaultValue: 5, smallStep: 0.5 }, [
        ["alt", 5.5],
        "altUp",
        ["plain", 6.5],
      ]));
  });
});
