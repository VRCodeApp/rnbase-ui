import { Combobox } from "@rnbase-ui/react/combobox";
import { Button } from "@rnbase-ui/react/button";
import { Form } from "@rnbase-ui/react/form";
import { act, fireEvent, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { createRef, useEffect, useState, type ComponentRef, type RefObject } from "react";
import { dirname, resolve } from "node:path";
import { FlatList, Pressable, Text, TextInput } from "react-native";

const rows = Array.from({ length: 100 }, (_, index) => `item-${String(index).padStart(3, "0")}`);
const rowHeight = 24;
const visibleHeight = 10 * rowHeight;
type ItemHost = ComponentRef<typeof Combobox.Item>;
type InputHost = ComponentRef<typeof TextInput>;

// The upstream regression probes the live registry. Resolve the context from the same packed
// native entry beside the public parts under test, without adding an application export.
const {
  useComboboxRootContext,
}: {
  useComboboxRootContext: () => { context: { listRef: RefObject<Array<ItemHost | null>> } };
} = require(
  resolve(
    dirname(require.resolve("@rnbase-ui/react/combobox")),
    "../../combobox/root/ComboboxRootContext.js",
  ),
);

// Deliver the renderer's focus notification without issuing a Fabric command.
const inputFocusRegistry: {
  focusInput: (host: InputHost) => void;
  blurInput: (host: InputHost) => void;
} = require("react-native/Libraries/Components/TextInput/TextInputState").default;

function VirtualizedItems({ list }: { list: RefObject<FlatList<string> | null> }) {
  const filteredItems = Combobox.useFilteredItems<string>();
  useEffect(() => {
    if (filteredItems.length < rows.length)
      list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [filteredItems.length, list]);
  return (
    <FlatList
      ref={list}
      testID="external-list"
      data={filteredItems}
      initialScrollIndex={Math.min(80, Math.max(0, filteredItems.length - 1))}
      initialNumToRender={10}
      maxToRenderPerBatch={10}
      windowSize={1}
      style={{ height: visibleHeight }}
      keyboardShouldPersistTaps="handled"
      getItemLayout={(_, index) => ({ length: rowHeight, offset: index * rowHeight, index })}
      keyExtractor={(value) => value}
      renderItem={({ item, index }) => (
        <Combobox.Item style={{ height: rowHeight }} value={item} index={index}>
          {item}
        </Combobox.Item>
      )}
    />
  );
}

async function deliverLayout(total: number) {
  const list = screen.getByTestId("external-list");
  await fireEvent.layout(list, { x: 0, y: 0, width: 180, height: visibleHeight });
  await fireEvent(list, "contentSizeChange", 180, total * rowHeight);
}

async function deliverScroll(index: number, total: number) {
  await fireEvent.scroll(screen.getByTestId("external-list"), {
    nativeEvent: {
      contentOffset: { x: 0, y: index * rowHeight },
      contentSize: { width: 180, height: total * rowHeight },
      layoutMeasurement: { width: 180, height: visibleHeight },
    },
  });
}

function activeOption(name: string) {
  const option = screen.getByRole("option", { name });
  expect(option).toHaveProp("data-highlighted", "");
  expect(screen.getByTestId("input")).toHaveProp("aria-activedescendant", option.props.nativeID);
  return option;
}

function PopupList() {
  return (
    <Combobox.Portal>
      <Combobox.Positioner>
        <Combobox.Popup testID="popup">
          <Combobox.List>
            {(item: string) => (
              <Combobox.Item key={item} value={item}>
                {item}
              </Combobox.Item>
            )}
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Positioner>
    </Combobox.Portal>
  );
}

type RenderedNode = ReturnType<typeof screen.getByTestId>;

async function inputKey(input: RenderedNode, key: string) {
  const fields = { key, type: "keydown" };
  await fireEvent(input, "keyPress", {
    ...fields,
    nativeEvent: fields,
    preventDefault: jest.fn(),
    stopPropagation: jest.fn(),
  });
}

async function openVirtualizedPalette() {
  const list = createRef<FlatList<string>>();
  const scrollToIndex = jest.fn();
  const onItemHighlighted = jest.fn(
    (item: string | undefined, details: Combobox.Root.HighlightEventDetails) => {
      if (item) {
        scrollToIndex(details.index);
        queueMicrotask(() =>
          list.current?.scrollToIndex({ index: details.index, animated: false }),
        );
      }
    },
  );
  const user = userEvent.setup();
  await render(
    <Combobox.Root
      items={rows}
      defaultValue="item-080"
      virtualized
      onItemHighlighted={onItemHighlighted}
    >
      <Combobox.Trigger testID="trigger">
        <Text>
          <Combobox.Value />
        </Text>
      </Combobox.Trigger>
      <Combobox.Portal>
        <Combobox.Positioner>
          <Combobox.Popup>
            <Combobox.Input testID="input" />
            <Combobox.List testID="virtual-options">
              <VirtualizedItems list={list} />
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>,
  );
  await user.press(screen.getByTestId("trigger"));
  const input = await screen.findByTestId("input");
  await deliverLayout(rows.length);
  await deliverScroll(80, rows.length);
  expect(screen.queryByRole("option", { name: "item-000" })).toBeNull();
  return { list, input, user, scrollToIndex, onItemHighlighted };
}

describe("<Combobox.Root />", () => {
  describe("selection behavior", () => {
    describe("single", () => {
      it("restores the selected item through an externally virtualized list", async () => {
        const { list, input, user, scrollToIndex, onItemHighlighted } =
          await openVirtualizedPalette();

        await user.type(input, "item-000", { skipPress: true, skipBlur: true });
        await deliverLayout(1);
        await deliverScroll(0, 1);
        expect(await screen.findByRole("option", { name: "item-000" })).toBeOnTheScreen();
        expect(screen.queryByRole("option", { name: "item-080" })).toBeNull();
        scrollToIndex.mockClear();
        onItemHighlighted.mockClear();
        const scroller = list.current!.getNativeScrollRef();
        expect(scroller).not.toBeNull();
        const scrollTo = jest.spyOn(scroller!, "scrollTo");
        scrollTo.mockClear();

        await user.clear(input);
        await deliverLayout(rows.length);
        await waitFor(() => expect(scrollToIndex).toHaveBeenCalledWith(80));
        expect(onItemHighlighted).toHaveBeenCalledWith(
          "item-080",
          expect.objectContaining({ index: 80, reason: "none" }),
        );
        expect(scrollTo).toHaveBeenCalledWith(
          expect.objectContaining({ y: 80 * rowHeight, animated: false }),
        );
        await deliverScroll(80, rows.length);
        await waitFor(() =>
          expect(activeOption("item-080")).toHaveProp(
            "accessibilityState",
            expect.objectContaining({ selected: true }),
          ),
        );
        await waitFor(() => expect(screen.queryByRole("option", { name: "item-000" })).toBeNull());
      });
    });
  });

  describe("reopening during the close animation", () => {
    function holdNativeClosing(open: boolean, details: Combobox.Root.OpenChangeEventDetails) {
      if (!open) details.preventUnmountOnClose();
    }

    async function requestClose(input: RenderedNode) {
      const popup = screen.getByTestId("popup");
      await inputKey(input, "Escape");
      await waitFor(() => expect(popup).toHaveProp("data-ending-style", ""));
      return popup;
    }

    it("keeps filtering when typing reopens the popup (input outside popup)", async () => {
      const user = userEvent.setup();
      await render(
        <Combobox.Root
          items={["apple", "apricot", "banana"]}
          defaultValue="apple"
          onOpenChange={holdNativeClosing}
        >
          <Combobox.Input testID="input" />
          <PopupList />
        </Combobox.Root>,
      );
      const input = screen.getByTestId("input");
      expect(input).toHaveDisplayValue("apple");
      await user.press(input);
      await inputKey(input, "Backspace");
      await fireEvent(input, "change", { nativeEvent: { text: "appl", eventCount: 1 } });
      await waitFor(() => expect(screen.queryAllByRole("option")).toHaveLength(1));
      await requestClose(input);
      await user.type(input, "e", { skipPress: true, skipBlur: true });
      await act(async () => {});
      expect(input).toHaveDisplayValue("apple");
      await waitFor(() => expect(screen.queryAllByRole("option")).toHaveLength(1));
    });

    it("does not re-emit a clear when closing again without typing (multiple, input outside popup)", async () => {
      const onInputValueChange = jest.fn();
      const user = userEvent.setup();
      await render(
        <Combobox.Root
          items={["apple", "apricot", "banana"]}
          multiple
          onInputValueChange={onInputValueChange}
          onOpenChange={holdNativeClosing}
        >
          <Combobox.Input testID="input" />
          <Combobox.Trigger testID="trigger">Open</Combobox.Trigger>
          <PopupList />
        </Combobox.Root>,
      );
      const input = screen.getByTestId("input");
      await user.type(input, "app", { skipBlur: true });
      await requestClose(input);
      await user.press(screen.getByTestId("trigger"));
      await act(async () => {});
      expect(input).toHaveDisplayValue("");
      onInputValueChange.mockClear();
      await inputKey(input, "Escape");
      await act(async () => {});
      expect(onInputValueChange).not.toHaveBeenCalled();
    });

    it("keeps the typed filter when items change afterwards (input outside popup)", async () => {
      function App() {
        const [items, setItems] = useState(["apple", "apricot", "banana"]);
        return (
          <>
            <Pressable testID="refetch" onPress={() => setItems((previous) => [...previous])}>
              <Text>Refetch</Text>
            </Pressable>
            <Combobox.Root items={items} onOpenChange={holdNativeClosing}>
              <Combobox.Input testID="input" />
              <Combobox.Trigger testID="trigger">Open</Combobox.Trigger>
              <PopupList />
            </Combobox.Root>
          </>
        );
      }

      const user = userEvent.setup();
      await render(<App />);
      const input = screen.getByTestId("input");
      await user.type(input, "app", { skipBlur: true });
      await requestClose(input);
      await user.press(screen.getByTestId("trigger"));
      expect(input).toHaveDisplayValue("app");
      await user.press(screen.getByTestId("refetch"));
      await act(async () => {});
      expect(input).toHaveDisplayValue("app");
    });

    it("keeps a keystroke typed into an empty input when items refresh synchronously", async () => {
      function App() {
        const [items, setItems] = useState(["apple", "apricot", "banana"]);
        return (
          <Combobox.Root
            items={items}
            defaultValue="apple"
            onOpenChange={holdNativeClosing}
            onInputValueChange={() => setItems((previous) => [...previous])}
          >
            <Combobox.Input testID="input" />
            <PopupList />
          </Combobox.Root>
        );
      }

      const user = userEvent.setup();
      await render(<App />);
      const input = screen.getByTestId("input");
      expect(input).toHaveDisplayValue("apple");
      await user.press(input);
      await user.clear(input);
      expect(input).toHaveDisplayValue("");
      await requestClose(input);
      await user.type(input, "a", { skipBlur: true, skipPress: true });
      await act(async () => {});
      expect(input).toHaveDisplayValue("a");
    });

    it("releases the frozen query when controlled open reopens the popup", async () => {
      const changed = jest.fn();
      function App() {
        const [open, setOpen] = useState(false);
        return (
          <>
            <Pressable testID="reopen" onPress={() => setOpen(true)}>
              <Text>Reopen</Text>
            </Pressable>
            <Combobox.Root
              items={["apple", "apricot", "banana"]}
              multiple
              open={open}
              onOpenChange={(next, details) => {
                holdNativeClosing(next, details);
                setOpen(next);
              }}
              onInputValueChange={changed}
            >
              <Combobox.Input testID="input" />
              <PopupList />
            </Combobox.Root>
          </>
        );
      }

      const user = userEvent.setup();
      await render(<App />);
      const input = screen.getByTestId("input");
      await user.type(input, "app", { skipBlur: true });
      await requestClose(input);
      await user.press(screen.getByTestId("reopen"));
      await waitFor(() => expect(input).toHaveDisplayValue(""));
      expect(await screen.findByRole("option", { name: "banana" })).toBeOnTheScreen();
      changed.mockClear();
      await inputKey(input, "Escape");
      expect(changed).not.toHaveBeenCalled();
    });
  });
});

describe("<Combobox.Item />", () => {
  it("keeps the input focused after selecting an item with touch", async () => {
    const inputHost = createRef<InputHost>();
    const user = userEvent.setup();
    await render(
      <Combobox.Root defaultOpen>
        <Combobox.Input ref={inputHost} testID="input" />
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Item value="one">one</Combobox.Item>
                <Combobox.Item value="two">two</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );

    const input = screen.getByTestId("input");
    await user.press(input);
    const host = inputHost.current!;
    inputFocusRegistry.focusInput(host);
    await fireEvent(input, "focus", { nativeEvent: {} });
    try {
      expect(TextInput.State.currentlyFocusedInput() === host).toBe(true);
      await user.press(screen.getByRole("option", { name: "two" }));
      await waitFor(() => expect(input).toHaveDisplayValue("two"));
      expect(TextInput.State.currentlyFocusedInput() === host).toBe(true);
    } finally {
      inputFocusRegistry.blurInput(host);
    }
  });

  describe("virtualized without explicit index", () => {
    it("registers a rendered window at its filtered indexes", async () => {
      const labels = new WeakMap<ItemHost, string>();

      function ListRefProbe() {
        const {
          context: { listRef },
        } = useComboboxRootContext();
        const [snapshot, setSnapshot] = useState("");
        return (
          <Pressable
            testID="refresh-list-ref"
            onPress={() => {
              const list = listRef.current;
              setSnapshot(Array.from(list, (host) => (host && labels.get(host)) || "").join("|"));
            }}
          >
            <Text>{snapshot}</Text>
          </Pressable>
        );
      }

      function WindowedItems() {
        return Combobox.useFilteredItems<string>()
          .slice(2, 4)
          .map((item) => (
            <Combobox.Item
              key={item}
              value={item}
              ref={(host) => {
                if (host) labels.set(host, item);
              }}
            >
              {item}
            </Combobox.Item>
          ));
      }

      const user = userEvent.setup();
      await render(
        <Combobox.Root virtualized items={["one", "two", "three", "four", "five"]}>
          <Combobox.Input testID="input" />
          <ListRefProbe />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List testID="window-registration">
                  <WindowedItems />
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );
      await user.press(screen.getByTestId("input"));
      expect(await screen.findByTestId("window-registration")).toHaveProp("role", "list");
      await user.press(screen.getByTestId("refresh-list-ref"));
      expect(screen.getByTestId("refresh-list-ref")).toHaveTextContent("||three|four|");
    });
  });

  describe("prop: index", () => {
    it("updates the highlight on hover in a non-virtualized list", async () => {
      const items = ["apple", "banana", "cherry"];
      const hosts = new Map<string, ItemHost>();
      await render(
        <Combobox.Root items={items} defaultOpen autoHighlight>
          <Combobox.Input testID="input" />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List testID="indexed-options">
                  {items.map((item, index) => (
                    <Combobox.Item
                      key={item}
                      value={item}
                      index={index}
                      ref={(host) => {
                        if (host) hosts.set(item, host);
                      }}
                    >
                      {item}
                    </Combobox.Item>
                  ))}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );
      expect(await screen.findByTestId("indexed-options")).toHaveProp("role", "list");
      for (const name of ["banana", "cherry"]) {
        await fireEvent(screen.getByRole("option", { name }), "pointerMove", {
          type: "pointermove",
          currentTarget: hosts.get(name),
          nativeEvent: { type: "pointermove", pointerType: "mouse" },
        });
        await waitFor(() => expect(activeOption(name)).toBeOnTheScreen());
      }
      expect(screen.getByRole("option", { name: "banana" })).not.toHaveProp("data-highlighted");
    });
  });
});

describe("native external Combobox window", () => {
  it("requests an unmounted filtered index from the external scroller", async () => {
    const { input, scrollToIndex, onItemHighlighted } = await openVirtualizedPalette();

    scrollToIndex.mockClear();
    await fireEvent(screen.getByTestId("virtual-options"), "keyDown", {
      type: "keydown",
      key: "Home",
      nativeEvent: { key: "Home", type: "keydown" },
      preventDefault: jest.fn(),
      stopPropagation: jest.fn(),
    });
    await waitFor(() => expect(scrollToIndex).toHaveBeenCalledWith(0));
    expect(screen.queryByRole("option", { name: "item-000" })).toBeNull();
    expect(input).not.toHaveProp("aria-activedescendant");
    await deliverScroll(0, rows.length);
    await waitFor(() => expect(activeOption("item-000")).toBeOnTheScreen());
    expect(onItemHighlighted).toHaveBeenCalledWith(
      "item-000",
      expect.objectContaining({ index: 0, reason: "keyboard" }),
    );
    expect(input).toHaveDisplayValue("");
  });
});

describe("Combobox.createItems", () => {
  describe("integration", () => {
    it.each([
      { derivedValue: 0, label: "Zero" },
      { derivedValue: "", label: "Empty string" },
      { derivedValue: false, label: "False" },
      { derivedValue: 10n, label: "Bigint" },
    ] as const)("resolves $label as a primitive selection", async ({ derivedValue, label }) => {
      const items = Combobox.createItems([{ value: derivedValue, label }], {
        getValue: (item) => item.value,
        getLabel: (item) => item.label,
      });
      const onFormSubmit = jest.fn();
      await render(
        <Form onFormSubmit={onFormSubmit}>
          <Combobox.Root items={items} defaultValue={derivedValue} name="choice" defaultOpen>
            <Combobox.Input testID="input" />
            <Text testID="value">
              <Combobox.Value placeholder="Pick one" />
            </Text>
            <Combobox.List>
              {(item) => (
                <Combobox.Item key={item.label} value={item.value}>
                  {item.label}
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Root>
          <Button type="submit">Submit</Button>
        </Form>,
      );
      expect(screen.getByTestId("input")).toHaveDisplayValue(label);
      expect(screen.getByTestId("value")).toHaveTextContent(label);
      expect(screen.getByRole("option", { name: label })).toHaveProp(
        "accessibilityState",
        expect.objectContaining({ selected: true }),
      );
      await userEvent.setup().press(screen.getByRole("button", { name: "Submit" }));
      expect(onFormSubmit.mock.calls).toHaveLength(1);
      expect(onFormSubmit.mock.calls[0][0]).toEqual({ choice: String(derivedValue) });
    });
  });
});
