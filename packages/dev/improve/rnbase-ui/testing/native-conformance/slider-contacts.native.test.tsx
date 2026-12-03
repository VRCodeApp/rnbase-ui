import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Text, View, type ViewProps } from "react-native";
import { Slider } from "@rnbase-ui/react/slider";
import { nativeBubble, nativePublicHost } from "#overlay-fixture";

const { dirname, join } = jest.requireActual<{
  dirname: (path: string) => string;
  join: (...paths: string[]) => string;
}>("node:path");
const jestRequire = require as typeof require & { resolve(name: string): string };
const renderer = join(dirname(jestRequire.resolve("react-native/package.json")), "src/private");
const eventTargetInternals = join(renderer, "webapis/dom/events/internals/EventTargetInternals.js");

class Target {
  constructor(
    readonly tag: number,
    readonly host: { props: Record<string, unknown> },
    readonly parent: Target | null = null,
  ) {}

  contains(candidate: Target) {
    for (let node: Target | null = candidate; node; node = node.parent) {
      if (node === this) return true;
    }
    return false;
  }
}

// Supply host props and ancestry from the test renderer. RN still negotiates and dispatches
// the responder events, including branch-specific responderEnd/Release/Terminate ordering.
function createResponderDispatcher() {
  jest.doMock(join(renderer, "webapis/dom/nodes/ReadOnlyElement.js"), () => ({
    __esModule: true,
    default: Target,
  }));
  jest.doMock(join(renderer, "webapis/dom/nodes/internals/NodeInternals.js"), () => ({
    getCurrentProps: (target: Target) => target.host.props,
    getNativeElementReference: () => null,
  }));
  jest.doMock(eventTargetInternals, () => ({
    ...jest.requireActual(eventTargetInternals),
    getEventTargetParent: (target: Target) => target.parent,
  }));
  let responder!: {
    processResponderEvent(type: string, target: Target, payload: Record<string, unknown>): void;
    rethrowCaughtError(): void;
  };
  jest.isolateModules(() => {
    responder = jest.requireActual(join(renderer, "renderer/events/ReactNativeResponder.js"));
  });
  return async (
    type: string,
    target: Target,
    changed: Contact[] = [],
    active = changed,
    pointerType?: string,
  ) => {
    await act(() => {
      responder.processResponderEvent(type, target, {
        ...changed[0],
        ...(pointerType && { pointerType }),
        changedTouches: changed,
        touches: active,
      });
      responder.rethrowCaughtError();
    });
  };
}

function touch(target: Target, identifier: number, x: number) {
  return {
    identifier,
    target: target.tag,
    pageX: x,
    pageY: 0,
    locationX: x,
    locationY: 0,
    timestamp: x,
  };
}

type Contact = ReturnType<typeof touch>;

async function renderCancelTestSlider({
  thumb = true,
  child = false,
  parentProps,
  onControlPointerDown,
}: {
  thumb?: boolean;
  child?: boolean;
  parentProps?: ViewProps;
  onControlPointerDown?: ViewProps["onPointerDown"];
} = {}) {
  const onValueChange = jest.fn();
  const onValueCommitted = jest.fn();
  const dispatch = createResponderDispatcher();

  function TestSlider({ disabled = false }: { disabled?: boolean }) {
    return (
      <View {...parentProps} testID="slider-parent">
        <Slider.Root
          disabled={disabled}
          defaultValue={20}
          thumbAlignment="edge-client-only"
          onValueChange={onValueChange}
          onValueCommitted={onValueCommitted}
        >
          <Slider.Control testID="control" onPointerDown={onControlPointerDown}>
            {child && <Text testID="track-text">Track</Text>}
            {thumb && <Slider.Thumb testID="thumb" />}
          </Slider.Control>
        </Slider.Root>
        <View testID="elsewhere" />
      </View>
    );
  }
  const { rerender } = await render(<TestSlider />);
  const control = screen.getByTestId("control");
  await fireEvent(control, "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: 100, height: 20 } },
  });
  const parent = new Target(1, screen.getByTestId("slider-parent"));
  const target = new Target(2, control, parent);
  const elsewhere = new Target(4, screen.getByTestId("elsewhere"), parent);
  const trackText = child ? new Target(6, screen.getByTestId("track-text"), target) : null;

  return {
    control,
    target,
    elsewhere,
    trackText,
    onValueChange,
    onValueCommitted,
    dispatch,
    setDisabled: (disabled: boolean) => rerender(<TestSlider disabled={disabled} />),
  };
}

