import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { deliverPrivateListKey } from "#private-list-store";
import { TypeaheadFixture } from "#private-typeahead-fixture";

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

async function typeKeys(...keys: string[]) {
  for (const key of keys) await deliverPrivateListKey(screen.getByTestId("reference"), key);
}

describe("useTypeahead", () => {
  it("passes the matching keydown event to onMatch", async () => {
    const onMatch = jest.fn();
    await render(<TypeaheadFixture onMatch={onMatch} />);
    const event = await deliverPrivateListKey(screen.getByTestId("reference"), "t");
    expect(onMatch).toHaveBeenCalledTimes(1);
    expect(onMatch).toHaveBeenCalledWith(1, event);
    expect(onMatch.mock.lastCall?.[1]).toBe(event);
    expect(event.type).toBe("keydown");
    expect(event.nativeEvent.key).toBe("t");
  });

  it("rapidly focuses list items when they start with the same letter", async () => {
    const onMatch = jest.fn();
    await render(<TypeaheadFixture onMatch={onMatch} />);
    for (const index of [1, 2, 1]) {
      await typeKeys("t");
      expect(onMatch.mock.lastCall?.[0]).toBe(index);
      expect(screen.getByTestId(`option-${index}`)).toBeSelected();
    }
  });

  it("bails out of rapid focus of first letter if the list contains a string that starts with two of the same letter", async () => {
    const onMatch = jest.fn();
    await render(<TypeaheadFixture onMatch={onMatch} labels={["apple", "aaron", "apricot"]} />);
    await typeKeys("a");
    expect(onMatch.mock.lastCall?.[0]).toBe(0);
    await typeKeys("a");
    expect(onMatch.mock.calls.map(([index]) => index)).toEqual([0, 1]);
  });

  it.each([false, true])(
    "starts from the current activeIndex and correctly loops (strict: %s)",
    async (strict) => {
      const onMatch = jest.fn();
      const fixture = (
        <TypeaheadFixture
          onMatch={onMatch}
          labels={["Toy Story 2", "Toy Story 3", "Toy Story 4"]}
        />
      );
      await render(strict ? <React.StrictMode>{fixture}</React.StrictMode> : fixture);
      await typeKeys("t", "o", "y");
      expect(onMatch.mock.calls.map(([index]) => index)).toEqual([0, 0, 0]);

      onMatch.mockClear();
      await typeKeys("t", "o", "y");
      expect(onMatch).not.toHaveBeenCalled();

      for (const index of [1, 2, 0]) {
        await act(() => jest.advanceTimersByTime(750));
        await typeKeys("t", "o", "y");
        expect(onMatch.mock.lastCall?.[0]).toBe(index);
      }
    },
  );

  it("capslock characters continue to match", async () => {
    const onMatch = jest.fn();
    await render(<TypeaheadFixture onMatch={onMatch} />);
    await typeKeys("CapsLock", "T");
    expect(onMatch.mock.calls.map(([index]) => index)).toEqual([1]);
  });

  it("does not depend on locale-sensitive lowercasing", async () => {
    const lower = String.prototype.toLocaleLowerCase;
    const locale = jest
      .spyOn(String.prototype, "toLocaleLowerCase")
      .mockImplementation(function lowerInTurkish(this: string) {
        return lower.call(this, "tr");
      });
    try {
      const onMatch = jest.fn();
      await render(<TypeaheadFixture onMatch={onMatch} labels={["Istanbul"]} />);
      await typeKeys("i");
      expect(onMatch.mock.lastCall?.[0]).toBe(0);
    } finally {
      locale.mockRestore();
    }
  });

  it("matches when focus is within reference", async () => {
    const onMatch = jest.fn();
    await render(<TypeaheadFixture onMatch={onMatch} />);
    await fireEvent(screen.getByTestId("input"), "focus");
    await typeKeys("t");
    expect(onMatch.mock.lastCall?.[0]).toBe(1);
  });

  it("matches when focus is within floating", async () => {
    const onMatch = jest.fn();
    const onFocus = jest.fn();
    await render(<TypeaheadFixture onMatch={onMatch} floatingFocus={onFocus} />);
    await typeKeys("t");
    const option = screen.getByTestId("option-1");
    expect(option).toHaveTextContent("two");
    expect(option).toBeSelected();
    await fireEvent(option, "focus");
    expect(onFocus).toHaveBeenCalledTimes(1);
    await deliverPrivateListKey(screen.getByTestId("floating"), "h");
    expect(screen.getByTestId("option-2")).toHaveTextContent("three");
    expect(screen.getByTestId("option-2")).toBeSelected();
  });

  it("onTyping is called with typing activity", async () => {
    const onTyping = jest.fn();
    await render(<TypeaheadFixture onTyping={onTyping} />);
    await typeKeys("t");
    expect(onTyping.mock.calls).toEqual([[true]]);
    await act(() => jest.advanceTimersByTime(750));
    expect(onTyping.mock.calls).toEqual([[true], [false]]);
  });

  it("onTyping is called when the popup closes without moving focus", async () => {
    const onTyping = jest.fn();
    const { rerender } = await render(<TypeaheadFixture open onTyping={onTyping} />);
    expect(onTyping).not.toHaveBeenCalled();
    await typeKeys("t");
    expect(onTyping.mock.calls).toEqual([[true]]);
    await rerender(<TypeaheadFixture open={false} onTyping={onTyping} />);
    expect(onTyping.mock.calls).toEqual([[true], [false]]);
    await act(() => jest.advanceTimersByTime(750));
    expect(onTyping.mock.calls).toEqual([[true], [false]]);
    await rerender(<TypeaheadFixture open onTyping={onTyping} />);
    expect(onTyping.mock.calls).toEqual([[true], [false]]);
  });

  it("skips hidden items when matching with elementsRef", async () => {
    const onMatch = jest.fn();
    await render(
      <TypeaheadFixture
        onMatch={onMatch}
        labels={["apple", "apricot", "banana"]}
        hiddenIndices={[0]}
      />,
    );
    const editor = screen.getByRole("combobox");
    await fireEvent.press(editor);
    await fireEvent(editor, "focus", { nativeEvent: {} });
    expect(screen.getByTestId("option-0", { includeHiddenElements: true })).toHaveStyle({
      display: "none",
    });
    await typeKeys("a");
    expect(onMatch.mock.lastCall?.[0]).toBe(1);
  });

  it("does not let hidden double-letter items block rapid cycling with elementsRef", async () => {
    const onMatch = jest.fn();
    await render(
      <TypeaheadFixture
        onMatch={onMatch}
        labels={["aaron", "apple", "avocado"]}
        hiddenIndices={[0]}
      />,
    );
    const editor = screen.getByRole("combobox");
    await fireEvent.press(editor);
    await fireEvent(editor, "focus", { nativeEvent: {} });
    expect(screen.getByTestId("option-0", { includeHiddenElements: true })).toHaveStyle({
      display: "none",
    });
    await typeKeys("a");
    expect(onMatch.mock.lastCall?.[0]).toBe(1);
    await typeKeys("a");
    expect(onMatch.mock.lastCall?.[0]).toBe(2);
  });

  it("skips visibility:hidden items when matching with elementsRef", async () => {
    const onMatch = jest.fn();
    await render(
      <TypeaheadFixture
        onMatch={onMatch}
        labels={["apple", "apricot", "banana"]}
        hiddenIndices={[0]}
        hiddenButLaidOut
      />,
    );
    expect(screen.getByTestId("option-0", { includeHiddenElements: true })).toHaveStyle({
      opacity: 0,
    });
    await typeKeys("a");
    expect(onMatch.mock.lastCall?.[0]).toBe(1);
  });
});
