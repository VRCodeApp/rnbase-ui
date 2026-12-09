import * as React from "react";
import { DirectionProvider } from "@rnbase-ui/react/direction-provider";
import { Select } from "@rnbase-ui/react/select";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import {
  DeviceEventEmitter,
  Dimensions as WindowDimensions,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";

const {
  focusSelectKeyboardHost,
  renderSelectKeyboardFixture,
  selectKeyboard,
  selectKeyboardPointer,
  selectKeyboardRef,
} = require("#select-keyboard-fixture");
const { queryNativeRole, renderFixture } = require("#fixture");

type Rect = readonly [x: number, y: number, width: number, height: number];
type Measure = (...rect: Rect) => void;
type NativeHost = { measureInWindow: (receive: Measure) => void };
type Option = { value: string; label: string; text: Rect };
type Geometry = {
  trigger: Rect;
  value: Rect;
  positioner: Rect;
  options: Option[];
};

const node = (testID: string) => screen.getByTestId(testID, { includeHiddenElements: true });
const [parentX, parentY] = [8, 11];

function measuredHost<T extends object>(
  rect: Rect | (() => Rect),
  parent?: () => NativeHost | null,
) {
  return (host: T | null) => {
    if (!host) return;
    Object.defineProperty(host, "measureInWindow", {
      configurable: true,
      value: (receive: Measure) => receive(...(typeof rect === "function" ? rect() : rect)),
    });
    if (parent) Object.defineProperty(host, "parentElement", { configurable: true, get: parent });
  };
}

function Dimensions({
  geometry,
  defaultValue,
  defaultOpen,
  multiple,
  open,
  onOpenChange,
  direction = "ltr",
  valuePlaceholder,
  withList = false,
  noItemText = false,
  showBackdrop = false,
  align = true,
  side,
  anchor,
  sideOffset,
  popupStyle,
  actionsRef,
}: {
  geometry: Geometry;
  defaultValue?: string | string[];
  defaultOpen?: boolean;
  multiple?: boolean;
  open?: boolean;
  onOpenChange?: Select.Root.Props<string>["onOpenChange"];
  direction?: "ltr" | "rtl";
  valuePlaceholder?: string;
  withList?: boolean;
  noItemText?: boolean;
  showBackdrop?: boolean;
  align?: boolean;
  side?: Select.Positioner.Props["side"];
  anchor?: Select.Positioner.Props["anchor"];
  sideOffset?: Select.Positioner.Props["sideOffset"];
  popupStyle?: Select.Popup.Props["style"];
  actionsRef?: React.RefObject<Select.Root.Actions | null>;
}) {
  const parent = React.useRef<NativeHost | null>(null);
  const measureParent = measuredHost<React.ComponentRef<typeof View>>([parentX, parentY, 390, 640]);
  const measurePositioner = measuredHost(geometry.positioner, () => parent.current);
  const measureTrigger = measuredHost(geometry.trigger);
  const triggerFocus = selectKeyboardRef("trigger");
  const items = geometry.options.map(({ value, label, text }) => (
    <Select.Item key={value} value={value} testID={value} ref={measuredHost(text)}>
      {noItemText ? (
        label
      ) : (
        <Select.ItemText testID={`text-${value}`} ref={measuredHost(text)}>
          {label}
        </Select.ItemText>
      )}
    </Select.Item>
  ));
  return (
    <DirectionProvider direction={direction}>
      <Select.Root<string, boolean>
        open={open}
        defaultOpen={defaultOpen}
        defaultValue={defaultValue}
        multiple={multiple}
        onOpenChange={onOpenChange}
        actionsRef={actionsRef}
      >
        <Select.Trigger
          testID="trigger"
          ref={(host) => {
            measureTrigger(host);
            triggerFocus(host);
          }}
        >
          <Select.Value
            testID="value"
            ref={measuredHost(geometry.value)}
            placeholder={valuePlaceholder}
          />
        </Select.Trigger>
        <Select.Portal>
          {showBackdrop && <Select.Backdrop testID="backdrop" />}
          <View
            ref={(host) => {
              measureParent(host);
              parent.current = host;
            }}
          >
            <Select.Positioner
              alignItemWithTrigger={align}
              side={side}
              anchor={anchor}
              sideOffset={sideOffset}
              testID="positioner"
              ref={measurePositioner}
            >
              <Select.Popup testID="popup" ref={selectKeyboardRef("popup")} style={popupStyle}>
                {withList ? <Select.List testID="list">{items}</Select.List> : items}
              </Select.Popup>
            </Select.Positioner>
          </View>
        </Select.Portal>
      </Select.Root>
    </DirectionProvider>
  );
}

async function openWithMouse(user: { press: (host: ReturnType<typeof node>) => Promise<void> }) {
  await selectKeyboardPointer(node("trigger"), "pointerDown");
  await user.press(node("trigger"));
}

async function pressWithTouch() {
  const trigger = node("trigger");
  await selectKeyboardPointer(trigger, "pointerDown", { pointerType: "touch" });
  await selectKeyboardPointer(trigger, "press", { pointerType: "touch" });
}

async function assertAligned(
  geometry: Geometry,
  option: string,
  edge: "left" | "right" | "center",
) {
  const selected = geometry.options.find(({ value }) => value === option);
  if (!selected) throw new Error(`Missing native option ${option}`);
  expect(node(`text-${option}`)).toHaveTextContent(selected.label);
  await waitFor(() => {
    const positioner = node("positioner");
    expect(positioner).toHaveProp("data-side", "none");
    const style = StyleSheet.flatten(positioner.props.style);
    const [x, y, width, height] = selected.text;
    const [valueX, valueY, valueWidth, valueHeight] = geometry.value;
    if (edge === "center") {
      const actual = parentY + style.top + y - geometry.positioner[1] + height / 2;
      expect(Math.abs(actual - (valueY + valueHeight / 2))).toBeLessThan(1);
    } else {
      const actual =
        parentX + style.left + x - geometry.positioner[0] + (edge === "right" ? width : 0);
      expect(Math.abs(actual - (valueX + (edge === "right" ? valueWidth : 0)))).toBeLessThan(1);
    }
  });
}

function inlineGeometry(direction: "ltr" | "rtl", padding = false): Geometry {
  const rtl = direction === "rtl";
  return {
    trigger: [100, 96, 160, 40],
    value: [rtl ? 140 : 112, 107, 92, 16],
    positioner: [100, 136, padding ? 220 : 180, 80],
    options: [
      {
        value: "with-longer-label",
        label: "With longer label",
        text: [rtl ? 115 : padding ? 148 : 124, 145, rtl ? 130 : 100, 16],
      },
      { value: "other", label: "Other option", text: [124, 174, 90, 16] },
    ],
  };
}

describe("<Select.Popup />", () => {
  describe("aligned popup scroll resizing", () => {
    it("closes the aligned popup when the window is resized", async () => {
      const originalWindow = WindowDimensions.get("window");
      const originalScreen = WindowDimensions.get("screen");
      const geometry: Geometry = {
        trigger: [10, 300, 80, 30],
        value: [10, 300, 60, 30],
        positioner: [10, 0, 108, 200],
        options: [
          { value: "selected", label: "Selected", text: [10, 0, 80, 30] },
          { value: "other", label: "Other", text: [10, 30, 80, 30] },
        ],
      };
      const resize = (height: number) =>
        act(() =>
          DeviceEventEmitter.emit("didUpdateDimensions", {
            window: { ...originalWindow, width: 400, height },
            screen: originalScreen,
          }),
        );
      const onOpenChange = jest.fn();
      await resize(720);
      try {
        await renderSelectKeyboardFixture(
          renderFixture,
          <Dimensions
            geometry={geometry}
            defaultOpen
            defaultValue="selected"
            onOpenChange={onOpenChange}
            withList
          />,
        );
        await assertAligned(geometry, "selected", "center");
        expect(queryNativeRole("getByRole", "list") === node("list")).toBe(true);
        await fireEvent(node("list"), "scroll", {
          nativeEvent: {
            contentOffset: { x: 0, y: 0 },
            contentSize: { width: 108, height: 400 },
            layoutMeasurement: { width: 108, height: 200 },
          },
        });
        expect(onOpenChange).not.toHaveBeenCalled();

        await resize(660);
        expect(WindowDimensions.get("window").height).toBe(660);
        await waitFor(() => expect(queryNativeRole("queryByRole", "list")).toBeNull());
        expect(onOpenChange.mock.calls).toEqual([
          [false, expect.objectContaining({ reason: "window-resize" })],
        ]);
      } finally {
        await act(() =>
          DeviceEventEmitter.emit("didUpdateDimensions", {
            window: originalWindow,
            screen: originalScreen,
          }),
        );
      }
    });
  });

  it("restores transform-related inline styles after measurement", async () => {
    const geometry: Geometry = {
      ...inlineGeometry("ltr"),
      options: [{ value: "1", label: "Item 1", text: [124, 145, 100, 16] }],
    };
    const transform: ViewStyle["transform"] = [
      { translateX: 1 },
      { translateY: 2 },
      { scale: 0.8 },
      { translateX: 10 },
    ];
    await renderSelectKeyboardFixture(
      renderFixture,
      <Dimensions geometry={geometry} open valuePlaceholder="Trigger" popupStyle={{ transform }} />,
    );
    await assertAligned(geometry, "1", "left");
    expect(node("popup")).toHaveStyle({ transform });
  });

  describe("rtl alignment", () => {
    it("aligns the selected item with the trigger inline end on first open in the docs-style rtl layout", async () => {
      const geometry: Geometry = {
        trigger: [100, 96, 160, 40],
        value: [135, 104, 97, 24],
        positioner: [100, 136, 176, 96],
        options: [
          { value: "first", label: "الخيار الأول", text: [137, 144, 76, 20] },
          { value: "selected", label: "الخيار المحدد", text: [133, 176, 89, 20] },
          { value: "third", label: "الخيار الثالث", text: [137, 208, 76, 20] },
        ],
      };
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Dimensions geometry={geometry} defaultValue="selected" direction="rtl" withList />,
      );
      await openWithMouse(user);
      await assertAligned(geometry, "selected", "right");
    });

    it("seeds anchor width from the custom anchor on first open", async () => {
      const geometry = inlineGeometry("rtl");
      const anchor: Rect = [68, 76, 240, 72];
      const measureAnchor = measuredHost<React.ComponentRef<typeof View>>(anchor);
      const sideOffset = jest.fn(() => 8);

      function CustomAnchor() {
        const anchorRef = React.useRef<React.ComponentRef<typeof View> | null>(null);
        const [open, setOpen] = React.useState(false);
        return (
          <View
            style={{ width: anchor[2] }}
            ref={(host) => {
              measureAnchor(host);
              anchorRef.current = host;
            }}
          >
            <Dimensions
              geometry={geometry}
              defaultValue="with-longer-label"
              direction="rtl"
              open={open}
              onOpenChange={setOpen}
              anchor={anchorRef}
              sideOffset={sideOffset}
              withList
            />
          </View>
        );
      }

      const { user } = await renderSelectKeyboardFixture(renderFixture, <CustomAnchor />);
      expect(sideOffset).not.toHaveBeenCalled();
      await openWithMouse(user);
      await assertAligned(geometry, "with-longer-label", "right");
      await waitFor(() => {
        expect(sideOffset).toHaveBeenCalledWith(
          expect.objectContaining({
            anchor: { x: anchor[0], y: anchor[1], width: 240, height: anchor[3] },
          }),
        );
      });
      expect(sideOffset).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          anchor: expect.objectContaining({ width: 240 }),
        }),
      );
    });
  });

  it("aligns the selected item with the trigger inline start in ltr", async () => {
    const geometry = inlineGeometry("ltr");
    await renderSelectKeyboardFixture(
      renderFixture,
      <Dimensions geometry={geometry} open defaultValue="with-longer-label" />,
    );
    await assertAligned(geometry, "with-longer-label", "left");
  });

  it("aligns the selected item with the trigger inline start in ltr when popup padding shifts the item text", async () => {
    const geometry = inlineGeometry("ltr", true);
    await renderSelectKeyboardFixture(
      renderFixture,
      <Dimensions geometry={geometry} open defaultValue="with-longer-label" />,
    );
    await assertAligned(geometry, "with-longer-label", "left");
  });

  it("aligns the selected item with the trigger inline end in rtl", async () => {
    const geometry = inlineGeometry("rtl");
    await renderSelectKeyboardFixture(
      renderFixture,
      <Dimensions geometry={geometry} open defaultValue="with-longer-label" direction="rtl" />,
    );
    await assertAligned(geometry, "with-longer-label", "right");
  });

  it("aligns the popup with the trigger inline end in rtl when no selected item text is available", async () => {
    const geometry = inlineGeometry("rtl");
    await renderSelectKeyboardFixture(
      renderFixture,
      <Dimensions
        geometry={geometry}
        open
        valuePlaceholder="اختر لهجة"
        direction="rtl"
        noItemText
      />,
    );
    await waitFor(() => {
      const positioner = node("positioner");
      expect(positioner).toHaveProp("data-side", "none");
      const left = StyleSheet.flatten(positioner.props.style).left;
      const popupRight = parentX + left + geometry.positioner[2];
      expect(Math.abs(popupRight - (geometry.trigger[0] + geometry.trigger[2]))).toBeLessThan(1);
    });
  });

  it("keeps item text aligned with the trigger after reopening", async () => {
    const geometry: Geometry = {
      trigger: [100, 96, 176, 40],
      value: [114, 108, 80, 16],
      positioner: [100, 136, 220, 86],
      options: [
        { value: "apple", label: "Apple", text: [110, 164, 32, 16] },
        { value: "banana", label: "Banana", text: [110, 196, 48, 16] },
      ],
    };
    const { user } = await renderSelectKeyboardFixture(
      renderFixture,
      <Dimensions geometry={geometry} withList valuePlaceholder="Select produce" />,
    );
    await openWithMouse(user);
    await assertAligned(geometry, "apple", "center");
    await selectKeyboard("{Escape}", () => node("popup"));
    expect(node("trigger").props.accessibilityState).toMatchObject({ expanded: false });
    await openWithMouse(user);
    await assertAligned(geometry, "apple", "center");
    await user.press(node("banana"));
    expect(node("trigger").props.accessibilityState).toMatchObject({ expanded: false });
    await openWithMouse(user);
    expect(node("banana").props.accessibilityState).toMatchObject({ selected: true });
    await assertAligned(geometry, "banana", "center");
  });
});

