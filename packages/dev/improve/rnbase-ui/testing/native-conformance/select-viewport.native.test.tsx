import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { Select } from "@rnbase-ui/react/select";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { nativeClock } from "#overlay-fixture";
import {
  Animated,
  DeviceEventEmitter,
  Dimensions,
  Easing,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewProps,
  type ViewStyle,
} from "react-native";

jest.unmock("react-native/Libraries/Components/ScrollView/ScrollView");
jest.mock("react-native/Libraries/ReactNative/RendererProxy", () => ({
  ...jest.requireActual("react-native/Libraries/ReactNative/RendererProxy"),
  dispatchCommand: jest.fn(),
}));

const { dispatchCommand } = require("react-native/Libraries/ReactNative/RendererProxy");
const { queryNativeRole, renderFixture } = require("#fixture");
const {
  expectSelectKeyboardFocus,
  focusSelectKeyboardHost,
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

function measureViewportPositioner(
  host: object | null,
  parent: React.RefObject<object | null>,
  receiveRect: (receive: Measure) => void = (receive) => receive(32, 126, 180, 200),
) {
  if (!host) return;
  measureHost(host, receiveRect);
  Object.defineProperty(host, "parentElement", { configurable: true, get: () => parent.current });
}

function measuredViewport(
  height: number | (() => number),
  rowHeight: number,
  viewportTop = () => 126,
) {
  const width = 180;
  const viewportHeight = () => (typeof height === "number" ? height : height());
  let scrollHost: object | null = null;
  let lastHost: object | null = null;
  let offset = 0;
  const scroll = jest.fn();
  async function reportScroll(contentHeight: number, targetOffset: number) {
    const list = node("list");
    offset = targetOffset;
    await act(() =>
      list.props.onScroll({
        nativeEvent: {
          contentOffset: { x: 0, y: targetOffset },
          contentSize: { width, height: contentHeight },
          layoutMeasurement: { width, height: viewportHeight() },
        },
      }),
    );
  }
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
    nativeHost: () => scrollHost,
    offset: () => offset,
    visibleBounds(index: number) {
      const top = index * rowHeight - offset;
      return { top, bottom: top + rowHeight };
    },
    ref(this: void, element: React.ComponentRef<typeof ScrollView> | null) {
      scrollHost = element?.getNativeScrollRef() ?? null;
      if (scrollHost && scrollHost !== lastHost) {
        lastHost = scrollHost;
        offset = 0;
      }
      measureHost(scrollHost, (receive) => receive(40, viewportTop(), width, viewportHeight()));
    },
    item(index: number) {
      return (host: object | null) =>
        measureHost(host, (receive) =>
          receive(40, viewportTop() + index * rowHeight - offset, width, rowHeight),
        );
    },
    async report(contentHeight: number, targetOffset = offset) {
      offset = targetOffset;
      await fireEvent.layout(node("list"), { x: 0, y: 0, width, height: viewportHeight() });
      await reportScroll(contentHeight, targetOffset);
    },
    reportScroll,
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
  describe("aligned popup scroll resizing", () => {
    it("ignores scroll events bubbling to the popup while a Select.List owns scrolling", async () => {
      const viewport = measuredViewport(200, 200);
      const parent = React.createRef<React.ComponentRef<typeof View>>();
      const onPopupScroll = jest.fn();
      await render(
        <View
          ref={(host) => {
            parent.current = host;
            measureHost(host, (receive) => receive(0, 0, 400, 720));
          }}
        >
          <Select.Root open defaultValue="selected">
            <Select.Trigger
              ref={(host) => measureHost(host, (receive) => receive(10, 300, 80, 30))}
            >
              <Select.Value
                ref={(host) => measureHost(host, (receive) => receive(10, 300, 60, 30))}
              />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner
                testID="positioner"
                ref={(host) =>
                  measureViewportPositioner(host, parent, (receive) => receive(10, 0, 108, 200))
                }
              >
                <Select.Popup testID="popup" onScroll={onPopupScroll}>
                  <Select.ScrollUpArrow testID="up" keepMounted />
                  <Select.List
                    testID="list"
                    style={{ height: 200 }}
                    render={<ScrollView ref={viewport.ref} />}
                  >
                    <Select.Item value="selected" ref={viewport.item(0)} style={{ height: 200 }}>
                      <Select.ItemText
                        ref={(host) => measureHost(host, (receive) => receive(10, 0, 60, 30))}
                      >
                        Selected
                      </Select.ItemText>
                    </Select.Item>
                    <Select.Item value="other" ref={viewport.item(1)} style={{ height: 200 }}>
                      <Select.ItemText>Other</Select.ItemText>
                    </Select.Item>
                  </Select.List>
                  <Select.ScrollDownArrow testID="down" keepMounted />
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </View>,
      );
      await waitFor(() => expect(node("positioner")).toHaveProp("data-side", "none"));
      await viewport.report(400);
      expect(node("popup")).toHaveProp("scrollEnabled", false);
      expect(node("list")).toHaveProp("scrollEnabled", true);
      expect(node("up")).not.toHaveProp("data-visible");
      expect(node("down")).toHaveProp("data-visible", "");
      const before = StyleSheet.flatten(node("positioner").props.style);

      const parentScroll = {
        contentOffset: { x: 0, y: 50 },
        contentSize: { width: 108, height: 400 },
        layoutMeasurement: { width: 108, height: 200 },
      };
      // RNTL blocks scrolling a disabled host. Deliver the event already routed to this listener.
      await act(() => node("popup").props.onScroll({ nativeEvent: parentScroll }));
      expect(onPopupScroll).toHaveBeenCalledTimes(1);
      expect(onPopupScroll.mock.calls[0][0].nativeEvent).toBe(parentScroll);
      expect(StyleSheet.flatten(node("positioner").props.style)).toEqual(before);
      expect(viewport.offset()).toBe(0);
      expect(node("up")).not.toHaveProp("data-visible");

      await viewport.report(400, 100);
      expect(viewport.offset()).toBe(100);
      expect(node("up")).toHaveProp("data-visible", "");
      expect(node("down")).toHaveProp("data-visible", "");
      expect(onPopupScroll).toHaveBeenCalledTimes(1);
    });
  });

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
  it("resolves a function className on the list alongside scroll arrows", async () => {
    const viewport = measuredViewport(40, 60);
    const resolveClassName = jest.fn(() => "list-class");
    await renderFixture(
      <Select.FilterProvider>
        <Select.Root defaultOpen>
          <Select.Trigger />
          <Select.Portal>
            <Select.Positioner anchor={anchor}>
              <Select.Popup>
                <Select.ScrollUpArrow testID="up" />
                <Select.Input aria-label="Filter" />
                <Select.List
                  testID="list"
                  className={resolveClassName}
                  render={<ScrollView ref={viewport.ref} style={{ height: 40 }} />}
                >
                  <Select.Item value="a" style={{ height: 60 }}>
                    a
                  </Select.Item>
                </Select.List>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      </Select.FilterProvider>,
    );

    expect(node("list")).toHaveProp("className", "list-class");
    expect(screen.queryByTestId("up", { includeHiddenElements: true })).toBeNull();
    await viewport.report(60, 20);
    expect(node("up")).toHaveProp("data-visible", "");
    expect(node("list")).toHaveProp("className", "list-class");
    expect(resolveClassName).toHaveBeenCalled();
  });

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

type Replacement = "while-closed" | "reset-and-open" | "stale-and-open";

async function verifyAlignedReplacement(replacement: Replacement, modal = true) {
  const viewport = measuredViewport(200, 20);
  const replaced = jest.fn();
  const valueChanged = jest.fn();
  const contentHeight = 800;

  function Options() {
    const [group, setGroup] = React.useState("a");
    const [value, setValue] = React.useState<string | null>(null);
    const [open, setOpen] = React.useState(false);
    const parent = React.useRef<React.ComponentRef<typeof View> | null>(null);
    const focusTrigger = selectKeyboardRef("trigger");
    const controlled = replacement !== "while-closed";

    React.useLayoutEffect(() => {
      if (group === "b") replaced(value, open);
    }, [group, open, value]);

    return (
      <View
        ref={(host) => {
          parent.current = host;
          measureHost(host, (receive) => receive(0, 0, 390, 640));
        }}
      >
        <Button
          testID="replace"
          onPress={() => {
            setGroup("b");
            if (replacement !== "stale-and-open") setValue(null);
            if (controlled) setOpen(true);
          }}
        >
          {controlled ? "Replace options and open" : "Replace options"}
        </Button>
        <Select.Root
          value={value}
          onValueChange={(next, details) => {
            valueChanged(next, details.reason);
            setValue(next);
          }}
          open={controlled ? open : undefined}
          onOpenChange={controlled ? setOpen : undefined}
          modal={modal}
        >
          <Select.Trigger
            testID="trigger"
            ref={(host) => {
              measureHost(host, (receive) => receive(32, 120, 160, 36));
              focusTrigger(host);
            }}
          >
            <Select.Value
              testID="value"
              placeholder="Pick one"
              ref={(host) => measureHost(host, (receive) => receive(44, 129, 72, 18))}
            />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner
              testID="positioner"
              ref={(host) => measureViewportPositioner(host, parent)}
            >
              <Select.Popup
                testID="list"
                render={<ScrollView ref={viewport.ref} />}
                style={{ minHeight: 100, maxHeight: 200 }}
              >
                {Array.from({ length: 40 }, (_, index) => {
                  const option = `${group}-${index}`;
                  return (
                    <Select.Item key={index} value={option} ref={viewport.item(index)}>
                      <Select.ItemText ref={viewport.item(index)}>{option}</Select.ItemText>
                    </Select.Item>
                  );
                })}
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      </View>
    );
  }

  const { user } = await renderSelectKeyboardFixture(renderFixture, <Options />);
  const openWithMouse = async () => {
    await selectKeyboardPointer(node("trigger"), "pointerDown");
    await user.press(node("trigger"));
  };
  await openWithMouse();
  await waitFor(() => expect(node("positioner")).toHaveProp("data-side", "none"));
  const scrollHost = viewport.nativeHost();
  expect(scrollHost).not.toBeNull();
  await viewport.report(contentHeight);

  // Bring the option that the original presses into the native viewport before its press.
  await viewport.report(contentHeight, 600);
  expect(viewport.visibleBounds(35)).toEqual({ top: 100, bottom: 120 });
  await user.press(screen.getByRole("option", { name: "a-35" }));
  expect(node("value")).toHaveTextContent("a-35");
  expect(valueChanged.mock.calls).toEqual([["a-35", "item-press"]]);
  await waitFor(() => expect(queryNativeRole("queryByRole", "list")).toBeNull());

  await user.press(node("replace"));
  expect(replaced.mock.calls[0]).toEqual([
    replacement === "stale-and-open" ? "a-35" : null,
    replacement !== "while-closed",
  ]);
  if (replacement === "while-closed") await openWithMouse();

  expect(node("trigger").props.accessibilityState.expanded).toBe(true);
  expect(queryNativeRole("getByRole", "list") === node("list")).toBe(true);
  expect(viewport.nativeHost()).not.toBeNull();
  const retained = viewport.nativeHost() === scrollHost;
  expect(retained).toBe(!modal);
  const firstOption = screen.getByRole("option", { name: "b-0" });
  expect(firstOption).toBeVisible();
  // Report the retained viewport's current offset, including any real scrollTo command.
  await viewport.report(contentHeight);
  await waitFor(() => expect(viewport.offset()).toBe(0));
  if (retained) expect(viewport.scroll).toHaveBeenLastCalledWith(0);
  await waitFor(() => expect(node("value")).toHaveTextContent("Pick one"));
  expect(valueChanged.mock.calls).toEqual(
    replacement === "stale-and-open"
      ? [
          ["a-35", "item-press"],
          [null, "none"],
        ]
      : [["a-35", "item-press"]],
  );
  await waitFor(() => {
    expect(node("positioner")).toHaveProp("data-side", "none");
    const style = StyleSheet.flatten(node("positioner").props.style);
    expect(style.top).toEqual(expect.any(Number));
    const firstOptionTop = style.top + viewport.visibleBounds(0).top;
    expect(firstOptionTop).toBeGreaterThanOrEqual(style.top);
  });
}

describe("<Select.Root />", () => {
  describe("item-aligned popup interaction", () => {
    async function growsWithKeyboard(noise: number) {
      const originalWindow = Dimensions.get("window");
      const originalScreen = Dimensions.get("screen");
      const window = { ...originalWindow, height: 720, width: 400 };
      const updateWindow = (size: typeof window) =>
        act(() =>
          DeviceEventEmitter.emit("didUpdateDimensions", {
            window: size,
            screen: originalScreen,
          }),
        );
      const rowHeight = 30;
      const triggerTop = window.height - 160 - rowHeight;
      const items = Array.from({ length: 30 }, (_, index) => `Item ${index}`);
      const parent = React.createRef<React.ComponentRef<typeof View>>();
      let positionerStyle: ViewStyle = {};
      const maxHeight = 400;
      // Layout snaps to the pixel grid, so the viewport never reports the stray fraction.
      const height = () => Math.round(Number(positionerStyle.height ?? maxHeight) * 100) / 100;
      const top = () => Number(positionerStyle.top ?? 0);
      const viewport = measuredViewport(height, rowHeight, top);

      function AlignedSelect() {
        const triggerFocus = selectKeyboardRef("trigger");
        return (
          <View
            ref={(host) => {
              parent.current = host;
              measureHost(host, (receive) => receive(0, 0, window.width, window.height));
            }}
          >
            <Select.Root defaultValue="Item 1">
              <Select.Trigger
                testID="trigger"
                style={{ height: rowHeight }}
                ref={(host) => {
                  measureHost(host, (receive) => receive(20, triggerTop, 120, rowHeight));
                  triggerFocus(host);
                }}
              >
                <Select.Value
                  ref={(host) =>
                    measureHost(host, (receive) => receive(24, triggerTop + 6, 72, 18))
                  }
                />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner
                  testID="positioner"
                  ref={(host) =>
                    measureViewportPositioner(host, parent, (receive) =>
                      receive(20, top(), 180, height() + noise),
                    )
                  }
                  render={(props) => {
                    positionerStyle = StyleSheet.flatten(props.style) ?? {};
                    return <View {...props} />;
                  }}
                >
                  <Select.Popup
                    testID="list"
                    style={{ maxHeight }}
                    render={<ScrollView ref={viewport.ref} />}
                  >
                    {items.map((item, index) => {
                      const id = `growth-${index}`;
                      const focus = selectKeyboardRef(id);
                      const measure = viewport.item(index);
                      const measureText = (host: object | null) =>
                        measureHost(host, (receive) =>
                          receive(24, top() + viewport.visibleBounds(index).top + 6, 72, 18),
                        );
                      return (
                        <Select.Item
                          key={item}
                          value={item}
                          testID={id}
                          style={{ height: rowHeight }}
                          ref={(host) => {
                            measure(host);
                            focus(host);
                          }}
                        >
                          <Select.ItemText ref={measureText}>{item}</Select.ItemText>
                        </Select.Item>
                      );
                    })}
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </View>
        );
      }

      await updateWindow(window);
      try {
        await renderSelectKeyboardFixture(renderFixture, <AlignedSelect />);
        await focusSelectKeyboardHost(node("trigger"));
        await selectKeyboard("{ArrowDown}");
        await waitFor(() => expect(node("positioner")).toHaveProp("data-side", "none"));
        expectSelectKeyboardFocus(node("growth-1"));
        await viewport.report(items.length * rowHeight);
        const initialHeight = height();
        expect(initialHeight).toBeCloseTo(220, 3);

        const isInsidePopup = (index: number) => {
          const bounds = viewport.visibleBounds(index);
          return bounds.top >= -1 && bounds.bottom <= height() + 1;
        };
        async function navigate(from: number, to: number) {
          for (let index = from; index < to; index += 1) {
            await selectKeyboard("{ArrowDown}");
            await viewport.report(items.length * rowHeight);
          }
          expectSelectKeyboardFocus(node(`growth-${to}`));
        }

        await navigate(1, 9);
        expect(height()).toBeGreaterThan(initialHeight);
        expect(height()).toBeCloseTo(300, 3);
        expect(viewport.scroll).not.toHaveBeenCalled();
        expect(isInsidePopup(0)).toBe(true);
        expect(isInsidePopup(9)).toBe(true);

        await navigate(9, 25);
        expect(height()).toBeGreaterThan(initialHeight + 100);
        expect(height()).toBeCloseTo(maxHeight, 3);
        expect(viewport.scroll).toHaveBeenCalled();
        expect(viewport.scroll.mock.lastCall[0]).toBeCloseTo(380, 3);
        expect(isInsidePopup(25)).toBe(true);
      } finally {
        await updateWindow(originalWindow);
      }
    }

    it("keeps the highlighted item visible while keyboard navigation grows the popup", async () => {
      await growsWithKeyboard(0);
    });

    // Android measured a 400 point popup as 400.00006 and its viewport as 400.
    it("scrolls a grown popup measured fractionally taller than its viewport", async () => {
      await growsWithKeyboard(0.00006);
    });

    it("does not move the popup or its list when hovering items at its edges", async () => {
      const viewport = measuredViewport(200, 30);
      const parent = React.createRef<React.ComponentRef<typeof View>>();
      const items = Array.from({ length: 30 }, (_, index) => `Item ${index}`);
      function AlignedSelect() {
        const triggerFocus = selectKeyboardRef("trigger");
        return (
          <View
            ref={(host) => {
              parent.current = host;
              measureHost(host, (receive) => receive(0, 0, 390, 640));
            }}
          >
            <Select.Root defaultValue="Item 15">
              <Select.Trigger
                testID="trigger"
                ref={(host) => {
                  measureHost(host, (receive) => receive(32, 240, 160, 30));
                  triggerFocus(host);
                }}
              >
                <Select.Value
                  ref={(host) => measureHost(host, (receive) => receive(40, 246, 72, 18))}
                />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner
                  testID="positioner"
                  ref={(host) => measureViewportPositioner(host, parent)}
                >
                  <Select.Popup
                    testID="list"
                    render={<ScrollView ref={viewport.ref} />}
                    style={{ maxHeight: 200 }}
                  >
                    {items.map((item, index) => {
                      const testID = `edge-${index}`;
                      const focus = selectKeyboardRef(testID);
                      const measure = viewport.item(index);
                      return (
                        <Select.Item
                          key={item}
                          value={item}
                          testID={testID}
                          style={{ height: 30 }}
                          ref={(host) => {
                            measure(host);
                            focus(host);
                          }}
                        >
                          {item}
                        </Select.Item>
                      );
                    })}
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </View>
        );
      }

      const { user } = await renderSelectKeyboardFixture(renderFixture, <AlignedSelect />);
      await selectKeyboardPointer(node("trigger"), "pointerDown");
      await user.press(node("trigger"));
      await waitFor(() => expect(node("positioner")).toHaveProp("data-side", "none"));
      expectSelectKeyboardFocus(node("edge-15"));
      await viewport.report(900);
      await waitFor(() => expect(viewport.offset()).toBe(280));

      const geometry = () => ({
        top: StyleSheet.flatten(node("positioner").props.style).top,
        height: StyleSheet.flatten(node("list").props.style).maxHeight,
        offset: viewport.offset(),
      });
      const before = geometry();
      const top = items.findIndex((_, index) => viewport.visibleBounds(index).bottom > 0);
      const bottom = items
        .map((_, index) => index)
        .filter((index) => viewport.visibleBounds(index).top < 200)
        .at(-1);
      expect([top, bottom]).toEqual([9, 15]);

      for (const edge of [bottom, top]) {
        await selectKeyboardPointer(node(`edge-${edge}`), "pointerMove", { movementX: 1 });
        await waitFor(() => expect(node(`edge-${edge}`)).toHaveProp("data-highlighted", ""));
        await act(async () => {
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        });
        expect(geometry()).toEqual(before);
      }
      expect(viewport.scroll.mock.calls).toEqual([[280]]);

      await selectKeyboard("{ArrowUp}");
      expectSelectKeyboardFocus(node("edge-8"));
      await waitFor(() => expect(viewport.offset()).toBe(240));
      expect(viewport.scroll.mock.calls).toEqual([[280], [240]]);
    });
  });

  describe("dynamic items", () => {
    it("resets aligned positioning after controlled value reset and option replacement", () =>
      verifyAlignedReplacement("while-closed"));

    it("resets aligned positioning when value reset, option replacement, and controlled open happen together", () =>
      verifyAlignedReplacement("reset-and-open"));

    it("resets aligned positioning when a stale controlled value, option replacement, and controlled open happen together", () =>
      verifyAlignedReplacement("stale-and-open"));

    it("resets a retained non-modal viewport after replacing its selected option", () =>
      verifyAlignedReplacement("stale-and-open", false));

    // An installed app can keep the ScrollView across closes. Its offset must not outlive the metrics.
    it("rewinds a retained viewport when the popup closes without a selection", async () => {
      const viewport = measuredViewport(200, 20);
      function Options({ open }: { open: boolean }) {
        return (
          <Select.Root open={open} modal={false}>
            <Select.Trigger>
              <Select.Value placeholder="Pick one" />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner anchor={anchor} alignItemWithTrigger={false}>
                <Select.Popup
                  testID="list"
                  render={<ScrollView ref={viewport.ref} />}
                  style={{ maxHeight: 200 }}
                >
                  {Array.from({ length: 40 }, (_, index) => (
                    <Select.Item key={index} value={index} ref={viewport.item(index)}>
                      {index}
                    </Select.Item>
                  ))}
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }
      const { rerender } = await renderSelectKeyboardFixture(renderFixture, <Options open />);
      await viewport.report(800);
      await viewport.report(800, 600);
      const retained = viewport.nativeHost();
      await rerender(<Options open={false} />);
      await waitFor(() => expect(viewport.scroll).toHaveBeenLastCalledWith(0));
      expect(viewport.nativeHost()).toBe(retained);
      // iOS restores a hidden ScrollView's offset, so showing it again rewinds once more.
      const closed = viewport.scroll.mock.calls.length;
      await rerender(<Options open />);
      expect(viewport.scroll.mock.calls.slice(closed)).toEqual([[0]]);
    });
  });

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

  describe("scroll arrows", () => {
    nativeClock.withFakeTimers({ doNotFake: ["queueMicrotask"] });

    it("keeps a scroll arrow mounted while its exit animation runs", async () => {
      const viewport = measuredViewport(60, 20);
      const opacity = new Animated.Value(1);
      let currentOpacity = 1;
      opacity.addListener(({ value }) => (currentOpacity = value));
      const finished = jest.fn();
      const onExit = (complete: () => void) => {
        const animation = Animated.timing(opacity, {
          toValue: 0,
          duration: 100,
          easing: (time) => Easing.linear(time),
          useNativeDriver: false,
        });
        animation.start(({ finished: didFinish }) => {
          finished(didFinish);
          if (didFinish) complete();
        });
        return () => animation.stop();
      };
      await render(
        <Select.Root open>
          <Select.Trigger>Open</Select.Trigger>
          <Select.Portal>
            <Select.Positioner anchor={anchor} alignItemWithTrigger={false}>
              <Select.Popup>
                <Select.List testID="list" render={<ScrollView ref={viewport.ref} />}>
                  <Select.Item value="one">One</Select.Item>
                  <Select.Item value="two">Two</Select.Item>
                  <Select.Item value="three">Three</Select.Item>
                </Select.List>
                <Select.ScrollDownArrow
                  testID="scroll-arrow"
                  onExit={onExit}
                  render={({ children, style, ...props }: ViewProps) => (
                    <Animated.View {...props} style={[style, { opacity }]}>
                      <Text>{children}</Text>
                    </Animated.View>
                  )}
                />
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );
      await viewport.report(100, 0);
      const arrow = node("scroll-arrow");
      expect(arrow).toHaveProp("data-visible", "");

      await viewport.reportScroll(100, 40);
      expect(node("scroll-arrow")).toBe(arrow);
      expect(arrow).toHaveProp("data-ending-style", "");
      expect(arrow).not.toHaveProp("data-visible");
      expect(arrow).not.toHaveStyle({ display: "none" });
      expect(arrow).toHaveProp("pointerEvents", "none");
      expect(finished).not.toHaveBeenCalled();

      await nativeClock.tickAsync(50);
      expect(node("scroll-arrow")).toBe(arrow);
      expect(finished).not.toHaveBeenCalled();
      expect(currentOpacity).toBeGreaterThan(0);
      expect(currentOpacity).toBeLessThan(1);
      await nativeClock.tickAsync(66);
      expect(finished.mock.calls).toEqual([[true]]);
      expect(currentOpacity).toBe(0);
      expect(screen.queryByTestId("scroll-arrow", { includeHiddenElements: true })).toBeNull();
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
