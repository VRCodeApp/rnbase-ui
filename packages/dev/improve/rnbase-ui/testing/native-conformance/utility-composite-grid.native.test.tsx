import * as React from "react";
import {
  CompositeRoot,
  gridNavigation,
  type CompositeGridNavigator,
} from "@rnbase-ui/react/internals/composite";
import { useRender } from "@rnbase-ui/react/use-render";
import { act, render, screen } from "@testing-library/react-native";
import {
  NativeCompositeItem,
  compositeKeyDown,
  hasCompositeFocus,
  nativeCompositeRef,
} from "#utility-composite-fixture";

function Group(props: React.PropsWithChildren<{ style: { display: "none" | "flex" } }>) {
  return useRender({ props });
}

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

  it("reads the containing host display when deciding whether a grid item can take focus", async () => {
    function Grid({ hidden }: { hidden: boolean }) {
      return (
        <CompositeRoot grid={gridNavigation({ cols: 2 })}>
          <NativeCompositeItem testID="first" />
          <NativeCompositeItem />
          <Group style={{ display: hidden ? "none" : "flex" }}>
            <NativeCompositeItem testID="nested" />
          </Group>
          <NativeCompositeItem testID="target" />
        </CompositeRoot>
      );
    }
    const view = await render(<Grid hidden />);
    const first = screen.getByTestId("first");
    const nested = nativeCompositeRef(
      screen.getByTestId("nested", { includeHiddenElements: true }),
    );
    await act(() => nativeCompositeRef(first).focus());
    await compositeKeyDown(first, { key: "End" });
    await compositeKeyDown(screen.getByTestId("target"), { key: "ArrowLeft" });
    expect(hasCompositeFocus(screen.getByTestId("nested", { includeHiddenElements: true }))).toBe(
      false,
    );
    await view.rerender(<Grid hidden={false} />);
    expect(nativeCompositeRef(screen.getByTestId("nested"))).toBe(nested);
    await act(() => nativeCompositeRef(first).focus());
    await compositeKeyDown(first, { key: "ArrowDown" });
    expect(hasCompositeFocus(screen.getByTestId("nested"))).toBe(true);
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
