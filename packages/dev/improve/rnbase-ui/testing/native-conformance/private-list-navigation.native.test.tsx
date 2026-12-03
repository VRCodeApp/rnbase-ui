import * as React from "react";
import { Combobox } from "@rnbase-ui/react/combobox";
import { PortalHost } from "@rnbase-ui/react/host";
import { act, fireEvent, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { holdFrames } from "#floating-focus-replay-fixture";
import { nativePublicHost } from "#overlay-fixture";
import { NavigationFixture, type NavigationFixtureProps } from "#private-list-navigation-fixture";
import { NestedNavigationFixture } from "#private-list-nested-fixture";
import { deliverPrivateListKey } from "#private-list-store";

async function setup(props: NavigationFixtureProps = {}) {
  const onFocusRequest = jest.fn();
  const result = await render(<NavigationFixture {...props} onFocusRequest={onFocusRequest} />);
  return { ...result, onFocusRequest };
}

type FocusRequests = jest.Mock<void, [string]>;

const reference = () => screen.getByTestId("reference");
const floating = () => screen.getByTestId("floating");
const option = (index: number) => screen.getByTestId("item-" + index);
const referenceKey = (key: string) => deliverPrivateListKey(reference(), key);
const floatingKey = (key: string) => deliverPrivateListKey(floating(), key);
const click = () => fireEvent.press(reference(), { nativeEvent: {} });
const focusItem = (index: number) => fireEvent(option(index), "focus", { nativeEvent: {} });
const active = (index: number | null) =>
  expect(screen.getByTestId("active-index")).toHaveTextContent(
    index == null ? /^none$/ : new RegExp("^" + index + "$"),
  );

function requestedFocus(index: number, requests: FocusRequests) {
  expect(option(index)).toBeSelected();
  expect(requests).toHaveBeenLastCalledWith("item-" + index);
}

async function focusSequence(key: string, indices: number[], props: NavigationFixtureProps = {}) {
  const { onFocusRequest } = await setup(props);
  await referenceKey(key);
  expect(floating()).toBeOnTheScreen();
  requestedFocus(indices[0]!, onFocusRequest);
  for (const index of indices.slice(1)) {
    await floatingKey(key);
    requestedFocus(index, onFocusRequest);
  }
}

async function keyboardClick() {
  await referenceKey("Enter");
  await click();
}

const mouseMove = () =>
  fireEvent(option(1), "pointerMove", {
    nativeEvent: { pointerType: "mouse", movementX: 10, movementY: 10 },
  });

async function openWithPendingFocus(props: NavigationFixtureProps = {}) {
  const frames = holdFrames();
  const onNavigate = jest.fn();
  const { onFocusRequest } = await setup({ ...props, focusItemOnOpen: true, onNavigate });
  await userEvent.setup().press(reference());
  expect(option(0)).toBeSelected();
  expect(onNavigate.mock.calls).toEqual([[0]]);
  return { frames, onNavigate, onFocusRequest };
}

function leaveFirst(
  pointerType: "mouse" | "touch" = "mouse",
  relatedTarget: object | null = nativePublicHost(reference()),
) {
  return fireEvent(option(0), "pointerLeave", { nativeEvent: { pointerType }, relatedTarget });
}

const fruits = [
  "apple",
  "orange",
  "watermelon",
  "strawberry",
  "pear",
  "banana",
  "pineapple",
  "cherry",
  "peach",
];

async function openEmojiPicker(query?: string) {
  const result = await setup({
    inputInPopup: true,
    labels: fruits,
    disabledLabels: ["orange"],
    columns: 3,
    orientation: "horizontal",
    virtual: true,
    loopFocus: true,
    allowEscape: true,
    focusItemOnOpen: false,
  });
  await fireEvent.press(screen.getByTestId("opener"), { nativeEvent: {} });
  await fireEvent(reference(), "focus", { nativeEvent: {} });
  if (query) await fireEvent.changeText(reference(), query);
  return result;
}

function activeValue() {
  return screen.getByTestId("active-index").props.children;
}

const numbers = (count: number) => Array.from({ length: count }, (_, index) => "Item " + index);
const grid: NavigationFixtureProps = {
  columns: 5,
  labels: numbers(49),
  orientation: "horizontal",
  openOnArrowKeyDown: false,
  disabledIndices: [0, 1, 2, 3, 4, 5, 6, 7, 10, 15, 45, 48],
};
const complexGrid: NavigationFixtureProps = {
  columns: 7,
  labels: numbers(37),
  orientation: "horizontal",
  openOnArrowKeyDown: false,
  disabledIndices: [0, 1, 2, 3, 4, 5, 6, 9, 14, 23, 35],
};

async function gridSteps(
  requests: FocusRequests,
  steps: [key: string, count: number, index: number][],
) {
  for (const [key, count, index] of steps) {
    for (let step = 0; step < count; step++) await floatingKey(key);
    requestedFocus(index, requests);
  }
}

async function sparseGrid(
  key: string,
  expected: number,
  {
    totalItems = 100,
    initialActiveIndex = 0,
    loopFocus = true,
    ...props
  }: NavigationFixtureProps = {},
) {
  const { onFocusRequest } = await setup({
    initiallyOpen: true,
    initialActiveIndex,
    orientation: "horizontal",
    columns: 2,
    renderedColumns: 5,
    mountedItems: 15,
    totalItems,
    labels: numbers(totalItems),
    virtual: true,
    navigateUnmounted: true,
    loopFocus,
    ...props,
  });
  await fireEvent(reference(), "focus", { nativeEvent: {} });
  active(initialActiveIndex);
  expect(screen.queryByTestId("item-15")).toBeNull();
  await referenceKey(key);
  active(expected);
  expect(onFocusRequest).not.toHaveBeenCalled();
}

async function openNestedMenu(horizontal = false) {
  const onFocusRequest = jest.fn<void, [string]>();
  await render(<NestedNavigationFixture horizontal={horizontal} onFocusRequest={onFocusRequest} />);
  await fireEvent.press(screen.getByTestId("Edit"), { nativeEvent: {} });
  expect(screen.getByTestId("Edit popup")).toBeOnTheScreen();
  return {
    async keys(...keys: string[]) {
      for (const key of keys) {
        const owner = onFocusRequest.mock.lastCall?.[0] ?? "Edit popup";
        await deliverPrivateListKey(screen.getByTestId(owner), key);
      }
    },
    expectFocus(label: string) {
      expect(screen.getByTestId(label)).toBeOnTheScreen();
      expect(onFocusRequest).toHaveBeenLastCalledWith(label);
    },
  };
}

describe("useListNavigation", () => {
  it("does not add role-dependent aria-orientation", async () => {
    const { onFocusRequest } = await setup({ orientation: "horizontal" });
    await referenceKey("ArrowRight");
    requestedFocus(0, onFocusRequest);
    expect(floating()).not.toHaveProp("aria-orientation");
  });

  it("opens on ArrowDown and focuses first item", async () => {
    await focusSequence("ArrowDown", [0]);
  });

  it("opens on ArrowUp and focuses last item", async () => {
    await focusSequence("ArrowUp", [2]);
  });

  it("navigates down on ArrowDown", async () => {
    await focusSequence("ArrowDown", [0, 1, 2, 2]);
  });

  it("navigates up on ArrowUp", async () => {
    await focusSequence("ArrowUp", [2, 1, 0, 0]);
  });

  it("skips disabled item on initial navigation", async () => {
    const { onFocusRequest } = await setup({
      disableFirstItem: true,
      loopFocus: true,
      disabledIndices: [],
    });
    await referenceKey("ArrowDown");
    expect(floating()).toBeOnTheScreen();
    requestedFocus(1, onFocusRequest);
    await gridSteps(onFocusRequest, [
      ["ArrowDown", 1, 2],
      ["ArrowUp", 1, 1],
      ["ArrowUp", 1, 0],
    ]);
  });

  it("skips items hidden with CSS in navigation", async () => {
    const { onFocusRequest } = await setup({
      hiddenIndices: [0],
      loopFocus: true,
      disabledIndices: [],
    });
    await referenceKey("ArrowDown");
    expect(floating()).toBeOnTheScreen();
    expect(screen.getByTestId("item-0", { includeHiddenElements: true })).toHaveStyle({
      display: "none",
    });
    requestedFocus(1, onFocusRequest);
    await gridSteps(onFocusRequest, [["ArrowUp", 1, 2]]);
  });

  it("skips visibility:hidden items in navigation", async () => {
    const { onFocusRequest } = await setup({
      hiddenIndices: [0],
      hiddenButLaidOut: true,
      loopFocus: true,
      disabledIndices: [],
    });
    await referenceKey("ArrowDown");
    expect(floating()).toBeOnTheScreen();
    expect(screen.getByTestId("item-0", { includeHiddenElements: true })).toHaveStyle({
      opacity: 0,
    });
    requestedFocus(1, onFocusRequest);
    await gridSteps(onFocusRequest, [["ArrowUp", 1, 2]]);
  });

  it("resets indexRef to -1 upon close", async () => {
    await setup({
      input: true,
      virtual: true,
      loopFocus: true,
      labels: ["a", "ab", "abc", "abcd"],
    });
    await fireEvent(reference(), "focus", { nativeEvent: {} });
    await fireEvent.changeText(reference(), "a");
    expect(floating()).toBeOnTheScreen();
    active(null);
    await referenceKey("ArrowDown");
    await referenceKey("ArrowDown");
    await referenceKey("ArrowDown");
    active(2);
    await referenceKey("Escape");
    active(null);
    expect(screen.queryByTestId("floating")).toBeNull();
    await fireEvent.changeText(reference(), "");
    await fireEvent.changeText(reference(), "a");
    expect(floating()).toBeOnTheScreen();
    active(null);
    await referenceKey("ArrowDown");
    active(0);
  });

  describe("prop: loopFocus", () => {
    it("ArrowDown looping", async () => {
      await focusSequence("ArrowDown", [0, 1, 2, 0], { loopFocus: true });
    });

    it("ArrowUp looping", async () => {
      await focusSequence("ArrowUp", [2, 1, 0, 2], { loopFocus: true });
    });
  });

  describe("prop: orientation", () => {
    it("navigates down on ArrowRight", async () => {
      await focusSequence("ArrowRight", [0, 1, 2, 2], { orientation: "horizontal" });
    });

    it("navigates up on ArrowLeft", async () => {
      await focusSequence("ArrowLeft", [2, 1, 0, 0], { orientation: "horizontal" });
    });
  });

  describe("prop: rtl", () => {
    it("navigates down on ArrowLeft", async () => {
      await focusSequence("ArrowLeft", [0, 1, 2, 2], { orientation: "horizontal", rtl: true });
    });

    it("navigates up on ArrowRight", async () => {
      await focusSequence("ArrowRight", [2, 1, 0, 0], { orientation: "horizontal", rtl: true });
    });
  });

  describe("prop: focusItemOnOpen", () => {
    it("focuses the first item on click when true", async () => {
      const { frames, onFocusRequest } = await openWithPendingFocus();
      expect(onFocusRequest).not.toHaveBeenCalled();
      await frames.next();
      requestedFocus(0, onFocusRequest);
      expect(onFocusRequest).toHaveBeenCalledTimes(1);
    });

    it("does not focus the first item on click when false", async () => {
      const frames = holdFrames();
      const { onFocusRequest } = await setup({ focusItemOnOpen: false });
      await userEvent.setup().press(reference());
      await frames.next();
      expect(option(0)).not.toBeSelected();
      expect(onFocusRequest).not.toHaveBeenCalled();
    });
  });

  describe("allowEscape + virtual", () => {
    it("when true", async () => {
      const { onFocusRequest } = await setup({ allowEscape: true, virtual: true, loopFocus: true });
      await referenceKey("ArrowDown");
      expect(option(0)).toBeSelected();
      await referenceKey("ArrowUp");
      expect(option(0)).not.toBeSelected();
      await referenceKey("ArrowDown");
      expect(option(0)).toBeSelected();
      await referenceKey("ArrowDown");
      expect(option(1)).toBeSelected();
      await referenceKey("ArrowDown");
      expect(option(2)).toBeSelected();
      await referenceKey("ArrowDown");
      expect(option(2)).not.toBeSelected();
      expect(onFocusRequest).not.toHaveBeenCalled();
    });

    it("when false", async () => {
      const { onFocusRequest } = await setup({
        allowEscape: false,
        virtual: true,
        loopFocus: true,
      });
      await referenceKey("ArrowDown");
      expect(option(0)).toBeSelected();
      await referenceKey("ArrowDown");
      expect(option(1)).toBeSelected();
      expect(onFocusRequest).not.toHaveBeenCalled();
    });

    it("true - onNavigate is called with `null` when escaped", async () => {
      const onNavigate = jest.fn();
      await setup({ allowEscape: true, virtual: true, loopFocus: true, onNavigate });
      await referenceKey("ArrowDown");
      await referenceKey("ArrowUp");
      expect(onNavigate.mock.calls).toEqual([[0], [null]]);
    });
  });

  describe("reference focus", () => {
    it("clears ordinary item focus when the open reference receives focus", async () => {
      const { onFocusRequest } = await setup();
      await referenceKey("ArrowDown");
      requestedFocus(0, onFocusRequest);
      await fireEvent(reference(), "focus", { nativeEvent: {} });
      expect(option(0)).not.toBeSelected();
    });
  });

  describe("prop: openOnArrowKeyDown", () => {
    it("opens on ArrowDown when true", async () => {
      await setup({ openOnArrowKeyDown: true });
      await referenceKey("ArrowDown");
      expect(floating()).toBeOnTheScreen();
    });

    it("opens on ArrowUp when true", async () => {
      await setup({ openOnArrowKeyDown: true });
      await referenceKey("ArrowUp");
      expect(floating()).toBeOnTheScreen();
    });

    it("does not open on ArrowDown when false", async () => {
      await setup({ openOnArrowKeyDown: false });
      await referenceKey("ArrowDown");
      expect(screen.queryByTestId("floating")).toBeNull();
    });

    it("does not open on ArrowUp when false", async () => {
      await setup({ openOnArrowKeyDown: false });
      await referenceKey("ArrowUp");
      expect(screen.queryByTestId("floating")).toBeNull();
    });
  });

  describe("prop: disabledIndices", () => {
    it("indices are skipped in focus order", async () => {
      const { onFocusRequest } = await setup({ disabledIndices: [0] });
      expect(screen.queryByTestId("floating")).toBeNull();
      await referenceKey("ArrowDown");
      requestedFocus(1, onFocusRequest);
      await floatingKey("ArrowUp");
      requestedFocus(1, onFocusRequest);
    });
  });

  describe("prop: focusItemOnHover", () => {
    it("cancels pending item focus when the pointer leaves before focus lands", async () => {
      const { frames, onNavigate, onFocusRequest } = await openWithPendingFocus({
        pointerLeavesToPopup: true,
      });
      const queued = [...frames.pending];
      expect(queued.length).toBeGreaterThan(0);
      expect(onFocusRequest).not.toHaveBeenCalled();

      await leaveFirst();
      await frames.next();
      expect(onFocusRequest).not.toHaveBeenCalled();
      expect(option(0)).not.toBeSelected();
      expect(onNavigate.mock.calls).toEqual([[0], [null]]);
      for (const [id] of queued) expect(frames.cancel).toHaveBeenCalledWith(id);
      await act(() => queued.forEach(([, callback]) => callback(0)));
      expect(onFocusRequest).not.toHaveBeenCalled();
    });

    it("true - focuses item on hover and syncs the active index", async () => {
      const onNavigate = jest.fn();
      const { onFocusRequest } = await setup({ onNavigate, pointerLeavesToPopup: true });
      await click();
      await mouseMove();
      requestedFocus(1, onFocusRequest);
      await fireEvent(option(1), "pointerLeave", { nativeEvent: { pointerType: "mouse" } });
      expect(option(1)).not.toBeSelected();
      expect(onFocusRequest.mock.calls).toEqual([["item-1"], ["floating"]]);
      expect(onNavigate.mock.calls).toEqual([[1], [null]]);
    });

    it("true - syncs an item on hover when activeIndex is null but selectedIndex matches", async () => {
      const onNavigate = jest.fn();
      const { onFocusRequest } = await setup({
        focusItemOnOpen: false,
        selectedIndex: 1,
        onNavigate,
      });
      await click();
      active(null);
      await mouseMove();
      requestedFocus(1, onFocusRequest);
      expect(onNavigate).toHaveBeenCalledWith(1);
    });

    it("false - does not focus item on hover and does not sync the active index", async () => {
      const onNavigate = jest.fn();
      const { onFocusRequest } = await setup({
        focusItemOnOpen: false,
        focusItemOnHover: false,
        onNavigate,
      });
      await click();
      await mouseMove();
      expect(option(1)).not.toBeSelected();
      expect(onFocusRequest).not.toHaveBeenCalled();
      expect(onNavigate).not.toHaveBeenCalled();
    });

    it("clears the active item when the pointer leaves a clipped container while still within the item bounds", async () => {
      const onNavigate = jest.fn();
      const { onFocusRequest } = await setup({ onNavigate, pointerLeavesToPopup: true });
      await click();
      await mouseMove();
      requestedFocus(1, onFocusRequest);
      await fireEvent(option(1), "pointerLeave", {
        nativeEvent: { pointerType: "mouse", pageX: 50, pageY: 60 },
      });
      expect(option(1)).not.toBeSelected();
      expect(onNavigate).toHaveBeenLastCalledWith(null);
    });
  });

  describe("grid navigation", () => {
    it("ArrowDown focuses first item", async () => {
      const { onFocusRequest } = await setup(grid);
      await click();
      expect(floating()).toBeOnTheScreen();
      await floatingKey("ArrowDown");
      requestedFocus(8, onFocusRequest);
    });

    it("focuses first non-disabled item in grid", async () => {
      const { onFocusRequest } = await setup(grid);
      await keyboardClick();
      requestedFocus(8, onFocusRequest);
    });

    it("focuses next item using ArrowRight key, skipping disabled items", async () => {
      const { onFocusRequest } = await setup(grid);
      await keyboardClick();
      await gridSteps(onFocusRequest, [
        ["ArrowRight", 1, 9],
        ["ArrowRight", 1, 11],
        ["ArrowRight", 3, 14],
        ["ArrowRight", 1, 16],
      ]);
    });

    it("focuses previous item using ArrowLeft key, skipping disabled items", async () => {
      const { onFocusRequest } = await setup(grid);
      await keyboardClick();
      await focusItem(47);
      await gridSteps(onFocusRequest, [
        ["ArrowLeft", 1, 46],
        ["ArrowLeft", 1, 44],
        ["ArrowLeft", 3, 41],
      ]);
    });

    it("skips row and remains on same column when pressing ArrowDown", async () => {
      const { onFocusRequest } = await setup(grid);
      await keyboardClick();
      await gridSteps(
        onFocusRequest,
        [13, 18, 23, 28].map((index) => ["ArrowDown", 1, index]),
      );
    });

    it("skips row and remains on same column when pressing ArrowUp", async () => {
      const { onFocusRequest } = await setup(grid);
      await keyboardClick();
      await focusItem(47);
      await gridSteps(
        onFocusRequest,
        [42, 37, 32, 27].map((index) => ["ArrowUp", 1, index]),
      );
    });

    it("loops on the same column with ArrowDown", async () => {
      const { onFocusRequest } = await setup({ ...grid, loopFocus: true });
      await keyboardClick();
      await gridSteps(onFocusRequest, [["ArrowDown", 8, 8]]);
    });

    it("loops on the same column with ArrowUp", async () => {
      const { onFocusRequest } = await setup({ ...grid, loopFocus: true });
      await keyboardClick();
      await focusItem(43);
      await gridSteps(onFocusRequest, [["ArrowUp", 8, 43]]);
    });

    it('does not leave row with "both" orientation while looping', async () => {
      const { onFocusRequest } = await setup({ ...grid, orientation: "both", loopFocus: true });
      await keyboardClick();
      await gridSteps(onFocusRequest, [
        ["ArrowRight", 1, 9],
        ["ArrowRight", 1, 8],
        ["ArrowLeft", 1, 9],
        ["ArrowLeft", 1, 8],
        ["ArrowDown", 1, 13],
        ["ArrowRight", 1, 14],
        ["ArrowRight", 1, 11],
        ["ArrowLeft", 1, 14],
      ]);
    });

    it("looping works on last row", async () => {
      const { onFocusRequest } = await setup({ ...grid, orientation: "both", loopFocus: true });
      await keyboardClick();
      await focusItem(46);
      await gridSteps(onFocusRequest, [
        ["ArrowRight", 1, 47],
        ["ArrowRight", 1, 46],
        ["ArrowLeft", 1, 47],
        ["ArrowLeft", 1, 46],
      ]);
    });

    it("wraps ArrowUp to the last row in the full list for virtualized rows", async () => {
      await sparseGrid("ArrowUp", 95);
    });

    it("clamps ArrowUp to the last item in a partial last row for virtualized rows", async () => {
      await sparseGrid("ArrowUp", 97, { totalItems: 98, initialActiveIndex: 4 });
    });

    it("clamps ArrowDown into a partial last row for virtualized rows", async () => {
      await sparseGrid("ArrowDown", 97, { totalItems: 98, initialActiveIndex: 93 });
    });

    it("does not wrap ArrowUp when loopFocus is false for virtualized rows", async () => {
      await sparseGrid("ArrowUp", 4, { totalItems: 98, initialActiveIndex: 4, loopFocus: false });
    });

    it("still clamps ArrowDown into a partial last row when loopFocus is false", async () => {
      await sparseGrid("ArrowDown", 97, {
        totalItems: 98,
        initialActiveIndex: 93,
        loopFocus: false,
      });
    });

    it("falls back left in a partial last row when the preferred candidate is disabled", async () => {
      await sparseGrid("ArrowDown", 96, {
        totalItems: 98,
        initialActiveIndex: 93,
        disabledIndices: [97],
      });
    });

    it("falls back left when the preferred candidate is hidden", async () => {
      await sparseGrid("ArrowDown", 13, { initialActiveIndex: 9, hiddenIndices: [14] });
    });
  });

  describe("grid navigation in a multi-column grid with disabled items", () => {
    it("focuses first non-disabled item in grid", async () => {
      const { onFocusRequest } = await setup(complexGrid);
      await keyboardClick();
      requestedFocus(7, onFocusRequest);
    });

    describe.each([
      { rtl: false, arrowToStart: "ArrowLeft", arrowToEnd: "ArrowRight" },
      { rtl: true, arrowToStart: "ArrowRight", arrowToEnd: "ArrowLeft" },
    ])("with rtl $rtl", ({ rtl, arrowToStart, arrowToEnd }) => {
      it(`focuses next item using ${arrowToEnd} key, skipping disabled items`, async () => {
        const { onFocusRequest } = await setup({ ...complexGrid, rtl });
        await keyboardClick();
        const expected = [
          [1, 8],
          [1, 10],
          [3, 13],
          [1, 15],
          [5, 20],
          [3, 24],
          [10, 34],
          [1, 36],
        ] as const;
        await gridSteps(
          onFocusRequest,
          expected.map(([count, index]) => [arrowToEnd, count, index]),
        );
      });

      it(`focuses previous item using ${arrowToStart} key, skipping disabled items`, async () => {
        const { onFocusRequest } = await setup({ ...complexGrid, rtl });
        await keyboardClick();
        await focusItem(36);
        const expected = [
          [1, 34],
          [6, 28],
          [7, 20],
          [11, 7],
        ] as const;
        await gridSteps(
          onFocusRequest,
          expected.map(([count, index]) => [arrowToStart, count, index]),
        );
      });

      it("looping works on last row", async () => {
        const { onFocusRequest } = await setup({
          ...complexGrid,
          rtl,
          orientation: "both",
          loopFocus: true,
        });
        await keyboardClick();
        await focusItem(36);
        await gridSteps(onFocusRequest, [[arrowToEnd, 1, 36]]);
      });
    });
  });

  it("grid navigation with changing list items", async () => {
    await openEmojiPicker("appl");
    const initial = activeValue();
    expect(screen.getByLabelText("apple")).toBeOnTheScreen();
    expect(screen.getByLabelText("pineapple")).toBeOnTheScreen();
    expect(screen.queryByLabelText("orange")).toBeNull();
    await referenceKey("ArrowDown");
    expect(activeValue()).not.toBe(initial);
    await referenceKey("ArrowDown");
    expect(activeValue()).not.toBe(initial);
    expect(typeof activeValue()).toBe("number");
  });

  it("grid navigation with disabled list items", async () => {
    const { unmount } = await openEmojiPicker("o");
    const initial = activeValue();
    await referenceKey("ArrowDown");
    expect(screen.getByLabelText("orange")).toBeDisabled();
    expect(screen.getByLabelText("orange")).not.toBeSelected();
    expect(activeValue()).not.toBe(initial);
    await referenceKey("ArrowDown");
    expect(activeValue()).not.toBe(initial);
    expect(typeof activeValue()).toBe("number");

    await unmount();
    await openEmojiPicker();
    const nextInitial = activeValue();
    for (const key of ["ArrowDown", "ArrowDown", "ArrowRight", "ArrowUp"]) await referenceKey(key);
    expect(activeValue()).not.toBe(nextInitial);
    expect(screen.getByLabelText("cherry")).toBeSelected();
  });

  it("selectedIndex changing does not steal focus", async () => {
    const { onFocusRequest } = await setup({
      initiallyOpen: true,
      initialActiveIndex: 1,
      focusItemOnHover: false,
      selectOnPress: true,
    });
    requestedFocus(1, onFocusRequest);
    await fireEvent(reference(), "focus", { nativeEvent: {} });
    onFocusRequest.mockClear();
    await click();
    expect(screen.getByTestId("selected-index")).toHaveTextContent("1");
    expect(onFocusRequest).not.toHaveBeenCalled();
  });

  it("focus management in nested lists", async () => {
    const menu = await openNestedMenu();
    await menu.keys("ArrowDown", "ArrowDown", "ArrowDown", "ArrowRight");
    menu.expectFocus("Text");
  });

  it("keyboard navigation in nested menus lists", async () => {
    const menu = await openNestedMenu();
    await menu.keys("ArrowDown", "ArrowDown", "ArrowDown", "ArrowRight");
    await menu.keys("ArrowDown", "ArrowDown", "ArrowRight");
    menu.expectFocus(".png");
    await menu.keys("ArrowRight");
    menu.expectFocus(".jpg");
    await menu.keys("ArrowDown");
    menu.expectFocus(".gif");
    await menu.keys("ArrowLeft");
    menu.expectFocus(".svg");
    await menu.keys("ArrowUp");
    menu.expectFocus(".png");
    await menu.keys("Escape");
    expect(screen.queryByTestId("Image popup")).toBeNull();
    menu.expectFocus("Image");
  });

  it("keyboard navigation in nested menus with different orientation", async () => {
    const menu = await openNestedMenu(true);
    await menu.keys("ArrowRight", "ArrowRight", "ArrowRight", "ArrowDown");
    await menu.keys("ArrowRight", "ArrowDown");
    menu.expectFocus("Mail");
    await menu.keys("ArrowLeft");
    menu.expectFocus("Copy as");
  });

  it("Home or End key press is ignored for typeable combobox reference", async () => {
    const inputRef = React.createRef<React.ComponentRef<typeof Combobox.Input>>();
    await render(
      <PortalHost>
        <Combobox.Root items={["one", "two", "three"]}>
          <Combobox.Input ref={inputRef} testID="input" />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  {(item) => (
                    <Combobox.Item key={item} value={item}>
                      {item}
                    </Combobox.Item>
                  )}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      </PortalHost>,
    );
    const input = screen.getByTestId("input");
    const nativeInput = inputRef.current!;
    const keyPress = (key: string) =>
      fireEvent(input, "keyPress", {
        type: "keypress",
        nativeEvent: { key, target: nativeInput },
        target: nativeInput,
        currentTarget: nativeInput,
        preventDefault() {},
        stopPropagation() {},
      });
    await fireEvent(input, "focus", {
      target: nativeInput,
      currentTarget: nativeInput,
      nativeEvent: {},
    });
    await keyPress("ArrowDown");
    const highlighted = (name: string) => {
      const item = screen.getByRole("option", { name });
      expect(item).toHaveProp("data-highlighted", "");
      expect(input).toHaveProp("aria-activedescendant", item.props.nativeID);
    };
    await waitFor(() => highlighted("one"));
    await keyPress("End");
    highlighted("one");
    await keyPress("ArrowDown");
    await keyPress("Home");
    highlighted("two");
  });
});

describe("native pending list focus", () => {
  it("keeps initial focus pending across touch leave and transitions between items", async () => {
    const { frames, onNavigate, onFocusRequest } = await openWithPendingFocus();
    await leaveFirst("touch");
    await leaveFirst("mouse", nativePublicHost(option(1)));
    expect(option(0)).toBeSelected();
    expect(onNavigate.mock.calls).toEqual([[0]]);
    expect(onFocusRequest).not.toHaveBeenCalled();

    await frames.next();
    requestedFocus(0, onFocusRequest);
    expect(onFocusRequest).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["ArrowDown", 1],
    ["Home", 0],
  ] as const)("lets %s supersede the pending initial item focus", async (key, index) => {
    const { frames, onFocusRequest } = await openWithPendingFocus();
    const queued = [...frames.pending.values()];
    expect(onFocusRequest).not.toHaveBeenCalled();
    await floatingKey(key);
    requestedFocus(index, onFocusRequest);
    await frames.next();
    await act(() => queued.forEach((callback) => callback(0)));
    expect(onFocusRequest.mock.calls).toEqual([["item-" + index]]);
  });

  it("ignores a retired focus callback after closing and reopening", async () => {
    const { frames, onNavigate, onFocusRequest } = await openWithPendingFocus();
    const retired = [...frames.pending.values()];
    await floatingKey("Escape");
    expect(screen.queryByTestId("floating")).toBeNull();
    expect(onNavigate.mock.calls).toEqual([[0], [null]]);
    await userEvent.setup().press(reference());
    expect(option(0)).toBeSelected();
    expect(onNavigate.mock.calls).toEqual([[0], [null], [0]]);
    await act(() => retired.forEach((callback) => callback(0)));
    expect(onFocusRequest).not.toHaveBeenCalled();

    await frames.next();
    requestedFocus(0, onFocusRequest);
    expect(onFocusRequest).toHaveBeenCalledTimes(1);
  });
});