describe("<Select.Root />", () => {
  describe("scroll locking", () => {
    describe("interaction type tracking (openMethod)", () => {
      it("keeps touch interaction type when reopening quickly after close", async () => {
        const geometry = inlineGeometry("ltr");
        const onOpenChange = jest.fn<
          void,
          Parameters<NonNullable<Select.Root.Props<string>["onOpenChange"]>>
        >((open, details) => {
          if (!open) details.preventUnmountOnClose();
        });
        const { user } = await renderSelectKeyboardFixture(
          renderFixture,
          <Dimensions geometry={geometry} valuePlaceholder="Open" onOpenChange={onOpenChange} />,
        );

        await pressWithTouch();
        await waitFor(() => expect(node("positioner")).toHaveProp("data-side", "bottom"));
        expect(queryNativeRole("getByRole", "list")).toBe(node("popup"));
        expect(node("popup")).toHaveProp("scrollEnabled", true);

        await pressWithTouch();
        await waitFor(() => expect(node("popup")).toHaveProp("data-ending-style", ""));
        expect(node("trigger").props.accessibilityState.expanded).toBe(false);

        await pressWithTouch();
        await waitFor(() => {
          expect(queryNativeRole("getByRole", "list")).toBe(node("popup"));
          expect(node("popup")).not.toHaveProp("data-ending-style");
        });
        await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
        expect(node("positioner")).toHaveProp("data-side", "bottom");
        expect(node("popup")).toHaveProp("scrollEnabled", true);
        expect(
          onOpenChange.mock.calls.map(([open, details]) => [
            open,
            details.reason,
            (details.event as PointerEvent).pointerType,
          ]),
        ).toEqual([
          [true, "trigger-press", "touch"],
          [false, "trigger-press", "touch"],
          [true, "trigger-press", "touch"],
        ]);

        await pressWithTouch();
        expect(node("popup")).toHaveProp("data-ending-style", "");
        await openWithMouse(user);
        await assertAligned(geometry, "with-longer-label", "left");
      });

      it("opens with a touch press after an unfinished mouse press", async () => {
        const geometry = inlineGeometry("ltr");
        const onOpenChange = jest.fn();
        const { user } = await renderSelectKeyboardFixture(
          renderFixture,
          <Dimensions geometry={geometry} onOpenChange={onOpenChange} />,
        );
        await selectKeyboardPointer(node("trigger"), "pointerDown", { pointerType: "mouse" });
        expect(node("trigger").props.accessibilityState.expanded).toBe(false);

        await selectKeyboardPointer(node("trigger"), "press", { pointerType: "touch" });
        expect(onOpenChange).toHaveBeenCalledTimes(1);
        expect(onOpenChange).toHaveBeenCalledWith(
          true,
          expect.objectContaining({
            reason: "trigger-press",
            event: expect.objectContaining({ pointerType: "touch" }),
          }),
        );
        await waitFor(() => expect(node("positioner")).toHaveProp("data-side", "bottom"));
        expect(node("popup")).toHaveProp("scrollEnabled", true);

        await pressWithTouch();
        await waitFor(() => expect(node("popup")).not.toBeVisible());
        await openWithMouse(user);
        await assertAligned(geometry, "with-longer-label", "left");
      });

      it("recomputes positioning before the popup becomes visible again after touch dismiss", async () => {
        const originalWindow = WindowDimensions.get("window");
        const screenSize = WindowDimensions.get("screen");
        const viewportHeight = 720;
        const anchor: Rect = [20, 590, 108, 30];
        const popupWidth = 120;
        const popupHeight = 300;
        const sideOffset = 8;
        const items = Array.from({ length: 80 }, (_, index) => `Item ${index + 1}`);
        const onOpenChangeComplete = jest.fn();
        const onPositionerLayout = jest.fn();
        const onListLayout = jest.fn();
        let reopenedAnchor: Rect | undefined;
        let deliverAnchor = true;
        const pendingMeasurements: Measure[] = [];
        const measureWindow = (receive: Measure) => {
          if (deliverAnchor) receive(...(reopenedAnchor ?? anchor));
          else pendingMeasurements.push(receive);
        };
        const measurePositioner = measuredHost<React.ComponentRef<typeof View>>([
          anchor[0],
          282,
          popupWidth,
          popupHeight,
        ]);

        function ReopenedPopup() {
          const [open, setOpen] = React.useState(false);
          const triggerFocus = selectKeyboardRef("trigger");
          return (
            <Select.Root
              open={open}
              onOpenChange={setOpen}
              onOpenChangeComplete={onOpenChangeComplete}
            >
              <Select.Trigger
                testID="trigger"
                ref={(host) => {
                  if (host)
                    Object.defineProperty(host, "measureInWindow", {
                      configurable: true,
                      value: measureWindow,
                    });
                  triggerFocus(host);
                }}
              >
                Open
              </Select.Trigger>
              <Select.Portal keepMounted>
                <Select.Backdrop testID="outside" />
                <Select.Positioner
                  testID="positioner"
                  ref={measurePositioner}
                  sideOffset={sideOffset}
                  onLayout={onPositionerLayout}
                >
                  <Select.Popup style={{ width: popupWidth }}>
                    <Select.ScrollUpArrow />
                    <Select.Arrow />
                    <Select.List testID="list" onLayout={onListLayout}>
                      <View aria-hidden style={{ height: 75 }} />
                      {items.map((item) => (
                        <Select.Item key={item} value={item}>
                          {item}
                        </Select.Item>
                      ))}
                      <View aria-hidden style={{ height: 75 }} />
                    </Select.List>
                    <Select.ScrollDownArrow />
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          );
        }

        const positionerStyle = () => StyleSheet.flatten(node("positioner").props.style);
        const outsideTouch = () =>
          fireEvent.press(node("outside"), { nativeEvent: { pointerType: "touch" } });
        await act(() =>
          DeviceEventEmitter.emit("didUpdateDimensions", {
            window: { ...originalWindow, width: 400, height: viewportHeight },
            screen: screenSize,
          }),
        );
        try {
          await renderSelectKeyboardFixture(renderFixture, <ReopenedPopup />);
          expect(WindowDimensions.get("window").height - anchor[1] - anchor[3]).toBe(100);
          await pressWithTouch();
          await fireEvent.layout(node("positioner"), {
            x: 20,
            y: 282,
            width: popupWidth,
            height: popupHeight,
          });
          await waitFor(() => {
            expect(node("positioner")).toHaveProp("data-side", "top");
            expect(positionerStyle().top).toBeCloseTo(anchor[1] - sideOffset - popupHeight);
          });
          expect(queryNativeRole("getByRole", "list")).toBe(node("list"));

          await outsideTouch();
          await waitFor(() => expect(onOpenChangeComplete).toHaveBeenCalledWith(false));
          expect(node("trigger").props.accessibilityState.expanded).toBe(false);
          expect(positionerStyle().opacity).toBe(0);
          // Fabric lays out the retained positioner at zero size as it becomes hidden.
          await fireEvent.layout(node("positioner"), { x: 0, y: 0, width: 0, height: 0 });
          expect(onPositionerLayout.mock.lastCall?.[0].nativeEvent.layout).toEqual({
            x: 0,
            y: 0,
            width: 0,
            height: 0,
          });
          reopenedAnchor = [50, anchor[1], anchor[2], anchor[3]];
          deliverAnchor = false;
          await pressWithTouch();
          expect(pendingMeasurements.length).toBeGreaterThan(0);
          expect(positionerStyle().opacity).toBe(0);
          const measuredAnchor = reopenedAnchor;
          await act(() => {
            deliverAnchor = true;
            pendingMeasurements.splice(0).forEach((receive) => receive(...measuredAnchor));
          });
          await waitFor(() => expect(positionerStyle().opacity).not.toBe(0));
          expect(node("positioner")).toHaveProp("data-side", "top");
          expect(positionerStyle().left).toBeCloseTo(
            measuredAnchor[0] + (measuredAnchor[2] - popupWidth) / 2,
          );
          expect(positionerStyle().top).toBeCloseTo(measuredAnchor[1] - sideOffset - popupHeight);
          const reopenedList = queryNativeRole("getByRole", "list");
          expect(reopenedList).toBe(node("list"));
          await fireEvent.layout(reopenedList, {
            x: 0,
            y: 0,
            width: popupWidth,
            height: popupHeight,
          });
          expect(onListLayout).toHaveBeenCalledTimes(1);
          expect(onListLayout.mock.lastCall?.[0].nativeEvent.layout.height).toBeGreaterThan(200);
          expect(reopenedList).toHaveProp("scrollEnabled", true);
          await outsideTouch();
          await waitFor(() =>
            expect(node("trigger").props.accessibilityState.expanded).toBe(false),
          );
        } finally {
          await act(() =>
            DeviceEventEmitter.emit("didUpdateDimensions", {
              window: originalWindow,
              screen: screenSize,
            }),
          );
        }
      });

      it("keeps touch positioning during the close transition", async () => {
        const geometry: Geometry = {
          trigger: [40, 80, 108, 30],
          value: [48, 86, 52, 18],
          positioner: [40, 110, 120, 80],
          options: [{ value: "item", label: "Item", text: [48, 118, 52, 18] }],
        };
        const actionsRef = React.createRef<Select.Root.Actions>();
        const onOpenChange = jest.fn<
          void,
          Parameters<NonNullable<Select.Root.Props<string>["onOpenChange"]>>
        >((open, details) => {
          if (!open) details.preventUnmountOnClose();
        });
        await renderSelectKeyboardFixture(
          renderFixture,
          <Dimensions
            geometry={geometry}
            actionsRef={actionsRef}
            onOpenChange={onOpenChange}
            valuePlaceholder="Open"
            noItemText
          />,
        );
        await pressWithTouch();
        await waitFor(() => expect(node("positioner")).toHaveProp("data-side", "bottom"));
        const before = StyleSheet.flatten(node("positioner").props.style);
        expect(before.position).toBe("absolute");
        expect(queryNativeRole("getByRole", "list") === node("popup")).toBe(true);

        await pressWithTouch();
        await waitFor(() => expect(node("popup")).toHaveProp("data-ending-style", ""));
        const after = StyleSheet.flatten(node("positioner").props.style);
        expect(after.position).toBe("absolute");
        expect(after.transform).toEqual(before.transform);
        expect(node("positioner")).toHaveProp("data-side", "bottom");
        expect(
          onOpenChange.mock.calls.map(([open, { reason, event }]) => [
            open,
            reason,
            (event as PointerEvent).pointerType,
          ]),
        ).toEqual([
          [true, "trigger-press", "touch"],
          [false, "trigger-press", "touch"],
        ]);
        await act(() => actionsRef.current?.unmount());
        expect(queryNativeRole("queryByRole", "list")).toBeNull();
      });
    });
  });

  describe("prop: highlightItemOnHover", () => {
    it("highlights the first item after opening when alignItemWithTrigger is active and no value is selected", async () => {
      const geometry: Geometry = {
        trigger: [24, 120, 120, 36],
        value: [36, 129, 72, 18],
        positioner: [24, 156, 120, 84],
        options: [
          { value: "a", label: "a", text: [36, 160, 25, 20] },
          { value: "b", label: "b", text: [36, 188, 25, 20] },
          { value: "c", label: "c", text: [36, 216, 25, 20] },
        ],
      };
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Dimensions geometry={geometry} valuePlaceholder="Pick one" noItemText />,
      );
      await openWithMouse(user);
      expect(node("value")).toHaveTextContent("Pick one");
      await waitFor(() => {
        expect(node("popup")).toHaveProp("data-side", "none");
        expect(screen.getByRole("option", { name: "a" })).toHaveProp("data-highlighted", "");
      });
    });
  });

  describe("prop: multiple", () => {
    it("aligns the first selected item with the trigger when alignItemWithTrigger is active", async () => {
      const geometry: Geometry = {
        trigger: [32, 120, 160, 36],
        value: [44, 129, 72, 18],
        positioner: [32, 156, 172, 400],
        options: Array.from({ length: 40 }, (_, index) => ({
          value: `opt-${index}`,
          label: `opt-${index}`,
          text: [44, 156 + index * 10, 68, 10] as const,
        })),
      };
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Dimensions geometry={geometry} multiple defaultValue={["opt-10", "opt-30"]} />,
      );
      await openWithMouse(user);
      expect(node("opt-10")).toHaveProp("data-highlighted", "");
      expect(node("popup")).toHaveProp("data-side", "none");
      await assertAligned(geometry, "opt-10", "center");
    });

    it("anchors to the first selected item when opened with the keyboard", async () => {
      const geometry: Geometry = {
        ...inlineGeometry("ltr"),
        options: [
          { value: "a", label: "a", text: [124, 142, 18, 14] },
          { value: "b", label: "b", text: [124, 162, 18, 14] },
          { value: "c", label: "c", text: [124, 182, 18, 14] },
        ],
      };
      await renderSelectKeyboardFixture(
        renderFixture,
        <Dimensions geometry={geometry} multiple defaultValue={["b", "c"]} />,
      );
      await focusSelectKeyboardHost(node("trigger"));
      await selectKeyboard("{ArrowDown}");
      expect(node("b")).toHaveProp("data-highlighted", "");
      expect(node("c")).not.toHaveProp("data-highlighted");
    });
  });
});

