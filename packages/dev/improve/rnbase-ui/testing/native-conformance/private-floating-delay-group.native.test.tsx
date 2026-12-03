import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Pressable, Text } from "react-native";
import { nativePointer } from "#overlay-fixture";
import { FloatingDelayGroup, GroupedTooltip, type Delay } from "#private-delay-tree-fixture";

const reference = (label: string) => screen.getByTestId("reference-" + label);
const floating = (label: string) => screen.queryByTestId("floating-" + label);
const enter = (label: string) => nativePointer(reference(label), "pointerEnter");
const leave = (label: string) => nativePointer(reference(label), "pointerLeave");
const tick = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

function Tip({ label, onCommit }: { label: string; onCommit?: (label: string) => void }) {
  return (
    <GroupedTooltip label={label} onCommit={onCommit}>
      <Pressable testID={"reference-" + label} />
    </GroupedTooltip>
  );
}

function App({
  delay,
  timeoutMs,
  onCommit,
}: {
  delay: Delay;
  timeoutMs?: number;
  onCommit?: (label: string) => void;
}) {
  return (
    <FloatingDelayGroup delay={delay} timeoutMs={timeoutMs}>
      <Tip label="one" onCommit={onCommit} />
      <Tip label="two" onCommit={onCommit} />
      <Tip label="three" onCommit={onCommit} />
    </FloatingDelayGroup>
  );
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe("FloatingDelayGroup", () => {
  it("groups delays correctly", async () => {
    await render(<App delay={{ open: 1000, close: 200 }} />);
    await enter("one");
    await tick(1);
    expect(floating("one")).toBeNull();
    await tick(999);
    expect(floating("one")).toBeOnTheScreen();

    await enter("two");
    await tick(1);
    expect(floating("one")).toBeNull();
    expect(floating("two")).toBeOnTheScreen();

    await enter("three");
    await tick(1);
    expect(floating("two")).toBeNull();
    expect(floating("three")).toBeOnTheScreen();

    await leave("three");
    await tick(1);
    expect(floating("three")).toBeOnTheScreen();
    await tick(199);
    expect(floating("three")).toBeNull();
  });

  it("timeoutMs", async () => {
    await render(<App delay={{ open: 1000, close: 100 }} timeoutMs={500} />);
    await enter("one");
    await tick(1000);
    await leave("one");
    expect(floating("one")).toBeOnTheScreen();
    await tick(499);
    expect(floating("one")).toBeNull();

    await enter("two");
    await tick(1);
    expect(floating("two")).toBeOnTheScreen();
    await enter("three");
    await tick(1);
    expect(floating("two")).toBeNull();
    expect(floating("three")).toBeOnTheScreen();

    await leave("three");
    await tick(1);
    expect(floating("three")).toBeOnTheScreen();
    await tick(99);
    expect(floating("three")).toBeNull();
  });

  it("resets the instant phase after Strict Mode replays the lifecycle effects", async () => {
    await render(
      <React.StrictMode>
        <FloatingDelayGroup delay={{ open: 1000, close: 0 }} timeoutMs={50}>
          <Tip label="one" />
          <Tip label="two" />
        </FloatingDelayGroup>
      </React.StrictMode>,
    );
    await enter("one");
    await tick(1000);
    await enter("two");
    await tick(1);
    expect(reference("two")).toHaveProp("data-instant-phase", "");

    await leave("two");
    await tick(50);
    expect(reference("two")).not.toHaveProp("data-instant-phase", "");

    await enter("one");
    await tick(999);
    expect(floating("one")).toBeNull();
    await tick(1);
    expect(floating("one")).toBeOnTheScreen();
  });

  it("keeps the active context when an inactive consumer unmounts", async () => {
    function Test() {
      const [showSecond, setShowSecond] = React.useState(true);
      return (
        <FloatingDelayGroup delay={{ open: 1000, close: 100 }} timeoutMs={500}>
          <Tip label="one" />
          {showSecond && <Tip label="two" />}
          <Tip label="three" />
          <Pressable onPress={() => setShowSecond(false)}>
            <Text>Remove inactive</Text>
          </Pressable>
        </FloatingDelayGroup>
      );
    }
    await render(<Test />);
    await enter("one");
    await tick(1000);
    expect(floating("one")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Remove inactive"));
    expect(screen.queryByTestId("reference-two")).toBeNull();
    await enter("three");
    await tick(1);
    expect(floating("one")).toBeNull();
    expect(floating("three")).toBeOnTheScreen();
  });

  it("keeps the timeout active when the last closed consumer unmounts", async () => {
    function Test() {
      const [showFirst, setShowFirst] = React.useState(true);
      return (
        <FloatingDelayGroup delay={{ open: 1000, close: 100 }} timeoutMs={500}>
          {showFirst && <Tip label="one" />}
          <Tip label="two" />
          <Pressable onPress={() => setShowFirst(false)}>
            <Text>Remove closed</Text>
          </Pressable>
        </FloatingDelayGroup>
      );
    }
    await render(<Test />);
    await enter("one");
    await tick(1000);
    await leave("one");
    await tick(100);
    expect(floating("one")).toBeNull();
    await fireEvent.press(screen.getByText("Remove closed"));
    expect(screen.queryByTestId("reference-one")).toBeNull();
    await enter("two");
    await tick(1);
    expect(floating("two")).toBeOnTheScreen();
  });

  it("does not re-render unrelated consumers", async () => {
    const commits = jest.fn<void, [string]>();
    await render(<App delay={{ open: 1000, close: 100 }} timeoutMs={500} onCommit={commits} />);
    const count = (label: string) => commits.mock.calls.filter(([tip]) => tip === label).length;
    const initialThird = count("three");
    await enter("one");
    await tick(1000);
    await leave("one");
    expect(floating("one")).toBeOnTheScreen();
    await tick(499);
    expect(floating("one")).toBeNull();
    await enter("two");
    await tick(1);
    expect(floating("two")).toBeOnTheScreen();
    // The pinned web fixture records 11, 7, 3 with browser positioning.
    expect([count("one"), count("two"), count("three")]).toEqual([12, 8, 3]);
    expect(count("three")).toBe(initialThird);
  });
});

describe("native delay group inputs", () => {
  it("uses updated close and open delays across the instant-phase timeout", async () => {
    const { rerender } = await render(<App delay={{ open: 1000, close: 200 }} timeoutMs={50} />);
    await enter("one");
    await tick(1000);
    expect(floating("one")).toBeOnTheScreen();

    await rerender(<App delay={{ open: 300, close: 80 }} timeoutMs={50} />);
    await enter("two");
    await tick(1);
    expect(floating("one")).toBeNull();
    expect(reference("two")).toHaveProp("data-instant-phase", "");
    await leave("two");
    await tick(79);
    expect(floating("two")).toBeOnTheScreen();
    await tick(1);
    expect(floating("two")).toBeNull();
    await tick(49);
    await tick(1);

    await enter("three");
    await tick(299);
    expect(floating("three")).toBeNull();
    await tick(1);
    expect(floating("three")).toBeOnTheScreen();
    expect(reference("three")).not.toHaveProp("data-instant-phase", "");
  });
});
