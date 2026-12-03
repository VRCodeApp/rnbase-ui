import * as React from "react";
import { Select } from "@rnbase-ui/react/select";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ScrollView, StyleSheet } from "react-native";

jest.unmock("react-native/Libraries/Components/ScrollView/ScrollView");
jest.mock("react-native/Libraries/ReactNative/RendererProxy", () => ({
  ...jest.requireActual("react-native/Libraries/ReactNative/RendererProxy"),
  dispatchCommand: jest.fn(),
}));

const { dispatchCommand } = require("react-native/Libraries/ReactNative/RendererProxy");
const { renderFixture } = require("#fixture");
const {
  expectSelectKeyboardFocus,
  renderSelectKeyboardFixture,
  selectKeyboard,
  selectKeyboardPointer,
  selectKeyboardRef,
} = require("#select-keyboard-fixture");

type Measure = (x: number, y: number, width: number, height: number) => void;

const node = (testID: string) => screen.getByTestId(testID, { includeHiddenElements: true });
const anchor = { measureInWindow: (measure: Measure) => measure(40, 96, 108, 30) };
const countries = [
  { value: "au", label: "Australia" },
  { value: "fr", label: "France" },
  { value: "de", label: "Germany" },
  { value: "jp", label: "Japan" },
];

function measureHost(host: object | null, receiveRect: (receive: Measure) => void) {
  if (host) {
    Object.defineProperty(host, "measureInWindow", { configurable: true, value: receiveRect });
  }
}

function measuredViewport(height: number, rowHeight: number) {
  const width = 180;
  const viewportY = 126;
  let scrollHost: object | null = null;
  let offset = 0;
  const scroll = jest.fn();
  const dispatched = jest.mocked(dispatchCommand);
  dispatched.mockImplementation((target: object, command: string, args: unknown[]) => {
    if (command !== "scrollTo") return;
    expect(target === scrollHost).toBe(true);
    expect(args).toEqual([0, expect.any(Number), false]);
    offset = Number(args[1]);
    scroll(offset);
  });

  return {
    scroll,
    offset: () => offset,
    visibleBounds(index: number) {
      const top = index * rowHeight - offset;
      return { top, bottom: top + rowHeight };
    },
    ref(this: void, element: React.ComponentRef<typeof ScrollView> | null) {
      scrollHost = element?.getNativeScrollRef() ?? null;
      measureHost(scrollHost, (receive) => receive(40, viewportY, width, height));
    },
    item(index: number) {
      return (host: object | null) =>
        measureHost(host, (receive) =>
          receive(40, viewportY + index * rowHeight - offset, width, rowHeight),
        );
    },
    async report(contentHeight: number, targetOffset = offset) {
      const list = node("list");
      offset = targetOffset;
      await fireEvent.layout(list, { x: 0, y: 0, width, height });
      await act(() =>
        list.props.onScroll({
          nativeEvent: {
            contentOffset: { x: 0, y: targetOffset },
            contentSize: { width, height: contentHeight },
            layoutMeasurement: { width, height },
          },
        }),
      );
    },
    async contentChanged(contentHeight: number) {
      // ScrollView emits onContentSizeChange from its native content wrapper's layout.
      const content = node("list").children.find((child) => typeof child !== "string");
      if (!content || typeof content === "string") throw new Error("Missing native scroll content");
      await fireEvent.layout(content, { x: 0, y: 0, width, height: contentHeight });
    },
  };
}

afterEach(() => jest.mocked(dispatchCommand).mockReset());

describe("<Select.Popup />", () => {
  it("does not resize the positioner when the list scrolls before the popup is placed", async () => {
    const viewport = measuredViewport(200, 100);
    await render(
      <Select.Root defaultValue="a">
        <Select.Trigger testID="trigger">
          <Select.Value />
        </Select.Trigger>
        <Select.Positioner testID="positioner">
          <Select.Popup>
            <Select.ScrollUpArrow testID="up" keepMounted />
            <Select.List testID="list" render={<ScrollView ref={viewport.ref} />}>
              <Select.Item value="a">a</Select.Item>
              <Select.Item value="b">b</Select.Item>
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Root>,
    );
    const geometry = () => {
      const { height, top, bottom } = StyleSheet.flatten(node("positioner").props.style);
      return { height, top, bottom };
    };
    const before = geometry();
    await viewport.report(400, 100);
    expect(geometry()).toEqual(before);
    expect(node("up")).not.toHaveProp("data-visible");
    expect(viewport.scroll).not.toHaveBeenCalled();
  });
});

