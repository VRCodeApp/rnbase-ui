import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Menubar } from "@rnbase-ui/react/menubar";
import { Menu } from "@rnbase-ui/react/menu";
import { createRef, type ComponentRef } from "react";
import type { View } from "react-native";
import { layoutMenu, measureMenuTrigger } from "#menu-layout";

// Menubar.test.tsx: arrow movement between triggers and toggling a submenu by pressing its trigger.
it("moves between Menu triggers and toggles the submenu inside a native Menubar", async () => {
  const onOpenChange = jest.fn();
  const fileRef = createRef<ComponentRef<typeof View>>();
  await render(
    <Menubar testID="bar">
      <Menu.Root onOpenChange={onOpenChange}>
        <Menu.Trigger ref={fileRef} testID="file-trigger">
          File
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner testID="file-positioner">
            <Menu.Popup>
              <Menu.Item>New file</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <Menu.Root>
        <Menu.Trigger testID="edit-trigger">Edit</Menu.Trigger>
      </Menu.Root>
    </Menubar>,
  ).catch((error) => {
    if (error instanceof AggregateError) {
      throw new Error(error.errors.map((entry) => String(entry)).join("\n"), { cause: error });
    }
    throw error;
  });
  const file = screen.getByTestId("file-trigger");
  measureMenuTrigger(fileRef.current!);
  const edit = screen.getByTestId("edit-trigger");
  const keydown = {
    nativeEvent: { key: "ArrowRight" },
    preventDefault: jest.fn(),
    stopPropagation: jest.fn(),
  };
  await fireEvent(screen.getByTestId("bar"), "keyDown", keydown);
  expect(edit.props["data-composite-highlighted"]).toBe("");
  expect(screen.queryByText("New file")).toBeNull();
  const user = userEvent.setup();
  await user.press(file);
  await layoutMenu("file-positioner");
  expect(onOpenChange).toHaveBeenLastCalledWith(
    true,
    expect.objectContaining({ reason: "trigger-press" }),
  );
  expect(screen.getByText("New file")).toBeVisible();
  await user.press(file);
  expect(onOpenChange).toHaveBeenLastCalledWith(
    false,
    expect.objectContaining({ reason: "trigger-press" }),
  );
  expect(screen.queryByText("New file")).toBeNull();
});

// Menubar.test.tsx: moving focus from an open menu activates the adjacent trigger.
it("switches open menus with an arrow key and reports the sibling close", async () => {
  const fileChange = jest.fn();
  const editChange = jest.fn();
  const fileRef = createRef<ComponentRef<typeof View>>();
  const editRef = createRef<ComponentRef<typeof View>>();
  await render(
    <Menubar testID="switching-bar" modal={false}>
      <Menu.Root onOpenChange={fileChange}>
        <Menu.Trigger ref={fileRef}>File</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner testID="file-menu-positioner">
            <Menu.Popup>
              <Menu.Item>New file</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <Menu.Root onOpenChange={editChange}>
        <Menu.Trigger ref={editRef}>Edit</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner testID="edit-menu-positioner">
            <Menu.Popup>
              <Menu.Item>Undo</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </Menubar>,
  );
  measureMenuTrigger(fileRef.current!);
  measureMenuTrigger(editRef.current!);
  await userEvent.setup().press(screen.getByText("File"));
  await layoutMenu("file-menu-positioner");
  expect(screen.getByText("New file")).toBeVisible();
  await fireEvent(screen.getByTestId("switching-bar"), "keyDown", {
    nativeEvent: { key: "ArrowRight", type: "keydown" },
    preventDefault: jest.fn(),
    stopPropagation: jest.fn(),
  });
  await layoutMenu("edit-menu-positioner");
  expect(screen.getByText("Undo")).toBeVisible();
  expect(screen.queryByText("New file")).toBeNull();
  expect(editChange).toHaveBeenLastCalledWith(
    true,
    expect.objectContaining({ reason: "trigger-focus" }),
  );
  expect(fileChange).toHaveBeenLastCalledWith(
    false,
    expect.objectContaining({ reason: "sibling-open" }),
  );
});

it("keeps a modal outside-press surface for a menu opened by a menubar trigger", async () => {
  const onOpenChange = jest.fn();
  const triggerRef = createRef<ComponentRef<typeof View>>();
  await render(
    <Menubar>
      <Menu.Root onOpenChange={onOpenChange}>
        <Menu.Trigger ref={triggerRef}>File</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner testID="modal-positioner">
            <Menu.Popup>
              <Menu.Item>New file</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </Menubar>,
  );
  measureMenuTrigger(triggerRef.current!);
  await userEvent.setup().press(screen.getByText("File"));
  await layoutMenu("modal-positioner");

  const [backdrop] = screen.container.queryAll(
    ({ props }) =>
      props.role === "presentation" &&
      props.accessible === false &&
      typeof props.onTouchStart === "function" &&
      props.pointerEvents !== "none",
  );
  expect(backdrop).toBeOnTheScreen();
  const region = backdrop.props.pointerEvents === "box-none" ? backdrop.children[0] : backdrop;
  if (!region || typeof region === "string") {
    throw new Error("Expected a native outside-press surface");
  }
  await fireEvent.press(region);
  expect(screen.queryByText("New file")).toBeNull();
  expect(onOpenChange).toHaveBeenLastCalledWith(
    false,
    expect.objectContaining({ reason: "outside-press" }),
  );
});
