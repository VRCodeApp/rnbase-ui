import { act, renderHook } from "@testing-library/react-native";
import { type GestureResponderEvent } from "react-native";

type Direction = "up" | "down" | "left" | "right";
type Release = {
  distance: number;
  velocity: number;
  releaseVelocity: number;
  attributed: boolean;
  event: GestureResponderEvent;
};
type PanOptions = {
  direction: Direction;
  enabled: boolean;
  allowReverse?: boolean;
  canStart?: (event: GestureResponderEvent) => boolean;
  onMove: (distance: number) => void;
  onRelease: (release: Release) => void;
  onFinish: () => void;
};
type PanHandlers = {
  onTouchStart(event: GestureResponderEvent): void;
  onTouchCancel(): void;
  onMoveShouldSetResponder(event: GestureResponderEvent): boolean;
  onResponderGrant(event: GestureResponderEvent): void;
  onResponderMove(event: GestureResponderEvent): void;
  onResponderRelease(event: GestureResponderEvent): void;
  onResponderTerminate(): void;
};

// Resolve the packed native files using the same path as the private popup fixtures.
const { useNativeDrawerPan } = jest.requireActual<{
  useNativeDrawerPan: (options: PanOptions) => PanHandlers;
}>(
  "../../../../../../npm/@rnbase-ui/react/dist/native/drawer/viewport/useNativeDrawerPan.native.js",
);
type Sample = readonly [time: number, distance: number];

function nativeContact(
  direction: Direction,
  [timestamp, distance]: Sample,
  active = true,
): GestureResponderEvent {
  const horizontal = direction === "left" || direction === "right";
  const pageX = horizontal ? distance : 0;
  const pageY = horizontal ? 0 : distance;
  const point = {
    identifier: 1,
    target: 1,
    timestamp,
    pageX,
    pageY,
    locationX: pageX,
    locationY: pageY,
  };
  return {
    nativeEvent: { ...point, touches: active ? [point] : [], changedTouches: [point] },
  } as unknown as GestureResponderEvent;
}

async function nativePan(direction: Direction = "down") {
  const onMove = jest.fn<void, [distance: number]>();
  const onRelease = jest.fn<void, [release: Release]>();
  const onFinish = jest.fn();
  const { result } = await renderHook(() =>
    useNativeDrawerPan({ direction, enabled: true, onMove, onRelease, onFinish }),
  );
  let ownsContact = false;

  return {
    handlers: result.current,
    onMove,
    onRelease,
    onFinish,
    async start(sample: Sample = [1000, 0]) {
      ownsContact = false;
      await act(() => result.current.onTouchStart(nativeContact(direction, sample)));
    },
    async move(...samples: Sample[]) {
      await act(() => {
        for (const sample of samples) {
          const event = nativeContact(direction, sample);
          if (ownsContact) {
            result.current.onResponderMove(event);
          } else if (result.current.onMoveShouldSetResponder(event)) {
            ownsContact = true;
            result.current.onResponderGrant(event);
          }
        }
      });
    },
    async release(sample: Sample) {
      const event = nativeContact(direction, sample, false);
      const calls = onRelease.mock.calls.length;
      await act(() => result.current.onResponderRelease(event));
      expect(onRelease).toHaveBeenCalledTimes(calls + 1);
      const [details] = onRelease.mock.calls[calls];
      expect(details.event).toBe(event);
      return details;
    },
  };
}

