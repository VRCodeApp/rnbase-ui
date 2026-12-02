import { Autocomplete } from "@rnbase-ui/react/autocomplete";
import { act, fireEvent, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { createRef, type ComponentRef } from "react";
import { ScrollView } from "react-native";

jest.unmock("react-native/Libraries/Components/ScrollView/ScrollView");
jest.mock("react-native/Libraries/ReactNative/RendererProxy", () => ({
  ...jest.requireActual("react-native/Libraries/ReactNative/RendererProxy"),
  dispatchCommand: jest.fn(),
}));

const { collectionKeyEvent } = require("#collection-fixture");
const { dispatchCommand } = require("react-native/Libraries/ReactNative/RendererProxy") as {
  dispatchCommand: jest.Mock<
    void,
    [target: unknown, command: string, args: [number, number, boolean]]
  >;
};
const width = 180;
const height = 100;
const rowHeight = 24;

function viewport() {
  let offset = 0;
  const ref = createRef<ComponentRef<typeof ScrollView>>();
  const host = () => ref.current?.getNativeScrollRef();

  function measure(element: object | null | undefined, y: () => number, extent: number) {
    if (element) {
      Object.defineProperty(element, "measureInWindow", {
        configurable: true,
        value: (receive: (x: number, y: number, width: number, height: number) => void) =>
          receive(0, y(), width, extent),
      });
    }
  }

  function listRef(element: ComponentRef<typeof ScrollView> | null) {
    ref.current = element;
    measure(host(), () => 0, height);
  }

  async function reportScroll(nextOffset: number, count: number) {
    offset = nextOffset;
    // The host reports scroll directly, including when no view has claimed the touch responder.
    const list = screen.getByTestId("list");
    await act(() =>
      list.props.onScroll({
        nativeEvent: {
          contentOffset: { x: 0, y: offset },
          layoutMeasurement: { width, height },
          contentSize: { width, height: count * rowHeight },
        },
      }),
    );
  }

  return {
    ref,
    listRef,
    host,
    scrollCommands: () =>
      dispatchCommand.mock.calls
        .filter(([, command]) => command === "scrollTo")
        .map(([target, , args]) => ({
          isList: target === host(),
          args,
        })),
    reportScroll,
    async reportLayout() {
      await fireEvent.layout(screen.getByTestId("list"), { x: 0, y: 0, width, height });
    },
    measureItem(element: ComponentRef<typeof Autocomplete.Item> | null, index: number) {
      measure(element, () => index * rowHeight - offset, rowHeight);
    },
  };
}

function Suggestions({ scroll }: { scroll: ReturnType<typeof viewport> }) {
  const filtered = Autocomplete.useFilteredItems<string>();
  return (
    <Autocomplete.Portal>
      <Autocomplete.Positioner>
        <Autocomplete.Popup>
          <Autocomplete.List
            render={<ScrollView ref={scroll.listRef} />}
            style={{ maxHeight: height }}
            testID="list"
          >
            {(item: string) => (
              <Autocomplete.Item
                key={item}
                value={item}
                ref={(node) => scroll.measureItem(node, filtered.indexOf(item))}
              >
                {item}
              </Autocomplete.Item>
            )}
          </Autocomplete.List>
        </Autocomplete.Popup>
      </Autocomplete.Positioner>
    </Autocomplete.Portal>
  );
}

describe("<Autocomplete.Root />", () => {
  describe("scroll reset on input value change", () => {
    it("resets the list scroll position to the top when typing", async () => {
      const items = Array.from({ length: 50 }, (_, index) =>
        index < 25 ? `alpha-${index}` : `beta-${index - 25}`,
      );
      const scroll = viewport();
      const user = userEvent.setup();
      await render(
        <Autocomplete.Root items={items} openOnInputClick>
          <Autocomplete.Input testID="input" />
          <Suggestions scroll={scroll} />
        </Autocomplete.Root>,
      );

      const input = screen.getByTestId("input");
      await user.press(input);
      expect(screen.getAllByRole("option")).toHaveLength(50);
      expect(scroll.host()).toBeTruthy();
      await scroll.reportLayout();
      await act(() => scroll.ref.current?.scrollTo({ y: 40, animated: false }));
      expect(scroll.scrollCommands().at(-1)).toEqual({ isList: true, args: [0, 40, false] });
      await scroll.reportScroll(40, 50);
      dispatchCommand.mockClear();

      await user.type(input, "b", { skipPress: true, skipBlur: true });

      expect(screen.getAllByRole("option")).toHaveLength(25);
      expect(screen.queryByRole("option", { name: "alpha-0" })).toBeNull();
      expect(screen.getByRole("option", { name: "beta-0" })).toBeOnTheScreen();
      await waitFor(() =>
        expect(scroll.scrollCommands()).toEqual([{ isList: true, args: [0, 0, false] }]),
      );
    });

    it('mode="both": inline navigation does not reset the scroll to the top', async () => {
      const items = Array.from({ length: 50 }, (_, index) => `item-${index}`);
      const scroll = viewport();
      const user = userEvent.setup();
      await render(
        <Autocomplete.Root items={items} mode="both">
          <Autocomplete.Input testID="input" />
          <Suggestions scroll={scroll} />
        </Autocomplete.Root>,
      );

      const input = screen.getByTestId("input");
      await user.press(input);
      await user.type(input, "item", { skipPress: true, skipBlur: true });
      await scroll.reportLayout();
      await scroll.reportScroll(0, 50);
      dispatchCommand.mockClear();

      for (let index = 0; index < 20; index += 1) {
        await fireEvent(input, "keyDown", collectionKeyEvent({ key: "ArrowDown" }));
        const option = screen.getByRole("option", { name: `item-${index}` });
        await waitFor(() => expect(input).toHaveDisplayValue(`item-${index}`));
        expect(input).toHaveProp("aria-activedescendant", option.props.nativeID);
        const expectedOffset = Math.max(0, (index + 1) * rowHeight - height);
        if (expectedOffset > 0) {
          await waitFor(() =>
            expect(scroll.scrollCommands().at(-1)).toEqual({
              isList: true,
              args: [0, expectedOffset, false],
            }),
          );
          await scroll.reportScroll(expectedOffset, 50);
        }
      }

      expect(screen.getAllByRole("option")).toHaveLength(50);
      expect(scroll.scrollCommands().length).toBeGreaterThan(0);
      expect(scroll.scrollCommands().every(({ args: [, y] }) => y > 0)).toBe(true);
    });
  });
});
