import { Menu } from "@rnbase-ui/react/menu";
import { PortalHost } from "@rnbase-ui/react/host";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { View } from "react-native";
import { deliverPressEvent, nativeEscape, nativePointer, nativePublicHost } from "#overlay-fixture";

const hidden = { includeHiddenElements: true };
const bounds = { x: 35, y: 25, width: 120, height: 40 };

async function hoverMenu(cancel = false) {
  const onOpenChange = jest.fn<
    ReturnType<NonNullable<Menu.Root.Props["onOpenChange"]>>,
    Parameters<NonNullable<Menu.Root.Props["onOpenChange"]>>
  >((open, details) => {
    if (!open && cancel) details.cancel();
  });
  await render(
    <PortalHost>
      <View testID="outside" />
      <Menu.Root onOpenChange={onOpenChange}>
        <Menu.Trigger
          testID="trigger"
          openOnHover
          delay={0}
          style={{ width: bounds.width, height: bounds.height }}
        >
          Open
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner testID="positioner">
            <Menu.Popup testID="popup" />
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </PortalHost>,
  );
  const trigger = screen.getByRole("button", { name: "Open" });
  const measure = jest.fn(
    (receive: (x: number, y: number, width: number, height: number) => void) =>
      receive(bounds.x, bounds.y, bounds.width, bounds.height),
  );
  Object.defineProperty(nativePublicHost(trigger), "measureInWindow", {
    configurable: true,
    value: measure,
  });
  await nativePointer(trigger, "pointerEnter", { clientX: 80, clientY: 45 });
  await screen.findByTestId("popup");
  await fireEvent.layout(screen.getByTestId("positioner"), { x: 0, y: 0, width: 160, height: 80 });
  expect(onOpenChange).toHaveBeenCalledWith(
    true,
    expect.objectContaining({ reason: "trigger-hover" }),
  );
  measure.mockClear();
  return { measure, onOpenChange };
}

async function release(target: string, x: number, y: number, pointerType = "mouse") {
  const sample = {
    pointerType,
    pointerId: 4,
    buttons: 0,
    button: 0,
    clientX: x,
    clientY: y,
    pageX: x,
    pageY: y,
  };
  await deliverPressEvent(screen.getByTestId(target, hidden), "PointerUp", sample);
  return sample;
}

describe("<Menu.Trigger />", () => {
  it("keeps a hover-opened menu open when mouseup lands outside the trigger DOM but within its bounds", async () => {
    const { measure, onOpenChange } = await hoverMenu();
    await release("outside", bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    expect(measure).toHaveBeenCalled();
    expect(screen.getByTestId("popup")).toBeOnTheScreen();
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    await release("outside", 300, 90);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
  });

  it("closes once beyond the hover trigger tolerance with the same native mouse release", async () => {
    const { onOpenChange } = await hoverMenu();
    await release("outside", 300, 90, "touch");
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    const event = await release("outside", bounds.x + bounds.width + 6, 45);
    expect(onOpenChange).toHaveBeenCalledTimes(2);
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: "cancel-open" }),
    );
    expect(onOpenChange.mock.lastCall?.[1].event).toBe(event);
    expect(screen.queryByTestId("popup")).toBeNull();
  });

  it("keeps the five-point mouse tolerance on an independently targeted host", async () => {
    const { measure, onOpenChange } = await hoverMenu();
    await release("outside", bounds.x + bounds.width + 5, 45);
    expect(measure).toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledTimes(1);
  });

  it("consumes an owned popup release without canceling its hover opening", async () => {
    const { onOpenChange } = await hoverMenu();
    await release("popup", 300, 90);
    await release("outside", 300, 90);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("popup")).toBeOnTheScreen();
  });

  it("ignores a stale measurement after the same trigger reopens", async () => {
    const { onOpenChange, measure } = await hoverMenu();
    let finish: (() => void) | undefined;
    measure.mockImplementationOnce((receive) => {
      finish = () => receive(bounds.x, bounds.y, bounds.width, bounds.height);
    });
    await release("outside", 300, 90);
    expect(finish).toEqual(expect.any(Function));
    await nativeEscape(screen.getByTestId("popup"));
    expect(screen.queryByTestId("popup")).toBeNull();
    const trigger = screen.getByTestId("trigger");
    await nativePointer(trigger, "pointerEnter", { clientX: 80, clientY: 45 });
    await screen.findByTestId("popup");
    await act(() => finish!());
    expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([true, false, true]);
    expect(screen.getByTestId("popup")).toBeOnTheScreen();
  });

  it("honors a canceled outside release without repeating its close request", async () => {
    const { onOpenChange } = await hoverMenu(true);
    await release("outside", 300, 90);
    await release("outside", 300, 90);
    expect(onOpenChange).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("popup")).toBeOnTheScreen();
  });
});