describe("<Slider.Root />", () => {
  describe("events", () => {
    it("should not override the event.target on mouse events", async () => {
      const onControlPointerDown = jest.fn();
      const onParentPointerDown = jest.fn();
      const { control, target, dispatch, onValueChange } = await renderCancelTestSlider({
        onControlPointerDown,
        parentProps: { onPointerDown: onParentPointerDown },
      });
      const host = nativePublicHost(control);
      const pointer = { target: target.tag, pointerType: "mouse", button: 0, buttons: 1 };
      await nativeBubble(control, "onPointerDown", { nativeEvent: pointer });
      expect(onValueChange).not.toHaveBeenCalled();
      expect(onControlPointerDown).toHaveBeenCalledTimes(1);
      expect(onParentPointerDown).toHaveBeenCalledTimes(1);
      const [ancestorEvent] = onParentPointerDown.mock.calls[0];
      expect(ancestorEvent.target === host).toBe(true);
      expect(ancestorEvent.nativeEvent).toBe(pointer);
      expect(onControlPointerDown.mock.calls[0][0]).toBe(ancestorEvent);

      const contact = touch(target, 1, 41);
      await dispatch("topTouchStart", target, [contact]);
      expect(onValueChange).toHaveBeenCalledWith(
        41,
        expect.objectContaining({ reason: "track-press", activeThumbIndex: 0 }),
      );
      const changeEvent = onValueChange.mock.calls[0][1].event;
      expect(changeEvent.target).toEqual({ value: 41, name: undefined });
      expect(changeEvent.changedTouches[0]).toBe(contact);
      expect(contact.target).toBe(target.tag);
      expect(pointer.target).toBe(target.tag);
      expect(ancestorEvent.target === host).toBe(true);
      await dispatch("topTouchEnd", target, [contact], []);
    });
  });

  describe("prop: onValueChange", () => {
    it("should not react to right clicks", async () => {
      const onControlPointerDown = jest.fn();
      const onParentPointerDown = jest.fn();
      const { control, target, dispatch, onValueChange, onValueCommitted } =
        await renderCancelTestSlider({
          onControlPointerDown,
          parentProps: { onPointerDown: onParentPointerDown },
        });
      const down = { target: target.tag, pointerType: "mouse", button: 2, buttons: 2, pageX: 41 };
      await nativeBubble(control, "onPointerDown", { nativeEvent: down });
      await nativeBubble(control, "onPointerUp", { nativeEvent: { ...down, buttons: 0 } });
      expect(onControlPointerDown.mock.calls[0][0].nativeEvent).toBe(down);
      expect(onParentPointerDown.mock.calls[0][0].nativeEvent).toBe(down);
      expect(onValueChange).not.toHaveBeenCalled();
      expect(onValueCommitted).not.toHaveBeenCalled();
      expect(screen.getByTestId("thumb")).toHaveAccessibilityValue({ now: 20 });

      const primary = touch(target, 1, 41);
      await dispatch("topTouchStart", target, [primary]);
      await dispatch("topTouchEnd", target, [primary], []);
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueCommitted).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("thumb")).toHaveAccessibilityValue({ now: 41 });
    });
  });
});