describe("useSwipeDismiss", () => {
  it("provides swipe velocity on release", async () => {
    const pan = await nativePan("right");
    await pan.start();
    await pan.move([1100, 0], [1200, 50]);
    const result = await pan.release([1300, 50]);
    expect(result.distance).toBe(50);
    // Drawer measures the full native contact, including the stationary first move.
    expect(result.velocity).toBeCloseTo(1 / 6, 4);
    expect(result.releaseVelocity).toBe(0);
    expect(pan.onFinish).toHaveBeenCalledTimes(1);
  });

  it("provides release velocity from the latest swipe movement", async () => {
    const pan = await nativePan("right");
    await pan.start();
    await pan.move([1100, 0], [1200, 50], [1216, 70]);
    expect((await pan.release([1224, 70])).releaseVelocity).toBeCloseTo(1.25, 4);
    expect(pan.onFinish).toHaveBeenCalledTimes(1);
  });

  it.each([
    { trailingTime: 1040, releaseTime: 1048, expectedVelocity: 2.5 },
    { trailingTime: 1040, releaseTime: 1113, expectedVelocity: 0 },
    { trailingTime: 1113, releaseTime: 1121, expectedVelocity: 0 },
  ])(
    "handles a stationary move at $trailingTime and release at $releaseTime",
    async ({ trailingTime, releaseTime, expectedVelocity }) => {
      const pan = await nativePan();
      await pan.start();
      await pan.move([1008, 20], [1016, 40], [1024, 60], [1032, 80], [trailingTime, 80.5]);
      expect((await pan.release([releaseTime, 80.5])).releaseVelocity).toBeCloseTo(
        expectedVelocity,
        4,
      );
    },
  );

  const frameRates: { name: string; moves: Sample[]; release: Sample; expected: number }[] = [
    {
      name: "60 Hz input",
      moves: [
        [1016, 14.4],
        [1032, 28.8],
        [1048, 43.2],
        [1064, 57.6],
      ],
      release: [1080, 57.6],
      expected: 0.9,
    },
    {
      name: "120 Hz input",
      moves: [
        [1008, 7.2],
        [1016, 14.4],
        [1024, 21.6],
        [1032, 28.8],
      ],
      release: [1040, 28.8],
      expected: 0.9,
    },
    {
      name: "a slower final step",
      moves: [
        [1008, 10],
        [1016, 20],
        [1024, 30],
        [1032, 31],
      ],
      release: [1040, 31],
      expected: 0.125,
    },
    {
      name: "a flick after a pause",
      moves: [
        [1008, 10],
        [1016, 20],
        [1216, 30],
        [1224, 40],
      ],
      release: [1232, 40],
      expected: 1.25,
    },
    {
      name: "near-simultaneous samples",
      moves: [
        [1008, 10],
        [1010, 18],
      ],
      release: [1018, 18],
      expected: 2,
    },
  ];

  it.each(frameRates)(
    "measures release velocity from the latest movement ($name)",
    async ({ moves, release, expected }) => {
      const pan = await nativePan();
      await pan.start();
      await pan.move(...moves);
      expect((await pan.release(release)).releaseVelocity).toBeCloseTo(expected, 4);
    },
  );

  it("keeps release velocity when moves arrive sparsely", async () => {
    const pan = await nativePan();
    await pan.start();
    await pan.move([1060, 20], [1120, 200], [1128, 200.5]);
    expect((await pan.release([1136, 200.5])).releaseVelocity).toBeCloseTo(3, 4);
  });

  it("measures release velocity from the first move rather than the press", async () => {
    const pan = await nativePan();
    await pan.start();
    await pan.move([1200, 5]);
    expect(pan.onMove).not.toHaveBeenCalled();
    await pan.move([1208, 15]);
    expect((await pan.release([1216, 15])).releaseVelocity).toBeCloseTo(1.25, 4);
  });

  it("decays release velocity while the pointer stays pinned", async () => {
    const pan = await nativePan();
    await pan.start();
    await pan.move([1000, 0], [1016, 20], [1032, 20], [1048, 20], [1064, 20]);
    expect((await pan.release([1072, 20])).releaseVelocity).toBe(0);
  });

  it("does not report a previous gesture velocity for a release without movement", async () => {
    const pan = await nativePan();
    await pan.start();
    await pan.move([1008, 40], [1016, 120]);
    expect((await pan.release([1024, 120])).releaseVelocity).toBeGreaterThan(1);
    await pan.start([5000, 0]);
    await act(() => pan.handlers.onResponderRelease(nativeContact("down", [5016, 0], false)));
    expect(pan.onRelease).toHaveBeenCalledTimes(1);
    expect(pan.onFinish).toHaveBeenCalledTimes(2);
  });

  it("clamps short swipe durations when computing velocity", async () => {
    const pan = await nativePan("right");
    await pan.start();
    await pan.move([1005, 0], [1010, 30]);
    expect((await pan.release([1015, 30])).velocity).toBeCloseTo(0.6, 4);
  });
});
