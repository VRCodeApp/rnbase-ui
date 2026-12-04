import * as React from "react";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";
import type { Slider as PublicSlider } from "@rnbase-ui/react/slider";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);

const fabric = createFabricHarness({
  getBoundingClientRect: (node) =>
    node.props?.testID === "control" ? [0, 0, 100, 20] : [0, 0, 0, 0],
});
const registry = require("react-native/Libraries/NativeComponent/NativeComponentRegistry");
registry.setRuntimeConfigProvider(() => ({ native: false, verify: false }));

const { Slider } = require("@rnbase-ui/react/slider") as typeof import("@rnbase-ui/react/slider");
const { View } = require("react-native") as typeof import("react-native");
const surface = 1;
const { pointerCapture } = fabric;
let activeContact: { x: number; identifier: number; timestamp: number } | undefined;

afterEach(async () => {
  try {
    if (activeContact) {
      const { x, identifier, timestamp } = activeContact;
      await responder("topTouchCancel", x, identifier, timestamp + 1);
    }
  } finally {
    await React.act(async () => fabric.renderer.stopSurface(surface));
    fabric.reset();
  }
});

async function mount({
  Root = Slider.Root,
  rootProps = { defaultValue: 20 },
  controlProps,
  onValueChange = jest.fn(),
}: {
  Root?: React.ComponentType<PublicSlider.Root.Props>;
  rootProps?: PublicSlider.Root.Props;
  controlProps?: PublicSlider.Control.Props;
  onValueChange?: jest.Mock;
} = {}) {
  const onValueCommitted = jest.fn();
  const controlRef = React.createRef<React.ComponentRef<typeof View>>();
  const render = (props: PublicSlider.Root.Props) =>
    React.act(async () => {
      fabric.renderer.render(
        <View>
          <Root {...props} onValueChange={onValueChange} onValueCommitted={onValueCommitted}>
            <Slider.Control {...controlProps} ref={controlRef} testID="control" nativeID="control">
              <Slider.Thumb testID="thumb" />
            </Slider.Control>
          </Root>
          <View testID="outside" />
        </View>,
        surface,
        null,
        true,
      );
    });
  await render(rootProps);
  const host = fabric.renderer.getPublicInstanceFromRootTag(surface).getElementById("control");
  expect(host?.isConnected).toBe(true);
  expect(controlRef.current === host).toBe(true);
  expect(typeof controlRef.current?.releasePointerCapture).toBe("function");
  await fabric.dispatch(surface, "control", "topLayout", {
    layout: { x: 0, y: 0, width: 100, height: 20 },
  });

  return {
    control: expect.objectContaining({ tag: fabric.find(surface, "control")?.tag }),
    changes: () => onValueChange.mock.calls.map(([value]) => value),
    commits: () => onValueCommitted.mock.calls.map(([value]) => value),
    onValueCommitted,
    setDisabled: (disabled: boolean) => render({ ...rootProps, disabled }),
    unmount: () => React.act(async () => fabric.renderer.stopSurface(surface)),
  };
}

function pointer(type: string, x: number, buttons: number, props?: object, target = "control") {
  return fabric.dispatch(surface, target, type, {
    pointerId: 7,
    pointerType: "mouse",
    isPrimary: true,
    button: type === "topPointerMove" ? -1 : 0,
    buttons,
    clientX: x,
    clientY: 10,
    pageX: x,
    pageY: 10,
    offsetX: x,
    offsetY: 10,
    ...props,
  });
}

function responder(
  type: string,
  x: number,
  identifier: number,
  timestamp: number,
  target = "control",
) {
  const touch = {
    target: fabric.find(surface, target)!.tag,
    identifier,
    timestamp,
    pageX: x,
    pageY: 10,
    locationX: x,
    locationY: 10,
  };
  const ended = type === "topTouchEnd" || type === "topTouchCancel";
  activeContact = ended ? undefined : { x, identifier, timestamp };
  return fabric.dispatch(surface, target, type, {
    ...touch,
    changedTouches: [touch],
    touches: ended ? [] : [touch],
  });
}