describe("<Slider.Control />", () => {
  it("handles touch interactions that originate on a text node", async () => {
    const { dispatch, trackText, onValueChange } = await renderCancelTestSlider({ child: true });
    const start = touch(trackText!, 1, 60);
    await dispatch("topTouchStart", trackText!, [start]);
    expect(onValueChange).toHaveBeenCalledWith(
      60,
      expect.objectContaining({ activeThumbIndex: 0, reason: "track-press" }),
    );
    await dispatch("topTouchEnd", trackText!, [start], []);
  });

  it("ignores touch interactions when no thumbs are composed", async () => {
    const { dispatch, target, elsewhere, onValueChange } = await renderCancelTestSlider({
      thumb: false,
    });
    await dispatch("topTouchStart", target, [touch(target, 1, 60)]);
    await dispatch("topTouchMove", elsewhere, [touch(target, 1, 80)]);
    expect(onValueChange).not.toHaveBeenCalled();
    await dispatch("topTouchEnd", target, [touch(target, 1, 80)], []);
  });

  describe("cancelled gestures", () => {
    it.each(["touchEnd", "touchCancel"] as const)(
      "ignores %s from another finger during a touch drag",
      async (eventName) => {
        const { control, dispatch, target, elsewhere, onValueChange, onValueCommitted } =
          await renderCancelTestSlider();
        const first = touch(target, 1, 70);
        const second = touch(elsewhere, 2, 90);
        await dispatch("topPointerDown", target, [], [], "touch");
        await dispatch("topTouchStart", target, [touch(target, 1, 40)]);
        await dispatch("topTouchMove", target, [first]);
        await dispatch("topTouchStart", elsewhere, [second], [first, second]);

        if (eventName === "touchCancel") {
          // RN's topTouchCancel terminates the global responder even for an unrelated contact.
          await dispatch("topTouchCancel", elsewhere, [second], [first]);
          expect(onValueCommitted).toHaveBeenCalledTimes(1);
          expect(onValueCommitted).toHaveBeenCalledWith(
            70,
            expect.objectContaining({ reason: "drag" }),
          );
          expect(control).not.toHaveProp("data-dragging");
          onValueChange.mockClear();
          const later = touch(target, 1, 80);
          await dispatch("topTouchMove", target, [later]);
          await dispatch("topTouchEnd", target, [later], []);
          expect(onValueChange).not.toHaveBeenCalled();
          expect(onValueCommitted).toHaveBeenCalledTimes(1);
          return;
        }

        await dispatch("topTouchEnd", elsewhere, [second], [first]);
        expect(onValueCommitted).not.toHaveBeenCalled();
        expect(control).toHaveProp("data-dragging", "");
        const last = touch(target, 1, 80);
        await dispatch("topTouchMove", target, [last]);
        expect(onValueChange.mock.lastCall?.[0]).toBe(80);
        await dispatch("topTouchCancel", target, [last], []);
        expect(onValueCommitted).toHaveBeenCalledTimes(1);
        expect(onValueCommitted).toHaveBeenCalledWith(
          80,
          expect.objectContaining({ reason: "drag" }),
        );
        expect(control).not.toHaveProp("data-dragging");
      },
    );

    async function cancelPointerDrag(pointerType: string, disableDuringTouch: boolean) {
      const { control, dispatch, target, elsewhere, onValueChange, onValueCommitted, setDisabled } =
        await renderCancelTestSlider();

      if (disableDuringTouch) {
        const first = touch(target, 1, 40);
        await dispatch("topPointerDown", target, [], [], "touch");
        await dispatch("topTouchStart", target, [first]);
        await setDisabled(true);
        await dispatch("topTouchCancel", target, [first], []);
        expect(onValueCommitted).not.toHaveBeenCalled();
        await setDisabled(false);
      }

      const first = touch(target, 7, disableDuringTouch ? 50 : 40);
      const last = touch(target, 7, 70);
      await dispatch("topPointerDown", target, [], [], pointerType);
      await dispatch("topTouchStart", target, [first]);
      await dispatch("topTouchMove", target, [last]);
      expect(control).toHaveProp("data-dragging", "");
      await dispatch("topPointerCancel", target, [], [], pointerType);
      expect(onValueCommitted).not.toHaveBeenCalled();
      await dispatch("topTouchCancel", target, [last], []);
      expect(onValueCommitted).toHaveBeenCalledTimes(1);
      expect(onValueCommitted).toHaveBeenCalledWith(
        70,
        expect.objectContaining({ reason: "drag" }),
      );
      expect(control).not.toHaveProp("data-dragging");

      onValueChange.mockClear();
      const next = touch(elsewhere, 7, 90);
      if (!disableDuringTouch) {
        await dispatch("topPointerDown", elsewhere, [], [], pointerType);
        await dispatch("topTouchStart", elsewhere, [next]);
      }
      await dispatch("topPointerMove", elsewhere, [], [], pointerType);
      await dispatch("topPointerUp", elsewhere, [], [], pointerType);
      if (!disableDuringTouch) await dispatch("topTouchEnd", elsewhere, [next], []);
      expect(onValueChange).not.toHaveBeenCalled();
      expect(onValueCommitted).toHaveBeenCalledTimes(1);
    }

    it.each(["mouse", "pen"])(
      "ends a cancelled %s drag after disabling and re-enabling during a touch drag",
      async (pointerType) => cancelPointerDrag(pointerType, true),
    );

    it.each(["mouse", "pen"])("commits and ends a %s drag on pointercancel", async (pointerType) =>
      cancelPointerDrag(pointerType, false),
    );

    it("keeps a touch drag going after pointercancel and commits and ends it on touchcancel", async () => {
      const { control, dispatch, target, elsewhere, onValueChange, onValueCommitted } =
        await renderCancelTestSlider();
      await dispatch("topPointerDown", target, [], [], "touch");
      await dispatch("topTouchStart", target, [touch(target, 1, 40)]);
      await dispatch("topPointerCancel", target, [], [], "touch");
      const last = touch(target, 1, 70);
      await dispatch("topTouchMove", target, [last]);
      expect(onValueChange.mock.lastCall?.[0]).toBe(70);
      await dispatch("topTouchCancel", target, [last], []);
      expect(onValueCommitted).toHaveBeenCalledTimes(1);
      expect(onValueCommitted.mock.lastCall?.[0]).toBe(70);
      expect(control).not.toHaveProp("data-dragging");

      onValueChange.mockClear();
      const next = touch(elsewhere, 2, 90);
      await dispatch("topTouchStart", elsewhere, [next]);
      await dispatch("topTouchMove", elsewhere, [next]);
      await dispatch("topTouchEnd", elsewhere, [next], []);
      expect(onValueChange).not.toHaveBeenCalled();
      expect(onValueCommitted).toHaveBeenCalledTimes(1);
    });
  });
});

