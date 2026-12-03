import { Combobox } from "@rnbase-ui/react/combobox";
import { PortalHost } from "@rnbase-ui/react/host";
import { act, render, screen } from "@testing-library/react-native";
import { View } from "react-native";
import { deliverPressEvent, nativePublicHost } from "#overlay-fixture";

const hidden = { includeHiddenElements: true };
type Rect = readonly [number, number, number, number];
const anchor = {
  measureInWindow: (receive: (...rect: Rect) => void) => receive(100, 100, 100, 40),
};
type OpenChange = NonNullable<Combobox.Root.Props<string>["onOpenChange"]>;

function Fixture({
  onOpenChange,
  trigger = true,
  outsideEditor = false,
  open,
}: {
  onOpenChange: OpenChange;
  trigger?: boolean;
  outsideEditor?: boolean;
  open?: boolean;
}) {
  return (
    <PortalHost>
      <View testID="outside" />
      <Combobox.Root open={open} onOpenChange={onOpenChange}>
        {outsideEditor && <Combobox.Input testID="editor" />}
        {trigger && <Combobox.Trigger testID="trigger">Open</Combobox.Trigger>}
        <Combobox.Portal>
          <Combobox.Positioner anchor={anchor}>
            <Combobox.Popup testID="popup">
              {!outsideEditor && <Combobox.Input testID="editor" />}
              <Combobox.List>
                <Combobox.Item value="alpha">Alpha</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    </PortalHost>
  );
}

async function pointer(
  id: string,
  phase: "PointerDown" | "PointerUp",
  x: number,
  y: number,
  pointerId = 1,
) {
  const sample = {
    pointerType: "mouse",
    pointerId,
    isPrimary: true,
    button: 0,
    buttons: phase === "PointerDown" ? 1 : 0,
    clientX: x,
    clientY: y,
    pageX: x,
    pageY: y,
    screenX: x,
    screenY: y,
  };
  await deliverPressEvent(screen.getByTestId(id, hidden), phase, sample);
  return sample;
}

async function openHeld(bounds: Rect, { veto = false, outsideEditor = false } = {}) {
  const onOpenChange = jest.fn<void, Parameters<OpenChange>>((open, details) => {
    if (!open && veto) details.cancel();
  });
  const view = await render(<Fixture onOpenChange={onOpenChange} outsideEditor={outsideEditor} />);
  const measure = jest.fn((callback: (...rect: Rect) => void) => callback(...bounds));
  Object.defineProperty(nativePublicHost(screen.getByTestId("trigger")), "measureInWindow", {
    configurable: true,
    value: measure,
  });
  const [x, y, width, height] = bounds;
  await pointer("trigger", "PointerDown", x + width / 2, y + height / 2);
  await screen.findByTestId("popup");
  expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([true]);
  measure.mockClear();
  return { view, onOpenChange, measure };
}

describe("<Combobox.Trigger />", () => {
  it("ignores a pending mouseup after the trigger unmounts", async () => {
    const { view, onOpenChange, measure } = await openHeld([0, 0, 40, 20]);
    await view.rerender(<Fixture onOpenChange={onOpenChange} trigger={false} />);
    expect(screen.queryByTestId("trigger", hidden)).toBeNull();
    await pointer("outside", "PointerUp", 100, 100);
    expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([true]);
    expect(measure).not.toHaveBeenCalled();
  });

  describe("cancel-open", () => {
    it("closes the popup when mouseup occurs outside the trigger bounds", async () => {
      const { onOpenChange } = await openHeld([0, 0, 100, 40]);
      const release = await pointer("outside", "PointerUp", 999, 999);
      expect(screen.queryByTestId("popup")).toBeNull();
      expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([true, false]);
      expect(onOpenChange.mock.lastCall?.[1].reason).toBe("cancel-open");
      expect(onOpenChange.mock.lastCall?.[1].event).toBe(release);
    });

    it("keeps the popup open when mouseup remains near the trigger bounds", async () => {
      const { onOpenChange, measure } = await openHeld([0, 0, 100, 40]);
      await pointer("outside", "PointerUp", 1, 1);
      expect(measure).toHaveBeenCalled();
      expect(screen.getByTestId("popup")).toBeOnTheScreen();
      expect(onOpenChange).toHaveBeenCalledTimes(1);
    });

    it("closes the popup when the release is more than 5px outside the trigger bounds", async () => {
      await openHeld([100, 100, 100, 40]);
      await pointer("outside", "PointerUp", 94, 120);
      expect(screen.queryByTestId("popup")).toBeNull();
    });

    it("keeps the five-point edge and consumes only the opening pointer", async () => {
      const { measure, onOpenChange } = await openHeld([100, 100, 100, 40]);
      await pointer("outside", "PointerUp", 40, 120, 2);
      expect(measure).not.toHaveBeenCalled();
      await pointer("outside", "PointerUp", 95, 120);
      expect(measure).toHaveBeenCalledTimes(1);
      await pointer("outside", "PointerUp", 94, 120);
      expect(onOpenChange).toHaveBeenCalledTimes(1);
    });

    it("consumes a release inside the popup without canceling the opening", async () => {
      const { measure, onOpenChange } = await openHeld([100, 100, 100, 40]);
      await pointer("editor", "PointerUp", 300, 240);
      await pointer("outside", "PointerUp", 300, 240);
      expect(measure).not.toHaveBeenCalled();
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("popup")).toBeOnTheScreen();
    });

    it("limits outside release cancellation to the popup editor configuration", async () => {
      const { measure, onOpenChange } = await openHeld([100, 100, 100, 40], {
        outsideEditor: true,
      });
      await pointer("outside", "PointerUp", 94, 120);
      expect(measure).not.toHaveBeenCalled();
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("popup")).toBeOnTheScreen();
    });

    it("preserves a veto after a release on a separate host", async () => {
      const { onOpenChange } = await openHeld([100, 100, 100, 40], { veto: true });
      await pointer("outside", "PointerUp", 94, 120);
      await pointer("outside", "PointerUp", 94, 120);
      expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([true, false]);
      expect(screen.getByTestId("popup")).toBeOnTheScreen();
    });

    it("leaves an independently opened popup alone after the opening press was vetoed", async () => {
      const onOpenChange = jest.fn<void, Parameters<OpenChange>>((next, details) => {
        if (next) details.cancel();
      });
      const view = await render(<Fixture onOpenChange={onOpenChange} open={false} />);
      const trigger = nativePublicHost(screen.getByTestId("trigger", hidden));
      Object.defineProperty(trigger, "measureInWindow", {
        configurable: true,
        value: (receive: (...rect: Rect) => void) => receive(100, 100, 100, 40),
      });
      await pointer("trigger", "PointerDown", 150, 120);
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId("popup")).toBeNull();
      await view.rerender(<Fixture onOpenChange={onOpenChange} open />);
      await screen.findByTestId("popup");
      await pointer("outside", "PointerUp", 94, 120);
      expect(onOpenChange).toHaveBeenCalledTimes(1);
    });

    it("discards an outside measurement if its trigger unmounts", async () => {
      const { view, measure, onOpenChange } = await openHeld([100, 100, 100, 40]);
      let reply: ((...rect: Rect) => void) | undefined;
      measure.mockImplementationOnce((callback) => {
        reply = callback;
      });
      await pointer("outside", "PointerUp", 94, 120);
      expect(reply).toEqual(expect.any(Function));
      await view.rerender(<Fixture onOpenChange={onOpenChange} trigger={false} />);
      await act(() => reply!(100, 100, 100, 40));
      expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([true]);
    });
  });
});