describe("<Slider.Root /> › events", () => {
  it("should hedge against a dropped mouseup event", async () => {
    const slider = await mount({ rootProps: { value: 0 } });
    await pointer("topPointerDown", 1, 1);
    expect(slider.changes()).toEqual([1]);
    await pointer("topPointerMove", 10, 1);
    expect(slider.changes()).toEqual([1, 10]);
    await pointer("topPointerMove", 11, 0);
    expect(slider.changes()).toEqual([1, 10]);
    expect(slider.commits()).toEqual([10]);
    await pointer("topPointerMove", 12, 1);
    await pointer("topPointerUp", 12, 0);
    expect(slider.changes()).toEqual([1, 10]);
    expect(slider.commits()).toEqual([10]);
  });
});

describe("<Slider.Root /> › prop: onValueCommitted", () => {
  it.each(["touch", "pen"])("commits a %s track tap", async (pointerType) => {
    function ControlledSlider({ onValueChange, ...props }: PublicSlider.Root.Props) {
      const [value, setValue] = React.useState(0);
      return (
        <Slider.Root
          {...props}
          value={value}
          onValueChange={(next, details) => {
            onValueChange?.(next, details);
            setValue(next as number);
          }}
        />
      );
    }
    const slider = await mount({ Root: ControlledSlider, rootProps: {} });
    const contact = { pointerType, pointerId: 1 };
    await pointer("topPointerDown", 50, 1, contact);
    expect(slider.changes()).toEqual(pointerType === "pen" ? [50] : []);
    await responder("topTouchStart", 50, 1, 100);
    expect(slider.changes()).toEqual([50]);
    expect(fabric.find(surface, "thumb")?.props).toMatchObject({ accessibilityValue: { now: 50 } });
    await pointer("topPointerUp", 50, 0, contact);
    expect(slider.commits()).toEqual(pointerType === "pen" ? [50] : []);
    await responder("topTouchEnd", 50, 1, 110);
    expect(slider.commits()).toEqual([50]);
    expect(slider.onValueCommitted).toHaveBeenCalledWith(
      50,
      expect.objectContaining({ reason: "track-press" }),
    );
  });

  it.each(["mouse", "pen", "touch"])(
    "handles a touch press normally after a cancelled %s gesture",
    async (pointerType) => {
      const prevented: number[] = [];
      let preventPointerDown = false;
      const onPointerDown: NonNullable<PublicSlider.Control.Props["onPointerDown"]> = (event) => {
        if (preventPointerDown) {
          event.preventDefault();
          if (event.defaultPrevented) prevented.push(event.nativeEvent.pointerId);
        }
      };
      const slider = await mount({
        rootProps: { defaultValue: 0 },
        controlProps: { onPointerDown },
      });
      const first = { pointerType, pointerId: 1 };
      await pointer("topPointerDown", 50, 1, first);
      if (pointerType === "touch") await responder("topTouchStart", 50, 1, 100);
      expect(slider.changes()).toEqual([50]);
      await pointer("topPointerCancel", 50, 0, first);
      if (pointerType === "touch") await responder("topTouchCancel", 50, 1, 110);
      expect(slider.commits()).toEqual([50]);
      slider.onValueCommitted.mockClear();

      preventPointerDown = true;
      const fresh = { pointerType: "touch", pointerId: 2 };
      await pointer("topPointerDown", 30, 1, fresh);
      expect(prevented).toEqual([2]);
      expect(slider.changes()).toEqual([50]);
      await responder("topTouchStart", 30, 2, 200);
      expect(slider.changes()).toEqual([50, 30]);
      await pointer("topPointerUp", 30, 0, fresh);
      expect(slider.commits()).toEqual([]);
      await responder("topTouchEnd", 30, 2, 210);
      expect(slider.commits()).toEqual([30]);
      expect(slider.onValueCommitted).toHaveBeenCalledWith(
        30,
        expect.objectContaining({ reason: "track-press" }),
      );
    },
  );

  it.each(["touch", "pen"])(
    "does not change the value on a %s tap on the thumb",
    async (pointerType) => {
      const slider = await mount({ rootProps: { defaultValue: 100, step: 3 } });
      await fabric.dispatch(surface, "thumb", "topLayout", {
        layout: { x: 95, y: 0, width: 10, height: 10 },
      });
      const contact = { pointerType, pointerId: 1, offsetX: 5 };
      await pointer("topPointerDown", 100, 1, contact, "thumb");
      await responder("topTouchStart", 100, 1, 100, "thumb");
      expect(fabric.setIsJSResponder).toHaveBeenCalledWith(slider.control, true, true);
      await pointer("topPointerUp", 100, 0, contact, "thumb");
      await responder("topTouchEnd", 100, 1, 110, "thumb");
      expect(slider.changes()).toEqual([]);
      expect(slider.commits()).toEqual([]);
      expect(fabric.find(surface, "thumb")?.props).toMatchObject({
        accessibilityValue: { now: 100 },
      });
    },
  );
});

