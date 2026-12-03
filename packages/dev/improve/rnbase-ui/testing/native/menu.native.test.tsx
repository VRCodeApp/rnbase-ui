import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { ContextMenu } from "@rnbase-ui/react/context-menu";
import { PortalHost } from "@rnbase-ui/react/host";
import { Menu } from "@rnbase-ui/react/menu";
import { createRef, type ComponentRef } from "react";
import { Text, View } from "react-native";
import { layoutMenu, measureMenuTrigger } from "#menu-layout";

function key(key: string) {
  return {
    type: "keydown",
    nativeEvent: { key, type: "keydown" },
    preventDefault: jest.fn(),
    stopPropagation: jest.fn(),
  };
}

it("dismisses a hosted Menu from its native backdrop", async () => {
  const onOpenChange = jest.fn();
  const trigger = createRef<ComponentRef<typeof View>>();
  await render(
    <PortalHost>
      <Menu.Root onOpenChange={onOpenChange}>
        <Menu.Trigger ref={trigger}>Actions</Menu.Trigger>
        <Menu.Portal>
          <Menu.Backdrop testID="menu-backdrop" />
          <Menu.Positioner testID="backdrop-menu-positioner">
            <Menu.Popup>
              <Menu.Item>Rename</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </PortalHost>,
  );
  measureMenuTrigger(trigger.current!);
  const user = userEvent.setup();
  await user.press(screen.getByText("Actions"));
  await layoutMenu("backdrop-menu-positioner");
  expect(screen.getByText("Rename")).toBeVisible();
  await user.press(screen.getByTestId("menu-backdrop", { includeHiddenElements: true }));
  expect(screen.queryByText("Rename")).toBeNull();
  expect(onOpenChange).toHaveBeenLastCalledWith(
    false,
    expect.objectContaining({ reason: "outside-press" }),
  );
});

it.each([false, true])(
  "stops outside dismissal at an ancestor or a canceled submenu (%s)",
  async (cancel) => {
    const rootChange = jest.fn();
    const childChange = jest.fn((open: boolean, details: Menu.SubmenuRoot.ChangeEventDetails) => {
      if (cancel && !open) details.cancel();
    });
    await render(
      <PortalHost testID="host">
        <Menu.Root defaultOpen onOpenChange={rootChange}>
          <Menu.Portal testID="root-portal">
            <Menu.Positioner>
              <Menu.Popup testID="root-menu">
                <Menu.SubmenuRoot defaultOpen onOpenChange={childChange}>
                  <Menu.SubmenuTrigger>More</Menu.SubmenuTrigger>
                  <Menu.Portal>
                    <Menu.Positioner>
                      <Menu.Popup testID="child-menu">
                        <Menu.Item>Nested action</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </PortalHost>,
    );

    const host = screen.getByTestId("host", { includeHiddenElements: true });
    const root = screen.getByTestId("root-portal", { includeHiddenElements: true });
    const point = { pageX: 20, pageY: 20, timestamp: 100 };
    const start = { nativeEvent: { ...point, touches: [point] } };
    const end = { nativeEvent: { ...point, timestamp: 200, touches: [] } };
    if (!cancel) await fireEvent(root, "touchStart", start);
    await fireEvent(host, "touchStart", start);
    if (!cancel) await fireEvent(root, "touchEnd", end);
    await fireEvent(host, "touchEnd", end);

    expect(rootChange).not.toHaveBeenCalled();
    expect(childChange).toHaveBeenCalledTimes(1);
    expect(childChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "outside-press" }),
    );
    expect(screen.getByTestId("root-menu", { includeHiddenElements: true })).toBeOnTheScreen();
    expect(Boolean(screen.queryByTestId("child-menu", { includeHiddenElements: true }))).toBe(
      cancel,
    );
  },
);

