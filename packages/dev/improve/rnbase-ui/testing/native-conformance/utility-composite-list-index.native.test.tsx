import { dirname, resolve } from "node:path";
import * as React from "react";
import { Combobox } from "@rnbase-ui/react/combobox";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { nativePublicHost } from "#overlay-fixture";

const { getMinListIndex, getMaxListIndex, getNextListIndex } = require(
  resolve(
    dirname(require.resolve("@rnbase-ui/react/combobox")),
    "../../internals/composite/listIndex.native.js",
  ),
);

async function list({ values = ["A", "B", "C"], autoHighlight = true, loopFocus = true } = {}) {
  const ref = React.createRef<React.ComponentRef<typeof Combobox.Input>>();
  await render(
    <Combobox.Root items={values} open autoHighlight={autoHighlight} loopFocus={loopFocus}>
      <Combobox.Input ref={ref} testID="input" />
      <Combobox.Portal>
        <Combobox.Positioner>
          <Combobox.Popup>
            <Combobox.List>
              {(value) => (
                <Combobox.Item key={value} value={value}>
                  {value}
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>,
  );
  const input = screen.getByTestId("input");
  expect(screen.getAllByRole("option")).toHaveLength(values.length);

  async function key(key: string) {
    await fireEvent(input, "keyPress", {
      type: "keypress",
      target: ref.current,
      currentTarget: ref.current,
      nativeEvent: { key },
      preventDefault: jest.fn(),
      stopPropagation: jest.fn(),
    });
  }

  function expectHighlight(index: number) {
    const highlighted = screen
      .getAllByRole("option")
      .filter((option) => option.props["data-highlighted"] != null);
    if (index === -1) {
      expect(highlighted).toEqual([]);
      expect(input).not.toHaveProp("aria-activedescendant");
    } else {
      const option = screen.getByRole("option", { name: values[index] });
      expect(highlighted).toEqual([option]);
      expect(input).toHaveProp("aria-activedescendant", option.props.nativeID);
    }
  }
  function step(index: number, direction: "forward" | "backward", disabledIndices?: number[]) {
    const options = screen.getAllByRole("option").map(nativePublicHost);
    expect(options).not.toContain(null);
    const listRef = { current: options };
    return getNextListIndex(options, index, {
      decrement: direction === "backward",
      loopFocus,
      allowEscape: false,
      disabledIndices,
      minIndex: getMinListIndex(listRef, disabledIndices),
      maxIndex: getMaxListIndex(listRef, disabledIndices),
    });
  }
  return { key, expectHighlight, step };
}

describe("getNextListIndex", () => {
  it("steps to the adjacent index", async () => {
    const { key, expectHighlight, step } = await list();
    expect(step(0, "forward")).toEqual({ index: 1, wrapped: false });
    expect(step(1, "backward")).toEqual({ index: 0, wrapped: false });
    await key("ArrowDown");
    expectHighlight(0);
    await key("ArrowDown");
    expectHighlight(1);
    await key("ArrowUp");
    expectHighlight(0);
  });

  it("wraps at either end when looping", async () => {
    const { key, expectHighlight, step } = await list();
    expect(step(2, "forward")).toEqual({ index: 0, wrapped: true });
    expect(step(0, "backward")).toEqual({ index: 2, wrapped: true });
    await key("ArrowUp");
    expectHighlight(2);
    await key("ArrowDown");
    expectHighlight(0);
    await key("ArrowUp");
    expectHighlight(2);
  });

  it("stays at either end without looping", async () => {
    const { key, expectHighlight } = await list({ loopFocus: false });
    await key("ArrowUp");
    expectHighlight(2);
    await key("ArrowDown");
    expectHighlight(2);
    await key("ArrowUp");
    await key("ArrowUp");
    expectHighlight(0);
    await key("ArrowUp");
    expectHighlight(0);
  });

  it("leaves the list at either end when escaping is allowed", async () => {
    const { key, expectHighlight } = await list({ autoHighlight: false });
    await key("ArrowDown");
    expectHighlight(0);
    await key("ArrowUp");
    expectHighlight(-1);
    await key("ArrowUp");
    expectHighlight(2);
    await key("ArrowDown");
    expectHighlight(-1);
  });

  it("enters the list at the far end from outside it", async () => {
    const { key, expectHighlight } = await list({ autoHighlight: false });
    expectHighlight(-1);
    await key("ArrowUp");
    expectHighlight(2);
    await key("ArrowDown");
    expectHighlight(-1);
    await key("ArrowDown");
    expectHighlight(0);
  });

  it("skips disabled indices", async () => {
    const { key, expectHighlight, step } = await list({ values: ["A", "B", "C", "D"] });
    await key("ArrowDown");
    expectHighlight(0);
    // The upstream helper receives explicit indices independently of each option's disabled prop.
    expect(step(0, "forward", []).index).toBe(1);
    expect(step(0, "forward", [1, 2]).index).toBe(3);
  });
});
