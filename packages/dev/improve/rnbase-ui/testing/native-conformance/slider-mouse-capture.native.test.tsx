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
  rootProps = { defaultValue: 20 },
  controlProps,
  onValueChange = jest.fn(),
}: {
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
          <Slider.Root {...props} onValueChange={onValueChange} onValueCommitted={onValueCommitted}>
            <Slider.Control {...controlProps} ref={controlRef} testID="control" nativeID="control">
              <Slider.Thumb testID="thumb" />
            </Slider.Control>
          </Slider.Root>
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
    setDisabled: (disabled: boolean) => render({ ...rootProps, disabled }),
    unmount: () => React.act(async () => fabric.renderer.stopSurface(surface)),
  };
}

function mouse(type: string, x: number, buttons: number, props?: object, target = "control") {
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

function responder(type: string, x: number, identifier: number, timestamp: number) {
  const touch = {
    target: fabric.find(surface, "control")!.tag,
    identifier,
    timestamp,
    pageX: x,
    pageY: 10,
    locationX: x,
    locationY: 10,
  };
  const ended = type === "topTouchEnd" || type === "topTouchCancel";
  activeContact = ended ? undefined : { x, identifier, timestamp };
  return fabric.dispatch(surface, "control", type, {
    ...touch,
    changedTouches: [touch],
    touches: ended ? [] : [touch],
  });
}

describe("<Slider.Root /> › events", () => {
  it("should hedge against a dropped mouseup event", async () => {
    const slider = await mount({ rootProps: { value: 0 } });
    await mouse("topPointerDown", 1, 1);
    expect(slider.changes()).toEqual([1]);
    await mouse("topPointerMove", 10, 1);
    expect(slider.changes()).toEqual([1, 10]);
    await mouse("topPointerMove", 11, 0);
    expect(slider.changes()).toEqual([1, 10]);
    expect(slider.commits()).toEqual([10]);
    await mouse("topPointerMove", 12, 1);
    await mouse("topPointerUp", 12, 0);
    expect(slider.changes()).toEqual([1, 10]);
    expect(slider.commits()).toEqual([10]);
  });
});

describe("<Slider.Control />", () => {
  it("releases pointer capture when the interaction ends", async () => {
    const slider = await mount();
    await mouse("topPointerDown", 40, 1);
    expect(pointerCapture.release).not.toHaveBeenCalled();
    await mouse("topPointerUp", 40, 0);
    expect(pointerCapture.release).toHaveBeenCalledWith(slider.control, 7);
    expect(pointerCapture.release).toHaveBeenCalledTimes(1);
    expect(pointerCapture.set).toHaveBeenCalledWith(slider.control, 7);
    expect(pointerCapture.has).toHaveBeenCalledWith(slider.control, 7);
  });
});

describe("Slider native mouse ownership", () => {
  it("ignores other pointers and events delivered outside the control", async () => {
    const slider = await mount();
    await mouse("topPointerDown", 40, 1, { offsetX: 0 }, "thumb");
    await mouse("topPointerDown", 90, 1, { pointerId: 8 });
    await mouse("topPointerMove", 90, 1, { pointerId: 8 });
    await mouse("topPointerUp", 90, 0, { pointerId: 8 });
    await mouse("topPointerCancel", 90, 0, { pointerType: "pen" });
    await mouse("topPointerUp", 90, 0, {}, "outside");
    expect(slider.changes()).toEqual([40]);
    expect(slider.commits()).toEqual([]);
    expect(pointerCapture.set).toHaveBeenCalledTimes(1);
    expect(pointerCapture.release).not.toHaveBeenCalled();
    await mouse("topPointerMove", 60, 1);
    await mouse("topPointerUp", 60, 0);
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
      const mouseDown = () => mouse("topPointerDown", 40, 1, { timestamp });
      const touchStart = () => responder("topTouchStart", 40, id, 100);
      await (pointerFirst ? mouseDown() : touchStart());
      expect(slider.changes()).toEqual([40]);
      await (pointerFirst ? touchStart() : mouseDown());
      expect(pointerCapture.set).toHaveBeenCalledTimes(1);
      expect(fabric.setIsJSResponder).toHaveBeenCalledWith(slider.control, true, true);
      expect(slider.changes()).toEqual([40]);
      await responder("topTouchMove", 60, id, 110);
      expect(slider.changes()).toEqual([40]);
      await mouse("topPointerMove", 60, 1);
      await responder("topTouchMove", 61, id, 115);

      const mouseEnd = () => mouse("topPointerUp", 60, 0);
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
    await mouse("topPointerDown", 40, 1, { timestamp: 100 });
    await responder("topTouchEnd", 40, 7, 120);
    await mouse("topPointerUp", 40, 0);
    expect(slider.changes()).toEqual([40]);
    expect(slider.commits()).toEqual([]);
    expect(pointerCapture.release).toHaveBeenCalledWith(slider.control, 7);
  });

  it("preserves a responder press when a separate mouse presses at the same position", async () => {
    const slider = await mount();
    await responder("topTouchStart", 40, 7, 100);
    await mouse("topPointerDown", 40, 1, { timestamp: 110 });
    await mouse("topPointerUp", 40, 0);
    expect(slider.changes()).toEqual([40]);
    expect(slider.commits()).toEqual([]);
    expect(pointerCapture.set).not.toHaveBeenCalled();
    await responder("topTouchMove", 60, 7, 120);
    await responder("topTouchEnd", 60, 7, 130);
    expect(slider.changes()).toEqual([40, 60]);
    expect(slider.commits()).toEqual([60]);
  });

  it.each(["touch", "pen"])(
    "leaves %s presses and cancellation to the responder",
    async (pointerType) => {
      const slider = await mount();
      await mouse("topPointerDown", 40, 1, { pointerType });
      expect(slider.changes()).toEqual([]);
      await responder("topTouchStart", 40, 7, 100);
      await mouse("topPointerCancel", 50, 0, { pointerType });
      expect(slider.commits()).toEqual([]);
      await responder("topTouchMove", 60, 7, 110);
      await responder("topTouchCancel", 60, 7, 120);
      expect(slider.changes()).toEqual([40, 60]);
      expect(slider.commits()).toEqual([60]);
      expect(pointerCapture.set).not.toHaveBeenCalled();
      expect(pointerCapture.release).not.toHaveBeenCalled();
    },
  );

  it("ignores secondary and prevented mouse presses", async () => {
    type PointerDown = NonNullable<PublicSlider.Control.Props["onPointerDown"]>;
    const onPointerDown = jest.fn<void, Parameters<PointerDown>>();
    const slider = await mount({ controlProps: { onPointerDown } });
    await mouse("topPointerDown", 40, 2, { button: 2 });
    await mouse("topPointerUp", 40, 0, { button: 2 });
    onPointerDown.mockImplementationOnce((event) => event.preventDefault());
    await mouse("topPointerDown", 40, 1);
    await mouse("topPointerUp", 40, 0);
    expect(onPointerDown).toHaveBeenCalledTimes(2);
    expect(slider.changes()).toEqual([]);
    expect(slider.commits()).toEqual([]);
    expect(pointerCapture.set).not.toHaveBeenCalled();
  });

  it("releases on disable and unmount without committing the active gesture", async () => {
    const slider = await mount();
    await mouse("topPointerDown", 40, 1, { pointerId: 0 });
    await slider.setDisabled(true);
    await mouse("topPointerDown", 50, 1);
    await mouse("topPointerUp", 50, 0);
    expect(slider.changes()).toEqual([40]);
    expect(slider.commits()).toEqual([]);
    expect(pointerCapture.release).toHaveBeenCalledWith(slider.control, 0);
    await slider.setDisabled(false);
    await mouse("topPointerDown", 60, 1);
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
      await mouse("topPointerDown", 40, 1);
      await mouse("topPointerMove", 60, 1);
      await mouse(end, 60, 0);
      await mouse("topPointerMove", 80, 1);
      await mouse("topPointerUp", 80, 0);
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
    await mouse("topPointerDown", 40, 1);
    await mouse("topPointerMove", 60, 1);
    await mouse("topPointerUp", 60, 0);
    expect(slider.changes()).toEqual([40, 60]);
    expect(slider.commits()).toEqual([60]);
    expect(pointerCapture.has).toHaveBeenCalledWith(slider.control, 7);
    expect(pointerCapture.release).not.toHaveBeenCalled();
  });
});