describe("<Select.Popup /> native viewport margin", () => {
  it.each([
    // The selected item is far down the list, so alignment would put the popup above the window.
    { edge: "top", triggerY: 120, selected: "opt-30" },
    // The trigger is low, so the whole popup would run past the bottom of the window.
    { edge: "bottom", triggerY: 1200, selected: "opt-0" },
  ])("keeps a margin from the $edge of the window", async ({ edge, triggerY, selected }) => {
    const geometry: Geometry = {
      trigger: [32, triggerY, 160, 36],
      value: [44, triggerY + 9, 72, 18],
      positioner: [32, 156, 172, 400],
      options: Array.from({ length: 40 }, (_, index) => ({
        value: `opt-${index}`,
        label: `opt-${index}`,
        text: [44, 156 + index * 10, 68, 10] as const,
      })),
    };
    const { user } = await renderSelectKeyboardFixture(
      renderFixture,
      <Dimensions geometry={geometry} defaultValue={selected} />,
    );
    await openWithMouse(user);
    const { height } = require("react-native").Dimensions.get("window");
    // This host reports no status bar height, so only the 10-point margin applies.
    const expected = (edge === "top" ? 10 : height - 10 - 400) - parentY;
    await waitFor(() => {
      expect(StyleSheet.flatten(node("positioner").props.style).top).toBe(expected);
    });
  });
});

