import * as React from "react";
import { PortalHost } from "@rnbase-ui/react/host";
import { Select } from "@rnbase-ui/react/select";
import { act, render, screen } from "@testing-library/react-native";
import { View } from "react-native";
import { deliverPressEvent, nativePublicHost } from "#overlay-fixture";

const hidden = { includeHiddenElements: true };
const getHost = (id: string) => screen.getByTestId(id, hidden);
type Rect = [x: number, y: number, width: number, height: number];
type Measure = (receive: (...rect: Rect) => void) => void;
type OpenChange = NonNullable<Select.Root.Props<string>["onOpenChange"]>;
const bounds: Rect = [100, 100, 100, 40];
const anchor = { measureInWindow: (receive: (...rect: Rect) => void) => receive(...bounds) };

function Fixture({
  actionsRef,
  onOpenChange,
  onValueChange,
  onBackgroundUp,
  onItemClick,
  open,
  controlled = false,
  modal = false,
  showTrigger = true,
}: {
  actionsRef: React.RefObject<Select.Root.Actions | null>;
  onOpenChange: OpenChange;
  onValueChange?: Select.Root.Props<string>["onValueChange"];
  onBackgroundUp?: React.ComponentProps<typeof View>["onPointerUp"];
  onItemClick?: Select.Item.Props["onClick"];
  open?: boolean;
  controlled?: boolean;
  modal?: boolean;
  showTrigger?: boolean;
}) {
  const destination = React.useRef<React.ComponentRef<typeof PortalHost>>(null);
  const [requestedOpen, setRequestedOpen] = React.useState(false);
  const handleOpenChange: OpenChange = (nextOpen, details) => {
    onOpenChange(nextOpen, details);
    if (controlled && !details.isCanceled) setRequestedOpen(nextOpen);
  };
  return (
    <View>
      <View testID="independent" />
      <PortalHost testID="app">
        <View testID="background" onPointerUp={onBackgroundUp} />
        <Select.Root<string>
          actionsRef={actionsRef}
          modal={modal}
          open={open ?? (controlled ? requestedOpen : undefined)}
          onOpenChange={handleOpenChange}
          onValueChange={onValueChange}
        >
          {showTrigger && (
            <Select.Trigger testID="trigger">
              <Select.Value placeholder="Choose" />
            </Select.Trigger>
          )}
          <Select.Portal container={destination}>
            {modal && <Select.Backdrop testID="backdrop" />}
            <Select.Positioner alignItemWithTrigger={false} anchor={anchor}>
              <Select.Popup testID="popup">
                <Select.Item testID="item" value="a" onClick={onItemClick}>
                  a
                </Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
        <PortalHost ref={destination} testID="destination" />
      </PortalHost>
    </View>
  );
}

async function pointer(
  id: string,
  phase: "PointerDown" | "PointerUp" | "PointerCancel" | "Click",
  x: number,
  y: number,
  overrides: {
    pointerId?: number;
    pointerType?: "mouse" | "touch";
    button?: number;
    isPrimary?: boolean;
  } = {},
) {
  const target = getHost(id);
  const event = {
    type: phase.toLowerCase(),
    pointerType: "mouse",
    pointerId: 1,
    isPrimary: true,
    button: 0,
    buttons: phase === "PointerDown" ? 1 : 0,
    clientX: x,
    clientY: y,
    pageX: x,
    pageY: y,
    screenX: x,
    screenY: y,
    detail: 1,
    ...overrides,
  };
  await deliverPressEvent(target, phase, event);
  return event;
}

function isWithin(id: string, ancestor: string) {
  for (let node: ReturnType<typeof getHost> | null = getHost(id); node; node = node.parent) {
    if (node === getHost(ancestor)) return true;
  }
  return false;
}

const expanded = () => getHost("trigger").props.accessibilityState.expanded;
const advance = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

async function openHeld(
  props: Partial<React.ComponentProps<typeof Fixture>> = {},
  triggerRect: Rect = bounds,
) {
  const onOpenChange = jest.fn<void, Parameters<OpenChange>>(props.onOpenChange);
  const actionsRef = React.createRef<Select.Root.Actions>();
  const fixture = { ...props, actionsRef, onOpenChange };
  const view = await render(<Fixture {...fixture} />);
  const measure = jest.fn<void, Parameters<Measure>>((receive) => receive(...triggerRect));
  Object.defineProperty(nativePublicHost(getHost("trigger")), "measureInWindow", {
    configurable: true,
    value: measure,
  });
  const [x, y, width, height] = triggerRect;
  const opening = await pointer("trigger", "PointerDown", x + width / 2, y + height / 2);
  expect(expanded()).toBe(true);
  expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([true]);
  expect(onOpenChange.mock.lastCall?.[1].reason).toBe("trigger-press");
  expect(onOpenChange.mock.lastCall?.[1].event).toBe(opening);
  expect(isWithin("trigger", "app")).toBe(true);
  expect(isWithin("background", "app")).toBe(true);
  expect(isWithin("trigger", "destination")).toBe(false);
  expect(isWithin("background", "destination")).toBe(false);
  expect(isWithin("popup", "destination")).toBe(true);
  expect(isWithin("independent", "app")).toBe(false);
  measure.mockClear();
  return {
    measure,
    unmount: view.unmount,
    onOpenChange,
    actionsRef,
    rerender: (changes: Partial<React.ComponentProps<typeof Fixture>>) =>
      view.rerender(<Fixture {...fixture} {...changes} />),
  };
}