// MenuRoot.detached-triggers.test.tsx
it("opens a detached menu with its registered payload and reports a canceled close", async () => {
  const handle = Menu.createHandle<string>();
  const triggerRef = createRef<ComponentRef<typeof View>>();
  const onOpenChange = jest.fn((open: boolean, details: Menu.Root.ChangeEventDetails) => {
    if (!open && details.reason === "item-press") {
      details.cancel();
    }
  });
  await render(
    <>
      <Menu.Trigger ref={triggerRef} handle={handle} payload="file">
        File actions
      </Menu.Trigger>
      <Menu.Root handle={handle} onOpenChange={onOpenChange}>
        {({ payload }) => (
          <Menu.Portal>
            <Menu.Positioner testID="detached-positioner">
              <Menu.Popup>
                <Menu.Viewport>
                  <Menu.Item>{`Open ${payload}`}</Menu.Item>
                </Menu.Viewport>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        )}
      </Menu.Root>
    </>,
  );
  measureMenuTrigger(triggerRef.current!);
  const user = userEvent.setup();
  await user.press(screen.getByText("File actions"));
  await layoutMenu("detached-positioner");
  await user.press(screen.getByText("Open file"));
  expect(screen.getByText("Open file")).toBeVisible();
  expect(onOpenChange).toHaveBeenLastCalledWith(
    false,
    expect.objectContaining({ reason: "item-press" }),
  );
  await user.press(screen.getByText("File actions"));
  expect(screen.queryByText("Open file")).toBeNull();
});

// MenuCheckboxItem.test.tsx and MenuRadioGroup.test.tsx
it("updates checkbox and radio state while leaving the menu open by default", async () => {
  const onCheckedChange = jest.fn();
  const onValueChange = jest.fn();
  await render(
    <Menu.Root defaultOpen>
      <Menu.Portal>
        <Menu.Positioner testID="choice-positioner">
          <Menu.Popup>
            <Menu.CheckboxItem onCheckedChange={onCheckedChange}>
              Show line numbers
              <Menu.CheckboxItemIndicator>Checked</Menu.CheckboxItemIndicator>
            </Menu.CheckboxItem>
            <Menu.RadioGroup defaultValue="light" onValueChange={onValueChange}>
              <Menu.RadioItem value="light">Light</Menu.RadioItem>
              <Menu.RadioItem value="dark">
                Dark
                <Menu.RadioItemIndicator>Selected</Menu.RadioItemIndicator>
              </Menu.RadioItem>
            </Menu.RadioGroup>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>,
  );
  await layoutMenu("choice-positioner");
  const user = userEvent.setup();
  await user.press(screen.getByRole("checkbox"));
  await user.press(screen.getByText("Dark"));
  expect(screen.getByRole("checkbox", { checked: true })).toBeVisible();
  expect(screen.getByRole("radio", { checked: true })).toHaveTextContent("DarkSelected");
  expect(screen.getByText("Checked", { includeHiddenElements: true })).toHaveProp(
    "accessibilityElementsHidden",
    true,
  );
  expect(screen.getByText("Selected", { includeHiddenElements: true })).toHaveProp(
    "accessibilityElementsHidden",
    true,
  );
  expect(onCheckedChange).toHaveBeenCalledWith(
    true,
    expect.objectContaining({ reason: "item-press" }),
  );
  expect(onValueChange).toHaveBeenCalledWith(
    "dark",
    expect.objectContaining({ reason: "item-press" }),
  );
});

// MenuSubmenuTrigger.test.tsx
it("closes a sibling submenu on open and closes the entire tree on item press", async () => {
  const onFirstChange = jest.fn();
  const onRootChange = jest.fn();
  const exportRef = createRef<ComponentRef<typeof View>>();
  const shareRef = createRef<ComponentRef<typeof View>>();
  await render(
    <Menu.Root defaultOpen onOpenChange={onRootChange}>
      <Menu.Portal>
        <Menu.Positioner testID="root-positioner">
          <Menu.Popup>
            <Menu.SubmenuRoot onOpenChange={onFirstChange}>
              <Menu.SubmenuTrigger ref={exportRef}>Export</Menu.SubmenuTrigger>
              <Menu.Portal>
                <Menu.Positioner testID="export-positioner">
                  <Menu.Popup>
                    <Menu.Item>Export PNG</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.SubmenuRoot>
            <Menu.SubmenuRoot>
              <Menu.SubmenuTrigger ref={shareRef}>Share</Menu.SubmenuTrigger>
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup>
                    <Menu.Item>Copy link</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.SubmenuRoot>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>,
  );
  measureMenuTrigger(exportRef.current!);
  measureMenuTrigger(shareRef.current!);
  await layoutMenu("root-positioner");
  const user = userEvent.setup();
  await user.press(screen.getByText("Export"));
  await layoutMenu("export-positioner");
  expect(screen.getByText("Export PNG")).toBeVisible();
  await user.press(screen.getByText("Share"));
  expect(screen.queryByText("Export PNG")).toBeNull();
  expect(onFirstChange).toHaveBeenLastCalledWith(
    false,
    expect.objectContaining({ reason: "sibling-open" }),
  );
  await user.press(screen.getByText("Copy link"));
  expect(screen.queryByText("Share")).toBeNull();
  expect(onRootChange).toHaveBeenLastCalledWith(
    false,
    expect.objectContaining({ reason: "item-press" }),
  );
});

