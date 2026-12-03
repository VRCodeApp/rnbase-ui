import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { nativePointer } from "#overlay-fixture";
import { PointerPopupFixture } from "#private-pointer-popup-fixture";

const trigger = () => screen.getByTestId("reference");
const popup = () => screen.queryByTestId("floating");
const press = (pointerType: "mouse" | "touch" = "mouse", event = "press") =>
  fireEvent(trigger(), event, { nativeEvent: { type: "click", pointerType, button: 0 } });
const tick = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

describe("useClick", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("opens and closes on repeated clicks", async () => {
    await render(<PointerPopupFixture click={{}} />);
    expect(popup()).toBeNull();
    await fireEvent.press(trigger(), { nativeEvent: { type: "click" } });
    expect(popup()).toBeOnTheScreen();
    await press();
    expect(popup()).toBeNull();
  });

  it("keeps open on repeated clicks when toggle is false", async () => {
    await render(<PointerPopupFixture click={{ toggle: false }} />);
    await press();
    await press();
    expect(popup()).toBeOnTheScreen();
  });

  it("ignores mouse input when ignoreMouse is true", async () => {
    const changes = jest.fn();
    await render(<PointerPopupFixture click={{ ignoreMouse: true }} onOpenChange={changes} />);
    await nativePointer(trigger(), "pointerDown", { pointerType: "mouse" });
    await fireEvent.press(trigger(), { nativeEvent: { type: "click" } });
    expect(popup()).toBeNull();
    expect(changes).not.toHaveBeenCalled();

    await nativePointer(trigger(), "pointerDown", { pointerType: "touch" });
    await press("touch");
    expect(popup()).toBeOnTheScreen();
    expect(changes).toHaveBeenCalledTimes(1);

    await nativePointer(trigger(), "pointerDown", { pointerType: "mouse" });
    await fireEvent.press(trigger(), { nativeEvent: { type: "keydown", key: "Enter" } });
    expect(popup()).toBeNull();
    expect(changes.mock.calls.map(([open]) => open)).toEqual([true, false]);
  });

  it("delays touch opening when touchOpenDelay is set", async () => {
    await render(<PointerPopupFixture click={{ touchOpenDelay: 100 }} />);
    await nativePointer(trigger(), "pointerDown", { pointerType: "touch" });
    await press("touch");
    expect(popup()).toBeNull();
    await tick(99);
    expect(popup()).toBeNull();
    await tick(1);
    expect(popup()).toBeOnTheScreen();
  });

  it("does not delay touch closing", async () => {
    await render(<PointerPopupFixture initialOpen click={{ touchOpenDelay: 100 }} />);
    await nativePointer(trigger(), "pointerDown", { pointerType: "touch" });
    await press("touch");
    expect(popup()).toBeNull();
  });

  it("uses the configured reason", async () => {
    const onOpenChange = jest.fn();
    await render(
      <PointerPopupFixture
        typeable
        click={{ reason: "input-press" }}
        onOpenChange={onOpenChange}
      />,
    );
    await press("mouse", "pressIn");
    expect(onOpenChange).toHaveBeenCalledWith(
      true,
      expect.objectContaining({ reason: "input-press" }),
    );
  });

  it("stickIfOpen true keeps a hover-opened popup open on first click", async () => {
    await render(<PointerPopupFixture hover={{}} popupHover={{}} click={{ stickIfOpen: true }} />);
    await nativePointer(trigger(), "pointerEnter");
    expect(popup()).toBeOnTheScreen();
    await press();
    expect(popup()).toBeOnTheScreen();
  });

  it("stickIfOpen false closes a hover-opened popup on first click", async () => {
    await render(<PointerPopupFixture hover={{}} popupHover={{}} click={{ stickIfOpen: false }} />);
    await nativePointer(trigger(), "pointerEnter");
    expect(popup()).toBeOnTheScreen();
    await press();
    expect(popup()).toBeNull();
  });
});
