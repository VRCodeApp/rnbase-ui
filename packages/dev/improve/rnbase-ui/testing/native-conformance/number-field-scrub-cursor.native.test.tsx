import * as React from "react";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";
import type { NumberField as PublicNumberField } from "@rnbase-ui/react/number-field";

jest.unmock("react-native/Libraries/Components/TextInput/TextInput");
jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  process.env.RNBASE_SCRUB_CURSOR_IOS
    ? jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.ios")
    : jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);

const fabric = createFabricHarness({
  getInnerSize: (node) => (node.name === "Root" ? [320, 420] : [20, 20]),
  getBoundingClientRect: (node) =>
    node.props?.testID === "second" ? [200, 100, 20, 20] : [100, 100, 20, 20],
});
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);

const { NumberField } =
  require("@rnbase-ui/react/number-field") as typeof import("@rnbase-ui/react/number-field");
const { View } = require("react-native") as typeof import("react-native");
const surface = 1;
const first = "first";
const second = "second";
const find = (id: string) => fabric.find(surface, id);

type TestProps = {
  cursor?: React.ReactNode;
  secondCursor?: boolean;
  showFirst?: boolean;
  areaProps?: PublicNumberField.ScrubArea.Props;
  rootProps?: PublicNumberField.Root.Props;
};

const render = ({ cursor, secondCursor, showFirst = true, areaProps, rootProps }: TestProps = {}) =>
  React.act(async () => {
    fabric.renderer.render(
      <NumberField.Root testID="root" defaultValue={0} {...rootProps}>
        <NumberField.Input testID="input" />
        {showFirst && (
          <NumberField.ScrubArea
            testID={first}
            style={{ position: "absolute", left: 100, top: 100, width: 20, height: 20 }}
            {...areaProps}
          >
            {cursor ?? <NumberField.ScrubAreaCursor testID="cursor" />}
          </NumberField.ScrubArea>
        )}
        {secondCursor && (
          <NumberField.ScrubArea testID={second}>
            <NumberField.ScrubAreaCursor testID="second-cursor" />
          </NumberField.ScrubArea>
        )}
      </NumberField.Root>,
      surface,
      null,
      true,
    );
  });

function mouse(type: string, x = 110, y = 110, props?: object, target = first) {
  return fabric.dispatch(surface, target, type, {
    pointerType: "mouse",
    pointerId: 7,
    button: type === "topPointerMove" ? -1 : 0,
    buttons: type === "topPointerUp" || type === "topPointerCancel" ? 0 : 1,
    isPrimary: true,
    clientX: x,
    clientY: y,
    pageX: x,
    pageY: y,
    offsetX: x - 100,
    offsetY: y - 100,
    ...props,
  });
}

let activeContact = false;
function responder(type: string, x = 110, y = 110, target = first, identifier = 1) {
  const touch = {
    target: find(target)!.tag,
    identifier,
    timestamp: 100,
    pageX: x,
    pageY: y,
    locationX: x - 100,
    locationY: y - 100,
  };
  activeContact = type !== "topTouchEnd" && type !== "topTouchCancel";
  return fabric.dispatch(surface, target, type, {
    ...touch,
    changedTouches: [touch],
    touches: activeContact ? [touch] : [],
  });
}

afterEach(async () => {
  try {
    if (activeContact && find(first)) await responder("topTouchCancel");
  } finally {
    activeContact = false;
    await React.act(async () => fabric.renderer.stopSurface(surface));
    fabric.reset();
  }
});

