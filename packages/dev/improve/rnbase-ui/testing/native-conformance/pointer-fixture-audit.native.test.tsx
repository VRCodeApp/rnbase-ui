import { render, screen } from "@testing-library/react-native";
import { View, type GestureResponderEvent, type PointerEvent } from "react-native";
import { nativeDrawerPointer, nativePointer } from "#overlay-fixture";

describe("firePointer", () => {
  it("reports the requested timeStamp to React handlers", async () => {
    const pointerStamps: number[] = [];
    const responderStamps: number[] = [];
    const recordPointer = (event: PointerEvent) => {
      pointerStamps.push(event.timeStamp);
    };
    const recordResponder = (event: GestureResponderEvent) => {
      responderStamps.push(event.nativeEvent.timestamp);
    };
    await render(
      <View
        testID="target"
        onPointerDown={recordPointer}
        onPointerMove={recordPointer}
        onPointerUp={recordPointer}
        onTouchStart={recordResponder}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={recordResponder}
        onResponderRelease={recordResponder}
      />,
    );
    const target = screen.getByTestId("target");
    await nativePointer(target, "pointerDown", { pointerId: 1, timeStamp: 1000 });
    await nativePointer(target, "pointerMove", { pointerId: 1, timeStamp: 1050 });
    await nativePointer(target, "pointerUp", { pointerId: 1, timeStamp: 1100 });
    await nativeDrawerPointer(target, "down", { pointerId: 1, timeStamp: 1000 });
    await nativeDrawerPointer(target, "move", { pointerId: 1, timeStamp: 1050 });
    await nativeDrawerPointer(target, "up", { pointerId: 1, timeStamp: 1100 });
    expect(pointerStamps).toEqual([1000, 1050, 1100]);
    expect(responderStamps).toEqual([1000, 1050, 1100]);
  });

  it("delivers the rest of the init alongside the timeStamp", async () => {
    const received = jest.fn();
    await render(
      <View
        testID="target"
        onPointerMove={(event) => {
          const { pointerId, pointerType, pageX, pageY, buttons } = event.nativeEvent;
          received({ pointerId, pointerType, pageX, pageY, buttons, timeStamp: event.timeStamp });
        }}
      />,
    );
    await nativePointer(screen.getByTestId("target"), "pointerMove", {
      pointerId: 1,
      pointerType: "mouse",
      clientX: 120,
      clientY: 40,
      buttons: 1,
      timeStamp: 1050,
    });
    expect(received.mock.calls).toEqual([
      [{ pointerId: 1, pointerType: "mouse", pageX: 120, pageY: 40, buttons: 1, timeStamp: 1050 }],
    ]);
  });

  it("rejects a non-positive timeStamp instead of falling back to the real clock", async () => {
    const received = jest.fn();
    await render(<View testID="target" onPointerDown={received} onTouchStart={received} />);
    const target = screen.getByTestId("target");
    await expect(
      nativePointer(target, "pointerDown", { pointerId: 1, timeStamp: 0 }),
    ).rejects.toThrow(/timeStamp must be greater than 0/);
    await expect(
      nativeDrawerPointer(target, "down", { pointerId: 1, timeStamp: 0 }),
    ).rejects.toThrow(/timeStamp must be greater than 0/);
    expect(received).not.toHaveBeenCalled();
  });
});