describe("<Slider.Control />", () => {
  it("releases pointer capture when the interaction ends", async () => {
    const slider = await mount();
    await pointer("topPointerDown", 40, 1);
    expect(pointerCapture.release).not.toHaveBeenCalled();
    await pointer("topPointerUp", 40, 0);
    expect(pointerCapture.release).toHaveBeenCalledWith(slider.control, 7);
    expect(pointerCapture.release).toHaveBeenCalledTimes(1);
    expect(pointerCapture.set).toHaveBeenCalledWith(slider.control, 7);
    expect(pointerCapture.has).toHaveBeenCalledWith(slider.control, 7);
  });
});

describe("<Slider.Control /> › cancelled gestures", () => {
  async function cancelPointerDrag(pointerType: string, disableDuringTouch: boolean) {
    const slider = await mount({
      controlProps: {
        render: (props, state) => (
          <View {...props} accessibilityHint={state.dragging ? "dragging" : "idle"} />
        ),
      },
    });
    const controlProps = () => fabric.find(surface, "control")?.props;
    if (disableDuringTouch) {
      await pointer("topPointerDown", 40, 1, { pointerId: 1, pointerType: "touch" });
      await responder("topTouchStart", 40, 1, 100);
      await slider.setDisabled(true);
      await responder("topTouchCancel", 40, 1, 110);
      expect(slider.commits()).toEqual([]);
      await slider.setDisabled(false);
    }

    await pointer("topPointerDown", disableDuringTouch ? 50 : 40, 1, { pointerType });
    await pointer("topPointerMove", 70, 1, { pointerType });
    expect(controlProps()).toMatchObject({ accessibilityHint: "dragging" });
    await pointer("topPointerCancel", 70, 0, { pointerType });
    expect(slider.commits()).toEqual([70]);
    expect(slider.onValueCommitted).toHaveBeenCalledWith(
      70,
      expect.objectContaining({ reason: "drag" }),
    );
    expect(controlProps()).toMatchObject({ accessibilityHint: "idle" });
    const changes = slider.changes();
    if (!disableDuringTouch) await pointer("topPointerDown", 90, 1, { pointerType }, "outside");
    await pointer("topPointerMove", 90, 1, { pointerType }, "outside");
    await pointer("topPointerUp", 90, 0, { pointerType }, "outside");
    expect(slider.changes()).toEqual(changes);
    expect(slider.commits()).toEqual([70]);
  }

  it.each(["mouse", "pen"])(
    "ends a cancelled %s drag after disabling and re-enabling during a touch drag",
    (pointerType) => cancelPointerDrag(pointerType, true),
  );
  it.each(["mouse", "pen"])("commits and ends a %s drag on pointercancel", (pointerType) =>
    cancelPointerDrag(pointerType, false),
  );
});