describe("<NumberField.ScrubAreaCursor />", () => {
  it("renders when using mouse input", async () => {
    const onValueChange = jest.fn();
    await render({ rootProps: { onValueChange } });
    expect(find("cursor")).toBeUndefined();
    await responder("topTouchStart");
    await mouse("topPointerDown");
    expect(fabric.setIsJSResponder).toHaveBeenCalledWith(
      expect.objectContaining({ tag: find(first)?.tag }),
      true,
      true,
    );
    await responder("topTouchMove", 114);
    await mouse("topPointerMove", 114);
    expect(onValueChange).toHaveBeenCalledWith(4, expect.objectContaining({ reason: "scrub" }));
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(find("cursor")).toBeDefined();
  });

  it("only renders a cursor for the active scrub area", async () => {
    await render({ secondCursor: true });
    await responder("topTouchStart");
    await mouse("topPointerDown");
    expect([find("cursor"), find("second-cursor")].filter(Boolean)).toHaveLength(1);
    expect(find("cursor")).toBeDefined();
    await mouse("topPointerDown", 210, 110, { pointerId: 8 }, second);
    expect(find("second-cursor")).toBeUndefined();
    expect(fabric.pointerCapture.set).toHaveBeenCalledTimes(1);
    await mouse("topPointerUp", 210, 110, { pointerId: 8 }, second);
    expect(find("second-cursor")).toBeUndefined();
    expect(find("cursor")).toBeDefined();
    await mouse("topPointerUp");
    await responder("topTouchEnd");
    expect(find("cursor")).toBeUndefined();
    await mouse("topPointerDown", 210, 110, { pointerId: 8 }, second);
    expect(find("cursor")).toBeUndefined();
    expect(find("second-cursor")).toBeDefined();
  });

  it("forwards a stock View ref and keeps the cursor decorative", async () => {
    const ref = React.createRef<React.ComponentRef<typeof View>>();
    await render({
      cursor: (
        <NumberField.ScrubAreaCursor
          ref={ref}
          testID="cursor"
          nativeID="cursor"
          style={({ scrubbing }) => ({ opacity: scrubbing ? 0.75 : 0 })}
        >
          <View testID="cursor-child" accessible accessibilityRole="button" />
        </NumberField.ScrubAreaCursor>
      ),
    });
    expect(ref.current).toBeNull();
    await mouse("topPointerDown");
    const document = fabric.renderer.getPublicInstanceFromRootTag(surface);
    const host = document.getElementById("cursor");
    expect(ref.current).toBe(host);
    expect(host?.tagName).toBe("RN:View");
    expect(host?.isConnected).toBe(true);
    expect(find("cursor")?.props).toMatchObject({ opacity: 0.75 });
    expect(find("cursor-child")).toBeDefined();
    expect(find(first)?.children[0]?.props).toMatchObject({
      pointerEvents: "none",
      ...(process.env.RNBASE_SCRUB_CURSOR_IOS
        ? { accessibilityElementsHidden: true }
        : { importantForAccessibility: "no-hide-descendants" }),
      left: 10,
      top: 10,
      transform: [{ translateX: "-50%" }, { translateY: "-50%" }],
    });
    await mouse("topPointerUp");
    expect(ref.current).toBeNull();
    expect(host?.isConnected).toBe(false);
  });

  it("positions the render override without replacing the caller transform", async () => {
    const componentRef = React.createRef<React.ComponentRef<typeof View>>();
    const renderRef = React.createRef<React.ComponentRef<typeof View>>();
    await render({
      cursor: (
        <NumberField.ScrubAreaCursor
          ref={componentRef}
          testID="cursor"
          style={{ width: 8, height: 12 }}
          render={<View ref={renderRef} style={{ transform: [{ rotate: "30deg" }] }} />}
        />
      ),
    });
    await mouse("topPointerDown");
    await mouse("topPointerMove", 113, 116);
    expect(find("cursor")?.props).toMatchObject({
      width: 8,
      height: 12,
      transform: [{ rotate: "30deg" }],
    });
    expect(find(first)?.children[0]?.props).toMatchObject({ left: 13, top: 16 });
    expect(componentRef.current).not.toBeNull();
    expect(componentRef.current).toBe(renderRef.current);
    await mouse("topPointerCancel");
    expect(componentRef.current).toBeNull();
    expect(renderRef.current).toBeNull();
  });
});

describe("<NumberField.ScrubArea /> › pointerdown guards", () => {
  it("ignores non-primary pointer buttons", async () => {
    const onValueChange = jest.fn();
    const onValueCommitted = jest.fn();
    await render({ rootProps: { onValueChange, onValueCommitted } });
    for (const pointerFirst of [false, true]) {
      if (!pointerFirst) await responder("topTouchStart");
      await mouse("topPointerDown", 110, 110, { button: 2, buttons: 2 });
      if (pointerFirst) await responder("topTouchStart");
      expect(find("cursor")).toBeUndefined();
      await responder("topTouchMove", 120);
      await mouse("topPointerMove", 120, 110, { buttons: 2 });
      await mouse("topPointerUp", 120, 110, { button: 2 });
      await responder("topTouchEnd", 120);
    }
    expect(onValueChange).not.toHaveBeenCalled();
    expect(onValueCommitted).not.toHaveBeenCalled();
    expect(fabric.pointerCapture.set).not.toHaveBeenCalled();

    await responder("topTouchStart");
    await responder("topTouchMove", 115);
    await responder("topTouchEnd", 115);
    expect(onValueChange).toHaveBeenCalledWith(5, expect.objectContaining({ reason: "scrub" }));
    expect(onValueCommitted).toHaveBeenCalledWith(5, expect.objectContaining({ reason: "scrub" }));
    expect(find("cursor")).toBeUndefined();
  });
});