describe("<Select.Popup /> native alignment fallback", () => {
  const windowSize = () => require("react-native").Dimensions.get("window");
  async function openAt(trigger: readonly [number, number], selected = 0, width = 172) {
    const [x, y] = trigger;
    const geometry: Geometry = {
      trigger: [x, y, 160, 36],
      value: [x, y + 9, 72, 18],
      positioner: [32, 156, width, 400],
      options: Array.from({ length: 40 }, (_, index) => ({
        value: `opt-${index}`,
        label: `opt-${index}`,
        text: [44, 156 + index * 10, 68, 10] as const,
      })),
    };
    const { user } = await renderSelectKeyboardFixture(
      renderFixture,
      <Dimensions geometry={geometry} defaultValue={`opt-${selected}`} />,
    );
    await openWithMouse(user);
  }

  it.each([
    { where: "within 20 points of the top", y: () => 19, side: "bottom", selected: 0 },
    { where: "20 points from the top", y: () => 20, side: "none", selected: 0 },
    // Upstream measures this edge from the window less both 10-point margins.
    {
      where: "past the bottom threshold",
      y: () => windowSize().height - 75,
      side: "top",
      selected: 39,
    },
    {
      where: "at the bottom threshold",
      y: () => windowSize().height - 76,
      side: "none",
      selected: 39,
    },
    // The selected first item leaves under 100 points below the aligned popup top.
    {
      where: "with under 100 points of room",
      y: () => windowSize().height - 110,
      side: "top",
      selected: 0,
    },
  ])("positions a trigger $where on side $side", async ({ y, side, selected }) => {
    await openAt([32, y()], selected);
    await waitFor(() => expect(node("positioner")).toHaveProp("data-side", side));
  });

  it.each([
    { edge: "left", x: () => 0, left: () => 5 },
    { edge: "right", x: () => windowSize().width - 20, left: () => windowSize().width - 5 - 172 },
  ])("keeps 5 points from the $edge of the window", async ({ x, left }) => {
    await openAt([x(), 400]);
    await waitFor(() => expect(node("positioner")).toHaveProp("data-side", "none"));
    expect(StyleSheet.flatten(node("positioner").props.style).left).toBe(left() - parentX);
  });
});