describe("<Slider.Root />", () => {
  describe("prop: onValueCommitted", () => {
    it("commits a real touch track tap", async () => {
      const { control, dispatch, target, onValueChange, onValueCommitted } =
        await renderCancelTestSlider();
      const contact = touch(target, 1, 50);
      await dispatch("topTouchStart", target, [contact]);
      expect(onValueCommitted).not.toHaveBeenCalled();
      expect(control).not.toHaveProp("data-dragging");
      await dispatch("topTouchEnd", target, [contact], []);
      expect(onValueChange).toHaveBeenCalledWith(
        50,
        expect.objectContaining({ reason: "track-press" }),
      );
      expect(onValueCommitted).toHaveBeenCalledTimes(1);
      expect(onValueCommitted).toHaveBeenCalledWith(
        50,
        expect.objectContaining({ reason: "track-press" }),
      );
    });

    it("keeps tracking a touch drag with touch listeners after the browser cancels the pointer", async () => {
      const { dispatch, target, elsewhere, onValueChange, onValueCommitted } =
        await renderCancelTestSlider();
      await dispatch("topPointerDown", target, [], [], "touch");
      await dispatch("topTouchStart", target, [touch(target, 1, 50)]);
      await dispatch("topPointerCancel", target, [], [], "touch");
      expect(onValueCommitted).not.toHaveBeenCalled();
      const moved = touch(target, 1, 70);
      await dispatch("topTouchMove", elsewhere, [moved]);
      expect(onValueChange).toHaveBeenLastCalledWith(
        70,
        expect.objectContaining({ reason: "drag" }),
      );
      await dispatch("topTouchEnd", elsewhere, [moved], []);
      expect(onValueCommitted).toHaveBeenCalledTimes(1);
      expect(onValueCommitted).toHaveBeenCalledWith(
        70,
        expect.objectContaining({ reason: "drag" }),
      );
    });
  });

  describe("events", () => {
    it("does not call onValueCommitted on outside taps after a touch interaction", async () => {
      const { dispatch, target, elsewhere, onValueCommitted } = await renderCancelTestSlider();
      await dispatch("topTouchStart", target, [touch(target, 1, 5)]);
      await dispatch("topTouchMove", elsewhere, [touch(target, 1, 10)]);
      await dispatch("topTouchEnd", elsewhere, [touch(target, 1, 20)], []);
      expect(onValueCommitted).toHaveBeenCalledTimes(1);
      expect(onValueCommitted).toHaveBeenCalledWith(
        10,
        expect.objectContaining({ reason: "drag" }),
      );

      const tap = touch(elsewhere, 2, 80);
      await dispatch("topTouchStart", elsewhere, [tap]);
      await dispatch("topTouchEnd", elsewhere, [tap], []);
      expect(onValueCommitted).toHaveBeenCalledTimes(1);
    });

    it("should not override the event.target on touch events", async () => {
      const capture = jest.fn(() => false);
      const { dispatch, target, onValueChange } = await renderCancelTestSlider({
        parentProps: { onStartShouldSetResponderCapture: capture },
      });
      const unchanged = touch(target, 1, 20);
      await dispatch("topTouchStart", target, [unchanged]);
      expect(onValueChange).not.toHaveBeenCalled();
      expect(capture).toHaveBeenCalledTimes(1);
      expect(capture.mock.lastCall).toEqual([
        expect.objectContaining({ nativeEvent: expect.objectContaining({ target: target.tag }) }),
      ]);
      await dispatch("topTouchEnd", target, [unchanged], []);

      const changed = touch(target, 2, 50);
      await dispatch("topTouchStart", target, [changed]);
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange.mock.lastCall?.[1].event.target).toEqual({
        name: undefined,
        value: 50,
      });
      expect(capture.mock.lastCall).toEqual([
        expect.objectContaining({ nativeEvent: expect.objectContaining({ target: target.tag }) }),
      ]);
      await dispatch("topTouchEnd", target, [changed], []);
    });
  });
});

