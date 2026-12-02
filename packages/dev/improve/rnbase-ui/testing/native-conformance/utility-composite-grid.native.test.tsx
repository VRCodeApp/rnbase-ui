import * as React from "react";
import {
  CompositeRoot,
  gridNavigation,
  type CompositeGridNavigator,
} from "@rnbase-ui/react/internals/composite";
import { act, render, screen } from "@testing-library/react-native";
import {
  NativeCompositeItem,
  compositeKeyDown,
  hasCompositeFocus,
  nativeCompositeRef,
} from "#utility-composite-fixture";

const threeColumns = gridNavigation({ cols: 3 });

describe("native CompositeRoot grid", () => {
  it("advances from index 0 to index 3 on a native ArrowDown payload", async () => {
    const onHighlightedIndexChange = jest.fn();
    const grid = jest.fn(threeColumns);
    function Fixture() {
      const [highlightedIndex, setHighlightedIndex] = React.useState(0);
      return (
        <CompositeRoot
          grid={grid}
          highlightedIndex={highlightedIndex}
          onHighlightedIndexChange={(index) => {
            onHighlightedIndexChange(index);
            setHighlightedIndex(index);
          }}
        >
          {Array.from({ length: 9 }, (_, index) => (
            <NativeCompositeItem key={index} testID={String(index)} />
          ))}
        </CompositeRoot>
      );
    }

    await render(<Fixture />);
    const start = screen.getByTestId("0");
    await act(() => nativeCompositeRef(start).focus());
    const allowed = await compositeKeyDown(start, { key: "ArrowDown" }, true);

    expect(onHighlightedIndexChange).toHaveBeenCalledTimes(1);
    expect(onHighlightedIndexChange).toHaveBeenLastCalledWith(3);
    expect(grid).toHaveBeenCalledWith(
      expect.objectContaining({
        event: expect.objectContaining({ key: "ArrowDown" }),
        highlightedIndex: 0,
        minIndex: 0,
        maxIndex: 8,
      }),
    );
    expect(allowed).toBe(false);
    expect(hasCompositeFocus(screen.getByTestId("3"))).toBe(true);
  });

  it("skips hidden and disabled metadata while allowing focusable disabled items", async () => {
    await render(
      <CompositeRoot grid={gridNavigation({ cols: 2 })}>
        <NativeCompositeItem testID="start" />
        <NativeCompositeItem />
        <NativeCompositeItem metadata={{ hidden: true }} />
        <NativeCompositeItem />
        <NativeCompositeItem metadata={{ disabled: true }} />
        <NativeCompositeItem />
        <NativeCompositeItem
          testID="target"
          metadata={{ disabled: true, focusableWhenDisabled: true }}
        />
      </CompositeRoot>,
    );
    const start = screen.getByTestId("start");
    await act(() => nativeCompositeRef(start).focus());
    await compositeKeyDown(start, { key: "ArrowDown" });
    expect(hasCompositeFocus(screen.getByTestId("target"))).toBe(true);
  });

  it("advances down from the bottom edge of a multi-row and multi-column item", async () => {
    const navigate = gridNavigation({
      cols: 3,
      itemSizes: [
        { width: 2, height: 2 },
        ...Array.from({ length: 5 }, () => ({ width: 1, height: 1 })),
      ],
    });
    const grid: CompositeGridNavigator = (state) => {
      expect(typeof state.elementsRef.current[0]?.measure).toBe("function");
      return navigate(state);
    };
    await render(
      <CompositeRoot grid={grid}>
        {Array.from({ length: 6 }, (_, index) => (
          <NativeCompositeItem key={index} testID={String(index)} />
        ))}
      </CompositeRoot>,
    );
    const start = screen.getByTestId("0");
    await act(() => nativeCompositeRef(start).focus());
    await compositeKeyDown(start, { key: "ArrowDown" });
    expect(hasCompositeFocus(screen.getByTestId("3"))).toBe(true);
  });

  it("continues to honor an input's caret guard before grid navigation", async () => {
    const canNavigateFromInput = jest.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    const grid = jest.fn(threeColumns);
    await render(
      <CompositeRoot grid={grid}>
        <NativeCompositeItem tag="input" testID="input" metadata={{ canNavigateFromInput }} />
        <NativeCompositeItem />
        <NativeCompositeItem />
        <NativeCompositeItem testID="target" />
      </CompositeRoot>,
    );
    const input = screen.getByTestId("input");
    await act(() => nativeCompositeRef(input).focus());
    expect(await compositeKeyDown(input, { key: "ArrowDown" })).toBe(true);
    expect(canNavigateFromInput).toHaveBeenLastCalledWith("ArrowDown", false);
    expect(grid).not.toHaveBeenCalled();
    expect(hasCompositeFocus(input)).toBe(true);

    expect(await compositeKeyDown(input, { key: "ArrowDown" })).toBe(false);
    expect(hasCompositeFocus(screen.getByTestId("target"))).toBe(true);
  });
});