describe("<Select.Trigger />", () => {
  it("closes an aligned popup when focus lands on the trigger so it is not obscured", async () => {
    const onOpenChange = jest.fn();
    const geometry = {
      ...inlineGeometry("ltr"),
      options: [
        { value: "a", label: "a", text: [124, 149, 18, 16] as const },
        { value: "b", label: "b", text: [124, 176, 18, 16] as const },
      ],
    };
    await renderSelectKeyboardFixture(
      renderFixture,
      <Dimensions
        geometry={geometry}
        defaultValue="a"
        defaultOpen
        noItemText
        onOpenChange={onOpenChange}
      />,
    );
    await waitFor(() => expect(node("positioner")).toHaveProp("data-side", "none"));
    await focusSelectKeyboardHost(node("trigger"));
    expect(node("trigger").props.accessibilityState).toMatchObject({ expanded: false });
    expect(onOpenChange.mock.calls).toEqual([[false, expect.objectContaining({ reason: "none" })]]);
  });

  it("keeps a non-aligned popup open when focus lands on the trigger", async () => {
    const onOpenChange = jest.fn();
    const geometry = {
      ...inlineGeometry("ltr"),
      options: [{ value: "a", label: "a", text: [124, 149, 18, 16] as const }],
    };
    await renderSelectKeyboardFixture(
      renderFixture,
      <Dimensions
        geometry={geometry}
        defaultOpen
        noItemText
        align={false}
        onOpenChange={onOpenChange}
      />,
    );
    await focusSelectKeyboardHost(node("trigger"));
    expect(node("trigger").props.accessibilityState).toMatchObject({ expanded: true });
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  describe("style hooks", () => {
    it("sets data-popup-side to the current popup side", async () => {
      const geometry = inlineGeometry("ltr");
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Dimensions geometry={geometry} align={false} side="right" showBackdrop />,
      );
      expect(node("trigger")).not.toHaveProp("data-popup-side");
      await openWithMouse(user);
      await waitFor(() => expect(node("positioner")).toHaveProp("data-side", "right"));
      expect(node("trigger")).toHaveProp("data-popup-side", "right");
      await fireEvent.press(node("backdrop"));
      expect(screen.queryByTestId("popup")).toBeNull();
      expect(node("trigger")).not.toHaveProp("data-popup-side");
    });

    it("sets data-popup-side to the resolved side when alignItemWithTrigger is active", async () => {
      const geometry = inlineGeometry("ltr");
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Dimensions geometry={geometry} defaultValue="with-longer-label" />,
      );
      await openWithMouse(user);
      await assertAligned(geometry, "with-longer-label", "left");
      expect(node("trigger")).toHaveProp("data-popup-side", "bottom");
    });
  });
});

describe("<Select.Positioner />", () => {
  describe("kept-mounted positioner", () => {
    it("does not retain stale coordinates while closed", async () => {
      const geometry = inlineGeometry("ltr");
      await renderSelectKeyboardFixture(
        renderFixture,
        <Dimensions geometry={geometry} defaultOpen align={false} />,
      );
      await waitFor(() => {
        const positioned = StyleSheet.flatten(node("positioner").props.style);
        expect(positioned.top).toBeGreaterThan(0);
      });
      await selectKeyboard("{Escape}", () => node("popup"));
      await waitFor(() => expect(node("positioner")).not.toBeVisible());
      const closed = StyleSheet.flatten(node("positioner").props.style);
      expect(closed).toMatchObject({ position: "absolute", top: 0, left: 0, opacity: 0 });
      expect(closed.transform).toBeUndefined();
    });
  });
});