describe("Slider native touch ownership", () => {
  it("updates from the owning member of a batched move and ignores unrelated movement", async () => {
    const { control, dispatch, target, elsewhere, onValueChange, onValueCommitted } =
      await renderCancelTestSlider();
    const start = touch(target, 1, 40);
    const second = touch(elsewhere, 2, 60);
    await dispatch("topTouchStart", target, [start]);
    await dispatch("topTouchStart", elsewhere, [second], [start, second]);

    const owner = touch(target, 1, 70);
    const other = touch(elsewhere, 2, 80);
    await dispatch("topTouchMove", elsewhere, [other, owner], [owner, other]);
    expect(onValueChange).toHaveBeenLastCalledWith(
      70,
      expect.objectContaining({
        reason: "drag",
        activeThumbIndex: 0,
        event: expect.objectContaining({ changedTouches: [other, owner] }),
      }),
    );
    const callCount = onValueChange.mock.calls.length;
    const unrelated = touch(elsewhere, 2, 90);
    await dispatch("topTouchMove", elsewhere, [unrelated], [owner, unrelated]);
    expect(onValueChange).toHaveBeenCalledTimes(callCount);
    expect(onValueCommitted).not.toHaveBeenCalled();
    expect(control).toHaveProp("data-dragging", "");

    await dispatch("topTouchEnd", elsewhere, [unrelated], [owner]);
    await dispatch("topTouchEnd", target, [owner], []);
    expect(onValueCommitted).toHaveBeenCalledTimes(1);
    expect(onValueCommitted).toHaveBeenCalledWith(70, expect.objectContaining({ reason: "drag" }));
  });

  it("commits on owner lift while another touch keeps the native responder active", async () => {
    const { control, dispatch, target, onValueChange, onValueCommitted } =
      await renderCancelTestSlider();
    const start = touch(target, 1, 40);
    const last = touch(target, 1, 70);
    const second = touch(target, 2, 90);
    await dispatch("topTouchStart", target, [start]);
    await dispatch("topTouchMove", target, [last]);
    await dispatch("topTouchStart", target, [second], [last, second]);

    await dispatch("topTouchEnd", target, [last], [second]);
    expect(onValueCommitted).toHaveBeenCalledTimes(1);
    expect(onValueCommitted).toHaveBeenCalledWith(70, expect.objectContaining({ reason: "drag" }));
    expect(control).not.toHaveProp("data-dragging");
    onValueChange.mockClear();

    const later = touch(target, 2, 10);
    await dispatch("topTouchMove", target, [later]);
    await dispatch("topTouchEnd", target, [later], []);
    expect(onValueChange).not.toHaveBeenCalled();
    expect(onValueCommitted).toHaveBeenCalledTimes(1);
  });

  it("preserves responder transfer to an ancestor after a second contact", async () => {
    const onMoveShouldSetResponder = jest.fn(() => false);
    const onResponderMove = jest.fn();
    const onResponderReject = jest.fn();
    const { control, dispatch, target, elsewhere, onValueChange, onValueCommitted } =
      await renderCancelTestSlider({
        parentProps: { onMoveShouldSetResponder, onResponderMove, onResponderReject },
      });
    const start = touch(target, 1, 40);
    const last = touch(target, 1, 70);
    await dispatch("topTouchStart", target, [start]);
    onMoveShouldSetResponder.mockReturnValue(true);
    await dispatch("topTouchMove", target, [last]);
    expect(onResponderReject).toHaveBeenCalledTimes(1);
    expect(control).toHaveProp("data-dragging", "");
    expect(onValueChange).toHaveBeenLastCalledWith(70, expect.objectContaining({ reason: "drag" }));
    expect(onValueCommitted).not.toHaveBeenCalled();

    const second = touch(elsewhere, 2, 80);
    const later = touch(elsewhere, 2, 90);
    await dispatch("topTouchStart", elsewhere, [second], [last, second]);
    await dispatch("topTouchMove", elsewhere, [later], [last, later]);
    expect(onResponderMove).toHaveBeenCalledTimes(1);
    expect(onValueCommitted).toHaveBeenCalledTimes(1);
    expect(onValueCommitted).toHaveBeenCalledWith(70, expect.objectContaining({ reason: "drag" }));
    expect(control).not.toHaveProp("data-dragging");

    onValueChange.mockClear();
    await dispatch("topTouchMove", target, [touch(target, 1, 20)], [last, later]);
    await dispatch("topTouchEnd", target, [last], [later]);
    await dispatch("topTouchEnd", elsewhere, [later], []);
    expect(onValueChange).not.toHaveBeenCalled();
    expect(onValueCommitted).toHaveBeenCalledTimes(1);
  });
});