describe("<Select.FilterProvider><Select.Root/></Select.FilterProvider>", () => {
  describe("keyboard", () => {
    it("scrolls the selected option into view on open", async () => {
      const options = Array.from({ length: 60 }, (_, index) => ({
        value: `c${index}`,
        label: `Country ${index}`,
      }));
      const viewport = measuredViewport(100, 20);
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Select.FilterProvider>
          <Select.Root items={options} defaultValue="c50">
            <Select.Trigger testID="trigger" ref={selectKeyboardRef("trigger")}>
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner anchor={anchor}>
                <Select.Popup>
                  <Select.Input aria-label="Filter countries" />
                  <Select.List
                    testID="list"
                    render={<ScrollView ref={viewport.ref} style={{ maxHeight: 100 }} />}
                  >
                    {options.map(({ value, label }, index) => (
                      <Select.Item
                        key={value}
                        value={value}
                        ref={viewport.item(index)}
                        style={{ height: 20 }}
                      >
                        <Select.ItemText>{label}</Select.ItemText>
                      </Select.Item>
                    ))}
                  </Select.List>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </Select.FilterProvider>,
      );
      await selectKeyboardPointer(node("trigger"), "pointerDown");
      await user.press(node("trigger"));
      const selected = screen.getByRole("option", { name: "Country 50" });
      expect(selected.props.accessibilityState).toMatchObject({ selected: true });
      await viewport.report(1200);
      await waitFor(() => expect(viewport.offset()).toBeGreaterThan(0));
      expect(viewport.scroll.mock.calls).toEqual([[920]]);
      const { top, bottom } = viewport.visibleBounds(50);
      expect(top).toBeGreaterThanOrEqual(0);
      expect(bottom).toBeLessThanOrEqual(100);
    });
  });

  describe("scroll arrows", () => {
    it("hides the down arrow once the filtered list no longer scrolls", async () => {
      const viewport = measuredViewport(40, 30);
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Select.FilterProvider>
          <Select.Root defaultOpen>
            <Select.Trigger>
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner anchor={anchor}>
                <Select.Popup>
                  <Select.Input
                    testID="input"
                    aria-label="Filter"
                    ref={selectKeyboardRef("input")}
                  />
                  <Select.ScrollUpArrow testID="up" />
                  <Select.List
                    testID="list"
                    render={<ScrollView ref={viewport.ref} style={{ maxHeight: 40 }} />}
                  >
                    {countries.map(({ value, label }) => (
                      <Select.Item key={value} value={value} style={{ height: 30 }}>
                        {label}
                      </Select.Item>
                    ))}
                  </Select.List>
                  <Select.ScrollDownArrow testID="down" />
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </Select.FilterProvider>,
      );
      expectSelectKeyboardFocus(node("input"));
      await viewport.report(120);
      expect(node("down")).toHaveProp("data-visible", "");
      await user.type(node("input"), "jap", { skipPress: true, skipBlur: true });
      expect(screen.getAllByRole("option")).toHaveLength(1);
      expect(screen.getByRole("option", { name: "Japan" })).toBeVisible();
      await viewport.contentChanged(30);
      expect(screen.queryByTestId("down", { includeHiddenElements: true })).toBeNull();
    });
  });
});

