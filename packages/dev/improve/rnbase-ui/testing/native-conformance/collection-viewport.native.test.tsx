import { Combobox } from "@rnbase-ui/react/combobox";
import { Menu } from "@rnbase-ui/react/menu";
import { act, fireEvent, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { useState, type ComponentRef, type ReactNode } from "react";
import { Pressable, ScrollView, Text, UIManager, View } from "react-native";

const { renderFixture } = require("#fixture");
const {
  comboboxEditingRef,
  comboboxPointer,
  focusComboboxHost,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");

const itemHeight = 24;
const viewportHeight = 96;
const items = Array.from({ length: 200 }, (_, index) => `item-${String(index).padStart(3, "0")}`);

type Measure = (x: number, y: number, width: number, height: number) => void;

function measuredViewport(id = "list") {
  let offset = 0;
  const scrollTo = jest.fn(({ y }: { y: number }) => {
    offset = y;
  });
  const measure = (index: number) => (element: ComponentRef<typeof Combobox.Item> | null) => {
    if (element) {
      Object.defineProperty(element, "measureInWindow", {
        configurable: true,
        value: (receive: Measure) => receive(0, 30 + index * itemHeight - offset, 180, itemHeight),
      });
    }
  };
  return {
    scrollTo,
    measure,
    offset: () => offset,
    ref(this: void, element: ComponentRef<typeof ScrollView> | null) {
      if (!element) return;
      const native = element.getNativeScrollRef() ?? element;
      Object.defineProperty(native, "measureInWindow", {
        configurable: true,
        value: (receive: Measure) => receive(0, 30, 180, viewportHeight),
      });
      Object.defineProperty(element, "scrollTo", { configurable: true, value: scrollTo });
    },
    async reportScroll(count: number, nextOffset: number) {
      offset = nextOffset;
      await fireEvent.scroll(screen.getByTestId(id), {
        nativeEvent: {
          contentOffset: { x: 0, y: offset },
          layoutMeasurement: { width: 180, height: viewportHeight },
          contentSize: { width: 180, height: count * itemHeight },
        },
      });
    },
    async report(count: number, nextOffset?: number) {
      const host = screen.getByTestId(id);
      await fireEvent.layout(host, { x: 0, y: 0, width: 180, height: viewportHeight });
      await fireEvent(host, "contentSizeChange", 180, count * itemHeight);
      if (nextOffset !== undefined) await this.reportScroll(count, nextOffset);
    },
  };
}

function expectActive(name: string) {
  const option = screen.getByRole("option", { name });
  expect(option).toHaveProp("data-highlighted");
  expect(screen.getByTestId("input")).toHaveProp("aria-activedescendant", option.props.nativeID);
  return option;
}

function PaletteList({
  viewport,
  rebindRef = false,
}: {
  viewport: ReturnType<typeof measuredViewport>;
  rebindRef?: boolean;
}) {
  const scrollRef = rebindRef
    ? (element: ComponentRef<typeof ScrollView> | null) => viewport.ref(element)
    : viewport.ref;
  const filteredItems = Combobox.useFilteredItems<string>();
  return (
    <Combobox.List testID="list" render={<ScrollView ref={scrollRef} style={{ maxHeight: 96 }} />}>
      {(item: string) => (
        <Combobox.Item ref={viewport.measure(filteredItems.indexOf(item))} key={item} value={item}>
          {item}
        </Combobox.Item>
      )}
    </Combobox.List>
  );
}

function PalettePopup({ children }: { children: ReactNode }) {
  return (
    <Combobox.Portal>
      <Combobox.Positioner>
        <Combobox.Popup>{children}</Combobox.Popup>
      </Combobox.Positioner>
    </Combobox.Portal>
  );
}

const inlineItems = ["apple", "banana", "cherry"];

function InlineViewportList({ viewport }: { viewport: ReturnType<typeof measuredViewport> }) {
  const filtered = Combobox.useFilteredItems<string>();
  return (
    <Combobox.List testID="list" render={<ScrollView ref={viewport.ref} />}>
      {(item: string) => {
        const trackHost = comboboxEditingRef(item, false);
        const measure = viewport.measure(filtered.indexOf(item) * 4);
        return (
          <Combobox.Item
            key={item}
            value={item}
            testID={item}
            ref={(host) => {
              trackHost(host);
              measure(host);
            }}
          >
            {item}
          </Combobox.Item>
        );
      }}
    </Combobox.List>
  );
}

function buttonProps(id: string) {
  return { testID: id, role: "button" as const, ref: comboboxEditingRef(id, false) };
}

async function afterViewportFrame() {
  await act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
}

describe("<Combobox.Root />", () => {
  describe("selection behavior", () => {
    describe("single", () => {
      it("does not restore the initial highlight after focus leaves an inline input (items prop)", async () => {
        function App() {
          const [value, setValue] = useState<string | null>("banana");
          return (
            <Combobox.Root items={inlineItems} inline open value={value} onValueChange={setValue}>
              <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />
              <Pressable {...buttonProps("change")} onPress={() => setValue("cherry")}>
                <Text>Change value</Text>
              </Pressable>
              <Combobox.List>
                {(item: string) => (
                  <Combobox.Item key={item} value={item}>
                    {item}
                  </Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Root>
          );
        }

        const { user } = await renderComboboxEditing(renderFixture, <App />);
        const banana = await screen.findByRole("option", { name: "banana" });
        await waitFor(() => expect(banana).toHaveProp("data-highlighted"));
        await user.press(screen.getByTestId("input"));
        const change = screen.getByTestId("change");
        await focusComboboxHost(change);
        await user.press(change);

        await waitFor(() =>
          expect(screen.getByTestId("input")).not.toHaveProp("aria-activedescendant"),
        );
        expect(screen.getByRole("option", { name: "cherry" })).not.toHaveProp("data-highlighted");
      });

      it("does not apply the initial highlight when a selection resolves after blur (items prop)", async () => {
        const viewport = measuredViewport();
        function App() {
          const [value, setValue] = useState<string | null>(null);
          return (
            <>
              <Combobox.Root items={inlineItems} inline open value={value} onValueChange={setValue}>
                <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />
                <InlineViewportList viewport={viewport} />
              </Combobox.Root>
              <Pressable {...buttonProps("blur")}>
                <Text>Blur target</Text>
              </Pressable>
              <Pressable {...buttonProps("resolve")} onPress={() => setValue("banana")}>
                <Text>Resolve selection</Text>
              </Pressable>
            </>
          );
        }

        const { user } = await renderComboboxEditing(renderFixture, <App />);
        await viewport.report(inlineItems.length * 4, 0);
        await user.press(screen.getByTestId("input"));
        const blur = screen.getByTestId("blur");
        await focusComboboxHost(blur);
        await user.press(blur);
        const resolve = screen.getByTestId("resolve");
        await focusComboboxHost(resolve);
        await user.press(resolve);
        await afterViewportFrame();

        const banana = await screen.findByRole("option", { name: "banana" });
        expect(banana).toHaveProp("data-selected", "");
        expect(banana).not.toHaveProp("data-highlighted");
        expect(screen.getByTestId("input")).not.toHaveProp("aria-activedescendant");
        expect(viewport.scrollTo).not.toHaveBeenCalled();
      });

      async function registerSelectionAfterHover(leave: boolean) {
        const viewport = measuredViewport();
        function palette(options: string[]) {
          return (
            <Combobox.Root items={options} inline open defaultValue="banana">
              <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />
              <InlineViewportList viewport={viewport} />
            </Combobox.Root>
          );
        }

        const { rerender } = await renderComboboxEditing(
          renderFixture,
          palette(["apple", "cherry"]),
        );
        await viewport.report(8, 0);
        const apple = await screen.findByRole("option", { name: "apple" });
        await comboboxPointer(apple);
        await waitFor(() => expectActive("apple"));
        if (leave) {
          await comboboxPointer(apple, "pointerLeave", screen.getByTestId("input"));
          await waitFor(() => expect(apple).not.toHaveProp("data-highlighted"));
          viewport.scrollTo.mockClear();
        }

        await rerender(palette(inlineItems));
        await viewport.report(inlineItems.length * 4, 0);
        await afterViewportFrame();

        expect(screen.getByRole("option", { name: "banana" })).not.toHaveProp("data-highlighted");
        if (leave) expect(screen.getByTestId("input")).not.toHaveProp("aria-activedescendant");
        else expectActive("apple");
        expect(viewport.scrollTo).not.toHaveBeenCalled();
      }

      it("does not replace a pointer highlight when the initial selection resolves after mount (items prop)", async () => {
        await registerSelectionAfterHover(false);
      });

      it("does not restore the initial highlight after pointer navigation is cleared (items prop)", async () => {
        await registerSelectionAfterHover(true);
      });

      it("highlights and scrolls the selected item into view on first open (no items prop)", async () => {
        const viewport = measuredViewport();
        const user = userEvent.setup();
        const visible = items.slice(0, 30);
        await render(
          <Combobox.Root defaultValue="item-020">
            <Combobox.Input testID="input" />
            <PalettePopup>
              <Combobox.List testID="list" render={<ScrollView ref={viewport.ref} />}>
                {visible.map((item, index) => (
                  <Combobox.Item key={item} value={item} ref={viewport.measure(index)}>
                    {item}
                  </Combobox.Item>
                ))}
              </Combobox.List>
            </PalettePopup>
          </Combobox.Root>,
        );
        await user.press(screen.getByTestId("input"));
        await viewport.report(visible.length);
        await waitFor(() => {
          expectActive("item-020");
          expect(viewport.offset()).toBe(17 * itemHeight);
        });
        expect(viewport.scrollTo.mock.calls).toEqual([
          [{ x: 0, y: 17 * itemHeight, animated: false }],
        ]);
      });

      it("restores the highlight and scroll to the selected item when the query is cleared", async () => {
        const viewport = measuredViewport();
        const user = userEvent.setup();
        await render(
          <Combobox.Root items={items} defaultValue="item-180">
            <Combobox.Trigger testID="trigger">Choose a command</Combobox.Trigger>
            <PalettePopup>
              <Combobox.Input testID="input" />
              <PaletteList viewport={viewport} />
            </PalettePopup>
          </Combobox.Root>,
        );
        await user.press(screen.getByTestId("trigger"));
        const input = await screen.findByTestId("input");
        await viewport.report(items.length);
        await user.type(input, "item-009", { skipBlur: true, skipPress: true });
        expect(screen.queryByRole("option", { name: "item-180" })).toBeNull();
        await viewport.report(1);
        viewport.scrollTo.mockClear();
        await user.clear(input);
        await viewport.report(items.length);
        await waitFor(() => {
          expectActive("item-180");
          expect(viewport.offset()).toBe(177 * itemHeight);
        });
        expect(viewport.scrollTo).toHaveBeenLastCalledWith({
          x: 0,
          y: 177 * itemHeight,
          animated: false,
        });
      });

      it("restores the selected direct item after its registration index changes", async () => {
        const viewport = measuredViewport();
        const highlighted = jest.fn();
        const user = userEvent.setup();
        const values = items.slice(0, 100);
        let match: ComponentRef<typeof Combobox.Item> | null = null;
        function DirectItems() {
          const [query, setQuery] = useState("");
          const choices = query ? ["item-099"] : values;
          return (
            <Combobox.Root
              defaultValue="item-080"
              defaultOpen
              autoHighlight
              onInputValueChange={setQuery}
              onItemHighlighted={highlighted}
            >
              <PalettePopup>
                <Combobox.Input testID="input" />
                <Combobox.List testID="list" render={<ScrollView ref={viewport.ref} />}>
                  {choices.map((item, index) => (
                    <Combobox.Item
                      key={item}
                      value={item}
                      ref={(element) => {
                        viewport.measure(index)(element);
                        if (item === "item-099") match = element;
                      }}
                    >
                      {item}
                    </Combobox.Item>
                  ))}
                </Combobox.List>
              </PalettePopup>
            </Combobox.Root>
          );
        }
        await render(<DirectItems />);
        const input = screen.getByTestId("input");
        await viewport.report(100);
        await user.type(input, "9", { skipBlur: true, skipPress: true });
        await viewport.report(1);
        const onlyMatch = await screen.findByRole("option", { name: "item-099" });
        await fireEvent(onlyMatch, "pointerMove", {
          type: "pointermove",
          currentTarget: match,
          nativeEvent: { pointerType: "mouse", type: "pointermove" },
        });
        await waitFor(() => expectActive("item-099"));
        viewport.scrollTo.mockClear();
        highlighted.mockClear();
        await user.clear(input);
        await viewport.report(100);
        await waitFor(() => {
          expectActive("item-080");
          expect(viewport.offset()).toBe(77 * itemHeight);
        });
        expect(viewport.scrollTo).toHaveBeenLastCalledWith({
          x: 0,
          y: 77 * itemHeight,
          animated: false,
        });
        expect(highlighted.mock.lastCall?.[0]).toBe("item-080");
        const wrongIndices = highlighted.mock.calls.filter(
          ([item, details]) => item != null && values.indexOf(item) !== details.index,
        );
        expect(wrongIndices).toEqual([]);
      });

      it("highlights and scrolls the selected item into view on mount when inline (items prop)", async () => {
        const viewport = measuredViewport();
        await render(
          <Combobox.Root items={items} inline open defaultValue="item-180">
            <Combobox.Input testID="input" />
            <PaletteList viewport={viewport} />
          </Combobox.Root>,
        );
        await viewport.report(items.length);
        await waitFor(() => {
          expectActive("item-180");
          expect(viewport.offset()).toBe(177 * itemHeight);
        });
        expect(viewport.scrollTo).toHaveBeenCalledTimes(1);
      });

      it("scrolls to programmatic highlights after the filtered list changes", async () => {
        const viewport = measuredViewport();
        const highlighted = jest.fn();
        const selected = jest.fn();
        const inputChanged = jest.fn();
        const user = userEvent.setup();
        await render(
          <Combobox.Root
            items={items}
            defaultValue="item-180"
            autoHighlight
            onItemHighlighted={highlighted}
            onValueChange={selected}
            onInputValueChange={inputChanged}
          >
            <Combobox.Trigger testID="trigger">
              <Combobox.Value>{(value) => <Text>{String(value)}</Text>}</Combobox.Value>
            </Combobox.Trigger>
            <Combobox.Portal>
              <Combobox.Positioner>
                <Combobox.Popup>
                  <Combobox.Input testID="input" />
                  <PaletteList viewport={viewport} />
                </Combobox.Popup>
              </Combobox.Positioner>
            </Combobox.Portal>
          </Combobox.Root>,
        );
        await user.press(screen.getByTestId("trigger"));
        const input = await screen.findByTestId("input");
        await viewport.report(items.length, 196 * itemHeight);
        await user.type(input, "9", { skipPress: true, skipBlur: true });
        const matching = items.filter((item) => item.includes("9"));
        await viewport.report(matching.length);
        await waitFor(() => {
          expectActive("item-009");
          expect(viewport.offset()).toBe(0);
        });
        await viewport.report(matching.length, (matching.length - 4) * itemHeight);
        await user.clear(input);
        await viewport.report(items.length);
        await waitFor(() => {
          expect(expectActive("item-180")).toHaveProp(
            "accessibilityState",
            expect.objectContaining({ selected: true }),
          );
          expect(viewport.offset()).toBe(177 * itemHeight);
        });
        await viewport.reportScroll(matching.length, (matching.length - 4) * itemHeight);
        await waitFor(() => expect(viewport.offset()).toBe(177 * itemHeight));
        expect(highlighted).toHaveBeenCalledWith(
          "item-009",
          expect.objectContaining({ reason: "none" }),
        );
        expect(highlighted).toHaveBeenCalledWith(
          "item-180",
          expect.objectContaining({ reason: "none" }),
        );
        expect(
          inputChanged.mock.calls
            .filter(([, details]) => details.reason === "input-change")
            .map(([value]) => value),
        ).toEqual(["9", ""]);
        expect(selected).not.toHaveBeenCalled();
        expect(screen.getByTestId("input")).toBe(input);
      });
    });

    describe("multiple", () => {
      it("anchors the highlight to the first selected item in rendered order regardless of value order", async () => {
        const viewport = measuredViewport();
        const user = userEvent.setup();
        const value = ["item-090", "item-080", "item-095"];
        const changed = jest.fn();
        await render(
          <Combobox.Root items={items} multiple value={value} onValueChange={changed}>
            <Combobox.Trigger testID="trigger">Choose commands</Combobox.Trigger>
            <PalettePopup>
              <Combobox.Input testID="input" />
              <PaletteList viewport={viewport} />
            </PalettePopup>
          </Combobox.Root>,
        );
        await user.press(screen.getByTestId("trigger"));
        await viewport.report(items.length);
        await waitFor(() => {
          expectActive("item-080");
          expect(viewport.offset()).toBe(77 * itemHeight);
        });
        for (const other of ["item-090", "item-095"]) {
          expect(screen.getByRole("option", { name: other })).not.toHaveProp("data-highlighted");
        }
        expect(changed).not.toHaveBeenCalled();
      });

      it("scrolls the first selected item into view when clearing (input inside popup)", async () => {
        const viewport = measuredViewport();
        const highlighted = jest.fn();
        const user = userEvent.setup();
        const values = ["item-090", "item-080"];
        await render(
          <Combobox.Root
            items={items.slice(0, 100)}
            multiple
            defaultValue={values}
            onItemHighlighted={highlighted}
          >
            <Combobox.Trigger testID="trigger">
              <Combobox.Value>{(value) => <Text>{String(value)}</Text>}</Combobox.Value>
            </Combobox.Trigger>
            <Combobox.Portal>
              <Combobox.Positioner>
                <Combobox.Popup>
                  <Combobox.Input testID="input" />
                  <PaletteList viewport={viewport} />
                </Combobox.Popup>
              </Combobox.Positioner>
            </Combobox.Portal>
          </Combobox.Root>,
        );
        await user.press(screen.getByTestId("trigger"));
        const input = await screen.findByTestId("input");
        await viewport.report(100);
        await user.type(input, "item-001", { skipPress: true, skipBlur: true });
        expect(screen.queryByRole("option", { name: "item-080" })).toBeNull();
        await viewport.report(1);
        viewport.scrollTo.mockClear();
        await user.clear(input);
        await viewport.report(100);
        await waitFor(() => {
          for (const value of values) {
            expect(screen.getByRole("option", { name: value })).toHaveProp(
              "accessibilityState",
              expect.objectContaining({ selected: true }),
            );
          }
          expectActive("item-080");
          expect(viewport.offset()).toBe(77 * itemHeight);
        });
        expect(highlighted.mock.lastCall).toEqual([
          "item-080",
          expect.objectContaining({ index: 80 }),
        ]);
        expect(viewport.scrollTo).toHaveBeenCalledTimes(1);
      });
    });
  });
  describe("scroll reset on input value change", () => {
    const choices = Array.from({ length: 50 }, (_, index) =>
      index < 25 ? `alpha-${index}` : `beta-${index - 25}`,
    );

    async function verifyReset(autoHighlight: boolean) {
      const viewport = measuredViewport();
      const user = userEvent.setup();
      await render(
        <Combobox.Root items={choices} autoHighlight={autoHighlight}>
          <Combobox.Input testID="input" />
          <PalettePopup>
            <PaletteList viewport={viewport} />
          </PalettePopup>
        </Combobox.Root>,
      );
      const input = screen.getByTestId("input");
      await user.press(input);
      await viewport.report(50, 40);
      expect(viewport.offset()).toBe(40);
      await user.type(input, "b", { skipPress: true, skipBlur: true });
      await viewport.report(25);
      await waitFor(() => expect(viewport.offset()).toBe(0));
      expect(screen.getAllByRole("option")).toHaveLength(25);
      if (autoHighlight) expectActive("beta-0");
    }

    it("resets the list scroll position to the top when the query changes", () =>
      verifyReset(false));

    it("keeps the auto-highlighted first item in view after the query changes", () =>
      verifyReset(true));

    it("resets manually filtered children without deferring the reset until hover", async () => {
      const viewport = measuredViewport();
      const user = userEvent.setup();
      let hovered: ComponentRef<typeof Combobox.Item> | null = null;
      function ManualList() {
        const [query, setQuery] = useState("");
        const visible = choices.filter((item) => item.startsWith(query));
        return (
          <Combobox.Root inputValue={query} onInputValueChange={setQuery}>
            <Combobox.Input testID="input" />
            <PalettePopup>
              <Combobox.List testID="list" render={<ScrollView ref={viewport.ref} />}>
                {visible.map((item, index) => (
                  <Combobox.Item
                    key={item}
                    value={item}
                    ref={(element) => {
                      viewport.measure(index)(element);
                      if (item === "beta-5") hovered = element;
                    }}
                  >
                    {item}
                  </Combobox.Item>
                ))}
              </Combobox.List>
            </PalettePopup>
          </Combobox.Root>
        );
      }
      await render(<ManualList />);
      const input = screen.getByTestId("input");
      await user.press(input);
      await viewport.report(50, 40);
      expect(viewport.offset()).toBe(40);
      await user.type(input, "b", { skipBlur: true, skipPress: true });
      await viewport.report(25);
      await waitFor(() => expect(viewport.offset()).toBe(0));
      await viewport.reportScroll(25, 40);
      await fireEvent(screen.getByRole("option", { name: "beta-5" }), "pointerMove", {
        type: "pointermove",
        currentTarget: hovered,
        nativeEvent: { pointerType: "mouse", type: "pointermove" },
      });
      await waitFor(() => expectActive("beta-5"));
      expect(viewport.offset()).toBe(40);
    });

    async function verifyWrapper({ clipping = false, dialog = false, innerScrolls = true } = {}) {
      let innerOffset = 40;
      let outerOffset = 150;
      let inner: object | null = null;
      let outer: object | null = null;
      let clip: object | null = null;
      let inputNode: ComponentRef<typeof Combobox.Input> | null = null;
      let popup: ComponentRef<typeof Combobox.Popup> | null = null;
      const innerTag = 25;
      const outerTag = 35;
      const command = jest
        .spyOn(UIManager, "dispatchViewManagerCommand")
        .mockImplementation((tag, name, args) => {
          expect(name).toBe("scrollTo");
          const [, offset] = args ?? [];
          if (tag === innerTag) innerOffset = offset;
          if (tag === outerTag) outerOffset = offset;
        });

      command.mockClear();

      function geometry(element: ComponentRef<typeof ScrollView> | null, isOuter: boolean) {
        const native = element?.getNativeScrollRef() ?? element;
        if (!native) return;
        Object.defineProperties(native, {
          canonical: { configurable: true, value: { nativeTag: isOuter ? outerTag : innerTag } },
          tagName: { configurable: true, value: "RN:ScrollView" },
          clientHeight: { configurable: true, value: viewportHeight },
          scrollHeight: { configurable: true, value: 1200 },
          scrollLeft: { configurable: true, value: 0 },
          scrollTop: { configurable: true, get: () => (isOuter ? outerOffset : innerOffset) },
          contains: {
            configurable: true,
            value: (element: object) => isOuter && element === inputNode,
          },
          parentElement: { configurable: true, get: () => (isOuter ? null : (popup ?? outer)) },
        });
        if (isOuter) outer = native;
        else inner = native;
      }

      const list = (
        <Combobox.List
          ref={(element) => {
            if (element)
              Object.defineProperty(element, "parentElement", {
                configurable: true,
                get: () => clip ?? inner ?? popup ?? outer,
              });
          }}
        >
          {(item: string) => (
            <Combobox.Item key={item} value={item}>
              {item}
            </Combobox.Item>
          )}
        </Combobox.List>
      );
      const content = innerScrolls ? (
        <ScrollView ref={(element) => geometry(element, false)}>
          {clipping ? (
            <View
              style={{ overflow: "hidden" }}
              ref={(element) => {
                clip = element;
                if (element)
                  Object.defineProperty(element, "parentElement", {
                    configurable: true,
                    get: () => inner,
                  });
              }}
            >
              {list}
            </View>
          ) : (
            list
          )}
        </ScrollView>
      ) : (
        list
      );
      const input = (
        <Combobox.Input
          testID="input"
          ref={(element) => {
            inputNode = element;
          }}
        />
      );
      const popupContent = (
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup
              ref={(element) => {
                popup = element;
                if (element)
                  Object.defineProperty(element, "parentElement", {
                    configurable: true,
                    get: () => outer,
                  });
              }}
            >
              {content}
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      );
      const user = userEvent.setup();
      await render(
        <Combobox.Root items={items.slice(0, 50)} inline={dialog && innerScrolls} open>
          {dialog ? (
            <ScrollView role="dialog" ref={(element) => geometry(element, true)}>
              {input}
              {innerScrolls ? content : popupContent}
            </ScrollView>
          ) : (
            <>
              {input}
              {popupContent}
            </>
          )}
        </Combobox.Root>,
      );
      expect(innerOffset).toBe(40);
      expect(outerOffset).toBe(150);
      await user.type(screen.getByTestId("input"), "item-01", { skipBlur: true, skipPress: true });
      await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(10));
      if (innerScrolls) await waitFor(() => expect(innerOffset).toBe(0));
      expect(outerOffset).toBe(150);
      if (innerScrolls) {
        expect(command).toHaveBeenCalledWith(innerTag, "scrollTo", [0, 0, false]);
        expect(command.mock.calls.every(([tag]) => tag === innerTag)).toBe(true);
      } else {
        expect(command).not.toHaveBeenCalled();
      }
    }

    it("resets the scroll position of a scrollable wrapper around the list", () => verifyWrapper());

    it("skips clipping ancestors when finding the scroll container", () =>
      verifyWrapper({ clipping: true }));

    it("resets only the nearest scrollable wrapper when composed in a scrollable dialog", () =>
      verifyWrapper({ dialog: true }));

    it("does not reset a surrounding dialog", () =>
      verifyWrapper({ dialog: true, innerScrolls: false }));

    it("resets the scroll container when filtering reorders retained items", async () => {
      const viewport = measuredViewport();
      const user = userEvent.setup();
      const values = items.slice(0, 10);
      function ReorderedList() {
        const [query, setQuery] = useState("");
        const filteredItems = query ? [...values].reverse() : values;
        return (
          <Combobox.Root
            filteredItems={filteredItems}
            inputValue={query}
            onInputValueChange={setQuery}
          >
            <Combobox.Input testID="input" />
            <PalettePopup>
              <PaletteList viewport={viewport} />
            </PalettePopup>
          </Combobox.Root>
        );
      }
      await render(<ReorderedList />);
      const input = screen.getByTestId("input");
      await user.press(input);
      await viewport.report(10, 40);
      expect(viewport.offset()).toBe(40);
      await user.type(input, "x", { skipBlur: true, skipPress: true });
      await viewport.report(10);
      await waitFor(() => {
        expect(screen.getAllByRole("option")[0]).toHaveTextContent("item-009");
        expect(viewport.offset()).toBe(0);
      });
    });
  });
});

describe("native collection viewport", () => {
  it("preserves the editor query when the mounted popup input ref is rebound", async () => {
    const viewport = measuredViewport();
    const inputChanged = jest.fn();
    function Palette({ query }: { query?: string }) {
      const [lastQuery, setLastQuery] = useState(query ?? "");
      return (
        <Combobox.Root
          items={items}
          value="item-180"
          autoHighlight
          onInputValueChange={(next, details) => {
            inputChanged(next, details.reason);
            if (details.reason === "input-change") setLastQuery(next);
          }}
        >
          <Combobox.Trigger testID="trigger">Choose command</Combobox.Trigger>
          <PalettePopup>
            <Combobox.Input testID="input" ref={() => {}} accessibilityHint={lastQuery} />
            <PaletteList viewport={viewport} />
          </PalettePopup>
        </Combobox.Root>
      );
    }
    const user = userEvent.setup();
    await render(<Palette />);
    await user.press(screen.getByTestId("trigger"));
    const input = await screen.findByTestId("input");
    await viewport.report(200, 90);
    inputChanged.mockClear();
    await user.type(input, "9", { skipBlur: true, skipPress: true });
    await waitFor(() => {
      expectActive("item-009");
      expect(input).toHaveDisplayValue("9");
      expect(viewport.offset()).toBe(0);
    });
    expect(inputChanged.mock.calls).toEqual([["9", "input-change"]]);
  });

  it("waits for a controlled filter to commit and preserves the offset when it is canceled", async () => {
    const viewport = measuredViewport();
    const user = userEvent.setup();
    const change = jest.fn((query: string, details: Combobox.Root.ChangeEventDetails) => {
      if (query === "x") details.cancel();
    });
    function Example({ query }: { query: string }) {
      return (
        <Combobox.Root items={items} inputValue={query} onInputValueChange={change} open inline>
          <Combobox.Input testID="input" />
          <PaletteList viewport={viewport} rebindRef />
        </Combobox.Root>
      );
    }
    const result = await render(<Example query="" />);
    const input = screen.getByTestId("input");
    await viewport.report(200, 90);
    await user.type(input, "x", { skipBlur: true, skipPress: true });
    expect(change.mock.lastCall?.[1].isCanceled).toBe(true);
    expect(viewport.offset()).toBe(90);
    expect(input).toHaveDisplayValue("");
    await user.type(input, "9", { skipBlur: true, skipPress: true });
    expect(change.mock.lastCall?.[0]).toBe("9");
    expect(viewport.offset()).toBe(90);
    expect(input).toHaveDisplayValue("");
    await result.rerender(<Example query="9" />);
    await waitFor(() => expect(viewport.offset()).toBe(0));
    expect(input).toHaveDisplayValue("9");
  });

  it("scrolls a long Menu List to the keyboard-focused item", async () => {
    const viewport = measuredViewport();
    const focus = jest.fn();
    await render(
      <Menu.Root defaultOpen>
        <Menu.Trigger>Commands</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup testID="popup">
              <Menu.List
                testID="list"
                render={<ScrollView ref={viewport.ref} style={{ maxHeight: 96 }} />}
              >
                {items.slice(0, 80).map((item, index) => (
                  <Menu.Item
                    key={item}
                    testID={item}
                    ref={(element) => {
                      viewport.measure(index)(element);
                      if (index === 79 && element) {
                        Object.defineProperty(element, "focus", {
                          configurable: true,
                          value: focus,
                        });
                      }
                    }}
                  >
                    {item}
                  </Menu.Item>
                ))}
              </Menu.List>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );
    await viewport.report(80);
    const event = {
      type: "keydown",
      key: "End",
      nativeEvent: { key: "End" },
      preventDefault: jest.fn(),
      stopPropagation: jest.fn(),
    };
    await fireEvent(screen.getByTestId("popup"), "keyDown", event);
    await waitFor(() => {
      expect(screen.getByTestId("item-079")).toHaveProp("data-highlighted");
      expect(focus).toHaveBeenCalledTimes(1);
      expect(viewport.offset()).toBe(76 * itemHeight);
    });
    expect(event.preventDefault).toHaveBeenCalled();
  });
});