describe("<NumberField.ScrubArea /> › prop: teleportDistance", () => {
  it("wraps the virtual cursor around the allowed bounds", async () => {
    await render({ areaProps: { teleportDistance: 100 } });
    await responder("topTouchStart");
    await mouse("topPointerDown");
    expect(find("cursor")).toBeDefined();
    await mouse("topPointerMove", 5110);
    expect(find(first)?.children[0]?.props).toMatchObject({ left: -50, top: 10 });
    await mouse("topPointerMove", 110);
    expect(find(first)?.children[0]?.props).toMatchObject({ left: 70, top: 10 });
  });
});

describe("NumberField native mouse scrubbing", () => {
  it("wraps against the owning surface by default and steps by the real mouse travel", async () => {
    const onValueChange = jest.fn();
    await render({ rootProps: { onValueChange } });
    await mouse("topPointerDown");
    await mouse("topPointerMove", 321, 421);
    expect(find(first)?.children[0]?.props).toMatchObject({ left: -100, top: -100 });
    await mouse("topPointerMove", -1, -1);
    expect(find(first)?.children[0]?.props).toMatchObject({ left: 220, top: 320 });
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([211, -111]);
  });

  it.each([
    ["responder first with independent identifiers", false, 1, undefined],
    ["pointer first with independent identifiers", true, 1, undefined],
    ["responder first with a shared MotionEvent", false, 7, 100],
    ["pointer first with a shared MotionEvent", true, 7, 100],
  ] as const)("applies each move once with %s", async (_, pointerFirst, identifier, timestamp) => {
    const onValueChange = jest.fn();
    const onValueCommitted = jest.fn();
    await render({ rootProps: { onValueChange, onValueCommitted } });
    const startResponder = () => responder("topTouchStart", 110, 110, first, identifier);
    if (!pointerFirst) await startResponder();
    await mouse("topPointerDown", 110, 110, { timestamp });
    if (pointerFirst) await startResponder();
    await responder("topTouchMove", 116, 110, first, identifier);
    await mouse("topPointerMove", 116);
    await mouse("topPointerDown", 116, 110, { button: 2, buttons: 3 });
    await mouse("topPointerUp", 116, 110, { button: 2, buttons: 1 });
    expect(find("cursor")).toBeDefined();
    await mouse("topPointerMove", 120, 110, { buttons: 1 });
    await responder("topTouchEnd", 120, 110, first, identifier);
    expect(onValueCommitted).not.toHaveBeenCalled();
    await mouse("topPointerUp", 120);
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([6, 10]);
    expect(onValueCommitted.mock.calls.map(([value]) => value)).toEqual([10]);
    expect(find("cursor")).toBeUndefined();
    expect(fabric.pointerCapture.set).toHaveBeenCalledWith(
      expect.objectContaining({ tag: find(first)?.tag }),
      7,
    );
    expect(fabric.pointerCapture.release).toHaveBeenCalledTimes(1);
  });

  it.each(["topPointerCancel", "topLostPointerCapture", "disable", "unmount"] as const)(
    "cancels without a stale commit on %s",
    async (end) => {
      const onValueChange = jest.fn();
      const onValueCommitted = jest.fn();
      const rootProps = { onValueChange, onValueCommitted };
      await render({ rootProps, secondCursor: true });
      await mouse("topPointerDown");
      await mouse("topPointerMove", 117);
      if (end === "disable")
        await render({ rootProps: { ...rootProps, disabled: true }, secondCursor: true });
      else if (end === "unmount") await render({ rootProps, showFirst: false, secondCursor: true });
      else await mouse(end, 117);
      expect(find("cursor")).toBeUndefined();
      expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([7]);
      expect(onValueCommitted).not.toHaveBeenCalled();
      expect(fabric.pointerCapture.release).toHaveBeenCalledTimes(1);
      if (end === "disable") await render({ rootProps, secondCursor: true });
      await mouse("topPointerDown", 210, 110, {}, second);
      expect(find("second-cursor")).toBeDefined();
    },
  );

  it("ignores a prevented press and cleans up when the primary up is dropped", async () => {
    const onValueChange = jest.fn();
    const onValueCommitted = jest.fn();
    const onClick = jest.fn();
    const rootProps = { onValueChange, onValueCommitted };
    await render({ rootProps, areaProps: { onPointerDown: (event) => event.preventDefault() } });
    await mouse("topPointerDown");
    expect(find("cursor")).toBeUndefined();
    expect(fabric.pointerCapture.set).not.toHaveBeenCalled();
    await render({ rootProps, areaProps: { onClick } });
    await mouse("topPointerDown");
    await mouse("topPointerMove", 116);
    await mouse("topPointerMove", 118, 110, { buttons: 0 });
    await mouse("topPointerUp", 118);
    expect(find("cursor")).toBeUndefined();
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([6]);
    expect(onValueCommitted.mock.calls.map(([value]) => value)).toEqual([6]);
    expect(onClick).not.toHaveBeenCalled();
  });
});
