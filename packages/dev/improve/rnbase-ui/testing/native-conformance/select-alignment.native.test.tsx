import * as React from "react";
import { DirectionProvider } from "@rnbase-ui/react/direction-provider";
import { Select } from "@rnbase-ui/react/select";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { StyleSheet, View, type ViewStyle } from "react-native";

const {
  focusSelectKeyboardHost,
  renderSelectKeyboardFixture,
  selectKeyboard,
  selectKeyboardPointer,
  selectKeyboardRef,
} = require("#select-keyboard-fixture");
const { renderFixture } = require("#fixture");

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
  popupStyle,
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
  popupStyle?: Select.Popup.Props["style"];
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
              testID="positioner"
              ref={measurePositioner}
            >
              <Select.Popup testID="popup" ref={selectKeyboardRef("popup")} style={popupStyle}>
                {withList ? <Select.List>{items}</Select.List> : items}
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
