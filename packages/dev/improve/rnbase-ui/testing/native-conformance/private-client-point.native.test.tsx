import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import {
  ClientPointFixture,
  type PointCommands,
  type PointRect,
} from "#private-client-point-fixture";

type Props = Omit<React.ComponentProps<typeof ClientPointFixture>, "commands">;

async function setup(props: Props = {}) {
  const commands = React.createRef<PointCommands>();
  const rendered = await render(<ClientPointFixture {...props} commands={commands} />);
  const read = commands.current!;
  return {
    ...rendered,
    ...read,
    update: (update: Props) =>
      rendered.rerender(<ClientPointFixture {...props} {...update} commands={commands} />),
  };
}

function move(
  x: number,
  y: number,
  target = "reference",
  pointerType: "mouse" | "touch" = "mouse",
) {
  return fireEvent(screen.getByTestId(target), "pointerMove", {
    nativeEvent: { type: "pointermove", pointerType, pageX: x, pageY: y },
  });
}

function location(x: number, y: number): PointRect {
  return { x, y, width: 0, height: 0 };
}

const toggle = () => fireEvent.press(screen.getByTestId("toggle"));

it("updates position from trigger props", async () => {
  const { measure } = await setup({ useTriggerProps: true });
  await move(400, 200);
  expect(await measure()).toEqual(location(400, 200));
  await move(700, 800, "reference", "touch");
  expect(await measure()).toEqual(location(400, 200));
});

it("uses trigger element when dom reference is missing", async () => {
  const geometry = { current: location(10, 50) };
  const { measure } = await setup({ axis: "x", geometry });
  await move(200, 300);
  expect(await measure()).toEqual(location(200, 50));
});

it("renders at mouse event coords", async () => {
  const { measure } = await setup();
  await move(500, 500);
  expect(await measure()).toEqual(location(500, 500));
  await move(1000, 1000);
  expect(await measure()).toEqual(location(1000, 1000));
  await move(700, 700, "outside");
  expect(await measure()).toEqual(location(1000, 1000));
  await toggle();
  await move(700, 700);
  expect(await measure()).toEqual(location(700, 700));
  // Native reference handlers have no window listener. Outside movement keeps the last point.
  await move(0, 0, "outside");
  expect(await measure()).toEqual(location(700, 700));
});

it("cleans up window listener when closing or disabling", async () => {
  const { measure, update, usesHost } = await setup();
  await toggle();
  await move(500, 500);
  await toggle();
  await move(0, 0, "outside");
  expect(await measure()).toEqual(location(500, 500));
  await toggle();
  await move(500, 500, "outside");
  expect(await measure()).toEqual(location(500, 500));
  await update({ enabled: false });
  expect(usesHost()).toBe(true);
  await move(0, 0, "outside");
  expect(await measure()).toEqual(location(0, 0));
});

it("clears virtual references on unmount without retaining a stale DOM reference", async () => {
  const { override, update, unmount, usesHost } = await setup();
  await move(125, 275);
  expect(override()).not.toBeNull();
  expect(usesHost()).toBe(false);
  await update({ enabled: false });
  expect(usesHost()).toBe(true);
  await update({ enabled: true });
  await move(250, 500);
  expect(override()).not.toBeNull();
  await unmount();
  expect(override()).toBeNull();
});

it("axis x", async () => {
  const { measure } = await setup({ axis: "x" });
  await toggle();
  await move(500, 500);
  expect(await measure()).toEqual(location(500, 0));
});

it("axis y", async () => {
  const { measure } = await setup({ axis: "y" });
  await toggle();
  await move(500, 500);
  expect(await measure()).toEqual(location(0, 500));
});

it.each([
  {
    axis: "x",
    atCursor: { x: 500, y: 20, width: 0, height: 40 },
    after: { x: 550, y: 70, width: 0, height: 40 },
  },
  {
    axis: "y",
    atCursor: { x: 10, y: 500, width: 30, height: 0 },
    after: { x: 60, y: 550, width: 30, height: 0 },
  },
] as const)(
  "keeps the reference size on the untracked axis when tracking $axis",
  async ({ axis, atCursor, after }) => {
    const geometry = { current: { x: 10, y: 20, width: 30, height: 40 } };
    const { measure } = await setup({ axis, geometry });
    await move(500, 500);
    expect(await measure()).toEqual(atCursor);
    geometry.current = { x: 60, y: 70, width: 30, height: 40 };
    await toggle();
    expect(await measure()).toEqual(after);
  },
);

it("removes window listener when cursor lands on floating element", async () => {
  const { measure } = await setup();
  await toggle();
  await move(500, 500);
  await move(500, 500, "floating");
  await move(0, 0, "outside");
  expect(await measure()).toEqual(location(500, 500));
});

it("reattaches window listener after cursor returns from floating element to reference", async () => {
  const { measure } = await setup();
  await toggle();
  await move(500, 500);
  await move(500, 500, "floating");
  await move(0, 0, "outside");
  expect(await measure()).toEqual(location(500, 500));
  await move(600, 700);
  await move(600, 700);
  expect(await measure()).toEqual(location(600, 700));
  // A native popup respects trigger-owned pointer events throughout this sequence.
  await move(100, 200, "outside");
  expect(await measure()).toEqual(location(600, 700));
});

it("restores the DOM reference when opened by a non-mouse event", async () => {
  const geometry = { current: { x: 10, y: 20, width: 30, height: 40 } };
  const { measure, usesHost } = await setup({ geometry, focusOpen: true });
  await move(500, 500);
  expect(await measure()).toEqual(location(500, 500));
  await toggle();
  expect(usesHost()).toBe(true);
  expect(await measure()).toEqual(geometry.current);
  await move(100, 200, "outside");
  await move(300, 400);
  expect(await measure()).toEqual(geometry.current);
});