describe("<Select.Trigger />", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  describe("releasing the opening press", () => {
    it("ignores a later release when the opening press was released immediately", async () => {
      const { onOpenChange } = await openHeld();
      await pointer("trigger", "PointerUp", 150, 120);
      await pointer("trigger", "Click", 150, 120);
      await advance(20);
      await pointer("background", "PointerUp", 10, 10);
      await advance(20);
      expect(expanded()).toBe(true);
      expect(onOpenChange).toHaveBeenCalledTimes(1);
    });

    it("keeps the popup open when the press slips up to 5px off the trigger", async () => {
      const { measure, onOpenChange } = await openHeld();
      await pointer("background", "PointerUp", 96, 120);
      await advance(20);
      expect(expanded()).toBe(true);
      expect(measure).toHaveBeenCalledTimes(1);
      await pointer("trigger", "PointerUp", 94, 120);
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(measure).toHaveBeenCalledTimes(1);
    });

    it("closes the popup when the press is dragged off the trigger and released", async () => {
      const { onOpenChange } = await openHeld();
      const release = await pointer("background", "PointerUp", 94, 120);
      expect(expanded()).toBe(false);
      expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([true, false]);
      expect(onOpenChange.mock.lastCall?.[1].reason).toBe("cancel-open");
      expect(onOpenChange.mock.lastCall?.[1].event).toBe(release);
    });

    // The separate native PortalHost models the original shadow-root destination.
    it("keeps the popup open when the press is released inside a popup in a shadow root", async () => {
      const onValueChange = jest.fn();
      const { measure, onOpenChange } = await openHeld({ onValueChange });
      await pointer("popup", "PointerUp", 500, 500);
      await advance(20);
      expect(expanded()).toBe(true);
      await pointer("independent", "PointerDown", 10, 10);
      await pointer("background", "PointerUp", 10, 10);
      // A stale release delivered directly to an item would still select after the opening delay.
      await advance(400);
      await pointer("item", "PointerUp", 500, 500);
      expect(expanded()).toBe(true);
      expect(measure).not.toHaveBeenCalled();
      expect(onValueChange).not.toHaveBeenCalled();
      expect(onOpenChange).toHaveBeenCalledTimes(1);
    });
  });

  it("ignores disjoint releases before the opening contact reaches the background", async () => {
    const { measure, onOpenChange } = await openHeld();
    await pointer("background", "PointerUp", 94, 120, { pointerId: 2 });
    await pointer("trigger", "PointerUp", 94, 120, { button: 2 });
    await pointer("background", "PointerUp", 94, 120, { pointerType: "touch" });
    expect(expanded()).toBe(true);
    expect(measure).not.toHaveBeenCalled();
    const release = await pointer("background", "PointerUp", 94, 120);
    expect(expanded()).toBe(false);
    expect(onOpenChange.mock.lastCall?.[1].event).toBe(release);
  });

  it("honors a veto and consumes the release without requesting another close", async () => {
    const { measure, onOpenChange } = await openHeld({
      onOpenChange(open, details) {
        if (!open) details.cancel();
      },
    });
    const release = await pointer("background", "PointerUp", 94, 120);
    await pointer("background", "PointerUp", 10, 10);
    await pointer("trigger", "PointerUp", 10, 10);
    expect(expanded()).toBe(true);
    expect(measure).toHaveBeenCalledTimes(1);
    expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([true, false]);
    expect(onOpenChange.mock.lastCall?.[1].reason).toBe("cancel-open");
    expect(onOpenChange.mock.lastCall?.[1].event).toBe(release);
  });

  it.each(["prevented", "stopped", "canceled"] as const)(
    "disarms a %s background release before a later direct release",
    async (ending) => {
      const { measure, onOpenChange } = await openHeld({
        onBackgroundUp(event) {
          if (ending === "prevented") event.preventDefault();
          if (ending === "stopped") event.stopPropagation();
        },
      });
      await pointer("background", ending === "canceled" ? "PointerCancel" : "PointerUp", 94, 120);
      await pointer("trigger", "PointerUp", 94, 120);
      expect(expanded()).toBe(true);
      expect(measure).not.toHaveBeenCalled();
      expect(onOpenChange).toHaveBeenCalledTimes(1);
    },
  );

  it("preserves direct trigger cancel and its native event", async () => {
    const { measure, onOpenChange } = await openHeld();
    const cancel = await pointer("trigger", "PointerCancel", 150, 120);
    expect(expanded()).toBe(false);
    expect(measure).not.toHaveBeenCalled();
    expect(onOpenChange.mock.lastCall?.[1].reason).toBe("cancel-open");
    expect(onOpenChange.mock.lastCall?.[1].event).toBe(cancel);
  });

  it("lets the direct item release select with its original event before portal bubble", async () => {
    const onItemClick = jest.fn();
    const onValueChange = jest.fn();
    const { measure, onOpenChange } = await openHeld({ onItemClick, onValueChange });
    await advance(400);
    const release = await pointer("item", "PointerUp", 500, 500);
    expect(expanded()).toBe(false);
    expect(measure).not.toHaveBeenCalled();
    expect(onItemClick).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange.mock.lastCall?.[0]).toBe("a");
    expect(onValueChange.mock.lastCall?.[1].event).toBe(release);
    expect(onOpenChange.mock.lastCall?.[1].reason).toBe("item-press");
    expect(onOpenChange.mock.lastCall?.[1].event).toBe(release);
  });

  it("closes a modal popup when the press is released on its backdrop", async () => {
    const { onOpenChange } = await openHeld({ modal: true });
    const release = await pointer("backdrop", "PointerUp", 94, 120);
    expect(expanded()).toBe(false);
    expect(onOpenChange.mock.lastCall?.[1].reason).toBe("cancel-open");
    expect(onOpenChange.mock.lastCall?.[1].event).toBe(release);
  });

  it("closes against delayed bounds using the original background release", async () => {
    const { measure, onOpenChange } = await openHeld();
    let reply: Parameters<Measure>[0] | undefined;
    measure.mockImplementationOnce((receive) => {
      reply = receive;
    });
    const release = await pointer("background", "PointerUp", 94, 120);
    expect(reply).toEqual(expect.any(Function));
    expect(expanded()).toBe(true);
    await pointer("background", "PointerUp", 10, 10);
    expect(measure).toHaveBeenCalledTimes(1);
    await act(() => reply?.(...bounds));
    expect(expanded()).toBe(false);
    expect(onOpenChange.mock.lastCall?.[1].reason).toBe("cancel-open");
    expect(onOpenChange.mock.lastCall?.[1].event).toBe(release);
  });

  it.each(["trigger removal", "a new opening", "an external reopen"] as const)(
    "discards asynchronous bounds after %s",
    async (change) => {
      const { actionsRef, measure, onOpenChange, rerender } = await openHeld({
        controlled: change === "an external reopen",
      });
      let reply: Parameters<Measure>[0] | undefined;
      measure.mockImplementationOnce((receive) => {
        reply = receive;
      });
      await pointer("background", "PointerUp", 94, 120);
      expect(reply).toEqual(expect.any(Function));
      if (change === "trigger removal") {
        await rerender({ showTrigger: false });
        expect(screen.queryByTestId("trigger", hidden)).toBeNull();
      } else if (change === "a new opening") {
        await act(() => actionsRef.current!.close());
        expect(expanded()).toBe(false);
        await pointer("trigger", "PointerDown", 150, 120);
        expect(expanded()).toBe(true);
      } else {
        await rerender({ open: false });
        expect(expanded()).toBe(false);
        await rerender({ open: true });
        expect(expanded()).toBe(true);
      }
      const changes = onOpenChange.mock.calls.length;
      await act(() => reply?.(...bounds));
      expect(onOpenChange).toHaveBeenCalledTimes(changes);
      expect(getHost("popup")).toHaveProp("data-open", "");
    },
  );
});

describe("getPseudoElementBounds", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("allows up to 5px of mouse drift around element bounds", async () => {
    const triggerRect: Rect = [100, 50, 20, 10];
    const samples = [
      [95, 55, true],
      [94, 55, false],
      [125, 55, true],
      [126, 55, false],
      [110, 45, true],
      [110, 44, false],
      [110, 65, true],
      [110, 66, false],
    ] as const;
    for (const [x, y, within] of samples) {
      const { measure, onOpenChange, unmount } = await openHeld({}, triggerRect);
      const release = await pointer("background", "PointerUp", x, y);
      expect(measure).toHaveBeenCalledTimes(1);
      expect(expanded()).toBe(within);
      expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual(
        within ? [true] : [true, false],
      );
      if (!within) expect(onOpenChange.mock.lastCall?.[1].event).toBe(release);
      await unmount();
    }
  });
});