describe("<Select.Root />", () => {
  describe("prop: multiple", () => {
    it("scrolls the first selected item into view on open", async () => {
      const options = Array.from({ length: 100 }, (_, index) => `item ${index}`);
      const viewport = measuredViewport(200, 20);
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Select.Root multiple defaultValue={["item 80", "item 90"]}>
          <Select.Trigger testID="trigger" ref={selectKeyboardRef("trigger")}>
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner alignItemWithTrigger={false} anchor={anchor}>
              <Select.Popup
                testID="list"
                render={<ScrollView ref={viewport.ref} style={{ maxHeight: 200 }} />}
              >
                {options.map((option, index) => (
                  <Select.Item key={option} value={option} ref={viewport.item(index)}>
                    <Select.ItemText>{option}</Select.ItemText>
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );
      await selectKeyboardPointer(node("trigger"), "pointerDown");
      await user.press(node("trigger"));
      await viewport.report(2000);
      const firstSelected = screen.getByRole("option", { name: "item 80" });
      expect(firstSelected.props.accessibilityState).toMatchObject({ selected: true });
      expect(
        screen.getByRole("option", { name: "item 90" }).props.accessibilityState,
      ).toMatchObject({
        selected: true,
      });
      await waitFor(() => expect(firstSelected).toHaveProp("data-highlighted", ""));
      await waitFor(() => expect(viewport.offset()).toBe(1420));
      expect(viewport.scroll.mock.calls).toEqual([[1420]]);
      expect(viewport.visibleBounds(80).bottom).toBe(200);
      expect(viewport.visibleBounds(90).top).toBeGreaterThan(200);
    });
  });

  describe("scroll arrows", () => {
    it("normalizes overlapping fractional scroll ranges when toggling scroll arrow visibility", async () => {
      const viewport = measuredViewport(60, 20);
      await render(
        <Select.Root open>
          <Select.Trigger>Open</Select.Trigger>
          <Select.Portal>
            <Select.Positioner anchor={anchor} alignItemWithTrigger={false}>
              <Select.Popup>
                <Select.ScrollUpArrow testID="up" keepMounted />
                <Select.List testID="list" render={<ScrollView ref={viewport.ref} />}>
                  <Select.Item value="one">One</Select.Item>
                  <Select.Item value="two">Two</Select.Item>
                  <Select.Item value="three">Three</Select.Item>
                </Select.List>
                <Select.ScrollDownArrow testID="down" keepMounted />
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );
      await viewport.report(60.6, 0.4);
      expect(node("up")).toHaveProp("data-visible", "");
      expect(node("down")).not.toHaveProp("data-visible");
      await viewport.report(60.6, 0.2);
      expect(node("down")).toHaveProp("data-visible", "");
      expect(node("up")).not.toHaveProp("data-visible");
    });
  });

  describe("prop: actionsRef", () => {
    it.each([false, true])(
      "clears scroll arrow visibility when manually unmounted (strict: %s)",
      async (strict) => {
        const viewport = measuredViewport(50, 50);
        const actionsRef = React.createRef<Select.Root.Actions>();
        const { user } = await renderSelectKeyboardFixture(
          renderFixture,
          <ArrowFixture actionsRef={actionsRef} viewport={viewport} strict={strict} />,
        );
        await selectKeyboardPointer(node("trigger"), "pointerDown");
        await user.press(node("trigger"));
        await viewport.report(100, 20);
        expect(node("up")).toHaveProp("data-visible", "");
        expect(node("down")).toHaveProp("data-visible", "");
        await selectKeyboard("{Escape}", () => node("list"));
        expect(node("trigger").props.accessibilityState).toMatchObject({ expanded: false });
        await act(async () => {
          await new Promise((resolve) => requestAnimationFrame(resolve));
          actionsRef.current?.unmount();
        });
        expect(screen.queryByTestId("list")).toBeNull();
        await selectKeyboardPointer(node("trigger"), "pointerDown");
        await user.press(node("trigger"));
        expect(node("up")).not.toHaveProp("data-visible");
        expect(node("down")).not.toHaveProp("data-visible");
      },
    );
  });
});

function ArrowFixture({
  actionsRef,
  viewport,
  strict,
}: {
  actionsRef: React.RefObject<Select.Root.Actions | null>;
  viewport: ReturnType<typeof measuredViewport>;
  strict: boolean;
}) {
  const root = (
    <Select.Root
      actionsRef={actionsRef}
      modal={false}
      onOpenChange={(_, details) => details.preventUnmountOnClose()}
    >
      <Select.Trigger testID="trigger" ref={selectKeyboardRef("trigger")}>
        Open
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner anchor={anchor} alignItemWithTrigger={false}>
          <Select.Popup>
            <Select.ScrollUpArrow testID="up" keepMounted />
            <Select.List testID="list" render={<ScrollView ref={viewport.ref} />}>
              <Select.Item value="one">One</Select.Item>
              <Select.Item value="two">Two</Select.Item>
            </Select.List>
            <Select.ScrollDownArrow testID="down" keepMounted />
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
  return strict ? <React.StrictMode>{root}</React.StrictMode> : root;
}
