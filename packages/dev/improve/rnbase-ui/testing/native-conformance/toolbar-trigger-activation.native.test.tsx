import { Menu } from "@rnbase-ui/react/menu";
import { Select } from "@rnbase-ui/react/select";
import { Toolbar } from "@rnbase-ui/react/toolbar";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { createRef, type ComponentRef } from "react";

function arrowDown(target: object | null) {
  if (!target) throw new Error("Expected the mounted native trigger ref");
  return {
    key: "ArrowDown",
    target,
    currentTarget: target,
    nativeEvent: { key: "ArrowDown", type: "keydown" },
    defaultPrevented: false,
    propagationStopped: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    stopPropagation() {
      this.propagationStopped = true;
    },
  };
}

const compositions = ["standalone", "Toolbar.Button"] as const;

test.each(compositions)("opens an enabled %s Menu trigger on ArrowDown", async (composition) => {
  const onOpenChange = jest.fn();
  const triggerRef = createRef<ComponentRef<typeof Menu.Trigger>>();
  const trigger = <Menu.Trigger ref={triggerRef}>Options</Menu.Trigger>;
  const menu = (
    <Menu.Root onOpenChange={onOpenChange}>
      {composition === "Toolbar.Button" ? <Toolbar.Button render={trigger} /> : trigger}
      <Menu.Portal>
        <Menu.Positioner>
          <Menu.Popup testID="popup">
            <Menu.Item>First</Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
  await render(composition === "Toolbar.Button" ? <Toolbar.Root>{menu}</Toolbar.Root> : menu);

  expect(screen.queryByTestId("popup", { includeHiddenElements: true })).toBeNull();
  await fireEvent(
    screen.getByRole("button", { name: "Options" }),
    "keyDown",
    arrowDown(triggerRef.current),
  );
  expect(onOpenChange).toHaveBeenCalledTimes(1);
  expect(onOpenChange).toHaveBeenCalledWith(true, expect.anything());
  expect(screen.getByRole("button", { name: "Options", expanded: true })).toBeTruthy();
  expect(screen.getByTestId("popup", { includeHiddenElements: true })).toHaveProp("role", "menu");
});

test.each(compositions)("opens an enabled %s Select trigger on ArrowDown", async (composition) => {
  const onOpenChange = jest.fn();
  const triggerRef = createRef<ComponentRef<typeof Select.Trigger>>();
  const trigger = <Select.Trigger ref={triggerRef} nativeButton={false} />;
  const select = (
    <Select.Root defaultValue="a" onOpenChange={onOpenChange}>
      {composition === "Toolbar.Button" ? <Toolbar.Button render={trigger} /> : trigger}
      <Select.Portal>
        <Select.Positioner>
          <Select.Popup testID="popup">
            <Select.Item value="a">A</Select.Item>
            <Select.Item value="b">B</Select.Item>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
  await render(composition === "Toolbar.Button" ? <Toolbar.Root>{select}</Toolbar.Root> : select);

  expect(screen.queryByTestId("popup", { includeHiddenElements: true })).toBeNull();
  await fireEvent(screen.getByRole("combobox"), "keyDown", arrowDown(triggerRef.current));
  expect(onOpenChange).toHaveBeenCalledTimes(1);
  expect(onOpenChange).toHaveBeenCalledWith(true, expect.anything());
  expect(screen.getByRole("combobox", { expanded: true })).toBeTruthy();
  expect(screen.getByTestId("popup", { includeHiddenElements: true })).toHaveProp("role", "list");
});