// MenuRoot.test.tsx and MenuFilterRoot.test.tsx
it("filters from native text input, highlights a result, and activates it from the input", async () => {
  const onClick = jest.fn();
  const onValueChange = jest.fn();
  await render(
    <Menu.FilterProvider autoHighlight onValueChange={onValueChange}>
      <Menu.Root defaultOpen>
        <Menu.Portal>
          <Menu.Positioner testID="filter-positioner">
            <Menu.Popup>
              <Menu.Input testID="query" />
              <Menu.List>
                <Menu.Item>Apple</Menu.Item>
                <Menu.Item onClick={onClick}>Blueberry</Menu.Item>
              </Menu.List>
              <Menu.Empty>No results</Menu.Empty>
              <Menu.Clear>Clear search</Menu.Clear>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </Menu.FilterProvider>,
  );
  await layoutMenu("filter-positioner");
  const input = screen.getByTestId("query");
  await fireEvent(input, "change", { nativeEvent: { text: "berry" } });
  expect(onValueChange).toHaveBeenLastCalledWith(
    "berry",
    expect.objectContaining({ reason: "input-change" }),
  );
  expect(screen.queryByText("Apple")).toBeNull();
  expect(screen.getByText("Blueberry")).toBeVisible();
  await fireEvent(input, "submitEditing", {
    nativeEvent: { text: "berry" },
    preventDefault: jest.fn(),
    stopPropagation: jest.fn(),
  });
  expect(onClick).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("Blueberry")).toBeNull();
});

// ContextMenuRoot.test.tsx
it("opens with a long press, keeps a short press inert, and closes from an item", async () => {
  const onOpenChange = jest.fn();
  await render(
    <ContextMenu.Root onOpenChange={onOpenChange}>
      <ContextMenu.Trigger testID="context-target">Canvas</ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Positioner testID="context-positioner">
          <ContextMenu.Popup>
            <ContextMenu.Item>Duplicate</ContextMenu.Item>
          </ContextMenu.Popup>
        </ContextMenu.Positioner>
      </ContextMenu.Portal>
    </ContextMenu.Root>,
  );
  const user = userEvent.setup();
  const trigger = screen.getByTestId("context-target");
  await user.press(trigger);
  expect(screen.queryByText("Duplicate")).toBeNull();
  await user.longPress(trigger, { duration: 550 });
  await layoutMenu("context-positioner");
  expect(screen.getByText("Duplicate")).toBeVisible();
  expect(onOpenChange).toHaveBeenLastCalledWith(
    true,
    expect.objectContaining({ reason: "trigger-press" }),
  );
  await user.press(screen.getByText("Duplicate"));
  expect(screen.queryByText("Duplicate")).toBeNull();
  expect(onOpenChange).toHaveBeenLastCalledWith(
    false,
    expect.objectContaining({ reason: "item-press" }),
  );
});

// ContextMenuRoot.test.tsx: anchors at the pointer and dismisses outside.
it("opens a custom native context target at the secondary-button coordinates", async () => {
  const onOpenChange = jest.fn();
  await render(
    <ContextMenu.Root onOpenChange={onOpenChange}>
      <ContextMenu.Trigger render={(props) => <View {...props} />} testID="canvas">
        <Text>Canvas</Text>
      </ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Backdrop testID="context-backdrop" />
        <ContextMenu.Positioner testID="right-click-menu" side="bottom" align="start">
          <ContextMenu.Popup>
            <ContextMenu.Item>Duplicate</ContextMenu.Item>
          </ContextMenu.Popup>
        </ContextMenu.Positioner>
      </ContextMenu.Portal>
    </ContextMenu.Root>,
  );
  await fireEvent(screen.getByTestId("canvas"), "pointerDown", {
    nativeEvent: { button: 2, clientX: 140, clientY: 100 },
    preventDefault: jest.fn(),
    stopPropagation: jest.fn(),
  });
  await layoutMenu("right-click-menu");
  expect(screen.getByTestId("right-click-menu")).toHaveStyle({ left: 140, top: 100 });
  expect(screen.getByText("Duplicate")).toBeVisible();
  await userEvent.setup().press(screen.getByTestId("context-backdrop"));
  expect(screen.queryByText("Duplicate")).toBeNull();
  expect(onOpenChange).toHaveBeenLastCalledWith(
    false,
    expect.objectContaining({ reason: "outside-press" }),
  );
});