describe("Slider native pointer ownership", () => {
  it("ignores other pointers and events delivered outside the control", async () => {
    const slider = await mount();
    await pointer("topPointerDown", 40, 1, { offsetX: 0 }, "thumb");
    await pointer("topPointerDown", 90, 1, { pointerId: 8 });
    await pointer("topPointerMove", 90, 1, { pointerId: 8 });
    await pointer("topPointerUp", 90, 0, { pointerId: 8 });
    await pointer("topPointerCancel", 90, 0, { pointerType: "pen" });
    await pointer("topPointerUp", 90, 0, {}, "outside");
    expect(slider.changes()).toEqual([40]);
    expect(slider.commits()).toEqual([]);
    expect(pointerCapture.set).toHaveBeenCalledTimes(1);
    expect(pointerCapture.release).not.toHaveBeenCalled();
    await pointer("topPointerMove", 60, 1);
    await pointer("topPointerUp", 60, 0);
    expect(slider.changes()).toEqual([40, 60]);
    expect(slider.commits()).toEqual([60]);
    expect(pointerCapture.release).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["pointer first with matching IDs", true, 7, 100],
    ["responder first with matching IDs", false, 7, 100],
    ["pointer first with separately allocated IDs", true, 1, undefined],
    ["responder first with separately allocated IDs", false, 1, undefined],
  ] as const)(
    "commits once with compatibility events arriving %s",
    async (_, pointerFirst, id, timestamp) => {
      const slider = await mount();
      const mouseDown = () => pointer("topPointerDown", 40, 1, { timestamp });
      const touchStart = () => responder("topTouchStart", 40, id, 100);
      await (pointerFirst ? mouseDown() : touchStart());
      expect(slider.changes()).toEqual([40]);
      await (pointerFirst ? touchStart() : mouseDown());
      expect(pointerCapture.set).toHaveBeenCalledTimes(1);
      expect(fabric.setIsJSResponder).toHaveBeenCalledWith(slider.control, true, true);
      expect(slider.changes()).toEqual([40]);
      await responder("topTouchMove", 60, id, 110);
      expect(slider.changes()).toEqual([40]);
      await pointer("topPointerMove", 60, 1);
      await responder("topTouchMove", 61, id, 115);

      const mouseEnd = () => pointer("topPointerUp", 60, 0);
      const touchEnd = () => responder("topTouchEnd", 60, id, 120);
      await (pointerFirst ? mouseEnd() : touchEnd());
      expect(slider.commits()).toEqual(pointerFirst ? [60] : []);
      await (pointerFirst ? touchEnd() : mouseEnd());
      expect(slider.changes()).toEqual([40, 60]);
      expect(slider.commits()).toEqual([60]);
      expect(fabric.setIsJSResponder).toHaveBeenCalledWith(slider.control, false, false);
      expect(pointerCapture.release).toHaveBeenCalledTimes(1);

      await responder("topTouchStart", 80, 2, 200);
      await responder("topTouchEnd", 80, 2, 210);
      expect(slider.changes()).toEqual([40, 60, 80]);
      expect(slider.commits()).toEqual([60, 80]);
    },
  );

  it("keeps a canceled track change out of the compatibility commit", async () => {
    type OnValueChange = NonNullable<PublicSlider.Root.Props["onValueChange"]>;
    const onValueChange = jest.fn<void, Parameters<OnValueChange>>((_, details) =>
      details.cancel(),
    );
    const slider = await mount({ onValueChange });
    await responder("topTouchStart", 40, 7, 100);
    await pointer("topPointerDown", 40, 1, { timestamp: 100 });
    await responder("topTouchEnd", 40, 7, 120);
    await pointer("topPointerUp", 40, 0);
    expect(slider.changes()).toEqual([40]);
    expect(slider.commits()).toEqual([]);
    expect(pointerCapture.release).toHaveBeenCalledWith(slider.control, 7);
  });

  it("preserves a responder press when a separate mouse presses at the same position", async () => {
    const slider = await mount();
    await responder("topTouchStart", 40, 7, 100);
    await pointer("topPointerDown", 40, 1, { timestamp: 110 });
    await pointer("topPointerUp", 40, 0);
    expect(slider.changes()).toEqual([40]);
    expect(slider.commits()).toEqual([]);
    expect(pointerCapture.set).not.toHaveBeenCalled();
    await responder("topTouchMove", 60, 7, 120);
    await responder("topTouchEnd", 60, 7, 130);
    expect(slider.changes()).toEqual([40, 60]);
    expect(slider.commits()).toEqual([60]);
  });

  it("leaves touch presses and pointer cancellation to the responder", async () => {
    const slider = await mount();
    await pointer("topPointerDown", 40, 1, { pointerType: "touch" });
    expect(slider.changes()).toEqual([]);
    await responder("topTouchStart", 40, 7, 100);
    await pointer("topPointerCancel", 50, 0, { pointerType: "touch" });
    expect(slider.commits()).toEqual([]);
    await responder("topTouchMove", 60, 7, 110);
    await responder("topTouchCancel", 60, 7, 120);
    expect(slider.changes()).toEqual([40, 60]);
    expect(slider.commits()).toEqual([60]);
    expect(pointerCapture.set).not.toHaveBeenCalled();
    expect(pointerCapture.release).not.toHaveBeenCalled();
  });

  it("tracks an Android pen tip when the native button mask stays zero", async () => {
    type Contact = { target: number; identifier: number };
    type Sample = {
      type: string;
      payload: {
        target: number;
        touches?: Contact[];
        changedTouches?: Contact[];
        pointerType?: string;
        buttons?: number;
        button?: number;
      };
    };
    const { env } = require("node:process") as { env: Record<string, string | undefined> };
    const recording: { tag: number; enabled: Sample[]; default: Sample[] } = require(
      env.RNBASE_SLIDER_PEN_EVENTS ?? "./android-drawer-text-selection/slider-pen-events.json",
    );
    for (const mode of ["default", "enabled"] as const) {
      const slider = await mount();
      const tag = fabric.find(surface, "control")!.tag;
      const phases =
        mode === "default"
          ? ["topTouchStart", "topTouchMove", "topTouchCancel"]
          : [
              "topTouchStart",
              "topPointerDown",
              "topTouchMove",
              "topPointerMove",
              "topTouchCancel",
              "topPointerCancel",
            ];
      const samples = recording[mode];
      expect(samples.map((sample) => sample.type)).toEqual(phases);
      const hover = { pointerType: "pen", button: -1 };
      await pointer("topPointerMove", 35, 0, hover);
      expect(slider.changes()).toEqual([]);
      for (const { type, payload } of samples) {
        expect(payload.target).toBe(recording.tag);
        const event = { ...payload, target: tag };
        for (const key of ["touches", "changedTouches"] as const) {
          if (payload[key])
            event[key] = payload[key].map((contact) => {
              expect(contact.target).toBe(recording.tag);
              return { ...contact, target: tag };
            });
        }
        if (type.startsWith("topPointer")) {
          expect(payload).toMatchObject({ pointerType: "pen", buttons: 0, button: -1 });
        }
        await fabric.dispatch(surface, "control", type, event);
        expect(slider.commits()).toEqual(type === phases.at(-1) ? [70] : []);
      }
      await pointer("topPointerMove", 90, 0, hover);
      expect(slider.changes()).toEqual([40, 70]);
      expect(slider.commits()).toEqual([70]);
      expect(pointerCapture.release).toHaveBeenCalledTimes(mode === "enabled" ? 1 : 0);
      await slider.unmount();
    }
  });

  it("keeps the owning pen through unrelated contacts and compatibility touches", async () => {
    const slider = await mount();
    await pointer("topPointerDown", 40, 2, { pointerType: "pen", button: 2 });
    await pointer("topPointerDown", 40, 1, { pointerType: "pen", isPrimary: false });
    expect(slider.changes()).toEqual([]);
    await responder("topTouchStart", 40, 7, 100);
    await pointer("topPointerDown", 40, 1, { pointerType: "pen", timestamp: 100 });
    await pointer("topPointerCancel", 60, 0, { pointerType: "mouse" });
    await pointer("topPointerCancel", 60, 0, { pointerType: "pen", pointerId: 8 });
    await responder("topTouchEnd", 40, 7, 110);
    expect(slider.commits()).toEqual([]);
    await pointer("topPointerMove", 70, 1, { pointerType: "pen" });
    await pointer("topPointerCancel", 70, 0, { pointerType: "pen" });
    expect(slider.changes()).toEqual([40, 70]);
    expect(slider.commits()).toEqual([70]);
    expect(pointerCapture.release).toHaveBeenCalledTimes(1);
  });

  it("ignores secondary and prevented mouse presses", async () => {
    type PointerDown = NonNullable<PublicSlider.Control.Props["onPointerDown"]>;
    const onPointerDown = jest.fn<void, Parameters<PointerDown>>();
    const slider = await mount({ controlProps: { onPointerDown } });
    await pointer("topPointerDown", 40, 2, { button: 2 });
    await pointer("topPointerUp", 40, 0, { button: 2 });
    onPointerDown.mockImplementationOnce((event) => event.preventDefault());
    await pointer("topPointerDown", 40, 1);
    await pointer("topPointerUp", 40, 0);
    expect(onPointerDown).toHaveBeenCalledTimes(2);
    expect(slider.changes()).toEqual([]);
    expect(slider.commits()).toEqual([]);
    expect(pointerCapture.set).not.toHaveBeenCalled();
  });

  it("releases on disable and unmount without committing the active gesture", async () => {
    const slider = await mount();
    await pointer("topPointerDown", 40, 1, { pointerId: 0 });
    await slider.setDisabled(true);
    await pointer("topPointerDown", 50, 1);
    await pointer("topPointerUp", 50, 0);
    expect(slider.changes()).toEqual([40]);
    expect(slider.commits()).toEqual([]);
    expect(pointerCapture.release).toHaveBeenCalledWith(slider.control, 0);
    await slider.setDisabled(false);
    await pointer("topPointerDown", 60, 1);
    await slider.unmount();
    expect(slider.changes()).toEqual([40, 60]);
    expect(slider.commits()).toEqual([]);
    expect(pointerCapture.release).toHaveBeenCalledWith(slider.control, 7);
    expect(pointerCapture.release).toHaveBeenCalledTimes(2);
  });

  it.each(["topPointerCancel", "topLostPointerCapture"])(
    "ends the owning mouse on %s",
    async (end) => {
      const slider = await mount();
      await pointer("topPointerDown", 40, 1);
      await pointer("topPointerMove", 60, 1);
      await pointer(end, 60, 0);
      await pointer("topPointerMove", 80, 1);
      await pointer("topPointerUp", 80, 0);
      expect(slider.changes()).toEqual([40, 60]);
      expect(slider.commits()).toEqual([60]);
      expect(pointerCapture.release).toHaveBeenCalledTimes(1);
    },
  );

  it("completes a gesture when the native bridge reports capture is unavailable", async () => {
    pointerCapture.set.mockImplementationOnce(() => {
      throw Object.assign(new Error("Pointer unavailable"), { name: "NotFoundError" });
    });
    const slider = await mount();
    await pointer("topPointerDown", 40, 1);
    await pointer("topPointerMove", 60, 1);
    await pointer("topPointerUp", 60, 0);
    expect(slider.changes()).toEqual([40, 60]);
    expect(slider.commits()).toEqual([60]);
    expect(pointerCapture.has).toHaveBeenCalledWith(slider.control, 7);
    expect(pointerCapture.release).not.toHaveBeenCalled();
  });
});
