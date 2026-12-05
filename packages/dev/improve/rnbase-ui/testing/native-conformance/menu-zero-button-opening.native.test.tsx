import {
  expectMenuFocus,
  observeMenuHost,
  releaseMenuTouch,
  renderMenuKeyboard,
  sendMenuPointer,
} from "#menu-keyboard-fixture";
import { Menu } from "@rnbase-ui/react/menu";
import { render, screen, userEvent, waitFor } from "@testing-library/react-native";
import type { ViewProps } from "react-native";

const { queryNativeRole } = require("#fixture");

type NativePointer = Parameters<NonNullable<ViewProps["onPointerDown"]>>[0]["nativeEvent"];
type Contact = Partial<Pick<NativePointer, "width" | "height" | "pressure">>;

const pointer = { pointerType: "mouse", pointerId: 1, button: 0, pageX: 25, pageY: 12 };
const pressureless = { width: 1, height: 1, pressure: 0 };
const trigger = () => screen.getByTestId("trigger");
const renderWithNativeUser: typeof render = async (element, options) => ({
  ...(await render(element, options)),
  user: userEvent.setup(),
});

function OpeningMenu({
  onOpenChange,
  onClick,
  onPointerDown,
  onPointerUp,
  handle,
}: {
  onOpenChange?: Menu.Root.Props["onOpenChange"];
  onClick?: Menu.Trigger.Props["onClick"];
  onPointerDown?: Menu.Trigger.Props["onPointerDown"];
  onPointerUp?: Menu.Trigger.Props["onPointerUp"];
  handle?: Menu.Root.Props["handle"];
}) {
  return (
    <Menu.Root handle={handle} onOpenChange={onOpenChange}>
      <Menu.Trigger
        testID="trigger"
        data-test-menu-host="trigger"
        ref={observeMenuHost("trigger")}
        onClick={onClick}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
      >
        Open
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner data-test-collection-positioner="">
          <Menu.Popup data-test-menu-host="popup" ref={observeMenuHost("popup")}>
            <Menu.Item data-test-menu-host="one" ref={observeMenuHost("one")}>
              One
            </Menu.Item>
            <Menu.Item data-test-menu-host="two" ref={observeMenuHost("two")}>
              Two
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

async function startMouseContact(contact: Contact, buttons: number) {
  await sendMenuPointer(trigger(), "pointerDown", { ...pointer, ...contact, buttons });
}

async function endMouseContact(contact: Contact) {
  await sendMenuPointer(trigger(), "pointerUp", { ...pointer, ...contact, buttons: 0 });
  await releaseMenuTouch(trigger());
}

describe("<Menu.Root />", () => {
  describe("opening", () => {
    it.each([
      { name: "a zero-size press", init: { width: 0, height: 0 } },
      { name: "Chrome's 1x1 pressureless press", init: pressureless },
    ])("moves focus to the first item after a screen reader $name", async ({ init }) => {
      const onOpenChange = jest.fn();
      const onClick = jest.fn();
      const onPointerDown = jest.fn();
      const onPointerUp = jest.fn();
      const view = await renderMenuKeyboard(
        renderWithNativeUser,
        <OpeningMenu {...{ onOpenChange, onClick, onPointerDown, onPointerUp }} />,
      );

      await startMouseContact(init, 0);
      expect(onPointerDown).toHaveBeenCalledWith(
        expect.objectContaining({
          nativeEvent: expect.objectContaining({ ...init, pointerType: "mouse", buttons: 0 }),
        }),
      );
      expect(onOpenChange).not.toHaveBeenCalled();
      expect(queryNativeRole("queryByRole", "menu")).toBeNull();
      await sendMenuPointer(trigger(), "pointerUp", { ...pointer, ...init, buttons: 0 });
      expect(onPointerUp).toHaveBeenCalledWith(
        expect.objectContaining({
          nativeEvent: expect.objectContaining({ ...init, pointerType: "mouse", buttons: 0 }),
        }),
      );
      expect(onClick).not.toHaveBeenCalled();
      expect(trigger().props.onResponderRelease).toEqual(expect.any(Function));
      await userEvent.setup().press(trigger());
      await view.layoutNewPositioners();
      expect(onClick).toHaveBeenCalledTimes(1);
      const press = onClick.mock.calls[0][0];
      expect(press.dispatchConfig.registrationName).toBe("onResponderRelease");
      const activation = press.nativeEvent;
      expect(activation.changedTouches).toEqual(expect.any(Array));
      expect(activation).not.toHaveProperty("actionName");
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledWith(
        true,
        expect.objectContaining({ reason: "trigger-press" }),
      );
      expect(onOpenChange.mock.calls[0][1].event).toBe(activation);
      const first = screen.getByRole("menuitem", { name: "One" });
      await waitFor(() => expectMenuFocus(first, false));
      expectMenuFocus(screen.getByRole("menuitem", { name: "Two" }), true);
      expect(queryNativeRole("getByRole", "menu")).toHaveProp("data-instant", "click");
    });
  });
});

describe("native Menu pointer activation", () => {
  it("keeps a pressureless primary mouse contact on the held opening route", async () => {
    const onOpenChange = jest.fn();
    const handle = Menu.createHandle();
    const onPointerDown = jest.fn();
    await renderMenuKeyboard(
      renderWithNativeUser,
      <OpeningMenu {...{ onOpenChange, handle, onPointerDown }} />,
    );
    await startMouseContact(pressureless, 1);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange.mock.calls[0][1]).toMatchObject({ reason: "trigger-press" });
    expect(onOpenChange.mock.calls[0][1].event).toBe(onPointerDown.mock.calls[0][0].nativeEvent);
    await endMouseContact(pressureless);
    await waitFor(() => expect(handle.store.select("openMethod")).toBe("mouse"));
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(queryNativeRole("getByRole", "menu")).toBeOnTheScreen();
  });

  it("keeps a pressured 1x1 mouse contact on the pointer route", async () => {
    const handle = Menu.createHandle();
    await renderMenuKeyboard(renderWithNativeUser, <OpeningMenu handle={handle} />);
    const contact = { ...pressureless, pressure: 0.5 };
    await startMouseContact(contact, 0);
    expect(queryNativeRole("queryByRole", "menu")).toBeNull();
    await endMouseContact(contact);
    await waitFor(() => expect(handle.store.select("openMethod")).toBe("mouse"));
    await waitFor(() => expectMenuFocus(queryNativeRole("getByRole", "menu"), false));
  });

  it.each(["pen", "touch"] as const)(
    "preserves %s modality with no depressed button",
    async (pointerType) => {
      const handle = Menu.createHandle();
      const onOpenChange = jest.fn();
      await renderMenuKeyboard(renderWithNativeUser, <OpeningMenu {...{ handle, onOpenChange }} />);
      const input = { ...pointer, ...pressureless, pointerType, buttons: 0 };
      await sendMenuPointer(trigger(), "pointerDown", input);
      expect(onOpenChange).not.toHaveBeenCalled();
      await sendMenuPointer(trigger(), "pointerUp", input);
      await releaseMenuTouch(trigger());
      await waitFor(() => expect(handle.store.select("openMethod")).toBe(pointerType));
      expect(onOpenChange).toHaveBeenCalledTimes(1);
    },
  );

  it("honors a pointer handler veto before the native press arrives", async () => {
    const onOpenChange = jest.fn();
    const onPointerDown: Menu.Trigger.Props["onPointerDown"] = (event) => event.preventDefault();
    await renderMenuKeyboard(
      renderWithNativeUser,
      <OpeningMenu {...{ onOpenChange, onPointerDown }} />,
    );
    await startMouseContact(pressureless, 0);
    await endMouseContact(pressureless);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(queryNativeRole("queryByRole", "menu")).toBeNull();
  });

  it("clears a cancelled mouse contact before a separate pointerless responder press", async () => {
    const handle = Menu.createHandle();
    const onOpenChange = jest.fn();
    await renderMenuKeyboard(renderWithNativeUser, <OpeningMenu {...{ handle, onOpenChange }} />);
    await startMouseContact(pressureless, 0);
    await sendMenuPointer(trigger(), "pointerCancel", { ...pointer, ...pressureless, buttons: 0 });
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(queryNativeRole("queryByRole", "menu")).toBeNull();

    await userEvent.setup().press(trigger());
    await waitFor(() => expect(handle.store.select("openMethod")).toBe("touch"));
    expect(onOpenChange).toHaveBeenCalledTimes(1);
  });
});