// MenuRoot.test.tsx: keyboard opening, focus movement, typeahead and item activation.
it("opens on an arrow key, navigates the item list, and activates the highlighted item", async () => {
  const triggerRef = createRef<ComponentRef<typeof View>>();
  const onOpenChange = jest.fn();
  const onItemHighlighted = jest.fn();
  const onClick = jest.fn();
  await render(
    <Menu.Root onOpenChange={onOpenChange} onItemHighlighted={onItemHighlighted}>
      <Menu.Trigger ref={triggerRef} testID="actions">
        Actions
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner testID="keyboard-positioner">
          <Menu.Popup testID="actions-popup">
            <Menu.Item testID="archive">Archive</Menu.Item>
            <Menu.Item testID="copy" onClick={onClick}>
              Copy
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>,
  );
  measureMenuTrigger(triggerRef.current!);
  await fireEvent(screen.getByTestId("actions"), "keyDown", {
    ...key("ArrowDown"),
    currentTarget: triggerRef.current,
  });
  await layoutMenu("keyboard-positioner");
  expect(onOpenChange).toHaveBeenLastCalledWith(
    true,
    expect.objectContaining({ reason: "list-navigation" }),
  );
  expect(screen.getByTestId("archive").props["data-highlighted"]).toBe("");
  await fireEvent(screen.getByTestId("actions-popup"), "keyDown", key("c"));
  expect(screen.getByTestId("copy").props["data-highlighted"]).toBe("");
  expect(onItemHighlighted).toHaveBeenLastCalledWith(
    expect.anything(),
    expect.objectContaining({ label: "Copy", reason: "keyboard" }),
  );
  await fireEvent(screen.getByTestId("copy"), "keyDown", key("Enter"));
  expect(onClick).toHaveBeenCalledTimes(1);
  expect(onOpenChange).toHaveBeenLastCalledWith(
    false,
    expect.objectContaining({ reason: "item-press" }),
  );
});

// MenuFilterSubmenuRoot.test.tsx
it("opens the highlighted filter submenu and returns to the parent when Escape closes it", async () => {
  const submenuRef = createRef<ComponentRef<typeof View>>();
  const onOpenChange = jest.fn();
  await render(
    <PortalHost>
      <Menu.FilterProvider autoHighlight="always">
        <Menu.Root defaultOpen>
          <Menu.Portal>
            <Menu.Positioner testID="filter-parent-positioner">
              <Menu.Popup>
                <Menu.Input testID="filter-parent-input" />
                <Menu.List>
                  <Menu.FilterProvider>
                    <Menu.SubmenuRoot onOpenChange={onOpenChange}>
                      <Menu.SubmenuTrigger ref={submenuRef} testID="filter-submenu-trigger">
                        Favorites
                      </Menu.SubmenuTrigger>
                      <Menu.Portal>
                        <Menu.Positioner testID="filter-child-positioner">
                          <Menu.Popup>
                            <Menu.Input testID="filter-child-input" />
                            <Menu.List>
                              <Menu.Item>Andromeda</Menu.Item>
                            </Menu.List>
                          </Menu.Popup>
                        </Menu.Positioner>
                      </Menu.Portal>
                    </Menu.SubmenuRoot>
                  </Menu.FilterProvider>
                </Menu.List>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </Menu.FilterProvider>
    </PortalHost>,
  );
  measureMenuTrigger(submenuRef.current!);
  await layoutMenu("filter-parent-positioner");
  const input = screen.getByTestId("filter-parent-input");
  expect(screen.getByTestId("filter-submenu-trigger").props["data-highlighted"]).toBe("");
  await fireEvent(input, "keyPress", key("ArrowRight"));
  await layoutMenu("filter-child-positioner");
  expect(screen.getByText("Andromeda")).toBeVisible();
  expect(onOpenChange).toHaveBeenLastCalledWith(
    true,
    expect.objectContaining({ reason: "list-navigation" }),
  );
  await fireEvent(screen.getByTestId("filter-child-input"), "keyPress", key("Escape"));
  expect(screen.queryByText("Andromeda")).toBeNull();
  expect(input).toBeVisible();
  expect(screen.getByTestId("filter-submenu-trigger").props["data-highlighted"]).toBe("");
  expect(onOpenChange).toHaveBeenLastCalledWith(
    false,
    expect.objectContaining({ reason: "escape-key" }),
  );
});
